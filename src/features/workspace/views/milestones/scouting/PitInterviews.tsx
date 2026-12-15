import {formatReadings,type Reading} from "./scoutingMeasures";
import { useRef, useState, type FormEvent } from "react";
import { createClientOperationId } from "@/lib/appUtils/clientOperationId";
import { requestApi } from "@/lib/auth/core/request";

interface Person { id: string; name: string }
interface Source { measures?:Reading[]; id: string; match: string; team: number; status: string; cycles: number | null; note: string; scoutName: string }
type Kind = "schedule" | "report" | "unavailable" | "reassign" | "followup" | "resolve" | "finish";
interface Entry {
  at: string; actorName: string; assignedName?: string; source?: Source;
  command: { operationId: string; kind: Kind; claim?: string; comparison?: string; rationale?: string; reason?: string; question?: string; meetup?: string };
}
interface Visit { id: string; team: number; assignedId: string; assignedName: string; phase: string; history: Entry[] }
interface Register { actor: Person | null; crew: Person[]; canManage: boolean; visits: Visit[]; sources: Source[] }
const phases: Record<string, string> = { scheduled: "Visit scheduled", followup: "Follow-up due", reported: "Team answer received", unavailable: "Team unavailable", closed: "Closed" };
const actions: Record<Kind, string> = { schedule: "Schedule pit visit", report: "Record team answer", unavailable: "Record team unavailable", reassign: "Reschedule visit", followup: "Compare and assign follow-up", resolve: "Compare and close", finish: "Close visit" };

function sourceLabel(source: Source) {
  return [source.match, source.scoutName, source.status, source.cycles === null ? "" : source.cycles + " cycles", source.note].filter(Boolean).join(" · ")+formatReadings(source.measures);
}

export function PitInterviews({ path, onUnauthorized }: { path: string; onUnauthorized: () => void }) {
  const [data, setData] = useState<Register>();
  const [selected, setSelected] = useState("");
  const [editing, setEditing] = useState<Kind>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const retry = useRef({ signature: "", id: "" });
  const visit = data?.visits.find(row => row.id === selected);
  const sources = data?.sources.filter(source => source.team === visit?.team) ?? [];
  function edit(kind?: Kind) { setEditing(kind); setError(""); retry.current = { signature: "", id: "" }; }
  async function update(command?: Record<string, unknown>) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try {
      let options: RequestInit = {};
      if (command) {
        const signature = JSON.stringify(command);
        if (signature !== retry.current.signature) retry.current = { signature, id: createClientOperationId() };
        options = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...command, operationId: retry.current.id }) };
      } else { edit(); setData(undefined); }
      const result = await requestApi<Register>(path + "/pit-visits", options, onUnauthorized);
      if (command?.kind === "schedule") setSelected(retry.current.id);
      setData(result); edit();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update pit interviews."); }
    finally { lock.current = false; setBusy(false); }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (editing === "schedule") void update({ ...values, kind: editing, team: Number(values.team) });
    else if (editing && visit) void update({ ...values, kind: editing, visitId: visit.id, previousId: visit.history.at(-1)?.command.operationId });
  }
  function action(kind: Kind) { return <button type="button" className="ghost-button" onClick={() => edit(kind)}>{actions[kind]}</button>; }
  const pending = visit && (visit.phase === "scheduled" || visit.phase === "followup");
  return <details onToggle={e => { if (e.target === e.currentTarget && e.currentTarget.open) void update(); }}>
    <summary>Pit interviews</summary>
    {busy && <p role="status">Updating pit visits…</p>}{error && <p role="alert">{error}</p>}
    <fieldset disabled={busy}><legend>Team visits</legend>
      {data && <>
        <label className="field">Visit<select aria-label="Visit" value={selected} onChange={e => { setSelected(e.target.value); edit(); }}>
          <option value="">Choose a visit</option>{data.visits.map(row => <option key={row.id} value={row.id}>Team {row.team} · {phases[row.phase]} · {row.assignedName}</option>)}
        </select></label>
        {!editing && data.canManage && action("schedule")}
        {visit && editing !== "schedule" && <section>
          <strong>Team {visit.team} · {phases[visit.phase]}</strong>
          <ol>{visit.history.map(entry => <li key={entry.command.operationId}>
            <strong>{entry.command.kind === "report" ? "Team-reported answer" : actions[entry.command.kind]}</strong> · {entry.actorName} · {new Date(entry.at).toLocaleString()}
            {entry.assignedName && <p>Assigned to {entry.assignedName} · {entry.command.meetup}</p>}
            {entry.command.question && <p>{entry.command.question}</p>}
            {entry.command.claim && <p>{entry.command.claim}</p>}
            {entry.source && <p>Match observation · {sourceLabel(entry.source)}<br />Comparison · {entry.command.comparison} · {entry.command.rationale}</p>}
            {entry.command.reason && <p>{entry.command.reason}</p>}
          </li>)}</ol>
          {!editing && visit.phase !== "closed" && <>
            {pending && data.actor?.id === visit.assignedId && <>{action("report")}{action("unavailable")}</>}
            {data.canManage && <>{visit.phase === "reported" ? sources.length > 0 && <>{action("resolve")}{action("followup")}</> : action("reassign")}{action("finish")}</>}
          </>}
        </section>}
        {editing && <form key={editing + selected} onSubmit={submit}>
          <strong>{actions[editing]}</strong>
          {editing === "schedule" && <label className="field">Team number<input required name="team" type="number" min="1" max="99999" /></label>}
          {(editing === "followup" || editing === "resolve") && <>
            <label className="field">Match observation<select required name="sourceId" aria-label="Match observation" defaultValue=""><option value="">Choose a source</option>{sources.map(s => <option key={s.id} value={s.id}>{sourceLabel(s)}</option>)}</select></label>
            <label className="field">Comparison<select name="comparison" required aria-label="Comparison" defaultValue=""><option value="">Choose a finding</option><option value="supports">Supports the team answer</option><option value="conflicts">Conflicts with the team answer</option><option value="inconclusive">Inconclusive</option></select></label>
            <label className="field">Reason for comparison<textarea name="rationale" maxLength={600} required /></label>
          </>}
          {(editing === "schedule" || editing === "followup") && <label className="field">Interview question<textarea required name="question" maxLength={600} /></label>}
          {(editing === "schedule" || editing === "reassign" || editing === "followup") && <>
            <label className="field">Assigned scout<select name="assigneeId" aria-label="Assigned scout" required defaultValue=""><option value="">Choose a scout</option>{data.crew.map(p => <option value={p.id} key={p.id}>{p.name}</option>)}</select></label>
            <label className="field">Meeting time, place or contact method<input name="meetup" maxLength={600} required /></label>
          </>}
          {editing === "report" && <label className="field">Team-reported answer<textarea name="claim" maxLength={600} required /></label>}
          {(editing === "finish" || editing === "unavailable") && <label className="field">{editing === "finish" ? "Outcome or reason for closing" : "Reason and possible next contact"}<textarea name="reason" maxLength={600} required /></label>}
          <button className="secondary-action" type="submit">Sign and save</button>
          <button className="ghost-button" type="button" onClick={() => edit()}>Cancel</button>
        </form>}
      </>}
      <button type="button" className="ghost-button" onClick={() => void update()}>Refresh pit visits</button>
    </fieldset>
  </details>;
}
