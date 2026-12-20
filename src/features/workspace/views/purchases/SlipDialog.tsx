import { PhotoTextField } from "../../shared/media/PhotoTextField";
import { ModalDialog } from "@/components/ModalDialog";
import type { PurchaseItemRecord } from "@/types/recordsInventory";
import { slipMatches } from "./slipMatches";

interface Props {
  items: PurchaseItemRecord[];
  acknowledged: Set<string>;
  onReceive: (item: PurchaseItemRecord, quantity: string) => void;
  onClose: () => void;
}

export function SlipDialog({ items, acknowledged, onReceive, onClose }: Props) {
  return <ModalDialog label="Scan packing slip" onClose={onClose} dismissOnBackdrop>
    <div className="modal-card">
      <div className="panel-header compact-header"><h2>Scan packing slip</h2><button type="button" className="secondary-action" onClick={onClose}>Close</button></div>
      <PhotoTextField label="Packing slip photo">{text => {
        const matches = slipMatches(text, items, acknowledged);
        if (!matches.length) return <p role="status">No matching outstanding purchases in this view. Check filters or use Receive manually.</p>;
        return <>
          <p role="status">Check the item and quantity before recording.</p>
          {matches.map(({ item, quantity, row }) => <button className="secondary-action" type="button" key={item.id} onClick={() => onReceive(item, quantity)}>
            Review {item.title} · {item.purchaseOrderNumber || item.trackingNumber || item.id} · {quantity ? `Qty ${quantity}` : "Enter quantity"}
            {row && <small>Read: {row}</small>}
          </button>)}
        </>;
      }}</PhotoTextField>
    </div>
  </ModalDialog>;
}
