import { datePortion, timePortion } from "../timeline/timelineDateUtils";
import { Fragment, useEffect, useRef, useState } from "react";
import { useMachineRecord, type Pairing } from "./useMachineRecord";

type Slot = { machineId: string; operatorId: string; mentorId: string; id: string; taskId: string; taskTitle: string; operatorName: string; mentorName: string; machineName: string;
  booked: { start: string; end: string }; actorName: string; canWithdraw: boolean; issue: string | null;
  withdrawal: { reason: string; actorName: string; at: string } | null };
type Calendar = { canBook: boolean; issue: string | null; pairing: Pairing | null; slots: Slot[] };
const pathFor = (id: string) => "/tasks/" + encodeURIComponent(id) + "/shop-appointments";
const when = (iso: string) => new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

function findOpening(calendar: Calendar, start: number, end: number, minutes: number) {
  const pair = calendar.pairing;
  if (!pair || !Number.isSafeInteger(minutes) || minutes < 1 || !(end > start)) return null;
  const participants = [pair.operatorId, pair.supervisorId];
  const occupied = calendar.slots.filter(slot => !slot.withdrawal &&
    (slot.machineId === pair.machineId || participants.includes(slot.operatorId) || participants.includes(slot.mentorId)))
    .sort((a, b) => Date.parse(a.booked.start) - Date.parse(b.booked.start));
  let cursor = start;
  const duration = minutes * 60000;
  const conflicts: Slot[] = [];
  for (const slot of occupied) {
    if (Date.parse(slot.booked.start) >= Math.min(end, cursor + duration)) break;
    if (Date.parse(slot.booked.end) <= cursor) continue;
    conflicts.push(slot);
    cursor = Math.ceil(Date.parse(slot.booked.end) / 60000) * 60000;
  }
  return { conflicts, fits: cursor + duration <= end, start: cursor, end: cursor + duration };
}

function localMinute(time: number) {
  const iso = new Date(time).toISOString();
  return datePortion(iso) + "T" + timePortion(iso);
}

export function ShopAppointments({ taskId, taskHref, pairingRevision }: { pairingRevision: number; taskId: string; taskHref: (id: string) => string | null }) {
  function taskTitle(slot: Slot) {
    const href = slot.taskId !== taskId && taskHref(slot.taskId);
    return href ? <a href={href} target="_blank" rel="noopener noreferrer" title="Open task in a new tab">{slot.taskTitle}</a> : slot.taskTitle;
  }
  const { data, busy, message, load } = useMachineRecord<Calendar>(pathFor(taskId));
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [duration, setDuration] = useState("");
  const [withdraw, setWithdraw] = useState("");
  const [reason, setReason] = useState("");
  const startMs = Date.parse(start), endMs = Date.parse(end);
  const valid = startMs > now && endMs > startMs;
  const opening = valid && data && findOpening(data, startMs, endMs, Number(duration));
  function reset() { setNow(Date.now()); setDuration(""); setStart(""); setEnd(""); setReason(""); setWithdraw(""); }
  const panel = useRef<HTMLDetailsElement>(null);
  const lastRevision = useRef(pairingRevision);
  useEffect(() => {
    if (busy || lastRevision.current === pairingRevision) return;
    lastRevision.current = pairingRevision;
    if (panel.current?.open) void load();
  }, [busy, load, pairingRevision]);
  async function refresh() { setNow(Date.now()); await load(); }
  return <details ref={panel} className="task-details-section-collapse modal-wide" onToggle={e => { if (e.target === e.currentTarget && e.currentTarget.open) void refresh(); }}>
    <summary>Machine and mentor appointments</summary>
    {message && <p role="alert">{message}</p>}
    {busy && <p role="status">Checking shop appointments…</p>}
    {data && <>
      {data.issue && <p>{data.issue}</p>}
      {data.canBook && data.pairing && <fieldset disabled={busy} className="task-details-section-grid">
        <legend>{data.pairing.machineName} · {data.pairing.operatorName} with {data.pairing.supervisorName}</legend>
        <label className="field">Start ({Intl.DateTimeFormat().resolvedOptions().timeZone})<input type="datetime-local" value={start} onChange={e => setStart(e.target.value)} /></label>
        <label className="field">End<input type="datetime-local" value={end} onChange={e => setEnd(e.target.value)} /></label>
        <label className="field">Find uninterrupted time within this window (minutes including setup)
          <input type="number" min="1" step="1" value={duration} onChange={e => { setNow(Date.now()); setDuration(e.target.value); }} />
        </label>
        {duration && <div className="modal-wide" role="status">
          {!opening ? "Enter a future time window and whole minutes." : <>
            {opening.conflicts.length > 0 && <p>Conflicting bookings · {opening.conflicts.map((slot, index) => (
              <Fragment key={slot.id}>{index > 0 && ", "}{taskTitle(slot)}</Fragment>
            ))}</p>}
            {opening.fits ? <button type="button" className="secondary-action" onClick={() => {
              setStart(localMinute(opening.start)); setEnd(localMinute(opening.end)); setDuration("");
            }}>Use {when(new Date(opening.start).toISOString())} – {when(new Date(opening.end).toISOString())}</button>
              : "No continuous opening fits. Try another window."}
          </>}
          <p>Checks booked time only. Confirm attendance, stock and prerequisites before booking.</p>
        </div>}
        <button className="secondary-action" type="button" disabled={!valid || Boolean(duration)} onClick={async () => {
          if (await load({ kind: "book", pairingId: data.pairing!.id, start: new Date(startMs).toISOString(), end: new Date(endMs).toISOString() })) reset();
        }}>Book machine and mentor</button>
      </fieldset>}
      {data.slots.length ? <ul>{[...data.slots].sort((a, b) => a.booked.start.localeCompare(b.booked.start)).map(slot => <li key={slot.id}>
        <strong>{taskTitle(slot)}</strong> · {slot.machineName} · {when(slot.booked.start)} – {when(slot.booked.end)}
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
