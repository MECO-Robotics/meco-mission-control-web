import { useEffect, useRef, useState } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { requestItem } from "@/lib/auth/records/common";
import { requestApi } from "@/lib/auth/core/request";
import type { MilestoneRecord } from "@/types/recordsExecution";
import { toEventDateKey } from "@/lib/dateUtils";
import { activitySummary, downloadAwardPacket, evidenceSummary, outreachTotalsLabel, reportTotals, type OutreachRegister } from "@/lib/outreachEvidence";
import { newLocalId } from "@/lib/localWorkspace/commandValues";

const metrics = [
  ["durationHours", "Activity hours"], ["volunteerHours", "Volunteer hours"], ["estimatedReach", "Estimated reach"],
] as const;

type Props = { milestones: MilestoneRecord[]; projectId: string; onClose: () => void; onUnauthorized: () => void };

export function OutreachEvidenceDialog({ milestones, projectId, onClose, onUnauthorized }: Props) {
  const path = "/outreach/" + encodeURIComponent(projectId);
  const [register, setRegister] = useState<OutreachRegister>();
  const [mode, setMode] = useState("activity");
  const [eventId, setEventId] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [date, setDate] = useState("");
  const [visits, setVisits] = useState("");
  const [volunteers, setVolunteers] = useState("");
  const [metricsDraft, setMetricsDraft] = useState<Record<string, string>>({});
  const [copyNotice, setCopyNotice] = useState("");
  const [title, setTitle] = useState("");
  const [from, setFrom] = useState("");
  const [through, setThrough] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const packetRequest = useRef({ key: "", id: "" });
  const expire = useRef(onUnauthorized);
  useEffect(() => { expire.current = onUnauthorized; }, [onUnauthorized]);
  useEffect(() => {
    let active = true;
    requestApi<{ item: OutreachRegister }>(path, {}, () => expire.current()).then(({ item }) => {
      if (active) setRegister(item);
    }).catch((cause: Error) => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, [path, reload]);

  function activityDefaults(id: string, data = register) {
    const event = milestones.find(row => row.id === id);
    const saved = data?.evidence.find(row => row.id === id);
    const elapsed = event?.startAt?.includes("T") && event.endAt?.includes("T")
      ? (Date.parse(event.endAt) - Date.parse(event.startAt)) / 3600000 : 0;
    const duration = !saved && elapsed > 0 && elapsed <= 24 ? String(Number(elapsed.toFixed(2))) : "";
    return {
      date: saved?.date ?? toEventDateKey(event?.startAt || event?.date || ""),
      source: saved?.sourceId ?? (data?.sources.length === 1 ? data.sources[0].id : ""),
      duration: saved ? String(saved.durationHours ?? "") : duration,
    };
  }
  function selectEvent(id: string, data = register) {
    const row = data?.evidence.find(entry => entry.id === id);
    setEventId(id);
    const defaults = activityDefaults(id, data);
    setDate(defaults.date);
    setCopyNotice("");
    setMetricsDraft({ durationHours: defaults.duration, volunteerHours: String(row?.volunteerHours ?? ""), estimatedReach: String(row?.estimatedReach ?? "") });
    setSourceId(defaults.source);
    setVisits(row ? String(row.visits) : "");
    setVolunteers(row ? String(row.volunteers) : "");
  }
  const current = register?.evidence.find(row => row.id === eventId);
  const defaults = activityDefaults(eventId);
  const activityDirty = eventId && (metrics.some(([key]) => metricsDraft[key] !==
    (key === "durationHours" ? defaults.duration : String(current?.[key] ?? ""))) ||
    date !== defaults.date || sourceId !== defaults.source ||
    visits !== (current ? String(current.visits) : "") || volunteers !== (current ? String(current.volunteers) : ""));
  function mayDiscard() {
    const dirty = mode === "activity" ? activityDirty : mode === "freeze" && (title || from || through);
    return !busy && (!dirty || window.confirm("Discard unsaved changes?"));
  }
  function close() { if (mayDiscard()) onClose(); }

  const rows = register?.evidence.filter(row => row.date >= from && (!through || row.date <= through)) ?? [];
  const summary = mode === "activity" && current && !activityDirty ? activitySummary(current)
    : mode === "freeze" && rows.length ? [
      "Live outreach summary · " + (from || "Start") + " through " + (through || "latest"),
      evidenceSummary(rows),
    ].join("\n") : "";

  async function save() {
    if (!register || busy) return;
    setBusy(true);
    setError("");
    try {
      if (mode === "activity") {
        const revision = register.events.find(row => row.id === eventId)?.revision ?? 0;
        const saved = await requestItem<OutreachRegister, object>(path + "/activities/" + encodeURIComponent(eventId), "PUT",
          { revision, sourceId, date, visits: Number(visits), volunteers: Number(volunteers),
            ...Object.fromEntries(metrics.flatMap(([key]) => metricsDraft[key] ? [[key, Number(metricsDraft[key])]] : [])) }, onUnauthorized);
        setRegister(saved);
        selectEvent(eventId, saved);
        setCopyNotice("Activity saved.");
      } else {
        const revisions = Object.fromEntries(rows.map(row => [row.id, row.revision]));
        const key = JSON.stringify([title, from, through, revisions]);
        if (packetRequest.current.key !== key) packetRequest.current = { key, id: newLocalId() };
        setRegister(await requestItem<OutreachRegister, object>(path + "/packets", "POST",
          { id: packetRequest.current.id, title, from, through, revisions }, onUnauthorized));
        packetRequest.current = { key: "", id: "" };
        setTitle(""); setFrom(""); setThrough("");
        setMode("archive");
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Saving the outreach record failed."); }
    finally { setBusy(false); }
  }

  return <ModalDialog label="Outreach evidence" onClose={close}>
    <section className="modal-card modal-panel-surface">
      <div className="panel-header compact-header"><h2>Outreach evidence</h2>
        <button type="button" className="icon-button" onClick={close}>Close</button>
      </div>
      {!!error && <div role="alert">{error} <button type="button" className="secondary-action" onClick={() => {
        if (!mayDiscard()) return;
        setError(""); selectEvent(""); setRegister(undefined); setReload(n => n + 1);
      }}>Reload register</button></div>}
      {register ? <form className="modal-form" onSubmit={event => { event.preventDefault(); void save(); }}>
        <label className="field modal-wide">Register<select value={mode} disabled={busy} onChange={event => {
          if (!mayDiscard()) return;
          selectEvent(""); setTitle(""); setFrom(""); setThrough(""); setMode(event.target.value);
        }}>
          <option value="activity">Activity evidence</option><option value="freeze">Period summary and award snapshot</option><option value="archive">Frozen snapshots</option>
        </select></label>
        {mode === "activity" && <>
          <label className="field modal-wide">Outreach activity<select disabled={busy} required value={eventId} onChange={event => { if (mayDiscard()) selectEvent(event.target.value); }}>
            <option value="">Choose a scheduled activity</option>{register.events.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}
          </select></label>
          {!register.events.length && <p className="muted-copy modal-wide">Link a scheduled milestone to this outreach project to record its results.</p>}
          {eventId && <>
            <label className="field">Activity date<input disabled={busy} type="date" required value={date} onChange={e => setDate(e.target.value)} /></label>
            <label className="field">Evidence source<select disabled={busy} required value={sourceId} onChange={e => setSourceId(e.target.value)}>
              <option value="">Select a project document</option>{register.sources.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}
            </select></label>
            {!register.sources.length && <p className="muted-copy modal-wide">Add a project document containing aggregate counts to cite as evidence.</p>}
            <label className="field">Participant visits<input disabled={busy} type="number" min="0" max="1000000" step="1" required value={visits} onChange={e => setVisits(e.target.value)} /></label>
            <label className="field">Volunteer shifts<input disabled={busy} type="number" min="0" max="1000000" step="1" required value={volunteers} onChange={e => setVolunteers(e.target.value)} /></label>
            <details className="modal-wide" key={eventId} open={!current && !!defaults.duration}>
              <summary>Hours and estimated reach (optional)</summary>
              {!current && defaults.duration && <small>Activity hours use the schedule. Adjust or clear them before saving.</small>}
              {metrics.map(([key, label]) => <label className="field" key={key}>{label}
                <input disabled={busy} type="number" min="0" max="1000000" step={key === "estimatedReach" ? "1" : "any"}
                  value={metricsDraft[key]} onChange={e => setMetricsDraft({ ...metricsDraft, [key]: e.target.value })} />
              </label>)}
            </details>
            <button className="primary-action" disabled={busy || !activityDirty}>Save activity evidence</button>
          </>}
        </>}
        {mode === "freeze" && <>
          <label className="field">Period starts<input disabled={busy} required type="date" value={from} onChange={e => { setFrom(e.target.value); setCopyNotice(""); }} /></label>
          <label className="field">Period ends<input disabled={busy} required min={from} type="date" value={through} onChange={e => { setThrough(e.target.value); setCopyNotice(""); }} /></label>
          {!rows.length && <p className="modal-wide">No saved activities in this period.</p>}
        </>}
        {summary && <div className="modal-wide">
          <textarea className="field" readOnly rows={mode === "freeze" ? 9 : 5} aria-label={mode === "freeze" ? "Period summary" : "Activity summary"} value={summary} />
          <button type="button" className="secondary-action" onClick={async () => {
            try { await navigator.clipboard.writeText(summary); setCopyNotice("Summary copied."); }
            catch { setCopyNotice("Select the summary to copy it manually."); }
          }}>Copy summary</button>
          <span role="status">{copyNotice}</span>
        </div>}
        {mode === "freeze" && <>
          <label className="field modal-wide">Snapshot title<input disabled={busy} required maxLength={160} value={title} onChange={e => setTitle(e.target.value)} /></label>
          <button className="primary-action" disabled={busy || !rows.length}>Freeze award snapshot</button>
        </>}
        {mode === "archive" && (!register.packets.length ? <p>No frozen snapshots in this project.</p> : register.packets.map(packet =>
          <details key={packet.id} className="modal-wide"><summary>{packet.title} · {packet.from} through {packet.through}</summary>
            <p>Frozen {new Date(packet.createdAt).toLocaleString()} · {outreachTotalsLabel(reportTotals(packet.evidence))}</p>
            <ul>{packet.evidence.map(row => <li key={row.id}>{row.activity} · {row.date} · {row.visits} participant visits · {row.volunteers} volunteer shifts · {row.source}</li>)}</ul>
            <button type="button" className="secondary-action" onClick={() => downloadAwardPacket(packet)}>Download evidence</button>
          </details>))}
      </form> : !error && <p>Loading outreach evidence…</p>}
    </section>
  </ModalDialog>;
}
