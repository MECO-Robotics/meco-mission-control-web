import { useState } from "react";
import { useMachineRecord } from "@/features/workspace/shared/machineTraining/useMachineRecord";

type Decision = "accept" | "rework" | "replace";
type Stage = "decision needed" | "work assigned" | "verification due" | "closed";
interface Target {
  id: string; label: string; context: string; status: Stage; previousId: string | null; ownerId: string | null;
  priorEvidence: { id: string; kind: string; title: string; result: string }[];
}
interface Entry {
  actorName: string; at: string; ownerName: string | null;
  command: { targetId: string; operationId: string; decision?: Decision; rationale?: string; kind: string; evidence?: string; accepted?: boolean };
}
interface Change {
  id: string; partNumber: string; fromRevision: string; toRevision: string; at: string; targets: Target[]; history: Entry[];
}
interface Impact { revision: string; basis: string; targets: Pick<Target, "id" | "label" | "context" | "priorEvidence">[] }
interface Sheet { preview: Impact | null; changes: Change[]; crew: { id: string; name: string }[]; actorId: string | null; canDecide: boolean }
const labels = { accept: "Accept by exception", rework: "Rework", replace: "Replace" };
const stages = { "decision needed": "Decision needed", "work assigned": "Work assigned", "verification due": "Verification due", closed: "Closed" };

export function useRevisionSheet(partId: string | null) {
  return useMachineRecord<Sheet>("/revision-dispositions/" + encodeURIComponent(partId ?? ""));
}

export function RevisionDispositions({sheet}: {sheet: ReturnType<typeof useRevisionSheet>}) {
  const { data, load, busy, message } = sheet;
  const [selection, setSelection] = useState("");
  const [decision, setDecision] = useState<Decision | "">("");
  const [owner, setOwner] = useState("");
  const [note, setNote] = useState("");
  const [mode, setMode] = useState<"decide" | "complete" | "verify" | "">("");
  const [verified, setVerified] = useState("");
  function reset() { setMode(""); setDecision(""); setOwner(""); setNote(""); setVerified(""); }
  const changes = [...(data?.changes ?? [])].reverse();
  const selected = changes.flatMap(change => change.targets.map(target => ({change, target}))).find(({change,target}) => JSON.stringify([change.id,target.id]) === selection);
  const target = selected?.target;
  async function save() {
    if (!selected || !mode || !note.trim()) return;
    const input = mode === "decide" ? {decision, ownerId: decision === "accept" ? null : owner, rationale: note.trim()} :
      mode === "complete" ? {evidence: note.trim()} : {evidence: note.trim(), accepted: verified === "yes"};
    if (await load({kind: mode, changeId: selected.change.id, targetId: selected.target.id, previousId: selected.target.previousId, ...input})) reset();
  }
  return <details className="task-details-section-collapse modal-wide" onToggle={e => {
    if (e.target === e.currentTarget && e.currentTarget.open) { reset(); void load(); }
  }}>
    <summary>Revision change dispositions</summary>
    {busy && <p role="status">Checking affected items…</p>}{message && <p role="alert">{message}</p>}
    {data && <>{!changes.length ? <p>No affected items recorded for a catalog revision change.</p> :
      <label className="field">Affected item<select value={selection} onChange={e => { reset(); setSelection(e.target.value); }}>
        <option value="">Choose a job or physical part</option>
        {changes.map(change => <optgroup key={change.id} label={change.fromRevision + " → " + change.toRevision + " · " + new Date(change.at).toLocaleDateString()}>
          {change.targets.map(t => <option key={t.id} value={JSON.stringify([change.id,t.id])}>{t.label} · {t.context} · {stages[t.status]}</option>)}</optgroup>)}
      </select></label>}
      {selected && target && <section><strong>{selected.change.partNumber} · {selected.change.fromRevision} → {selected.change.toRevision}</strong>
        <p>{target.label} · {target.context} · {stages[target.status]}</p>
        {target.priorEvidence.length > 0 && <details><summary>Evidence from the preceding revision</summary><ul>{target.priorEvidence.map(row =>
          <li key={row.kind + ":" + row.id}>{row.kind} · {row.title} · {row.result}</li>)}</ul></details>}
        {selected.change.history.filter(row => row.command.targetId === target.id).map(row => <p key={row.command.operationId}>
          {row.command.decision ? labels[row.command.decision] : row.command.kind === "complete" ? "Work submitted" : row.command.accepted ? "Verified" : "Returned for further work"}
          {row.ownerName && " · " + row.ownerName} · {row.actorName} · {new Date(row.at).toLocaleString()}<br />{row.command.rationale ?? row.command.evidence}
        </p>)}
        {!mode && <>
          {data.canDecide && (target.status === "decision needed" || target.status === "work assigned") && <button type="button" className="ghost-button" onClick={() => setMode("decide")}>{target.status === "decision needed" ? "Record disposition" : "Revise disposition"}</button>}
          {target.status === "work assigned" && target.ownerId === data.actorId && <button type="button" className="ghost-button" onClick={() => setMode("complete")}>Submit completed work</button>}
          {target.status === "verification due" && data.canDecide && target.ownerId !== data.actorId && <button type="button" className="ghost-button" onClick={() => setMode("verify")}>Verify completed work</button>}
        </>}
        {mode && <fieldset disabled={busy}><legend>{mode === "decide" ? "Disposition" : mode === "complete" ? "Completed work" : "Independent verification"}</legend>
          {mode === "decide" && <><label className="field">Decision<select value={decision} onChange={e => setDecision(e.target.value as Decision)}><option value="">Choose a disposition</option>
            {Object.entries(labels).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            {decision && decision !== "accept" && <label className="field">Work owner<select value={owner} onChange={e => setOwner(e.target.value)}>
              <option value="">Choose a member</option>{data.crew.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>}</>}
          {mode === "verify" && <label className="field">Outcome<select value={verified} onChange={e => setVerified(e.target.value)}><option value="">Choose an outcome</option>
            <option value="yes">Accept the completed work</option><option value="no">Return to the owner</option></select></label>}
          <label className="field">{mode === "decide" ? "Reason and acceptance criteria" : "Work or inspection evidence"}<textarea maxLength={800} value={note} onChange={e => setNote(e.target.value)} /></label>
          <button type="button" className="secondary-action" disabled={!note.trim() || mode === "verify" && !verified || mode === "decide" && (!decision || decision !== "accept" && !owner)} onClick={() => void save()}>Sign entry</button>
          <button type="button" className="ghost-button" onClick={reset}>Cancel</button>
        </fieldset>}
      </section>}</>}
    <button type="button" className="ghost-button" disabled={busy} onClick={() => { reset(); void load(); }}>Refresh dispositions</button>
  </details>;
}
