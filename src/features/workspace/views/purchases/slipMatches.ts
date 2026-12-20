import type { PurchaseItemRecord } from "@/types/recordsInventory";
import { isDiscretePurchaseReceipt, isValidReceiptQuantity, receiptBalance } from "./submitPurchaseReceipt";

function words(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function slipMatches(text: string, items: PurchaseItemRecord[], acknowledged: Set<string>) {
  const lines = text.split(/\r?\n/);
  const searchable = lines.map(line => ` ${words(line)} `);
  return items.flatMap(item => {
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
    const quantities = rows.length === 1 ? [...rows[0].matchAll(/\b(?:qty|quantity|shipped)\s*[:.#-]?\s*(\d+(?:\.\d+)?)(?=\s|$)/gi)] : [];
    const value = Number(quantities[0]?.[1]);
    const quantity = quantities.length === 1 && isValidReceiptQuantity(value, remaining, isDiscretePurchaseReceipt(item)) ? String(value) : "";
    return [{ item, quantity, reference, row: rows.length === 1 ? rows[0] : "" }];
  }).sort((a, b) => Number(b.reference) - Number(a.reference));
}
