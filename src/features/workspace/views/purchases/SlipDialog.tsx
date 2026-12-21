import { PhotoTextField } from "../../shared/media/PhotoTextField";
import { ModalDialog } from "@/components/ModalDialog";
import type { MaterialRecord, PurchaseItemRecord } from "@/types/recordsInventory";
import { slipMatches } from "./slipMatches";

// Keep only recognized matches while this dialog is open. Receipt counts invalidate
// even partial deliveries after refresh so the same slip cannot suggest them twice.
export type SlipLines = ReturnType<typeof slipMatches>;

interface Props {
  lines: SlipLines;
  onLines: (lines: SlipLines) => void;
  items: PurchaseItemRecord[];
  materials: MaterialRecord[];
  acknowledged: Set<string>;
  onReceive: (item: PurchaseItemRecord, quantity: string) => void;
  onClose: () => void;
}

export function SlipDialog({ materials, items, lines, onLines, acknowledged, onReceive, onClose }: Props) {
  const review = (matches: SlipLines) => <>
    <p role="status">Check the order and quantity. Scans include purchases hidden by list filters.</p>
    {matches.map(({ item, quantity, row }) => <button className="secondary-action" type="button" key={item.id} onClick={() => {
      onLines(matches);
      onReceive(item, quantity);
    }}>
      Review {item.title} · {item.purchaseOrderNumber || item.trackingNumber || item.id} · {quantity ? `Qty ${quantity}` : "Enter quantity"}
      {row && <small>Read: {row}</small>}
    </button>)}
  </>;
  const remaining = lines.flatMap(line => {
    const item = items.find(current => current.id === line.item.id);
    if (!item || acknowledged.has(item.id) || item.quantity !== line.item.quantity ||
        item.purchaseOrderNumber !== line.item.purchaseOrderNumber || item.trackingNumber !== line.item.trackingNumber ||
        item.approvalStatus !== line.item.approvalStatus || item.orderStatus !== line.item.orderStatus || item.materialId !== line.item.materialId ||
        item.partDefinitionId !== line.item.partDefinitionId || item.title !== line.item.title ||
        item.receipts?.length !== line.item.receipts?.length) return [];
    return [{ ...line, item }];
  });
  return <ModalDialog label="Scan packing slip" onClose={onClose} dismissOnBackdrop>
    <div className="modal-card stock-dialog">
      <div className="panel-header compact-header"><h2>Scan packing slip</h2><button type="button" className="secondary-action" onClick={onClose}>Close</button></div>
      {lines.length ? <>
        {remaining.length ? review(remaining) : <p role="status">No unchanged matches left on this slip.</p>}
        <button className="secondary-action" type="button" onClick={() => onLines([])}>Scan another slip</button>
      </> : <PhotoTextField label="Packing slip photo">{text => {
        const matches = slipMatches(text, items, acknowledged, materials);
        return matches.length ? review(matches) :
          <p role="status">No matching outstanding purchases in this workspace. Use Receive manually.</p>;
      }}</PhotoTextField>}
    </div>
  </ModalDialog>;
}
