import { receiptBalance } from "../purchases/submitPurchaseReceipt";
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

// A sheet describes demand only. Never infer a size, convert packs or overwrite a manual line.
export function planFromSheet(text: string, materials: MaterialRecord[], existing: Record<string, string>) {
  const problems: string[] = [];
  const additions = new Map<string, string>();
  for (const [index, row] of text.split(/\r?\n/).entries()) {
    if (!row.trim()) continue;
    const cells = row.split("\t").map(cell => cell.trim());
    const [name, quantity, unit] = cells;
    const matches = materials.filter(item => item.name.trim() === name);
    const item = matches[0];
    const amount = Number(quantity);
    const prefix = "Row " + (index + 1) + " · ";
    if (!name || matches.length !== 1) problems.push(prefix + "Use a unique material name.");
    else if (cells.length > 3 || (unit && unit !== item.unit)) problems.push(prefix + "Expected quantity in " + item.unit + ".");
    else if (Object.hasOwn(existing, item.id) || additions.has(item.id)) problems.push(prefix + "Already in plan or repeated.");
    else if (!/^(?:\d+\.?\d*|\.\d+)$/.test(quantity) || !Number.isFinite(amount) || ledgerQuantity(amount) !== amount ||
      amount <= 0 || (wholeUnits(item.unit) && !Number.isSafeInteger(amount))) {
      problems.push(prefix + "Check the quantity in " + item.unit + ".");
    } else additions.set(item.id, String(amount));
  }
  return { problems, quantities: problems.length ? {} : Object.fromEntries(additions) };
}

export function openMaterialOrders(material: MaterialRecord, purchases: PurchaseItemRecord[]) {
  return purchases.flatMap(order => {
    if (order.sourceReference || order.materialId !== material.id || order.kind !== "cots-goods" || order.partDefinitionId ||
      order.approvalStatus === "rejected" || order.orderStatus === "cancelled") return [];
    const { remaining } = receiptBalance(order);
    return remaining === 0 ? [] : [{ order, remaining }];
  });
}

export function additionalPurchase(shortage: number | null, pending: ReturnType<typeof openMaterialOrders>, discrete: boolean) {
  if (shortage === null || pending.some(row => row.remaining === null)) return null;
  const gap = ledgerQuantity(shortage - pending.reduce((sum, row) => sum + (row.remaining ?? 0), 0));
  return Math.max(0, discrete ? Math.ceil(gap) : gap);
}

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
  const open = openMaterialOrders(material, purchases);
  for (const { order, remaining } of open) {
    if (order.orderStatus === "not-ordered") continue;
    const day = deliveryDay(order.expectedDeliveryDate);
    if (!day || remaining === null) {
      unconfirmed++;
    } else if (day <= cutoff) {
      dueOrders.push({ id: order.id, title: order.title, day, remaining });
    }
  }
  const incoming = ledgerQuantity(dueOrders.reduce((total, order) => total + order.remaining, 0));
  // Existing requests reduce what we should ask for, but only dated deliveries count toward readiness.
  const pending = open.filter(({ order }) => !dueOrders.some(due => due.id === order.id));
  const afterOrders = shortage(demand, incoming);
  const requestQuantity = additionalPurchase(afterOrders, pending, discrete);
  let cumulative = 0;
  const schedule = valid && extra.length ? days.map(day => {
    const due = requests.filter(row => row.day === day);
    cumulative = ledgerQuantity(cumulative + due.reduce((sum, row) => sum + ledgerQuantity(Number(row.quantity)), 0));
    const received = ledgerQuantity(dueOrders.reduce((sum, order) => sum + (order.day <= day ? order.remaining : 0), 0));
    const short = shortage(cumulative, received);
    return { day, due, cumulative, incoming: received, short };
  }) : [];
  return {
    pending, requestQuantity, discrete, schedule, cutoff, demand: valid ? demand : null, shortNow: shortage(demand), available, uncoveredHolds, dueOrders, incoming, unconfirmed,
    afterOrders,
  };
}
