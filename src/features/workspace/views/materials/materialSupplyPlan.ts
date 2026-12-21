import { wholeUnits } from "@/lib/stockUnits";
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

export interface Demand { label: string; day: string; quantity: string }

export function materialSupplyPlan(material: MaterialRecord, purchases: PurchaseItemRecord[], builds: number, perBuild: number, neededBy: string, keepReserve: boolean, held: number, extra: Demand[] = []) {
  const requests = [{ label: "Builds", day: neededBy, quantity: String(builds * perBuild) }, ...extra];
  const demand = ledgerQuantity(requests.reduce((sum, row) => sum + ledgerQuantity(Number(row.quantity)), 0));
  const discrete = wholeUnits(material.unit);
  const validCounts = !discrete || (Number.isSafeInteger(perBuild) && Number.isSafeInteger(demand) &&
    extra.every(row => Number.isSafeInteger(Number(row.quantity))));
  const valid = validCounts && Number.isFinite(demand) && Number.isSafeInteger(builds) && builds > 0 && requests.every(row =>
    row.label.trim() && (!extra.length || deliveryDay(row.day)) && Number.isFinite(Number(row.quantity)) && ledgerQuantity(Number(row.quantity)) > 0);
  const days = [...new Set(requests.map(row => row.day))].sort();
  const cutoff = days[days.length - 1];
  const reserve = keepReserve ? material.reorderPoint : 0;
  const balance = material.onHandQuantity === null ? null : ledgerQuantity(material.onHandQuantity - held);
  const available = balance === null ? null : Math.max(0, balance);
  const uncoveredHolds = balance === null ? null : Math.max(0, -balance);
  function shortage(required: number, arriving = 0) {
    if (!valid || balance === null || reserve === null) return null;
    const gap = Math.max(0, ledgerQuantity(required + reserve - balance - arriving));
    return discrete ? Math.ceil(gap) : gap;
  }

  const dueOrders: { id: string; title: string; day: string; remaining: number }[] = [];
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
    } else if (day <= cutoff) {
      dueOrders.push({ id: order.id, title: order.title, day, remaining });
    }
  }
  const incoming = ledgerQuantity(dueOrders.reduce((total, order) => total + order.remaining, 0));
  let cumulative = 0;
  const schedule = valid && extra.length ? days.map(day => {
    const due = requests.filter(row => row.day === day);
    cumulative = ledgerQuantity(cumulative + due.reduce((sum, row) => sum + ledgerQuantity(Number(row.quantity)), 0));
    const received = ledgerQuantity(dueOrders.reduce((sum, order) => sum + (order.day <= day ? order.remaining : 0), 0));
    const short = shortage(cumulative, received);
    return { day, due, cumulative, incoming: received, short };
  }) : [];
  return {
    discrete, schedule, cutoff, demand: valid ? demand : null, shortNow: shortage(demand), available, uncoveredHolds, dueOrders, incoming, unconfirmed,
    afterOrders: shortage(demand, incoming),
  };
}
