import type { BootstrapPayload } from "@/types/bootstrap";
import type { AwardPacket, OutreachEvidence } from "../outreachEvidence";
import { localCommandError } from "./commandValues";

type Event = BootstrapPayload["milestones"][number] & { localOutreach?: OutreachEvidence };
type Project = BootstrapPayload["projects"][number] & { localAwardPackets?: AwardPacket[] };

export function applyLocalOutreach(snapshot: BootstrapPayload, parts: string[], method: string, body: Record<string, unknown>) {
  const project = snapshot.projects.find(p => p.id === decodeURIComponent(parts[1] ?? "") && p.projectType === "outreach") as Project | undefined;
  if (!project) throw localCommandError("Choose an outreach project.", 404);
  const events: Event[] = snapshot.milestones.filter(e => e.projectIds.includes(project.id));
  const sources = snapshot.artifacts.filter(a => a.projectId === project.id);
  function register() {
    return { item: { events: events.map(({ id, title, localOutreach }) => ({ id, title, revision: localOutreach?.revision ?? 0 })), sources: sources.map(({ id, title }) => ({ id, title })),
      evidence: events.flatMap(e => e.localOutreach?.projectId === project?.id && e.localOutreach ? [e.localOutreach] : []), packets: project?.localAwardPackets ?? [] } };
  }
  if (method === "GET" && parts.length === 2) return register();
  const day = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
  const count = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 1_000_000;
  if (method === "PUT" && parts[2] === "activities" && parts.length === 4) {
    const event = events.find(e => e.id === decodeURIComponent(parts[3]));
    const source = sources.find(a => a.id === body.sourceId);
    if (!event || !source || !day(body.date) || !count(body.visits) || !count(body.volunteers)) throw localCommandError("Enter an activity date, source, and whole aggregate counts.", 400);
    const hours = (v: unknown): v is number => typeof v === "number" && v >= 0 && v <= 1_000_000;
    const { durationHours, volunteerHours, estimatedReach } = body;
    if ((durationHours !== undefined && !hours(durationHours)) || (volunteerHours !== undefined && !hours(volunteerHours)) ||
        (estimatedReach !== undefined && !count(estimatedReach))) throw localCommandError("Check hours and estimated reach.", 400);
    const owner = event.localOutreach?.projectId;
    if (owner && owner !== project.id && event.projectIds.includes(owner)) throw localCommandError("This shared activity is recorded in another outreach project.", 409);
    const prior = event.localOutreach;
    if (typeof body.revision !== "number" || !Number.isInteger(body.revision) || body.revision < 0) throw localCommandError("Invalid evidence revision.", 400);
    const next = { projectId: project.id, id: event.id, revision: body.revision + 1, date: body.date, sourceId: source.id, source: source.title,
      sourceUri: source.uri ?? "", activity: event.title, durationHours, volunteerHours, estimatedReach, visits: body.visits, volunteers: body.volunteers };
    if (body.revision !== (prior?.revision ?? 0)) {
      if (prior && Object.entries(next).every(([key, value]) => prior[key as keyof OutreachEvidence] === value)) return register();
      throw localCommandError("Activity evidence changed. Reopen the register before editing.", 409);
    }
    event.localOutreach = next;
    return register();
  }
  if (method === "POST" && parts[2] === "packets" && parts.length === 3) {
    const { id, title, from, through, revisions } = body;
    if (typeof id !== "string" || !/^local-[a-f0-9]{32}$/.test(id) || typeof title !== "string" || !title.trim() ||
        title.trim().length > 160 || !day(from) || !day(through) || from > through) throw localCommandError("Enter a snapshot title and valid reporting period.", 400);
    const matchesRevisions = (rows: OutreachEvidence[]) => revisions && typeof revisions === "object" &&
      Object.keys(revisions).length === rows.length && rows.every(row => (revisions as Record<string, unknown>)[row.id] === row.revision);
    const prior = (snapshot.projects as Project[]).flatMap(p => p.localAwardPackets ?? []).find(packet => packet.id === id);
    if (prior) {
      if (prior.projectId === project.id && prior.title === title.trim() && prior.from === from && prior.through === through && matchesRevisions(prior.evidence)) return register();
      throw localCommandError("Snapshot ID already in use.", 409);
    }
    const evidence = register().item.evidence.filter(row => row.date >= from && row.date <= through)
      .sort((a,b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    if (!evidence.length) throw localCommandError("No outreach activities in this period.", 400);
    if (!matchesRevisions(evidence)) throw localCommandError("Reload and review the changed evidence.", 409);
    project.localAwardPackets = [...(project.localAwardPackets ?? []), { id, projectId: project.id, title: title.trim(), from, through,
      createdAt: new Date().toISOString(), evidence: evidence.map(row => ({ ...row })) }];
    return register();
  }
  throw localCommandError("Unsupported outreach command.", 405);
}
