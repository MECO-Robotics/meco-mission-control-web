import { materialSupplyPlan } from "../materialSupplyPlan";
import type { MaterialRecord, PurchaseItemRecord } from "@/types/recordsInventory";

it("replenishes outstanding event holds before assigning a delivery to a new build", () => {
  const material: MaterialRecord = {
    id: "belts", name: "Drive belt", category: "other", unit: "belts", onHandQuantity: 3,
    reorderPoint: 0, location: "pit", preferredVendorId: null, notes: "",
  };
  const order: PurchaseItemRecord = {
    id: "order", taskId: null, kind: "cots-goods", partDefinitionId: null, materialId: material.id,
    title: "Drive belts", quantity: 4, quotes: [], selectedQuoteId: null, approvalStatus: "approved",
    approvedById: null, approvedAt: null, purchaseOrderNumber: null, orderStatus: "ordered",
    finalCost: null, expectedDeliveryDate: "2026-12-04", trackingNumber: null, trackingUrl: null,
    orderedAt: null, deliveredAt: null,
  };
  expect(materialSupplyPlan(material, [order], 1, 4, "2026-12-04", false, 8)).toMatchObject({
    available: 0, uncoveredHolds: 5, shortNow: 9, incoming: 4, afterOrders: 5,
  });
});
