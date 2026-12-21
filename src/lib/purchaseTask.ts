import { robotManufacturingProject } from "@/lib/taskDisciplines";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { PurchaseKind, PurchaseOrderStatus } from "@/types/common";
import type { TaskRecord } from "@/types/recordsExecution";

import type { PurchaseItemPayload } from "@/types/payloads";
import type { PurchaseItemRecord } from "@/types/recordsInventory";

export function purchaseLocked(item?: PurchaseItemRecord) {
  return !!item && (item.approvalStatus !== "pending" || item.orderStatus !== "not-ordered");
}

export function purchaseTaskError(kind: PurchaseKind, task: TaskRecord, bootstrap: BootstrapPayload): string | null {
  if (kind === "cots-goods") {
    return task.manufacturingDetails ? "COTS purchases use Purchasing only. Choose a procurement Task without Manufacturing Details." : null;
  }
  if (task.manufacturingDetails?.fulfillmentSource === "outsourced" && robotManufacturingProject(bootstrap, task)) return null;
  return "Outsourced manufacturing purchases require a Robot Manufacturing task marked for outsourced fulfillment.";
}

export function orderOptions(current: PurchaseOrderStatus, approved: boolean) {
  const options: PurchaseOrderStatus[] = [current];
  if (current === "not-ordered" && approved) options.push("ordered");
  if (current === "ordered") options.push("shipped");
  if (current === "shipped") options.push("delivered");
  if (current !== "delivered" && current !== "cancelled") options.push("cancelled");
  return options;
}

export function selectPurchaseVendor(draft: PurchaseItemPayload, vendorId: string, quotedAt: string | null) {
  if (!vendorId) return { ...draft, selectedQuoteId: null };
  const existing = draft.quotes.find(quote => quote.vendorId === vendorId && quote.id === draft.selectedQuoteId) ??
    draft.quotes.find(quote => quote.vendorId === vendorId);
  if (existing) return { ...draft, selectedQuoteId: existing.id };
  const id = globalThis.crypto?.randomUUID?.() ?? `quote-${Date.now()}`;
  const quote = { id, vendorId, reference: null, amount: null, quotedAt };
  return { ...draft, quotes: [...draft.quotes, quote], selectedQuoteId: id };
}
