import { useState } from "react";
import { levelLabels, useMachineRecord, type Level, type Qualification, type MachinesProps } from "./useMachineRecord";

export function MachineQualifications({ memberId, machines }: MachinesProps & { memberId: string }) {
  const { data, message, busy, load } = useMachineRecord<{ items: Qualification[]; canSign: boolean }>("/members/" + encodeURIComponent(memberId) + "/machine-qualifications");
  const [machine, setMachine] = useState("");
  const [level, setLevel] = useState<Level>("exposure");
  const [evidence, setEvidence] = useState("");
  const previous = data?.items.filter(row => row.machineId === machine).at(-1);
  return <details className="task-details-section-collapse modal-wide" onToggle={event => { if (event.target === event.currentTarget && event.currentTarget.open) { setEvidence(""); setLevel("exposure"); void load(); } }}>
    <summary>Machine qualifications</summary>
    {busy && <p role="status">Checking current records…</p>}
    {message && <p role="alert">{message}</p>}
    {data && <>
      {data.items.length ? <ol>{data.items.slice().reverse().map(row => <li key={row.id}>
        {row.machineName} · {levelLabels[row.level]} · {row.evidence} · {row.actorName} · {new Date(row.recordedAt).toLocaleString()}
      </li>)}</ol> : <p>No machine demonstrations recorded.</p>}
      {data.canSign && <fieldset disabled={busy} className="task-details-section-grid">
        <label className="field">Machine<select value={machine} onChange={event => { setMachine(event.target.value); setEvidence(""); setLevel("exposure"); }}>
          <option value="">Select a tool record</option>
          {machines.map(item => <option key={item.id} value={item.id}>{item.name}{item.location && " · " + item.location}</option>)}
        </select></label>
        {previous && <p>Current qualification: {levelLabels[previous.level]}</p>}
        <label className="field">Qualification<select value={level} onChange={event => setLevel(event.target.value as Level)}>
          {Object.entries(levelLabels).filter(([value]) => value !== "revoked" || previous && previous.level !== "revoked").map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label className="field">{level === "revoked" ? "Reason for revocation" : "Observed demonstration"}<textarea maxLength={600} value={evidence} onChange={event => setEvidence(event.target.value)} /></label>
        <button type="button" className="secondary-action" disabled={!machine || !evidence.trim()} onClick={async () => {
          if (await load({ machineId: machine, previousId: previous?.id ?? null, level, evidence: evidence.trim() })) setEvidence("");
        }}>{level === "revoked" ? "Sign revocation" : "Sign demonstration"}</button>
      </fieldset>}
    </>}
    <button className="ghost-button" type="button" disabled={busy} onClick={() => { setEvidence(""); setLevel("exposure"); void load(); }}>Refresh qualifications</button>
  </details>;
}
