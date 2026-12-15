import { useState } from "react";
import { createClientOperationId } from "@/lib/appUtils/clientOperationId";
import { getLocalWorkspaceMode } from "@/lib/localWorkspace/session";
import { requestApi } from "@/lib/auth/core/request";
import { requestItem } from "@/lib/auth/records/common";
import type { MaterialRecord } from "@/types/recordsInventory";

type Piece = { id: string; mark: string; length: number };
type Part = { label: string; length: number; quantity: number };
type Allocation = { piece: Piece; parts: Omit<Part, "quantity">[]; predicted: number };
type List = { job: string; kerf: number; parts: Part[] };
type Layout = { searchLimited: boolean; allocation: Allocation[]; unplaced: Omit<Part, "quantity">[] };
type Command = { type: "measure"; mark: string; length: number } | { type: "untrack"; pieceId: string; reason: string }
  | { type: "cut"; list: List; measurementNote: string; offcuts: { pieceId: string; length: number }[] };
type CutRecord = { id: string; actorId: string; at: string; command: Command & { anchor: { unit: string } }; allocation: Allocation[] };
type Sheet = { available: number | null; pieces: Piece[]; material: MaterialRecord; canRecord: boolean; history: CutRecord[];
  anchor: { movementId: string | null; lastOperationId: string | null; location: string; unit: string } };
const newPart = () => ({ label: "", length: "", quantity: "1" });

export function LinearStockPanel({ material, members, refreshStock, handleUnauthorized }: {
  material: MaterialRecord; members: readonly { id: string; name: string }[];
  refreshStock: () => Promise<boolean>; handleUnauthorized: () => void;
}) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [mark, setMark] = useState("");
  const [length, setLength] = useState("");
  const [removeId, setRemoveId] = useState("");
  const [reason, setReason] = useState("");
  const [job, setJob] = useState("");
  const [kerf, setKerf] = useState("");
  const [parts, setParts] = useState([newPart()]);
  const [layout, setLayout] = useState<(Layout & { list: List }) | null>(null);
  const [remainders, setRemainders] = useState<Record<string, string>>({});
  const [measurementNote, setMeasurementNote] = useState("");
  const [operationId, setOperationId] = useState(createClientOperationId);
  const url = "/materials/" + encodeURIComponent(material.id) + "/cutting";
  const unit = material.unit;
  const local = Boolean(getLocalWorkspaceMode());
  const supported = /^(mm|millimet(?:er|re)s?|cm|centimet(?:er|re)s?|m|met(?:er|re)s?|in|inch(?:es)?|ft|foot|feet)$/i.test(unit.trim());
  if (!supported || material.category === "tool") return null;
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try { await action(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not read or record the cut list."); }
    finally { setBusy(false); }
  }
  async function load() {
    setSheet(await requestApi<Sheet>(url, {}, handleUnauthorized));
    setLayout(null);
    setRemoveId("");
    setReason("");
    setOperationId(createClientOperationId());
  }
  async function save(command: Command) {
    if (!sheet) return;
    await requestItem(url, "POST", { ...command, anchor: sheet.anchor, operationId }, handleUnauthorized);
    setSheet(null);
    setLayout(null);
    setOperationId(createClientOperationId());
    setRemoveId(""); setReason("");
    if (command.type === "measure") { setMark(""); setLength(""); }
    if (command.type === "cut") {
      setJob(""); setParts([newPart()]); setRemainders({}); setMeasurementNote("");
    }
    const [rack, workspace] = await Promise.allSettled([
      load(), command.type === "cut" ? refreshStock() : Promise.resolve(true),
    ]);
    const confirmation = command.type === "cut" ? "Cuts recorded." : command.type === "measure" ? "Marked piece recorded." : "Piece mark removed.";
    const rackMessage = rack.status === "rejected" ? " Reopen the rack to see the latest pieces." : "";
    const workspaceMessage = workspace.status === "rejected" || !workspace.value ? " Refresh the workspace to update its balance." : "";
    setMessage(confirmation + rackMessage + workspaceMessage);
  }
  const updatePart = (index: number, field: keyof ReturnType<typeof newPart>, value: string) => {
    setLayout(null);
    setParts(rows => rows.map((row, i) => i === index ? { ...row, [field]: value } : row));
  };
  return <details className="field modal-wide">
    <summary>Cut lists and offcuts</summary>
    {local ? <p>Sign in to plan cuts from marked stock in the shop.</p> : <>
      <button type="button" disabled={busy} onClick={() => void run(load)}>{sheet ? "Refresh stock and clear layout" : "Open stock rack"}</button>
      {sheet && <fieldset disabled={busy}>
        <legend>{sheet.material.location} · {sheet.material.onHandQuantity ?? "Unknown"} {unit} on hand · {sheet.available ?? "Unknown"} {unit} free after event holds</legend>
        {sheet.pieces.length ? <ul>{sheet.pieces.map(piece => <li key={piece.id}>{piece.mark} · {piece.length} {unit}
          {sheet.canRecord && <button type="button" onClick={() => { setRemoveId(piece.id); setReason(""); }}>Untrack {piece.mark}</button>}
        </li>)}</ul> : <p>No individually measured pieces on this rack.</p>}
        {removeId && <form className="modal-form" onSubmit={e => { e.preventDefault(); void run(() => save({ type: "untrack", pieceId: removeId, reason: reason.trim() })); }}>
          <label className="field">Reason for removing mark<input required maxLength={200} value={reason} onChange={e => setReason(e.target.value)} /></label>
          <button type="submit">Remove mark only</button><button type="button" onClick={() => setRemoveId("")}>Cancel</button>
        </form>}
        {sheet.canRecord && <form className="modal-form" onSubmit={e => { e.preventDefault(); void run(() => save({ type: "measure", mark: mark.trim(), length: Number(length) })); }}>
          <label className="field">Piece mark<input required maxLength={60} value={mark} onChange={e => setMark(e.target.value)} /></label>
          <label className="field">Measured stock length ({unit})<input required type="number" min="0.000001" step="0.000001" max="1000000" value={length} onChange={e => setLength(e.target.value)} /></label>
          <button type="submit">Identify existing stock</button>
        </form>}
        {sheet.pieces.length > 0 && <form className="modal-form" onSubmit={e => { e.preventDefault(); void run(async () => {
          const list = { job: job.trim(), kerf: Number(kerf), parts: parts.map(p => ({ label: p.label.trim(), length: Number(p.length), quantity: Number(p.quantity) })) };
          const result = await requestApi<Layout>(url + "/layout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ anchor: sheet.anchor, list }) }, handleUnauthorized);
          setLayout({ ...result, list }); setRemainders({}); setMeasurementNote("");
        }); }}>
          <label className="field">Cut job<input required maxLength={100} value={job} onChange={e => { setJob(e.target.value); setLayout(null); }} /></label>
          <label className="field">Kerf per cut ({unit})<input required type="number" min="0" step="0.000001" max="1000000" value={kerf} onChange={e => { setKerf(e.target.value); setLayout(null); }} /></label>
          {parts.map((row, i) => <fieldset key={i}><legend>Part {i + 1}</legend>
            <label className="field">Part label<input required maxLength={60} value={row.label} onChange={e => updatePart(i, "label", e.target.value)} /></label>
            <label className="field">Finished length ({unit})<input required type="number" min="0.000001" max="1000000" step="0.000001" value={row.length} onChange={e => updatePart(i, "length", e.target.value)} /></label>
            <label className="field">Pieces required<input required type="number" min="1" max="100" step="1" value={row.quantity} onChange={e => updatePart(i, "quantity", e.target.value)} /></label>
            {parts.length > 1 && <button type="button" onClick={() => { setParts(rows => rows.filter((_, j) => i !== j)); setLayout(null); }}>Remove part</button>}
          </fieldset>)}
          {parts.length < 30 && <button type="button" onClick={() => { setParts(rows => [...rows, newPart()]); setLayout(null); }}>Add part to list</button>}
          <button type="submit">Plan cuts</button>
        </form>}
        {layout && <form className="modal-form" onSubmit={e => { e.preventDefault(); void run(() => save({ type: "cut", list: layout.list, measurementNote: measurementNote.trim(), offcuts: layout.allocation.map(a => ({ pieceId: a.piece.id, length: Number(remainders[a.piece.id]) })) })); }}>
          {layout.unplaced.length > 0 && <p role="status">{layout.searchLimited ? "Automatic planning did not place" : "No fit in this layout for"} {layout.unplaced.map(p => p.label + " (" + p.length + " " + unit + ")").join(", ")}.</p>}
          {layout.allocation.map(a => <fieldset key={a.piece.id}><legend>{a.piece.mark} · {a.piece.length} {unit}</legend>
            <p>{a.parts.map(p => p.label + " (" + p.length + " " + unit + ")").join(", ")} · planned remainder {a.predicted} {unit}</p>
            {!layout.unplaced.length && sheet.canRecord && <label className="field">Measured remainder for {a.piece.mark} ({unit})<input required type="number" min="0" max={Number((a.piece.length - a.parts.reduce((n, p) => n + p.length, 0)).toFixed(6))} step="0.000001" value={remainders[a.piece.id] ?? ""} onChange={e => setRemainders(current => ({ ...current, [a.piece.id]: e.target.value }))} /></label>}
          </fieldset>)}
          {layout.allocation.some(a => Number(remainders[a.piece.id]) > a.predicted) && <label className="field">Reason the measured return exceeds the estimate<input required maxLength={250} value={measurementNote} onChange={e => setMeasurementNote(e.target.value)} /></label>}
          {!layout.unplaced.length && sheet.canRecord && <button type="submit">Record cuts and return measured offcuts</button>}
        </form>}
        <details><summary>Rack history ({sheet.history.length})</summary><ul>{sheet.history.slice().reverse().map(row => <li key={row.id}>
          {row.command.type === "measure" ? "Measured " + row.command.mark + " · " + row.command.length + " " + row.command.anchor.unit : row.command.type === "untrack" ? "Removed mark · " + row.command.reason : row.command.list.job + " · kerf " + row.command.list.kerf + " " + row.command.anchor.unit}
          {" · "}{members.find(m => m.id === row.actorId)?.name ?? row.actorId} · {new Date(row.at).toLocaleString()}
          {row.command.type === "cut" && row.command.offcuts.map(off => { const source = row.allocation.find(a => a.piece.id === off.pieceId); return <p key={off.pieceId}>{source?.piece.mark} · {source?.parts.map(p => p.label + " " + p.length).join(", ")} · planned remainder {source?.predicted} · returned {off.length} {row.command.anchor.unit}</p>; })}
          {row.command.type === "cut" && row.command.measurementNote && <p>{row.command.measurementNote}</p>}
        </li>)}</ul></details>
      </fieldset>}
    </>}
    {message && <p role="status">{message}</p>}
  </details>;
}
