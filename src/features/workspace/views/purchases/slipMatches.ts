import type { MaterialRecord, PurchaseItemRecord } from "@/types/recordsInventory";
import { isDiscretePurchaseReceipt, isValidReceiptQuantity, receiptBalance, receiptStock } from "./submitPurchaseReceipt";

function words(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function slipMatches(text: string, items: PurchaseItemRecord[], acknowledged: Set<string>, materials: MaterialRecord[] = []) {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const searchable = lines.map(line => ` ${words(line)} `);
  // Candidate search tolerates OCR punctuation loss. Quantity suggestions must preserve dimensions.
  const exact = (text: string) => text.toLowerCase().trim().replace(/\s+/g, " ");
  const titles = new Set(items.map(item => exact(item.title)));
  const counts = lines.map(line => /^(.*?)\s+(?:qty|quantity|shipped)\s*[:#]?\s*(\d+(?:\.\d+)?)$/i.exec(line));
  const productRows = counts.map(count => count && titles.has(exact(count[1])) ? count : null);
  const recognizedBody = productRows.length > 0 && productRows.slice(1).every(Boolean);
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
    // Require exact product/count rows and at most one matching order header.
    // Extra text may carry a different shipped count or PO.
    const row = rows.length === 1 ? rows[0] : "";
    const header = lines.length > 1 && [item.trackingNumber, item.purchaseOrderNumber]
      .some(id => id && exact(id) === exact(lines[0]));
    const count = productRows[lines.indexOf(row)];
    const value = Number(count?.[2]);
    // A thread size followed by a measured length is not a pack multiplier.
    const packagingText = row.replace(/(\b(?:\d+-\d+|M\d+))\s*[x×]\s*(?=\d+(?:[./]\d+)?\s*(?:in|mm)\b)/i, "$1 ");
    const packaged = /\b(?:packs?|packages?|pkgs?|pks?|boxes|box|cases?|cartons?|bags?|sets?|bundles?|backordered)\b|\d\s*(?:pk|pack|[x×]\s*\d|\/?\s*ct\b)/i.test(packagingText);
    const quantity = recognizedBody && (productRows[0] || header) && count && exact(count[1]) === exact(item.title)
      && !packaged && isValidReceiptQuantity(value, remaining, isDiscretePurchaseReceipt(item, receiptStock(item, materials))) ? String(value) : "";
    return [{ item, quantity, reference, row }];
  });
  // Overlapping product names can match the same line on two orders.
  const seen = new Map<string, number>();
  for (const { row } of candidates) if (row) seen.set(row, (seen.get(row) ?? 0) + 1);
  for (const match of candidates) if (seen.get(match.row) !== 1) match.quantity = "";
  return candidates.sort((a, b) => Number(b.reference) - Number(a.reference));
}
