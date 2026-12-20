import { useState, useRef } from "react";
import { requestApi } from "@/lib/auth/core/request";
import { createClientOperationId } from "@/lib/appUtils/clientOperationId";

import { stations } from "./qualifications";
interface Shift {
  previousId: string | null; canManage: boolean; crew: { id: string; name: string }[];
  slots: { expectedTeam: number | null; complete: boolean; match: number; station: string; scoutId: string | null; scoutName: string | null;
    reports: { scoutId: string; scoutName: string; team: number; status: string }[] }[];
  changes: { id: string; actorName: string; toName: string | null; recordedAt: string; matches: number[];
    command: { station: string; fromScout: string | null } }[];
}

export function ScoutCoverage({ path, onUnauthorized }: { path: string; onUnauthorized: () => void }) {
  const [shift, setShift] = useState<Shift>();
  const [first, setFirst] = useState("1");
  const [last, setLast] = useState("1");
  const [station, setStation] = useState(stations[0]);
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const retry = useRef({ signature: "", id: "" });
  const lock = useRef(false);
  const start = Number(first), end = Number(last);
  const valid = Number.isInteger(start) && Number.isInteger(end) && start >= 1 && end <= 250 && end >= start;
  const owners = new Set<string | null>();
  if (shift && valid) {
    const indexed = new Map(shift.slots.filter(slot => slot.station === station).map(slot => [slot.match, slot]));
    for (let match = start; match <= end; match++) {
      const slot = indexed.get(match);
      if (!slot?.complete) owners.add(slot?.scoutId ?? null);
    }
  }
  const source = owners.values().next().value ?? null;
  async function refresh(change = false) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try {
      let options: RequestInit = {};
      if (change) {
        const command = { previousId: shift?.previousId ?? null, first: start, last: end, station, fromScout: source, toScout: to || null };
        const signature = JSON.stringify(command);
        if (retry.current.signature !== signature) retry.current = { signature, id: createClientOperationId() };
        options = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...command, operationId: retry.current.id }) };
      } else setShift(undefined);
      const result = await requestApi<Shift>(path + "/coverage", options, onUnauthorized);
      setShift(result); setTo(""); retry.current = { signature: "", id: "" };
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load or update coverage."); }
    finally { lock.current = false; setBusy(false); }
  }
  return <details onToggle={event => { if (event.target === event.currentTarget && event.currentTarget.open) void refresh(); }}>
    <summary>Scout coverage and breaks</summary>
    {busy && <p role="status">Updating coverage…</p>}{error && <p role="alert">{error}</p>}
    <fieldset disabled={busy}><legend>Qualification stations</legend>
      <label className="field">Qualification match<input type="number" min="1" max="250" value={first} onChange={event => {
        const value = event.target.value; setFirst(value); if (Number(value) > Number(last)) setLast(value); setTo("");
      }} /></label>
      {shift && <ul>{stations.map(name => {
        const slot = shift.slots.find(row => row.match === start && row.station === name);
        return <li key={name}><strong>{name}</strong> · {slot?.scoutName ?? "Uncovered"}
          {slot && !slot.complete && slot.reports.length > 0 && <span> · Observation still needed</span>}
          {slot?.reports.map(report => <span key={JSON.stringify([report.scoutId, report.team])}> · {report.scoutName} reported team {report.team} ({report.status})
            {slot.expectedTeam && report.team !== slot.expectedTeam && <strong> · Check assignment, scheduled team {slot.expectedTeam}</strong>}</span>)}</li>;
      })}</ul>}
      {shift?.canManage && <>
        <label className="field">Driver station<select aria-label="Driver station" value={station} onChange={event => { setStation(event.target.value); setTo(""); }}>{stations.map(name => <option key={name}>{name}</option>)}</select></label>
        <label className="field">Through qualification match<input type="number" min={start || 1} max="250" value={last} onChange={event => setLast(event.target.value)} /></label>
        <label className="field">Assign remaining matches to<select aria-label="Assign remaining matches to" value={to} onChange={event => setTo(event.target.value)}>
          <option value="">Leave uncovered</option>{shift.crew.filter(person => person.id !== source).map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
        {owners.size > 1 && <p>Split this range where scout coverage changes, including uncovered matches.</p>}
        {valid && owners.size === 0 && <p>All matches in this range already have reports.</p>}
        <button type="button" className="secondary-action" disabled={!valid || owners.size !== 1 || (to || null) === source} onClick={() => void refresh(true)}>Save coverage</button>
      </>}
      {shift && <details><summary>Shift history ({shift.changes.length})</summary><ol>{shift.changes.slice().reverse().map(change => <li key={change.id}>
        {change.command.station} · Q{change.matches.join(", Q")} · {change.toName ?? "Uncovered"} · {change.actorName} · {new Date(change.recordedAt).toLocaleString()}
      </li>)}</ol></details>}
      <button type="button" className="ghost-button" onClick={() => void refresh()}>Refresh coverage</button>
    </fieldset>
  </details>;
}
