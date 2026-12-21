import { WorkspaceSessionExpiry } from "@/features/workspace/shared/WorkspaceSessionExpiry";
import { useContext, useState, useRef } from "react";
import { createClientOperationId } from "@/lib/appUtils/clientOperationId";
import { requestApi } from "@/lib/auth/core/request";
import { requestItem } from "@/lib/auth/records/common";

interface Station { name: string; waiting: number; rework: number }
interface Movement { holdId?: string; actor: string | null; operationId: string; stage: number; source: string; advance: number; rework: number; scrap: number; note: string; recordedAt: string }
interface Traveler { holds: { id: string; stage: number; remaining: number; reason: string }[]; quantity: number; stages: Station[]; history: Movement[]; finished: number; scrapped: number }
interface Access { item: Traveler | null; canMove: boolean; canStart: boolean }

export function BatchTraveler({ taskId, quantity, process, members }: { taskId: string; quantity: number; process: string; members: { id: string; name: string }[] }) {
  const onUnauthorized = useContext(WorkspaceSessionExpiry);
  const [access, setAccess] = useState<Access>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [stations, setStations] = useState(process);
  const [selected, setSelected] = useState("");
  const [advance, setAdvance] = useState("");
  const [rework, setRework] = useState("");
  const [scrap, setScrap] = useState("");
  const [note, setNote] = useState("");
  const operation = useRef({ payload: "", id: "" });
  const pending = useRef(false);
  const path = "/tasks/" + encodeURIComponent(taskId) + "/traveler";
  const traveler = access?.item;
  const available = traveler ? [
    ...traveler.stages.flatMap((station, stage) => station.waiting ? [{
      key: "waiting-" + stage, stage, source: "waiting", name: station.name, quantity: station.waiting, holdId: undefined,
    }] : []),
    ...traveler.holds.map(hold => ({
      key: "hold-" + hold.id, stage: hold.stage, source: "rework", name: traveler.stages[hold.stage].name + " · " + hold.reason,
      quantity: hold.remaining, holdId: hold.id,
    })),
  ] : [];
  const singleStation = available.length === 1 && available[0].source === "waiting";
  const from = singleStation ? available[0] : available.find(item => item.key === selected);
  const remaining = from && from.quantity - Number(rework) - Number(scrap);

  function clearMovement() {
    setSelected("");
    setAdvance("");
    setRework("");
    setScrap("");
    setNote("");
  }

  async function submit(command?: object) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (command && access) {
        const payload = JSON.stringify(command);
        if (operation.current.payload !== payload) operation.current = { payload, id: createClientOperationId() };
        const item = await requestItem<Traveler, object>(path, "POST", { ...command, operationId: operation.current.id }, onUnauthorized);
        setAccess({ ...access, item });
        clearMovement();
        operation.current = { payload: "", id: "" };
      } else {
        const latest = await requestApi<Access>(path, {}, onUnauthorized);
        clearMovement();
        setAccess(latest);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load or record this batch.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  const stationNames = stations.split("\n").map(name => name.trim()).filter(Boolean);
  const moved = [advance, rework, scrap].map(Number);
  const total = moved.reduce((sum, value) => sum + value, 0);
  const movementValid = from && moved.every(value => Number.isSafeInteger(value) && value >= 0) &&
    total > 0 && total <= from.quantity && ((from.source !== "rework" && moved[1] + moved[2] === 0) || note.trim());

  return <details className="task-details-section-collapse modal-wide" onToggle={event => {
    setOpen(event.currentTarget.open);
    if (event.currentTarget.open && !access) void submit();
  }}>
    <summary className="task-details-section-title task-details-section-summary">Batch traveler</summary>
    {open && <div className="task-details-section-grid">
      {error && <p role="alert">{error}</p>}
      {access && !traveler && (access.canStart ? <>
        <label className="field">Operations in order, one per line<textarea value={stations} onChange={event => setStations(event.target.value)} /></label>
        <button type="button" className="secondary-action" disabled={busy || !Number.isSafeInteger(quantity) || !stationNames.length || stationNames.length > 16}
          onClick={() => void submit({ kind: "start", quantity, stages: stationNames })}>Start traveler for {quantity} pieces</button>
      </> : <p>A lead, mentor or admin can start this batch traveler.</p>)}
      {traveler && <>
        <p>{traveler.quantity} pieces · Finished {traveler.finished} · Scrapped {traveler.scrapped}</p>
        <ol>{traveler.stages.map((station, index) => <li key={index}>{station.name} · Waiting {station.waiting} · Rework {station.rework}</li>)}</ol>
        {access?.canMove && available.length > 0 && <>
          <label className="field">Move from<select disabled={singleStation || busy} value={from?.key ?? ""} onChange={event => { clearMovement(); setSelected(event.target.value); }}>
            <option value="">Select source operation</option>
            {available.map(item => <option key={item.key} value={item.key}>{item.name} · {item.source} ({item.quantity})</option>)}
          </select></label>
          {from && <>
          <label className="field">{from.stage === traveler.stages.length - 1 ? "Finish" : "Advance to " + traveler.stages[from.stage + 1].name}
            <input type="number" min="0" step="1" value={advance} onChange={event => setAdvance(event.target.value)} /></label>
          {from.source === "waiting" && remaining !== undefined && Number.isSafeInteger(remaining) &&
            remaining > 0 && remaining <= from.quantity && Number(advance) !== remaining &&
            <button type="button" className="secondary-action" disabled={busy}
              onClick={() => setAdvance(String(remaining))}>Fill remaining · {remaining}</button>}
          {from.source === "waiting" && <label className="field">Hold for rework<input type="number" min="0" step="1" value={rework} onChange={event => setRework(event.target.value)} /></label>}
          <label className="field">Scrap<input type="number" min="0" step="1" value={scrap} onChange={event => setScrap(event.target.value)} /></label>
          {from.source === "rework" && <p>Reinspect before advancing. Record the correction, check performed and result for this quantity.</p>}
          <label className="field">{from.source === "rework" ? "Reinspection evidence or scrap reason" : "Reason for rework or scrap"}<input maxLength={300} value={note} onChange={event => setNote(event.target.value)} /></label>
          <button type="button" className="secondary-action" disabled={busy || !movementValid}
            onClick={() => void submit({ kind: "move", version: traveler.history.length, stage: from.stage, source: from.source, holdId: from.holdId,
              advance: moved[0], rework: moved[1], scrap: moved[2], note: note.trim() })}>{from.source === "rework" ? "Record reinspection" : "Record movement"}</button>
          </>}
        </>}
        {traveler.history.length > 0 && <details><summary>Movement history ({traveler.history.length})</summary>
          <ol>{traveler.history.map(entry => <li key={entry.operationId}>{new Date(entry.recordedAt).toLocaleString()} · {members.find(member => member.id === entry.actor)?.name ?? entry.actor ?? "Unlinked operator"} · {traveler.stages[entry.stage].name} ({entry.source}){entry.holdId && " · Reinspection for " + traveler.history.find(row => row.operationId === entry.holdId)?.note} · Advanced {entry.advance}, rework {entry.rework}, scrapped {entry.scrap}{entry.note && " · " + entry.note}</li>)}</ol>
        </details>}
      </>}
      <button type="button" className="ghost-button" disabled={busy} onClick={() => void submit()}>{busy ? "Loading…" : "Refresh traveler"}</button>
    </div>}
  </details>;
}
