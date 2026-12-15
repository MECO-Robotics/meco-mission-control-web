import type { MaterialRecord, PurchaseItemRecord } from "@/types/recordsInventory";

// The platform material ledger and purchase receipts retain twelve fractional digits.
function ledgerQuantity(value: number) {
  return Number(value.toFixed(12));
}

function deliveryDay(value: string | null) {
  if (!value || !/^\d{4}-\d\d-\d\d(?:$|T)/.test(value)) return null;
  const day = value.slice(0, 10);
  const time = Date.parse(value);
  const midnight = Date.parse(day);
  return Number.isFinite(time) && Number.isFinite(midnight) && new Date(midnight).toISOString().startsWith(day) ? day : null;
}

export function materialSupplyPlan(material: MaterialRecord, purchases: PurchaseItemRecord[], builds: number, perBuild: number, neededBy: string, keepReserve: boolean, held: number) {
  const demand = ledgerQuantity(builds * perBuild);
  const valid = Number.isSafeInteger(builds) && builds > 0 && Number.isFinite(demand) && demand > 0;
  const reserve = keepReserve ? material.reorderPoint : 0;
  const balance = material.onHandQuantity === null ? null : ledgerQuantity(material.onHandQuantity - held);
  const available = balance === null ? null : Math.max(0, balance);
  const uncoveredHolds = balance === null ? null : Math.max(0, -balance);
  const shortNow = valid && balance !== null && reserve !== null
    ? Math.max(0, ledgerQuantity(demand + reserve - balance))
    : null;

  const dueOrders = [];
  let unconfirmed = 0;
  for (const order of purchases) {
    if (order.materialId !== material.id || order.partDefinitionId !== null || order.kind !== "cots-goods" ||
        !["ordered", "shipped", "delivered"].includes(order.orderStatus)) continue;
    const received = (order.receipts ?? []).reduce((total, receipt) => total + receipt.quantity, 0);
    const remaining = order.quantity === null ? null : ledgerQuantity(order.quantity - received);
    if (remaining !== null && remaining <= 0) continue;
    const day = deliveryDay(order.expectedDeliveryDate);
    if (!day || remaining === null) {
      unconfirmed++;
    } else if (day <= neededBy) {
      dueOrders.push({ id: order.id, title: order.title, day, remaining });
    }
  }
  const incoming = ledgerQuantity(dueOrders.reduce((total, order) => total + order.remaining, 0));
  return {
    demand: valid ? demand : null, shortNow, available, uncoveredHolds, dueOrders, incoming, unconfirmed,
    afterOrders: shortNow === null ? null : Math.max(0, ledgerQuantity(shortNow - incoming)),
  };
}
