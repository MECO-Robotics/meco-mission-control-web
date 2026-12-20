import { importSchedule, qualifications, scheduleRows, scoutPlan, type Schedule } from "./qualifications";
import { PitInterviews } from "./PitInterviews";
import { AllianceSelection } from "./AllianceSelection";
import { MatchBriefs } from "./MatchBriefs";
import {formatReadings,type Reading} from "./scoutingMeasures";
import { ScoutingForms, type FormVersion } from "./ScoutingForms";
import { ScoutCoverage } from "./ScoutCoverage";
import { ObservationReview } from "./ObservationReview";
import { useEffect, useRef, useState } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { requestApi } from "@/lib/auth/core/request";
import { getLocalWorkspaceMode } from "@/lib/localWorkspace/session";

interface Observation {
  data: { id: string; match: string; team: number; cycles: number | null; status: string; note: string };
  measures?:Reading[]; receivedAt: string; scoutId: string; scoutName: string; uploaderName: string;
}
type Register = { schedule: Schedule | null; canManage: boolean; actor: { id: string; name: string } | null; records: Observation[]; decisions: {
  measures?:Reading[]; match: string; team: number; lead: string; rationale: string; needsReview: boolean;
  finding: { status: string; cycles: number | null; note: string; videoUrl: string; seconds: number };
}[] };

export function ScoutingDialog({ eventId, eventTitle, onClose, onUnauthorized }: {
  eventId: string; eventTitle: string; onClose: () => void; onUnauthorized: () => void;
}) {
  const path = "/milestones/" + encodeURIComponent(eventId) + "/scouting";
  const [data, setData] = useState<Register>();
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<{ source: string; team: string; revision: string | null }>();
  const published = data?.schedule;
  const source = draft?.source ?? scheduleRows(published?.matches ?? []);
  const team = draft?.team ?? String(published?.team ?? "");
  function change(source: string, team: string) {
    setDraft({ source, team, revision: draft ? draft.revision : published?.revision ?? null });
    setMessage(""); setError("");
  }
  async function importFile(file: File) {
    setBusy(true); setMessage(""); setError("");
    try {
      if (file.size > 4_000_000) throw new Error("Choose a schedule under 4 MB.");
      const imported = importSchedule(await file.text());
      const matches = qualifications(imported.source);
      if (!matches.size) throw new Error("Choose a non-empty schedule.");
      change(imported.source, team);
      setMessage([imported.event, matches.size + " matches", "Review before use."].filter(Boolean).join(" · "));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not read schedule.");
    } finally { setBusy(false); }
  }
  const [priority, setPriority] = useState("");
  const [scout, setScout] = useState(1);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const unauthorized = useRef(onUnauthorized);
  useEffect(() => { unauthorized.current = onUnauthorized; }, [onUnauthorized]);
  const local = Boolean(getLocalWorkspaceMode());
  useEffect(() => {
    if (local) return;
    let live = true;
    setBusy(true); setError("");
    requestApi<Register>(path, {}, () => unauthorized.current()).then(rows => { if (live) setData(rows); })
      .catch((cause: Error) => { if (live) { setError(cause.message); setData(undefined); } })
      .finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  }, [local, path, revision]);
  async function act(file?: File, publish = false) {
    if (!data?.actor || busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const submit = <T,>(suffix: string, body: unknown) => requestApi<T>(path + suffix,
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, () => unauthorized.current());
      if (file) {
        if (file.size > 1024 * 1024) throw new Error("Choose an exported scouting file under 1 MB.");
        const payload: unknown = JSON.parse(await file.text());
        const { saved } = await submit<{ saved: number }>("/import", payload);
        setMessage(saved ? saved + " new observations received." : "All observations in this file were already received.");
        setRevision(current => current + 1);
      } else {
        const matches = qualifications(source);
        if (publish && draft && data.canManage) {
          const rows = Array.from(matches, ([match, teams]) => ({ match, teams })).sort((a,b) => a.match - b.match);
          if (team && rows.length && (!/^\d{1,5}$/.test(team) || !rows.some(row => row.teams.includes(Number(team)))))
            throw new Error("Choose a team number in the schedule.");
          if (!rows.length && !window.confirm("Clear the shared qualification schedule?")) return;
          const schedule = await submit<Schedule>("/schedule", {
            revision: draft.revision, team: team && rows.length ? Number(team) : null, matches: rows,
          });
          setData({ ...data, schedule });
          setDraft(undefined);
          setMessage(rows.length ? "Shared with the team. Download fresh worksheets for changes." : "Schedule cleared.");
          return;
        }
        const targets = priority.trim() ? priority.trim().split(/[,\s]+/) : [];
        if (targets.some(team => !/^\d{1,5}$/.test(team) || Number(team) < 1) ||
          new Set(targets.map(Number)).size !== targets.length || (targets.length && !matches.size)) {
          throw new Error("Provide a qualification schedule and unique priority team numbers.");
        }
        const { default: template } = await import("./worksheet.html?raw");
        const bytes = crypto.getRandomValues(new Uint8Array(32));
        const token = Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
        const { scoutName, assignments, form, schedule } = await submit<{ schedule: Schedule | null; form?:FormVersion; scoutName: string; assignments: { match: number; station: string }[] }>("/prepare", { token });
        // Pair assignments with the schedule read in the same server transaction.
        setData({ ...data, schedule });
        if (draft && draft.revision !== (schedule?.revision ?? null))
          throw new Error("Shared schedule changed. Review your local rows or choose Use shared schedule before downloading.");
        const current = draft ? matches : new Map<number, number[]>(schedule?.matches.map(row => [row.match, row.teams]));
        const plan = scoutPlan(current, assignments, targets.map(Number), scout);
        const payload = JSON.stringify({ plan, token, scoutName, eventId, eventTitle, assignments, form }).replaceAll("<", "\\u003c");
        const content = template.replace("SCOUT_DATA", () => payload);
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob([content], { type: "text/html" }));
        link.download = eventTitle + " - " + scoutName + " - scouting.html"; link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        setMessage("Open the downloaded worksheet on the scouting device before going offline.");
      }
    } catch (cause) { setError(cause instanceof SyntaxError ? "Choose a JSON file exported by a scouting worksheet." : cause instanceof Error ? cause.message : "The scouting request failed."); }
    finally { setBusy(false); }
  }
  return <ModalDialog label="Match scouting" onClose={() => { if (!busy) onClose(); }}><section className="modal-card modal-panel-surface">
    <header className="panel-header compact-header"><div><h2>Match scouting</h2><p>{eventTitle}</p></div><button className="ghost-button" onClick={onClose} disabled={busy}>Close</button></header>
    {error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}
    {local || data && !data.actor ? <p>Sign in with an active season roster account to prepare or import worksheets.</p> : null}
    {data?.actor && <fieldset disabled={busy}><legend>Scout submissions</legend>
      <details><summary>Qualification schedule · {published?.matches.length ?? 0} shared{draft ? " · local changes" : ""}</summary>
        <label className="field">The Blue Alliance event matches JSON or CSV without headers
          <input type="file" accept=".json,.csv,.tsv" onChange={event => {
            const file = event.target.files?.[0]; event.target.value = ""; if (file) void importFile(file);
          }} />
        </label>
        <label className="field">Match, Red 1–3, Blue 1–3 (paste rows without headers)
          <textarea rows={4} value={source} maxLength={20000} placeholder="1,101,102,103,201,202,203"
            onChange={event => change(event.target.value, team)} />
        </label>
        {data.canManage && <>
          <label className="field">Our team number (optional, limits match brief and inspection suggestions)
            <input inputMode="numeric" maxLength={5} value={team} onChange={event => change(source, event.target.value)} />
          </label>
          <button type="button" disabled={!draft} className="secondary-action" onClick={() => void act(undefined, true)}>
            {source.trim() ? "Share schedule with team" : "Clear shared schedule"}
          </button>
        </>}
        {draft && <button type="button" className="ghost-button" onClick={() => {
          setDraft(undefined); setError(""); setMessage("");
        }}>Use shared schedule</button>}
        <label className="field">Priority teams in order, for scouts without assigned shifts
          <input value={priority} maxLength={1000} placeholder="201, 103" onChange={event => setPriority(event.target.value)} />
        </label>
        <label className="field">Which priority team to watch in each match
          <select value={scout} onChange={event => setScout(Number(event.target.value))}>
            {[1,2,3,4,5,6].map(rank => <option key={rank}>{rank}</option>)}
          </select>
        </label>
      </details>
      <button type="button" className="secondary-action" onClick={() => void act()}>Download offline worksheet</button>
      <label className="field">Import completed submissions<input type="file" accept=".json,application/json" onChange={event => {
        const file = event.target.files?.[0]; event.target.value = ""; if (file) void act(file);
      }} /></label>
    </fieldset>}
    {!local && data && <ScoutingForms path={path} />}
    {!local && data && <ScoutCoverage path={path} onUnauthorized={onUnauthorized} />}
    {!local && data && <MatchBriefs path={path} schedule={published} />}
    {!local && data && <AllianceSelection path={path} records={data.records} />}
    {!local && data && <PitInterviews path={path} onUnauthorized={onUnauthorized} />}
    {data && data.records.length > 0 && <ObservationReview path={path} onUnauthorized={onUnauthorized} onChange={() => setRevision(value => value + 1)} />}
    {data && <details><summary>Received observations ({data.records.length})</summary>
      {data.decisions.length > 0 && <><h3>Video review decisions</h3><ul>{data.decisions.map(decision => <li key={JSON.stringify([decision.match, decision.team])}>
        <strong>{decision.match} · Team {decision.team}</strong> · {decision.needsReview ? "Earlier decision · further review needed" : "Accepted finding"} · {decision.finding.status}
        {formatReadings(decision.measures)}{decision.finding.cycles !== null && " · Cycles " + decision.finding.cycles} · {decision.finding.note} · {decision.lead}: {decision.rationale} · <a href={decision.finding.videoUrl} target="_blank" rel="noreferrer">Video</a> at {decision.finding.seconds}s
      </li>)}</ul></>}
      <ol>{data.records.map(({ data: row, measures, scoutName, scoutId, uploaderName, receivedAt }) =>
      <li key={JSON.stringify([scoutId, row.match, row.team])}>{row.match} · Team {row.team} · {row.status}{formatReadings(measures)}{row.cycles !== null && " · Cycles " + row.cycles}{row.note && " · " + row.note} · Scout {scoutName} · Uploaded by {uploaderName} · {new Date(receivedAt).toLocaleString()}</li>)}</ol></details>}
    {!local && <button type="button" className="ghost-button" disabled={busy} onClick={() => setRevision(current => current + 1)}>Refresh submissions</button>}
  </section></ModalDialog>;
}
