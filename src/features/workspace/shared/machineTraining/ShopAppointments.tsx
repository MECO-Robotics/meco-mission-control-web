import { useState } from "react";
import { useMachineRecord, type Pairing } from "./useMachineRecord";

type Slot = { id: string; taskId: string; taskTitle: string; operatorName: string; mentorName: string; machineName: string;
  booked: { start: string; end: string }; actorName: string; canWithdraw: boolean; issue: string | null;
  withdrawal: { reason: string; actorName: string; at: string } | null };
type Calendar = { canBook: boolean; issue: string | null; pairing: Pairing | null; slots: Slot[] };
const pathFor = (id: string) => "/tasks/" + encodeURIComponent(id) + "/shop-appointments";
const when = (iso: string) => new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

export function ShopAppointments({ taskId }: { taskId: string }) {
  const { data, busy, message, load } = useMachineRecord<Calendar>(pathFor(taskId));
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [withdraw, setWithdraw] = useState("");
  const [reason, setReason] = useState("");
  const startMs = Date.parse(start), endMs = Date.parse(end);
  const valid = Number.isFinite(startMs) && startMs > Date.now() && endMs > startMs;
  function reset() { setStart(""); setEnd(""); setReason(""); setWithdraw(""); }
  async function refresh() { reset(); await load(); }
  return <details className="task-details-section-collapse modal-wide" onToggle={e => { if (e.target === e.currentTarget && e.currentTarget.open) void refresh(); }}>
    <summary>Machine and mentor appointments</summary>
    {message && <p role="alert">{message}</p>}
    {busy && <p role="status">Checking shop appointments…</p>}
    {data && <>
      {data.issue && <p>{data.issue}</p>}
      {data.canBook && data.pairing && <fieldset disabled={busy} className="task-details-section-grid">
        <legend>{data.pairing.machineName} · {data.pairing.operatorName} with {data.pairing.supervisorName}</legend>
        <label className="field">Start ({Intl.DateTimeFormat().resolvedOptions().timeZone})<input type="datetime-local" value={start} onChange={e => setStart(e.target.value)} /></label>
        <label className="field">End<input type="datetime-local" value={end} onChange={e => setEnd(e.target.value)} /></label>
        <button className="secondary-action" type="button" disabled={!valid} onClick={async () => {
          if (await load({ kind: "book", pairingId: data.pairing!.id, start: new Date(startMs).toISOString(), end: new Date(endMs).toISOString() })) reset();
        }}>Book machine and mentor</button>
      </fieldset>}
      {data.slots.length ? <ul>{[...data.slots].sort((a, b) => a.booked.start.localeCompare(b.booked.start)).map(slot => <li key={slot.id}>
        <strong>{slot.taskTitle}</strong> · {slot.machineName} · {when(slot.booked.start)} – {when(slot.booked.end)}
        <p>{slot.operatorName} with {slot.mentorName} · Booked by {slot.actorName}</p>
        {slot.issue && <p role="alert">{slot.issue}</p>}
        {slot.withdrawal && <p>Withdrawn by {slot.withdrawal.actorName} · {when(slot.withdrawal.at)} · {slot.withdrawal.reason}</p>}
        {slot.canWithdraw && (withdraw === slot.id ? <fieldset disabled={busy}><label className="field">Reason for withdrawal<input maxLength={300} value={reason} onChange={e => setReason(e.target.value)} /></label>
          <button type="button" className="secondary-action" disabled={!reason.trim()} onClick={async () => {
            if (await load({ kind: "withdraw", appointmentId: slot.id, reason: reason.trim() }, pathFor(slot.taskId))) reset();
          }}>Confirm withdrawal</button>
          <button type="button" className="ghost-button" onClick={() => setWithdraw("")}>Cancel</button></fieldset>
          : <button type="button" className="ghost-button" disabled={busy} onClick={() => { setWithdraw(slot.id); setReason(""); }}>Withdraw appointment</button>)}
      </li>)}</ul> : <p>No shop appointments for this task or its paired resources.</p>}
    </>}
    <button type="button" className="ghost-button" disabled={busy} onClick={() => void refresh()}>Refresh appointments</button>
  </details>;
}
