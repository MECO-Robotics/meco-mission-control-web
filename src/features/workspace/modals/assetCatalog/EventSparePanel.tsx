import { wholeUnits } from "@/lib/stockUnits";
import { useCallback, useContext, useEffect, useState } from "react";
import { createClientOperationId } from "@/lib/appUtils/clientOperationId";
import { apiBaseUrl, isApiErrorLike, requestApi } from "@/lib/auth/core/request";
import { WorkspaceSessionExpiry } from "@/features/workspace/shared/WorkspaceSessionExpiry";
import type { MilestoneRecord } from "@/types/recordsExecution";

type Entry = { actorName: string; recordedAt: string; command: { kind: "reserve" | "release" | "consume"; quantity: number; operationId: string } };
type Reservation = { id: string; unit: string; eventTitle: string; expiresOn: string; history: Entry[] };
type Pending = { operationId: string; kind: Entry["command"]["kind"]; quantity: number; eventId?: string; expiresOn?: string; reservationId?: string; previousId?: string };
type Sheet = { records: Reservation[]; canWrite: boolean; onHand: number | null; available: number | null; held: number; today: string };

export function EventSparePanel({ materialId, unit, events, refreshStock, accountId }: { accountId: string | null; refreshStock: () => Promise<boolean>; materialId: string; unit: string; events: MilestoneRecord[] }) {
  const path = "/materials/" + encodeURIComponent(materialId) + "/event-spares";
  const expire = useContext(WorkspaceSessionExpiry);
  const [sheet, setSheet] = useState<Sheet>();
  const [open, setOpen] = useState(false);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [eventId, setEventId] = useState("");
  const [expiresOn, setExpiresOn] = useState("");
  const [quantity, setQuantity] = useState("");
  const whole = wholeUnits(unit);
  const validQuantity = Number(quantity) > 0 && Number(quantity) <= 1_000_000 && (!whole || Number.isInteger(Number(quantity)));
  const [target, setTarget] = useState("");
  const prefix = "meco.event-spares.pending." + JSON.stringify([apiBaseUrl, accountId, materialId]) + ".";
  const [pending, setPending] = useState<Pending | null>(null);
  const readPending = useCallback(() => {
    const key = Object.keys(localStorage).find(key => key.startsWith(prefix));
    return key ? JSON.parse(localStorage.getItem(key)!) as Pending : null;
  }, [prefix]);

  function reset() { setQuantity(""); setTarget(""); setEventId(""); setExpiresOn(""); }
  useEffect(() => {
    if (!open) return;
    let live = true;
    try {
      setPending(readPending());
    } catch { setError("Could not read the saved reservation command."); return; }
    setBusy(true); setSheet(undefined); setError("");
    requestApi<Sheet>(path, {}, expire).then(data => { if (live) setSheet(data); })
      .catch((e: Error) => { if (live) setError(e.message); }).finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  }, [path, open, reload, expire, readPending]);

  async function save(kind: Entry["command"]["kind"]) {
    if (busy || !sheet?.canWrite || !validQuantity) return;
    const row = sheet.records.find(record => record.id === target);
    const payload = kind === "reserve" ? { kind, quantity: Number(quantity), eventId, expiresOn } :
      { kind, quantity: Number(quantity), reservationId: target, previousId: row?.history.at(-1)?.command.operationId };
    await submit({ ...payload, operationId: createClientOperationId() });
  }
  async function submit(operation: Pending) {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const prior = readPending();
      if (prior && prior.operationId !== operation.operationId) {
        setPending(prior);
        throw new Error("Confirm the earlier reservation change first.");
      }
      localStorage.setItem(prefix + operation.operationId, JSON.stringify(operation));
      setPending(operation);
      const data = await requestApi<Sheet>(path, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(operation) }, expire);
      setSheet(data); reset();
      localStorage.removeItem(prefix + operation.operationId); setPending(readPending());
      if (operation.kind === "consume" && !await refreshStock()) setError("Event use was recorded. Refresh the workspace to see the updated shelf balance.");
    } catch (e) {
      if (isApiErrorLike(e) && [400, 404, 409].includes(e.statusCode)) {
        localStorage.removeItem(prefix + operation.operationId); setPending(readPending());
      }
      setError(e instanceof Error ? e.message : "Could not update reservation.");
    }
    finally { setBusy(false); }
  }
  return <details className="field modal-wide" onToggle={e => { if (e.target === e.currentTarget) { setOpen(e.currentTarget.open); reset(); } }}>
    <summary>Event spare reservations</summary>
    {open && <>
      <button type="button" disabled={busy} onClick={() => { reset(); setReload(n => n + 1); }}>Refresh reservations</button>
      {busy && <p role="status">Updating reservations…</p>}
      {error && <p role="alert">{error}</p>}
      {sheet && <>
        <p>Physical stock {sheet.onHand ?? "unknown"} · Reserved {sheet.held} · Available {sheet.available ?? "unknown"} {unit}</p>
        {sheet.onHand !== null && sheet.held > sheet.onHand && <p role="alert">Reservations exceed physical stock by {Number((sheet.held - sheet.onHand).toFixed(12))} {unit}. Coordinate releases with the event leads below.</p>}
        {sheet.records.map(row => {
          const balance = Number(row.history.reduce((sum, entry) => sum + (entry.command.kind === "reserve" ? 1 : -1) * entry.command.quantity, 0).toFixed(12));
          const expired = row.expiresOn < sheet.today;
          return <div key={row.id}><strong>{row.eventTitle}</strong> · {expired ? "Expired" : balance + " reserved"} · Through {row.expiresOn} UTC · {row.history[0].actorName}
            {sheet.canWrite && !expired && balance > 0 && <button disabled={busy} type="button" onClick={() => { reset(); setTarget(row.id); }}>Use or release {row.eventTitle} spares</button>}
            <details><summary>Reservation history</summary><ul>{row.history.map(entry => <li key={entry.command.operationId}>{entry.command.kind} {entry.command.quantity} {row.unit} · {entry.actorName} · {new Date(entry.recordedAt).toLocaleString()}</li>)}</ul></details>
          </div>;
        })}
        {pending && <p role="status">Confirm the previous {pending.kind} of {pending.quantity} {unit} before starting another change. <button type="button" disabled={busy || !sheet.canWrite} onClick={() => void submit(pending)}>Confirm previous change</button></p>}
        {sheet.canWrite && !pending && <fieldset disabled={busy} className="modal-form">
          {target ? <p>{sheet.records.find(row => row.id === target)?.eventTitle}</p> : <>
            <label className="field">Event<select value={eventId} onChange={e => setEventId(e.target.value)}><option value="">Choose an event</option>{events.filter(event => ["competition", "practice", "demo"].includes(event.type) && event.status !== "complete").map(event => <option key={event.id} value={event.id}>{event.title}</option>)}</select></label>
            <label className="field">Reserve through (UTC)<input type="date" value={expiresOn} min={sheet.today} onChange={e => setExpiresOn(e.target.value)} /></label>
          </>}
          <label className="field">Quantity ({unit})<input type="number" min={whole ? 1 : 0} step={whole ? 1 : "any"} max={1000000} value={quantity} onChange={e => setQuantity(e.target.value)} /></label>
          {whole && quantity && !Number.isInteger(Number(quantity)) && <span role="alert">Enter a whole number of stock units.</span>}
          {target ? <div className="modal-actions"><button type="button" disabled={!validQuantity} onClick={() => void save("consume")}>Record use</button><button type="button" disabled={!validQuantity} onClick={() => void save("release")}>Release unused</button><button type="button" onClick={reset}>Cancel</button></div> :
            <button type="button" disabled={!eventId || !expiresOn || !validQuantity} onClick={() => void save("reserve")}>Reserve for event</button>}
        </fieldset>}
      </>}
    </>}
  </details>;
}
