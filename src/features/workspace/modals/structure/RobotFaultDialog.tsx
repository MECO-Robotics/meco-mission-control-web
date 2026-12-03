import { useContext, useEffect, useState } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { WorkspaceSessionExpiry } from "@/features/workspace/shared/WorkspaceSessionExpiry";
import { createClientOperationId } from "@/lib/appUtils/clientOperationId";
import { requestApi } from "@/lib/auth/core/request";
import { requestItem } from "@/lib/auth/records/common";
import { getLocalWorkspaceMode } from "@/lib/localWorkspace/session";

interface Evidence { session: string; reference: string; timeReference: string }
type Outcome = "symptom-returned" | "not-reproduced" | "inconclusive";
type EntryData = { kind: "observe"; symptom: string; componentId: string | null; evidence: Evidence }
  | { kind: "intervene"; work: string; changedComponent: string }
  | { kind: "check"; observation: string; outcome: Outcome; evidence: Evidence }
  | { kind: "close"; decision: string };
interface Entry { actorName: string; at: string; componentLabel: string | null; command: EntryData & { operationId: string } }
interface Case { id: string; state: string; entries: Entry[] }
interface Sheet { canWrite: boolean; cases: Case[]; components: { id: string; label: string }[] }

const outcomes: Record<Outcome, string> = { "symptom-returned": "Symptom returned", "not-reproduced": "Not reproduced", inconclusive: "Inconclusive" };
function entryText(entry: EntryData) {
  switch (entry.kind) {
    case "observe": return entry.symptom;
    case "intervene": return "Intervention · " + entry.work + (entry.changedComponent ? " · " + entry.changedComponent : "");
    case "check": return outcomes[entry.outcome] + " · " + entry.observation;
    case "close": return "Closed · " + entry.decision;
  }
}

export function RobotFaultDialog({ subsystemId, name, onClose }: { subsystemId: string; name: string; onClose: () => void }) {
  const path = "/robot-faults/" + encodeURIComponent(subsystemId);
  const unauthorized = useContext(WorkspaceSessionExpiry);
  const [initialLoading, setInitialLoading] = useState(true);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [selected, setSelected] = useState("");
  const [kind, setKind] = useState<EntryData["kind"] | null>(null);
  const [detail, setDetail] = useState("");
  const [component, setComponent] = useState("");
  const [session, setSession] = useState("");
  const [reference, setReference] = useState("");
  const [timeReference, setTime] = useState("");
  const [outcome, setOutcome] = useState<Outcome>("inconclusive");
  const [operationId, setOperationId] = useState(createClientOperationId);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const local = Boolean(getLocalWorkspaceMode());
  const record = sheet?.cases.find(row => row.id === selected);
  useEffect(() => {
    if (local) return;
    let current = true;
    setInitialLoading(true);
    requestApi<Sheet>(path, {}, unauthorized).then(data => { if (current) setSheet(data); })
      .catch((cause: Error) => { if (current) setError(cause.message); })
      .finally(() => { if (current) setInitialLoading(false); });
    return () => { current = false; };
  }, [path, unauthorized, local]);
  function start(action: typeof kind) {
    setKind(action); setDetail(""); setComponent(""); setSession(""); setReference(""); setTime(""); setError("");
    setOutcome(record?.state === "closed" ? "symptom-returned" : "inconclusive"); setOperationId(createClientOperationId());
  }
  async function refresh() {
    setBusy(true);
    try { setSheet(await requestApi<Sheet>(path, {}, unauthorized)); start(null); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load investigations."); }
    finally { setBusy(false); }
  }
  async function save() {
    if (!kind || !sheet || busy) return;
    const evidence = { session: session.trim(), reference: reference.trim(), timeReference: timeReference.trim() };
    let data: EntryData;
    switch (kind) {
      case "observe": data = { kind, symptom: detail.trim(), evidence, componentId: component || null }; break;
      case "intervene": data = { kind, work: detail.trim(), changedComponent: component.trim() }; break;
      case "check": data = { kind, observation: detail.trim(), outcome, evidence }; break;
      case "close": data = { kind, decision: detail.trim() }; break;
    }
    const body = { ...data, operationId, ...(kind !== "observe" && record ? { caseId: record.id, previousEntryId: record.entries.at(-1)?.command.operationId } : {}) };
    setBusy(true); setError("");
    try {
      const saved = await requestItem<Case, typeof body>(path, "POST", body, unauthorized);
      setSheet(current => current && { ...current, cases: current.cases.some(row => row.id === saved.id)
        ? current.cases.map(row => row.id === saved.id ? saved : row) : [...current.cases, saved] });
      setSelected(saved.id); start(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save the investigation entry."); }
    finally { setBusy(false); }
  }
  return <ModalDialog label="Fault investigations" onClose={() => { if (!busy) onClose(); }}><section className="modal-card modal-panel-surface">
    <header className="panel-header compact-header"><div><h2>Fault investigations</h2><p>{name}</p></div>
      <button type="button" className="ghost-button" disabled={busy} onClick={onClose}>Close</button></header>
    {error && <p role="alert">{error}</p>}
    {local ? <p>Sign in to share robot fault evidence with the pit crew.</p> : <>
      <button type="button" disabled={busy || initialLoading} onClick={() => void refresh()}>Refresh investigations</button>
      {sheet && <>
        <label className="field">Investigation<select disabled={busy} value={selected} onChange={e => { setSelected(e.target.value); start(null); }}>
          <option value="">Select investigation</option>
          {sheet.cases.map(row => <option key={row.id} value={row.id}>{entryText(row.entries[0].command)} · {row.state}</option>)}
        </select></label>
        {sheet.canWrite && <button type="button" disabled={busy} onClick={() => { setSelected(""); start("observe"); }}>Record fault observation</button>}
        {record && <><ul>{record.entries.map(entry => <li key={entry.command.operationId}>
          <strong>{entryText(entry.command)}</strong>{entry.componentLabel && " · " + entry.componentLabel}
          {"evidence" in entry.command && <p>{entry.command.evidence.session} · {entry.command.evidence.reference} @ {entry.command.evidence.timeReference}</p>}
          <p>{entry.actorName} · {new Date(entry.at).toLocaleString()}</p>
        </li>)}</ul>
          {sheet.canWrite && !kind && <>
            {record.state !== "closed" && <button type="button" onClick={() => start("intervene")}>Record intervention</button>}
            <button type="button" onClick={() => start("check")}>{record.state === "closed" ? "Record recurrence" : "Record follow-up check"}</button>
            {record.state === "monitoring" && <button type="button" onClick={() => start("close")}>Close investigation</button>}
          </>}
        </>}
        {kind && <form className="modal-form" onSubmit={e => { e.preventDefault(); void save(); }}><fieldset disabled={busy}>
          {kind === "check" && <label className="field">Check outcome<select value={outcome} onChange={e => setOutcome(e.target.value as Outcome)} disabled={record?.state === "closed"}>
            {Object.entries(outcomes).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label>}
          <label className="field">{kind === "observe" ? "Observed symptom" : kind === "intervene" ? "Work performed" : kind === "close" ? "Closure decision" : "Follow-up observation"}
            <textarea maxLength={700} required value={detail} onChange={e => setDetail(e.target.value)} /></label>
          {kind === "observe" && sheet.components.length > 0 && <label className="field">Suspected component<select value={component} onChange={e => setComponent(e.target.value)}>
            <option value="">Unidentified</option>{sheet.components.map(part => <option key={part.id} value={part.id}>{part.label}</option>)}</select></label>}
          {kind === "intervene" && <label className="field">Changed hardware or serial (optional)<input maxLength={180} value={component} onChange={e => setComponent(e.target.value)} /></label>}
          {(kind === "observe" || kind === "check") && <>
            <label className="field">Match or test session<input required maxLength={100} value={session} onChange={e => setSession(e.target.value)} /></label>
            <label className="field">Evidence reference<input required maxLength={250} placeholder="Driver Station log, video or pit notes" value={reference} onChange={e => setReference(e.target.value)} /></label>
            <label className="field">Time or offset in source<input required maxLength={80} placeholder="00:47.5" value={timeReference} onChange={e => setTime(e.target.value)} /></label>
          </>}
          <button type="submit">Sign entry</button><button type="button" onClick={() => start(null)}>Cancel entry</button>
        </fieldset></form>}
      </>}
    </>}
  </section></ModalDialog>;
}
