import { indexRecordsById } from "@/lib/recordIds";
import { requestApi } from "@/lib/auth/core/request";
import { getLocalWorkspaceMode } from "@/lib/localWorkspace/session";
import { WorkspaceSessionExpiry } from "@/features/workspace/shared/WorkspaceSessionExpiry";
import { useContext, useEffect, useState } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import type { MaterialRecord, PurchaseItemRecord } from "@/types/recordsInventory";
import { materialSupplyPlan } from "./materialSupplyPlan";

interface Props {
  materials: MaterialRecord[];
  purchases: PurchaseItemRecord[];
  onClose: () => void;
}

export function MaterialBuildPlan({ materials, purchases, onClose }: Props) {
  const expire = useContext(WorkspaceSessionExpiry);
  const local = Boolean(getLocalWorkspaceMode());
  const [stock, setStock] = useState<Record<string, { onHand: number | null; held: number }>>({});
  const [stockError, setStockError] = useState("");
  useEffect(() => {
    if (local) return;
    let live = true;
    requestApi<{ stock: { id: string; onHand: number | null; held: number }[] }>("/event-spares/stock", {}, expire)
      .then(result => { if (live) setStock(indexRecordsById(result.stock)); })
      .catch((e: Error) => { if (live) setStockError(e.message); });
    return () => { live = false; };
  }, [local, expire]);
  const [builds, setBuilds] = useState("1");
  const [date, setDate] = useState("");
  const [keepReserve, setKeepReserve] = useState(false);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [pick, setPick] = useState("");
  const selected = materials.filter(item => Object.hasOwn(quantities, item.id)).map(item => {
    if (local) return item;
    const row = stock[item.id];
    return { ...item, onHandQuantity: row?.onHand ?? null };
  });
  const count = Number(builds);

  const lines = selected.map(item => ({
    item,
    plan: materialSupplyPlan(item, purchases, count, Number(quantities[item.id]), date, keepReserve, local ? 0 : stock[item.id]?.held ?? 0),
  }));

  function downloadPickList() {
    const rows = [
      "Material pick and buy list",
      "Prepared " + new Date().toISOString(),
      "Identical builds: " + count,
      "Needed by: " + (date || "No cutoff selected"),
      "Keep stock at reorder point: " + (keepReserve ? "Yes" : "No"),
      "Stock is shared. Incoming quantities cover only orders visible in the planner when this list was prepared.",
    ];
    for (const { item, plan } of lines) {
      rows.push("", item.name + " (" + item.unit + ")", "Pick from: " + (item.location || "Location unknown"),
        "Per build: " + quantities[item.id] + " · Total needed: " + plan.demand,
        "Available stock: " + (plan.available ?? "Unknown") + " · Event holds: " + (local ? 0 : stock[item.id]?.held ?? "Unknown") + " · Reserve: " + (keepReserve ? item.reorderPoint ?? "Unknown" : 0),
        "Short now: " + (plan.shortNow ?? "Unknown"));
      if (plan.uncoveredHolds) rows.push("Event holds above counted stock: " + plan.uncoveredHolds + " " + item.unit);
      if (date) {
        rows.push("Still needed if listed orders arrive: " + (plan.afterOrders ?? "Unknown"));
        for (const order of plan.dueOrders) rows.push(order.day + " · " + order.title + " · Outstanding: " + order.remaining);
        if (plan.unconfirmed) rows.push("Excluded orders with missing dates or quantities: " + plan.unconfirmed);
      }
    }
    const url = URL.createObjectURL(new Blob([rows.join("\r\n")], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "material-pick-and-buy-list.txt";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <ModalDialog label="Material build plan" onClose={onClose}>
    <section className="modal-card modal-panel-surface">
      <div className="panel-header compact-header">
        <h2>Material build plan</h2>
        <button type="button" className="icon-button" onClick={onClose}>Close</button>
      </div>
      <div className="modal-form">
        {stockError && <p role="alert">Available stock could not be verified. {stockError}</p>}
        <label className="field">Identical builds<input type="number" min="1" step="1" value={builds} onChange={event => setBuilds(event.target.value)} /></label>
        <label className="field">Needed by<input type="date" value={date} onChange={event => setDate(event.target.value)} /></label>
        <label className="checkbox-field modal-wide"><input type="checkbox" checked={keepReserve} onChange={event => setKeepReserve(event.target.checked)} /><span>Keep stock at or above its reorder point</span></label>
        <label className="field">Material<select value={pick} onChange={event => setPick(event.target.value)}>
          <option value="">Select material</option>
          {materials.filter(item => !Object.hasOwn(quantities, item.id)).map(item => <option key={item.id} value={item.id}>{item.name} ({item.unit})</option>)}
        </select></label>
        <button className="secondary-action" type="button" disabled={!pick} onClick={() => {
          setQuantities(current => ({ ...current, [pick]: "" }));
          setPick("");
        }}>Include in plan</button>
        {lines.map(({ item, plan }) => {
          return <fieldset key={item.id} className="field modal-wide">
            <legend>{item.name}</legend>
            <label className="field">Per build ({item.unit})<input type="number" min="0" step="any" value={quantities[item.id]} onChange={event => setQuantities({ ...quantities, [item.id]: event.target.value })} /></label>
            <p>Available stock: {plan.available ?? "Unknown"} {item.unit}{Boolean(stock[item.id]?.held) && " · Reserved for events: " + stock[item.id].held}</p>
            {Boolean(plan.uncoveredHolds) && <p>Event holds above counted stock: {plan.uncoveredHolds} {item.unit}</p>}
            {keepReserve && <p>Reserve: {item.reorderPoint ?? "Unknown"} {item.unit}</p>}
            {plan.demand === null ? <p>Enter a positive whole build count and a positive quantity per build.</p> :
              <p>Required: {plan.demand} {item.unit} · Short now: {plan.shortNow ?? "Unknown"} {item.unit}</p>}
            {plan.demand !== null && date && <p>Open orders due by {date}: {plan.incoming} {item.unit} · Short if received: {plan.afterOrders ?? "Unknown"} {item.unit}</p>}
            {plan.dueOrders.length > 0 && <details><summary>Orders included ({plan.dueOrders.length})</summary><ul>
              {plan.dueOrders.map(order => <li key={order.id}>{order.title} · {order.remaining} {item.unit} due {order.day}</li>)}
            </ul></details>}
            {date && plan.unconfirmed > 0 && <p>Excluded orders with unknown quantity or delivery date: {plan.unconfirmed}</p>}
            <button type="button" className="secondary-action" onClick={() => setQuantities(current => {
              const next = { ...current };
              delete next[item.id];
              return next;
            })}>Remove {item.name}</button>
          </fieldset>;
        })}
        <button type="button" className="secondary-action" disabled={!lines.length || lines.some(({ plan }) => plan.demand === null)} onClick={downloadPickList}>Download pick and buy list</button>
        <p className="muted-copy modal-wide">Stock is shared across projects. Incoming quantities use purchase orders visible in this workspace scope. Closing discards this scenario.</p>
      </div>
    </section>
  </ModalDialog>;
}
