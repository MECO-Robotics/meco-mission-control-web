import {formatReadings,type Measure,type Reading} from "./scoutingMeasures";
import { useRef, useState } from "react";
import { createClientOperationId } from "@/lib/appUtils/clientOperationId";
import { requestApi } from "@/lib/auth/core/request";

type Finding = { videoUrl: string; seconds: number; status: string; cycles: number | null; note: string; metrics?: Record<string,number> };
type Entry = { command: { kind: "assign" | "review" | "accept"; operationId: string; note?: string; assigneeId?: string; finding?: Finding };
  sourceIds: string[]; actorName: string; assignedName?: string; at: string };
type Group = { id: string; match: string; team: number; sourceDigest: string; changed: boolean; disagreement: boolean; measures:Measure[];
  sources: { id: string; scoutName: string; status: string; cycles: number | null; note: string; measures:Reading[] }[]; history: Entry[] };
type Register = { groups: Group[]; actor: { id: string } | null; canManage: boolean; crew: { id: string; name: string }[] };

function status(group: Group) {
  if (group.changed) return "New evidence";
  switch (group.history.at(-1)?.command.kind) {
    case "accept": return "Accepted";
    case "review": return "Awaiting decision";
    case "assign": return "Assigned";
    default: return group.disagreement ? "Conflicting reports" : "Unreviewed";
  }
}
const summary = (outcome: string, count: number | null) => outcome + (count === null ? "" : " · " + count + " cycles");

export function ObservationReview({ path, onUnauthorized, onChange }: { path: string; onUnauthorized: () => void; onChange: () => void }) {
  const [register, setRegister] = useState<Register>();
  const [groupId, setGroupId] = useState("");
  const [all, setAll] = useState(false);
  const [mode, setMode] = useState<Entry["command"]["kind"]>();
  const [assignee, setAssignee] = useState("");
  const [note, setNote] = useState("");
  const [video, setVideo] = useState("");
  const [seconds, setSeconds] = useState("");
  const [outcome, setOutcome] = useState("observed");
  const [values,setValues]=useState<Record<string,string>>({});
  const [cycles, setCycles] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const retry = useRef({ signature: "", id: "" });
  const lock = useRef(false);
  const eligible = register?.groups.filter(group => all || group.changed || (status(group) !== "Accepted" && (group.disagreement || group.history.length > 0 || group.sources.some(row => row.status === "missed")))) ?? [];
  const group = eligible.find(row => row.id === groupId);
  const last = group?.history.at(-1)?.command;
  function edit(next?: typeof mode) { setMode(next); setAssignee(""); setNote(""); setVideo(""); setSeconds(""); setOutcome("observed"); setCycles(""); setValues({}); }
  async function update(save = false) {
    if (lock.current || (save && (!mode || !group))) return;
    lock.current = true; setBusy(true); setError("");
    try {
      let options: RequestInit = {};
      if (save && group && mode) {
        const details = mode === "review" ? { finding: { videoUrl: video.trim(), seconds: Number(seconds), status: outcome, cycles: outcome === "observed" && cycles ? Number(cycles) : null, ...(outcome==="observed" && Object.values(values).some(v=>v!=="") ? {metrics:Object.fromEntries(Object.entries(values).filter(([,v])=>v!=="").map(([id,v])=>[id,Number(v)]))} : {}), note: note.trim() } }
          : mode === "assign" ? { assigneeId: assignee, note: note.trim() } : { note: note.trim() };
        const body = { kind: mode, groupId: group.id, sourceDigest: group.sourceDigest, previousId: last?.operationId ?? null, ...details };
        const signature = JSON.stringify(body);
        if (retry.current.signature !== signature) retry.current = { signature, id: createClientOperationId() };
        options = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, operationId: retry.current.id }) };
      } else { edit(); setRegister(undefined); }
      setRegister(await requestApi<Register>(path + "/reviews", options, onUnauthorized));
      edit(); retry.current = { signature: "", id: "" };
      if (save) onChange();
      if (mode === "accept" && save) setAll(true);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load or save the review."); }
    finally { lock.current = false; setBusy(false); }
  }
  return <details onToggle={event => { if (event.target === event.currentTarget && event.currentTarget.open) void update(); }}>
    <summary>Review match observations</summary>
    {error && <p role="alert">{error}</p>}{busy && <p role="status">Updating review…</p>}
    <fieldset disabled={busy}>
      <label><input type="checkbox" checked={all} onChange={event => { setAll(event.target.checked); setGroupId(""); edit(); }} /> Show all observed teams</label>
      {register && <label className="field">Match and team<select aria-label="Match and team" value={group?.id ?? ""} onChange={event => { setGroupId(event.target.value); edit(); }}>
        <option value="">{eligible.length ? "Select observations" : "No observations in this queue"}</option>
        {eligible.map(row => <option key={row.id} value={row.id}>{row.match} · Team {row.team} · {status(row)}</option>)}
      </select></label>}
      {group && <>
        <ul>{group.sources.map(row => <li key={row.id}>{row.scoutName} · {summary(row.status, row.cycles)}{formatReadings(row.measures)}{row.note && " · " + row.note}{group.changed && !group.history.at(-1)?.sourceIds.includes(row.id) && " · New since last review"}</li>)}</ul>
        <ol>{group.history.map(entry => <li key={entry.command.operationId}>
          {entry.command.kind === "assign" ? "Assigned to " + entry.assignedName : entry.command.kind === "accept" ? "Accepted finding" : "Video finding"} · {entry.actorName} · {new Date(entry.at).toLocaleString()}
          <details><summary>Original reports ({entry.sourceIds.length})</summary><ul>{group.sources.filter(source => entry.sourceIds.includes(source.id)).map(source =>
            <li key={source.id}>{source.scoutName} · {summary(source.status, source.cycles)}{formatReadings(source.measures)}{source.note && " · " + source.note}</li>)}</ul></details>
          {entry.command.note && " · " + entry.command.note}
          {entry.command.finding && <p>{summary(entry.command.finding.status, entry.command.finding.cycles)}{formatReadings(group.measures.flatMap(m=>entry.command.finding?.metrics?.[m.id]===undefined?[]:[{...m,value:entry.command.finding.metrics[m.id]}]))} · {entry.command.finding.note} · <a href={entry.command.finding.videoUrl} target="_blank" rel="noreferrer">Video</a> at {entry.command.finding.seconds}s</p>}
        </li>)}</ol>
        {group.changed && <p>New observations arrived after the previous review action.</p>}
        {!mode && <div className="form-actions">
          {register?.canManage && <button type="button" className="secondary-action" onClick={() => edit("assign")}>{last ? "Assign another review" : "Assign video review"}</button>}
          {last?.kind === "assign" && !group.changed && register?.actor?.id === last.assigneeId && <button type="button" className="secondary-action" onClick={() => edit("review")}>Record video finding</button>}
          {register?.canManage && last?.kind === "review" && !group.changed && <button type="button" className="secondary-action" onClick={() => edit("accept")}>Accept finding</button>}
        </div>}
        {mode && <form onSubmit={event => { event.preventDefault(); void update(true); }}>
          {mode === "assign" && <label className="field">Assigned reviewer<select required aria-label="Assigned reviewer" value={assignee} onChange={event => setAssignee(event.target.value)}>
            <option value="">Select a scout</option>{register?.crew.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>}
          {mode === "review" && <>
            <label className="field">Video link<input required type="url" maxLength={2048} value={video} onChange={event => setVideo(event.target.value)} /></label>
            <label className="field">Time in video (seconds)<input required type="number" min="0" max="86400" value={seconds} onChange={event => setSeconds(event.target.value)} /></label>
            <label className="field">Video observation<select aria-label="Video observation" value={outcome} onChange={event => { setOutcome(event.target.value); setCycles(""); }}>
              <option value="observed">Observed</option><option value="missed">Could not observe</option><option value="no-show">Team did not appear</option></select></label>
            {outcome==="observed" && group.measures.map(m=><label className="field" key={m.id}>{m.label} ({m.unit}, optional)<small>{m.definition}</small><input aria-label={m.label+" ("+m.unit+")"} type="number" min={m.kind==="count"?0:-1e9} max={1e9} step={m.kind==="count"?"1":"any"} value={values[m.id]??""} onChange={e=>setValues(current=>({...current,[m.id]:e.target.value}))}/></label>)}
            {outcome === "observed" && <label className="field">Completed cycles (optional)<input type="number" min="0" max="999" value={cycles} onChange={event => setCycles(event.target.value)} /></label>}
          </>}
          <label className="field">{mode === "assign" ? "Question to resolve" : mode === "review" ? "Video evidence" : "Decision rationale"}<textarea required maxLength={600} value={note} onChange={event => setNote(event.target.value)} /></label>
          <button type="submit" className="secondary-action" disabled={!note.trim()}>Sign review entry</button>
          <button type="button" className="ghost-button" onClick={() => edit()}>Cancel</button>
        </form>}
      </>}
      <button type="button" className="ghost-button" onClick={() => void update()}>Refresh review queue</button>
    </fieldset>
  </details>;
}
