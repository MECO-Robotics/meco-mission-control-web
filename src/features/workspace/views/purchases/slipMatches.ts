import type { PurchaseItemRecord } from "@/types/recordsInventory";
import { isDiscretePurchaseReceipt, isValidReceiptQuantity, receiptBalance } from "./submitPurchaseReceipt";

function words(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function slipMatches(text: string, items: PurchaseItemRecord[], acknowledged: Set<string>) {
  const lines = text.split(/\r?\n/);
  const searchable = lines.map(line => ` ${words(line)} `);
  const candidates = items.flatMap(item => {
    const { remaining, outstanding } = receiptBalance(item);
    if (!outstanding || remaining === null || acknowledged.has(item.id)) return [];
    const matches = (value: string | null) => {
      const key = words(value ?? "");
      return key.length >= 4 && searchable.some(line => line.includes(` ${key} `));
    };
    const title = matches(item.title);
    const reference = matches(item.trackingNumber) || matches(item.purchaseOrderNumber);
    if (!title && !reference) return [];
    // Never borrow a quantity from another line or a shared order identifier.
    const rows = title ? lines.filter((_, i) => searchable[i].includes(` ${words(item.title)} `)) : [];
    const quantities = rows.length === 1 ? [...rows[0].matchAll(/\b(?:qty|quantity|shipped)\s*[:#]?\s*(\d+(?:\.\d+)?)(?=\s|$)/gi)] : [];
    const value = Number(quantities[0]?.[1]);
    const continuation = rows.length === 1 ? lines.slice(lines.indexOf(rows[0]) + 1).find(line => line.trim()) : "";
    const packaging = /\b(?:packs?|packages?|pkgs?|pks?|boxes|box|cases?|cartons?|bags?|sets?|bundles?)\b|\d\s*(?:pk|pack|[x×]\s*\d|\/?\s*ct\b)/i;
    const packaged = packaging.test(rows[0] ?? "") ||
      (!!continuation && !/\b(?:qty|quantity|shipped)\b/i.test(continuation) &&
        (packaging.test(continuation) || /^\s*[x×]\s*\d/i.test(continuation)));
    const quantity = !packaged && quantities.length === 1 && isValidReceiptQuantity(value, remaining, isDiscretePurchaseReceipt(item)) ? String(value) : "";
    return [{ item, quantity, reference, row: rows.length === 1 ? rows[0] : "" }];
  });
  // Overlapping product names can match the same line on two orders.
  const seen = new Map<string, number>();
  for (const { row } of candidates) if (row) seen.set(row, (seen.get(row) ?? 0) + 1);
  for (const match of candidates) if (seen.get(match.row) !== 1) match.quantity = "";
  return candidates.sort((a, b) => Number(b.reference) - Number(a.reference));
}
