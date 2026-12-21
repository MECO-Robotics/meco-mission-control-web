import type { PurchaseItemPayload } from "@/types/payloads";
import type { PurchaseItemRecord } from "@/types/recordsInventory";
import type { ManufacturingProcessRecord } from "@/types/recordsExecution";
import { requestItem } from "./common";

type OrderChange = Partial<Pick<PurchaseItemPayload, "orderStatus" | "finalCost" | "purchaseOrderNumber" | "trackingNumber" | "trackingUrl" | "expectedDeliveryDate">>;
type Review = { decision?: "approved" | "rejected"; transition?: OrderChange };

export function submitPurchaseRequest(
  payload: Review & (PurchaseItemPayload | (Partial<PurchaseItemPayload> & { expected: PurchaseItemRecord })),
  onUnauthorized?: () => void,
) {
  const edit = "expected" in payload;
  return requestItem<PurchaseItemRecord, typeof payload>(
    edit ? `/purchases/${payload.expected.id}` : "/purchases", edit ? "PATCH" : "POST", payload, onUnauthorized,
  );
}

export function createManufacturingProcessRecord(
  payload: Pick<ManufacturingProcessRecord, "code" | "name">,
  onUnauthorized?: () => void,
) {
  return requestItem<ManufacturingProcessRecord, Pick<ManufacturingProcessRecord, "code" | "name">>(
    "/manufacturing/processes",
    "POST",
    payload,
    onUnauthorized,
  );
}

export function archiveManufacturingProcessRecord(processId: string, onUnauthorized?: () => void) {
  return requestItem<ManufacturingProcessRecord, { isActive: false }>(
    `/manufacturing/processes/${processId}`,
    "PATCH",
    { isActive: false },
    onUnauthorized,
  );
}

export function transitionPurchaseItemRecord(itemId: string, payload: OrderChange, onUnauthorized?: () => void) {
  return requestItem<PurchaseItemRecord, typeof payload>(`/purchases/${itemId}/transition`, "POST", payload, onUnauthorized);
}

export function receivePurchaseItemRecord(itemId: string, payload: { operationId: string; quantity: number; location: string }, onUnauthorized?: () => void) {
  return requestItem<PurchaseItemRecord, typeof payload>(`/purchases/${itemId}/receipts`, "POST", payload, onUnauthorized);
}
