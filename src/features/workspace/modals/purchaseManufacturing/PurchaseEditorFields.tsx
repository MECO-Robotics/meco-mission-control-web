import { wholeUnits } from "@/lib/stockUnits";
import { workspaceNow } from "@/lib/dateUtils";
import { orderOptions, purchaseLocked, purchaseTaskError } from "@/lib/purchaseTask";
import type { Dispatch, SetStateAction } from "react";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { PurchaseItemPayload } from "@/types/payloads";

interface PurchaseEditorFieldsProps {
  bootstrap: BootstrapPayload;
  canManageOrders: boolean;
  activePurchaseId: string | null;
  purchaseDraft: PurchaseItemPayload;
  purchaseFinalCost: string;
  setPurchaseDraft: Dispatch<SetStateAction<PurchaseItemPayload>>;
  setPurchaseFinalCost: (value: string) => void;
}

function newQuoteId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `quote-${Date.now()}`;
}

export function PurchaseEditorFields({ canManageOrders, bootstrap, activePurchaseId, purchaseDraft, purchaseFinalCost, setPurchaseDraft, setPurchaseFinalCost }: PurchaseEditorFieldsProps) {
  const acceptedPurchase = bootstrap.purchaseItems.find((item) => item.id === activePurchaseId);
  const taskOptions = activePurchaseId ? bootstrap.tasks : bootstrap.tasks.filter((task) => !purchaseTaskError(purchaseDraft.kind, task, bootstrap));
  const locked = purchaseLocked(acceptedPurchase);
  const statuses = orderOptions(acceptedPurchase?.orderStatus ?? "not-ordered", purchaseDraft.approvalStatus === "approved");
  const labels = { "not-ordered": "Not ordered", ordered: "Ordered", shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled" };
  const shippingLocked = locked && (!canManageOrders || acceptedPurchase?.approvalStatus !== "approved" || acceptedPurchase.orderStatus === "cancelled");
  const material = bootstrap.materials.find(row => row.id === purchaseDraft.materialId);
  const requiresWholeQuantity = purchaseDraft.kind !== "manufacturing-service" && (purchaseDraft.partDefinitionId !== null || wholeUnits(material?.unit));
  const selectedQuote = purchaseDraft.quotes.find((quote) => quote.id === purchaseDraft.selectedQuoteId) ?? null;
  const savedQuote = acceptedPurchase?.quotes.find((quote) => quote.id === selectedQuote?.id);
  const price = selectedQuote?.amount ?? savedQuote?.amount;
  const currency = price ? price.currency : "USD";
  const updateQuote = (patch: Partial<NonNullable<typeof selectedQuote>>) => setPurchaseDraft((current) => {
    const existing = current.quotes.find((quote) => quote.id === current.selectedQuoteId);
    if (!existing) return current;
    return { ...current, quotes: current.quotes.map((quote) => quote.id === existing.id ? { ...quote, ...patch } : quote) };
  });

  const selectVendor = (vendorId: string) => setPurchaseDraft((current) => {
    if (!vendorId) return { ...current, selectedQuoteId: null };
    const existing = current.quotes.find((quote) => quote.vendorId === vendorId && quote.id === current.selectedQuoteId) ??
      current.quotes.find((quote) => quote.vendorId === vendorId);
    if (existing) return { ...current, selectedQuoteId: existing.id };
    const quote = { id: newQuoteId(), vendorId, reference: null, amount: null, quotedAt: workspaceNow().toISOString() };
    return { ...current, quotes: [...current.quotes, quote], selectedQuoteId: quote.id };
  });

  return <>
    <label className="field">
      <span>Acquisition</span>
      <select disabled={activePurchaseId !== null} value={purchaseDraft.kind} onChange={(event) => {
        const kind = event.target.value as PurchaseItemPayload["kind"];
        setPurchaseDraft((current) => ({ ...current, kind, taskId: "", partDefinitionId: null, materialId: null }));
      }}>
        <option value="cots-goods">COTS goods</option>
        <option value="manufacturing-service">Outsourced manufacturing service</option>
      </select>
    </label>
    <label className="field modal-wide">
      <span>Procurement Task</span>
      <select required disabled={activePurchaseId !== null} value={purchaseDraft.taskId ?? ""}
        onChange={(event) => setPurchaseDraft((current) => ({ ...current, taskId: event.target.value }))}>
        <option value="">{acceptedPurchase?.sourceReference && !acceptedPurchase.taskId ? acceptedPurchase.sourceReference : taskOptions.length ? "Select a procurement task" : "No eligible tasks"}</option>
        {taskOptions.map((task) => <option key={task.id} value={task.id}>
          {task.title} — {bootstrap.projects.find((project) => project.id === task.projectId)?.name ?? "Project"}
        </option>)}
      </select>
      <small>{purchaseDraft.kind === "manufacturing-service"
        ? "Choose a Robot Manufacturing task marked for outsourced fulfillment."
        : "Choose the task that owns this purchase."}</small>
    </label>
    <label className="field">
      <span>Quantity</span>
      <input disabled={locked} min="1" step={requiresWholeQuantity ? "1" : "any"} type="number" value={purchaseDraft.quantity ?? ""}
        aria-describedby="purchase-quantity-guidance"
        onChange={(event) => setPurchaseDraft((current) => ({ ...current, quantity: event.target.value === "" ? null : Number(event.target.value) }))}
        required={!activePurchaseId || acceptedPurchase?.quantity != null} />
      <small id="purchase-quantity-guidance">{requiresWholeQuantity ? "Enter whole units, at least 1." : "Minimum 1. Decimals allowed."}</small>
    </label>
    <label className="field modal-wide"><span>Line title</span><input disabled={locked} required minLength={3} value={purchaseDraft.title} onChange={(event) => setPurchaseDraft((current) => ({ ...current, title: event.target.value }))} /></label>
    {purchaseDraft.kind === "cots-goods" && <label className="field modal-wide">
      <span>Receive into</span>
      <select disabled={locked || Boolean(acceptedPurchase?.receipts?.length)}
        value={purchaseDraft.partDefinitionId ? "part:" + purchaseDraft.partDefinitionId : purchaseDraft.materialId ? "stock:" + purchaseDraft.materialId : ""}
        onChange={event => {
          const value = event.target.value;
          setPurchaseDraft(current => ({ ...current,
            partDefinitionId: value.startsWith("part:") ? value.slice(5) : null,
            materialId: value.startsWith("stock:") ? value.slice(6) : null,
          }));
        }}>
        <option value="">No stock change</option>
        <optgroup label="Material stock">{bootstrap.materials.map(material =>
          <option key={material.id} value={"stock:" + material.id}>{material.name} ({material.unit})</option>)}</optgroup>
        <optgroup label="Individual parts">{bootstrap.partDefinitions.map(part =>
          <option key={part.id} value={"part:" + part.id}>{part.partNumber} — {part.name} (Rev {part.revision})</option>)}</optgroup>
      </select>
    </label>}
    <label className="field"><span>Quote vendor</span><select disabled={locked} value={selectedQuote?.vendorId ?? ""} onChange={(event) => selectVendor(event.target.value)}><option value="">No quote selected</option>{bootstrap.vendors.filter((vendor) => !vendor.isArchived).map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}</select></label>
    <label className="field"><span>Quote reference</span><input disabled={locked || !selectedQuote} value={selectedQuote?.reference ?? ""} onChange={(event) => updateQuote({ reference: event.target.value || null })} /></label>
    <label className="field"><span>Quote amount{currency ? ` (${currency})` : ""}</span><input disabled={locked || !selectedQuote} min="0" step="0.01" type="number" value={selectedQuote?.amount?.amount ?? ""} onChange={(event) => updateQuote({ amount: event.target.value ? { amount: Number(event.target.value), currency } : null })} /></label>
    <label className="field"><span>Quote URL</span><input disabled={locked || !selectedQuote} type="url" value={selectedQuote?.url ?? ""} onChange={(event) => updateQuote({ url: event.target.value || undefined })} /></label>
    <label className="field"><span>Approval</span><select disabled={!canManageOrders || Boolean(acceptedPurchase && acceptedPurchase.approvalStatus !== "pending")} value={purchaseDraft.approvalStatus} onChange={(event) => setPurchaseDraft((current) => ({ ...current, approvalStatus: event.target.value as PurchaseItemPayload["approvalStatus"],
      orderStatus: event.target.value !== "approved" && current.orderStatus === "ordered" ? "not-ordered" : current.orderStatus }))}><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></label>
    <label className="field"><span>Approved by</span><input readOnly value={bootstrap.members.find((member) => member.id === (acceptedPurchase?.approvedById ?? purchaseDraft.approvedById))?.name ?? "Pending review"} /></label>
    <label className="field"><span>PO number</span><input disabled={!canManageOrders} value={purchaseDraft.purchaseOrderNumber ?? ""} onChange={(event) => setPurchaseDraft((current) => ({ ...current, purchaseOrderNumber: event.target.value || null }))} /></label>
    <label className="field"><span>Order status</span><select disabled={!canManageOrders || statuses.length === 1} value={purchaseDraft.orderStatus} onChange={(event) => setPurchaseDraft((current) => ({ ...current, orderStatus: event.target.value as PurchaseItemPayload["orderStatus"] }))}>{statuses.map(status => <option key={status} value={status}>{labels[status]}</option>)}</select></label>
    <label className="field"><span>Expected delivery</span><input disabled={shippingLocked} type="date" value={purchaseDraft.expectedDeliveryDate ?? ""} onChange={(event) => setPurchaseDraft((current) => ({ ...current, expectedDeliveryDate: event.target.value || null }))} /></label>
    <label className="field"><span>Tracking number</span><input maxLength={200} disabled={shippingLocked} value={purchaseDraft.trackingNumber ?? ""} onChange={(event) => setPurchaseDraft((current) => ({ ...current, trackingNumber: event.target.value || null }))} /></label>
    <label className="field"><span>Tracking URL</span><input disabled={shippingLocked} type="url" value={purchaseDraft.trackingUrl ?? ""} onChange={(event) => setPurchaseDraft((current) => ({ ...current, trackingUrl: event.target.value || null }))} /></label>
    <label className="field"><span>Final cost (USD)</span><input disabled={!canManageOrders} min="0" step="0.01" type="number" value={purchaseFinalCost} onChange={(event) => setPurchaseFinalCost(event.target.value)} /></label>
  </>;
}
