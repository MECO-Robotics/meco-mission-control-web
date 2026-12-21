import { indexRecordsById } from "@/lib/recordIds";
import { requestApi } from "@/lib/auth/core/request";
import { getLocalWorkspaceMode } from "@/lib/localWorkspace/session";
import { WorkspaceSessionExpiry } from "@/features/workspace/shared/WorkspaceSessionExpiry";
import { useContext, useEffect, useState } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import type { MaterialRecord, PurchaseItemRecord } from "@/types/recordsInventory";
import { materialSupplyPlan, planFromSheet, type Demand } from "./materialSupplyPlan";

interface Props {
  materials: MaterialRecord[];
  purchases: PurchaseItemRecord[];
  onClose: () => void;
  onReviewOrder?: (order: PurchaseItemRecord) => void;
  onReorder?: (material: MaterialRecord, quantity: number) => void;
}

export function MaterialBuildPlan({ materials, purchases, onClose, onReviewOrder, onReorder }: Props) {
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
  const [extras, setExtras] = useState<Record<string, Demand[]>>({});
  function changeDemand(id: string, index: number, line?: Demand) {
    const rows = [...(extras[id] ?? [])];
    if (line) rows[index] = line;
    else rows.splice(index, 1);
    setExtras({ ...extras, [id]: rows });
  }
  const [sheet, setSheet] = useState("");
  const pasted = planFromSheet(sheet, materials, quantities);
  const pastedCount = Object.keys(pasted.quantities).length;
  const [pick, setPick] = useState("");
  const selected = materials.filter(item => Object.hasOwn(quantities, item.id)).map(item => {
    if (local) return item;
    const row = stock[item.id];
    return { ...item, onHandQuantity: row?.onHand ?? null };
  });
  const count = Number(builds);

  const lines = selected.map(item => ({
    item,
    plan: materialSupplyPlan(item, purchases, count, Number(quantities[item.id]), date, keepReserve, local ? 0 : stock[item.id]?.held ?? 0, extras[item.id]),
  }));

  function describeDay(row: ReturnType<typeof materialSupplyPlan>["schedule"][number]) {
    const jobs = row.due.map(job => job.label + " (" + job.quantity + ")").join(" + ");
    return row.day + " · " + jobs + " · Cumulative demand " + row.cumulative +
      " · Due in " + row.incoming + " · Short if received " + (row.short ?? "unknown");
  }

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
      rows.push(...plan.schedule.map(describeDay));
      if (date) {
        rows.push("Still needed if listed orders arrive: " + (plan.afterOrders ?? "Unknown"));
        for (const order of plan.dueOrders) rows.push(order.day + " · " + order.title + " · Outstanding: " + order.remaining);
        if (plan.unconfirmed) rows.push("Excluded orders with missing dates or quantities: " + plan.unconfirmed);
      }
      for (const { order, remaining } of plan.pending) {
        rows.push("Check delivery before buying: " + order.title + " · Open: " + (remaining ?? "Unknown"));
      }
      rows.push("Additional request after open orders: " + (plan.requestQuantity === null ? "Review quantities" :
        plan.requestQuantity ? Math.max(1, plan.requestQuantity) : 0));
    }
    rows.push("", "Reusable per-build quantities (paste the rows below into a new plan)",
      ...lines.map(({ item }) => [item.name, quantities[item.id], item.unit].join("\t")));
    const url = URL.createObjectURL(new Blob([rows.join("\r\n")], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "material-pick-and-buy-list.txt";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <ModalDialog label="Material build plan" onClose={onClose}>
    <section className="modal-card modal-panel-surface stock-dialog material-plan" style={{ color: "var(--text-copy)" }}>
      <div className="panel-header compact-header">
        <h2>Material build plan</h2>
        <button type="button" className="icon-button" aria-label="Close material build plan" onClick={onClose}>×</button>
      </div>
      <div className="modal-form">
        {stockError && <p role="alert">Available stock could not be verified. {stockError}</p>}
        <div className="modal-wide material-plan-counts">
          <label className="field">Builds<input type="number" min="1" step="1" value={builds} onChange={event => setBuilds(event.target.value)} /></label>
          <label className="field">Needed by<input type="date" value={date} onChange={event => setDate(event.target.value)} /></label>
        </div>
        <label className="checkbox-field modal-wide"><input type="checkbox" checked={keepReserve} onChange={event => setKeepReserve(event.target.checked)} /><span>Keep reorder reserve</span></label>
        <label className="field">Material<select value={pick} onChange={event => setPick(event.target.value)}>
          <option value="">Select material</option>
          {materials.filter(item => !Object.hasOwn(quantities, item.id)).map(item => <option key={item.id} value={item.id}>{item.name} ({item.unit})</option>)}
        </select></label>
        <button className="secondary-action" type="button" disabled={!pick} onClick={() => {
          setQuantities(current => ({ ...current, [pick]: "" }));
          setPick("");
        }}>Include in plan</button>
        <details className="modal-wide">
          <summary>Paste from spreadsheet{sheet.trim() && " · Review pending rows"}</summary>
          <label className="field">Material name, quantity per build and optional unit (tab-separated, no header)
            <textarea rows={3} value={sheet} onChange={event => setSheet(event.target.value)} />
          </label>
          {pasted.problems.length > 0 && <ul role="status">{pasted.problems.map(problem => <li key={problem}>{problem}</li>)}</ul>}
          <button className="secondary-action" type="button" disabled={!pastedCount} onClick={() => {
            setQuantities({ ...quantities, ...pasted.quantities });
            setPick("");
            setSheet("");
          }}>Include {pastedCount} in plan</button>
        </details>
        {lines.length > 0 && <button type="button" className="secondary-action modal-wide"
          disabled={!!sheet.trim() || lines.some(({ plan }) => plan.demand === null)}
          onClick={downloadPickList}>Download pick and buy list</button>}
        {lines.map(({ item, plan }) => {
          const quantity = plan.requestQuantity ? Math.max(1, plan.requestQuantity) : null;
          return <fieldset key={item.id} className="field modal-wide">
            <legend>{item.name}</legend>
            <label className="field">Per build ({item.unit})<input type="number" min={plan.discrete ? 1 : 0} step={plan.discrete ? 1 : "any"} value={quantities[item.id]} onChange={event => setQuantities({ ...quantities, [item.id]: event.target.value })} /></label>
            {(extras[item.id] ?? []).map((row, i) => <fieldset key={i}>
              <legend>Shared demand {i + 1}</legend>
              <label className="field">Job or team<input value={row.label} onChange={e => changeDemand(item.id, i, { ...row, label: e.target.value })} /></label>
              <label className="field">Additional total ({item.unit})<input type="number" min={plan.discrete ? 1 : 0} step={plan.discrete ? 1 : "any"} value={row.quantity} onChange={e => changeDemand(item.id, i, { ...row, quantity: e.target.value })} /></label>
              <label className="field">Due date<input type="date" value={row.day} onChange={e => changeDemand(item.id, i, { ...row, day: e.target.value })} /></label>
              <button type="button" className="secondary-action" onClick={() => changeDemand(item.id, i)}>Remove demand</button>
            </fieldset>)}
            <button type="button" className="secondary-action" onClick={() => changeDemand(item.id, extras[item.id]?.length ?? 0, { label: "", quantity: "", day: date })}>Compare another demand</button>
            {plan.schedule.length > 0 && <ol>{plan.schedule.map(row => <li key={row.day}>{describeDay(row)}</li>)}</ol>}
            <p>Available stock: {plan.available ?? "Unknown"} {item.unit}{Boolean(stock[item.id]?.held) && " · Reserved for events: " + stock[item.id].held}</p>
            {Boolean(plan.uncoveredHolds) && <p>Event holds above counted stock: {plan.uncoveredHolds} {item.unit}</p>}
            {keepReserve && <p>Reserve: {item.reorderPoint ?? "Unknown"} {item.unit}</p>}
            {plan.demand === null ? <p>Use a whole build count and {plan.discrete ? "positive whole numbers" : "positive quantities"}. Shared demand requires names and all dates.</p> :
              <p>Required: {plan.demand} {item.unit} · Short now: {plan.shortNow ?? "Unknown"} {item.unit}</p>}
            {plan.demand !== null && date && <p>Open orders due by {plan.cutoff}: {plan.incoming} {item.unit} · Short if received: {plan.afterOrders ?? "Unknown"} {item.unit}</p>}
            {plan.dueOrders.length > 0 && <details><summary>Orders included ({plan.dueOrders.length})</summary><ul>
              {plan.dueOrders.map(order => <li key={order.id}>{order.title} · {order.remaining} {item.unit} due {order.day}</li>)}
            </ul></details>}
            {date && plan.unconfirmed > 0 && <p>Excluded orders with unknown quantity or delivery date: {plan.unconfirmed}</p>}
            {plan.afterOrders !== null && plan.afterOrders > 0 && <>
              {onReviewOrder && plan.pending.map(({ order, remaining }) =>
                <button type="button" key={order.id} className="secondary-action" onClick={() => onReviewOrder(order)}>
                  Review {order.purchaseOrderNumber || order.title} · {order.orderStatus} · {remaining === null ? "Quantity unknown" : remaining + " " + item.unit + " open"}
                </button>)}
              {plan.pending.length > 0 && <p>{plan.requestQuantity === null ? "Check unknown quantities before requesting more." : "Check delivery timing. The suggested purchase deducts open requests."}</p>}
              {onReorder && quantity !== null &&
                <button type="button" className="secondary-action" onClick={() => onReorder(item, quantity)}>
                  Review purchase · {quantity} {item.unit}
                </button>}
            </>}
            <button type="button" className="secondary-action" onClick={() => { setExtras({ ...extras, [item.id]: [] }); setQuantities(current => {
              const next = { ...current };
              delete next[item.id];
              return next;
            }); }}>Remove {item.name}</button>
          </fieldset>;
        })}
        <p className="muted-copy modal-wide">Stock is shared across projects. Incoming quantities use purchase orders visible in this workspace scope. Current holds apply throughout. Closing discards this scenario.</p>
      </div>
    </section>
  </ModalDialog>;
}
