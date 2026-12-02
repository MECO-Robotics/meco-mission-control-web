import {
  PrototypeSurface,
  PrototypeTable,
} from "@/features/workspace/shared/loading/PrototypePrimitives";
import { PURCHASE_GRID_TEMPLATE } from "./purchases/purchaseTableLayout";

export function PurchasesViewPrototype() {
  return (
    <PrototypeSurface className="purchases-prototype">
      <PrototypeTable
        cells={["primary", "line", "line", "line", "status", "status", "line"]}
        columns={PURCHASE_GRID_TEMPLATE}
      />
    </PrototypeSurface>
  );
}
