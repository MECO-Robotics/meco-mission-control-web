import { slipMatches } from "../slipMatches";
import { filterPurchaseItems, searchPurchases, sortPurchaseItems } from "../purchaseListModel";
import { additionalPurchase, materialSupplyPlan, planFromSheet } from "../../materials/materialSupplyPlan";
import type { MaterialRecord, PurchaseItemRecord } from "@/types/recordsInventory";
import { receiptPreview, receiptBalance, isValidReceiptQuantity, submitPersistedPurchaseReceipt, submitPurchaseReceipt } from "@/features/workspace/views/purchases/submitPurchaseReceipt";
import { requestItem } from "@/lib/auth/records/common";

jest.mock("@/lib/auth/records/common", () => ({ requestItem: jest.fn() }));

const item: PurchaseItemRecord = {
  id: "purchase-receive", taskId: "task-build", kind: "cots-goods", partDefinitionId: null, materialId: null,
  title: "Bearing pack", quantity: 4, quotes: [], selectedQuoteId: null, approvalStatus: "approved", approvedById: null,
  approvedAt: null, purchaseOrderNumber: "PO-1", orderStatus: "ordered", finalCost: null, expectedDeliveryDate: null,
  trackingNumber: null, trackingUrl: null, orderedAt: null, deliveredAt: null,
  receipts: [{ id: "receipt-1", quantity: 2, location: "Receiving shelf A", receivedAt: "2026-10-15T12:00:00Z", partInstanceIds: ["part-1", "part-2"] }],
};

beforeEach(() => jest.mocked(requestItem).mockReset());

describe("purchase receiving UI", () => {

  it("finds a shipment by either identifier and refuses to receive it without durable browser storage", async () => {
    const shipment = { ...item, title: "Bearing 2", trackingNumber: "BOX-901" };
    const unlisted = { ...item, id: "other", title: "bearing 10", purchaseOrderNumber: "PO-2", quantity: null };
    const orders = [unlisted, shipment];
    const context = { tasksById: {}, vendorsById: {} };
    expect(filterPurchaseItems(orders, { quantity: ["Quantity not listed"] }, context)).toEqual([unlisted]);
    const sorted = sortPurchaseItems(orders, "item", "ascending", context);
    expect(searchPurchases(sorted, "bearing", context)).toEqual([shipment, unlisted]);
    expect(orders).toEqual([unlisted, shipment]);
    const matches = searchPurchases(sorted, "  po-1  ", context);
    expect(matches).toEqual([shipment]);
    expect(searchPurchases(orders, "box-901", context)).toEqual(matches);
    const scanned = slipMatches("BOX-901\nBearing 2 Qty 2", orders, new Set());
    expect(scanned.map(row => row.item)).toEqual(matches);
    expect(scanned[0].quantity).toBe("2");
    expect(slipMatches("Bearing 2 Qty 2", [shipment, { ...item, title: "Bearing", id: "similar" }], new Set())
      .map(row => row.quantity)).toEqual(["", ""]);
    expect(slipMatches("PO-1", orders, new Set([shipment.id]))).toEqual([]);
    expect(slipMatches("PO-1", [shipment, { ...item, id: "other" }], new Set())
      .map(row => row.quantity)).toEqual(["", ""]);
    expect(slipMatches("PO-1\nBearing 2 Qty 1\nShim Qty 2", [shipment, { ...item, title: "Shim", id: "shim" }], new Set())
      .map(row => row.quantity)).toEqual(["1", "2"]);
    expect(slipMatches("PO-222\nBearing 2 Qty 1", [shipment], new Set())[0].quantity).toBe("");
    expect(slipMatches("1.2 inch tube Qty 2", [{ ...shipment, title: "1/2 inch tube" }], new Set())[0].quantity).toBe("");
    for (const suffix of ["Qty 2\nShipped 1", "Qty 1\nQty per pack 25", "Qty 2 Backordered 1", "Qty 1 pack of 25", "Qty 1\nPack of 25", "Qty 1 (25/ct)", "Qty 1 x 25", "Qty .1", "Qty -2", "Qty 3", "Qty 1.5", "Qty 1 Shipped 2", "Qty 1\nBearing 2 Qty 2"]) {
      expect(slipMatches("Bearing 2 " + suffix, [{ ...shipment, partDefinitionId: "part" }], new Set())[0].quantity).toBe("");
    }

    const reportError = jest.fn();
    const write = jest.fn();
    const outcome = await submitPersistedPurchaseReceipt({
      storage: { getItem: () => null, setItem: () => { throw new Error("quota"); } },
      scope: "account/project/season",
      itemId: matches[0].id,
      payload: { operationId: "not-sent", quantity: 1, location: "Shelf A" },
      write,
      refresh: async () => undefined,
      acknowledge: jest.fn(),
      hasReceipt: () => false,
      reportError,
    });
    expect(outcome).toBe("not-sent");
    expect(write).not.toHaveBeenCalled();
    expect(requestItem).not.toHaveBeenCalled();
    expect(reportError).toHaveBeenCalledWith(expect.stringContaining("save this receipt safely"));
  });

  it("counts an acknowledged receipt once and preserves event holds when planning the balance", async () => {
    const write = jest.fn().mockRejectedValue(new Error("connection lost"));
    const refresh = jest.fn().mockResolvedValue(true);
    const acknowledge = jest.fn();
    const reportError = jest.fn();
    const outcome = await submitPurchaseReceipt({ write, refresh, acknowledge, hasReceipt: () => true, reportError });
    expect(outcome).toBe("recorded");
    expect(write).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(acknowledge).toHaveBeenCalledTimes(1);
    expect(reportError).not.toHaveBeenCalled();
    const retry = { write, refresh, acknowledge, hasReceipt: () => false, reportError, retainUnknownOnRejection: true };
    expect(await submitPurchaseReceipt(retry)).toBe("unknown");
    for (const message of ["Use the existing stock location.", "Receive this material at its existing stock location."]) {
      write.mockRejectedValueOnce(Object.assign(new Error(message), { statusCode: 409 }));
      expect(await submitPurchaseReceipt(retry)).toBe("location-rejected");
    }
    write.mockRejectedValueOnce(Object.assign(new Error("Conflicting receipt replay."), { statusCode: 409 }));
    expect(await submitPurchaseReceipt(retry)).toBe("unknown");
    write.mockRejectedValueOnce(Object.assign(new Error("Purchase not ordered or receipt exceeds remaining quantity."), { statusCode: 409 }));
    expect(await submitPurchaseReceipt(retry)).toBe("rejected");
    expect(acknowledge).toHaveBeenCalledTimes(1);
    const material: MaterialRecord = {
      id: "belts", name: "Drive belt", category: "other", unit: "belts", onHandQuantity: 3,
      reorderPoint: 0, location: "pit", preferredVendorId: null, notes: "",
    };
    const long = { ...material, id: "mat-socket-1032", name: "10-32 x 2 in socket head screw", unit: "each", onHandQuantity: 68 };
    const short = { ...long, id: "mat-button-1032", name: "10-32 x 1/2 in button head screw", onHandQuantity: 10 };
    const screws = { ...item, materialId: long.id, quantity: 50, receipts: [] };
    const stock = [short, long];
    expect(planFromSheet(short.name + "\t5\teach\r\n" + long.name + "\t20", stock, {}).quantities)
      .toEqual({ [short.id]: "5", [long.id]: "20" });
    for (const line of [short.name + "\t1", long.name + "\t0.5", long.name + "\t2\tpack", "screw\t5"]) {
      expect(planFromSheet(short.name + "\t5\n" + line, stock, {}).quantities).toEqual({});
    }
    expect(planFromSheet(short.name + "\t5", stock, { [short.id]: "3" }).problems).toHaveLength(1);
    const date = "2026-12-04";
    const sharedDemand = [{ label: "Pit", day: date, quantity: "0.5" }];
    expect(materialSupplyPlan(short, [], 2, 5.5, date, false, 0).demand).toBeNull();
    expect(materialSupplyPlan(short, [], 1, 10, date, false, 0, sharedDemand)).toMatchObject({ demand: null, schedule: [] });
    expect(materialSupplyPlan({ ...short, reorderPoint: 0.5 }, [], 1, 10, date, true, 0).shortNow).toBe(1);
    expect(materialSupplyPlan(short, [], 1, 11, date, false, 0).shortNow).toBe(1);
    expect(materialSupplyPlan({ ...short, unit: "ft" }, [], 1, 10.5, date, false, 0, sharedDemand).shortNow).toBe(1);
    expect(receiptPreview(item, stock, "1", null).unit).toBe("units (no stock change)");
    expect(receiptPreview(screws, stock, "0.5", null)).toMatchObject({ valid: false, unit: "each", after: null });
    expect(receiptPreview(screws, [{ ...long, unit: "ft" }], "0.5", null)).toMatchObject({ valid: true, after: 68.5 });
    const line = { ...screws, title: "Socket screws" };
    expect(slipMatches("Socket screws Qty 0.5", [line], new Set(), stock)[0].quantity).toBe("");
    const scannedCount = (title: string) => slipMatches(title + " Qty 25", [{ ...screws, title }], new Set(), stock)[0].quantity;
    expect(scannedCount(long.name)).toBe("25");
    expect(scannedCount(short.name)).toBe("25");
    expect(scannedCount("M3 × 8 mm screw")).toBe("25");
    for (const title of [long.name + " 25-pack", long.name + " 2 x 25", "2 x 25 socket screws", "10-32 x 25 screws"]) {
      expect(scannedCount(title)).toBe("");
    }
    const pack = receiptPreview(screws, stock, "1", "25");
    expect(pack).toMatchObject({ stock: long, quantity: 25, after: 93, outstanding: 25, valid: true });
    expect(pack).toEqual(receiptPreview(screws, stock, "25", null));
    expect(stock.map(row => row.onHandQuantity)).toEqual([10, 68]);
    for (const [count, size] of [["3", "25"], ["1.5", "2"], ["1", ""], ["1", "1.5"]]) {
      expect(receiptPreview(screws, stock, count, size)).toMatchObject({ valid: false, after: null });
    }
    expect(receiptPreview(screws, [short], "1", "25").valid).toBe(false);
    expect(receiptPreview(screws, [{ ...long, onHandQuantity: null }], "1", "25").after).toBeNull();
    const order = {
      ...item, materialId: material.id, quantity: 6, expectedDeliveryDate: "2026-12-04",
    };
    expect(materialSupplyPlan(material, [order], 1, 4, "2026-12-04", false, 8)).toMatchObject({
      available: 0, uncoveredHolds: 5, shortNow: 9, incoming: 4, afterOrders: 5,
    });
    const pending: PurchaseItemRecord = { ...order, id: "request", orderStatus: "not-ordered", approvalStatus: "pending", quantity: 3, receipts: [] };
    const planWith = (quantity: number | null) => materialSupplyPlan(material, [order, { ...pending, quantity }], 1, 4, "2026-12-04", false, 8);
    expect(materialSupplyPlan(material, [{ ...order, sourceReference: "Archive" }], 1, 4, "2026-12-04", false, 8).requestQuantity).toBe(9);
    expect(planWith(3)).toMatchObject({ afterOrders: 5, requestQuantity: 2 });
    expect(planWith(5).requestQuantity).toBe(0);
    expect(additionalPurchase(15, [{ order: pending, remaining: 10 }], true)).toBe(5);
    expect(planWith(null).requestQuantity).toBeNull();
    expect(materialSupplyPlan(short, [], 1, 40, "", false, 0).requestQuantity).toBe(30);
    const partial = { ...order, quantity: 2.123456789123 };
    expect(receiptBalance({ ...partial, approvalStatus: "pending" }).outstanding).toBe(false);
    expect(receiptBalance({ ...partial, sourceReference: "archive" }).outstanding).toBe(false);
    const balance = receiptBalance(partial);
    expect(balance.remaining).toBe(0.123456789123);
    expect(isValidReceiptQuantity(0.123456789123, balance.remaining!, false)).toBe(true);
    expect(isValidReceiptQuantity(0.0000000000001, balance.remaining!, false)).toBe(false);
    expect(receiptBalance({ ...partial, receipts: [...item.receipts!, { ...item.receipts![0], quantity: 0.123456789123 }] }).outstanding).toBe(false);
    const shared = (delivery: string, received: number) => materialSupplyPlan(
      { ...material, onHandQuantity: 8 + received, reorderPoint: 1 },
      [{ ...order, quantity: 5, expectedDeliveryDate: delivery, receipts: [{ ...item.receipts![0], quantity: received }] }],
      1, 6, "2026-12-03", true, 2, [{ label: "Elevator", day: "2026-12-05", quantity: "5" }]);
    expect(shared("2026-12-04", 2).schedule).toMatchObject([
      { day: "2026-12-03", cumulative: 6, incoming: 0, short: 0 },
      { day: "2026-12-05", cumulative: 11, incoming: 3, short: 1 },
    ]);
    expect(shared("2026-12-07", 2).afterOrders).toBe(4);
    expect(shared("2026-12-04", 5).afterOrders).toBe(1);
    write.mockRejectedValueOnce(Object.assign(new Error("Enter a whole number of stock units."), { statusCode: 400 }));
    expect(await submitPurchaseReceipt(retry)).toBe("rejected");
  });
});
