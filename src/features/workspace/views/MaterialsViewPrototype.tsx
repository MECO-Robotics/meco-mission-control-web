import {
  PrototypeSurface,
  PrototypeTable,
} from "@/features/workspace/shared/loading/PrototypePrimitives";
import { MATERIALS_GRID_TEMPLATE } from "./materials/materialsTableLayout";

export function MaterialsViewPrototype() {
  return (
    <PrototypeSurface className="materials-prototype">
      <PrototypeTable
        cells={["primary", "line", "line", "line", "line", "status"]}
        columns={MATERIALS_GRID_TEMPLATE}
      />
    </PrototypeSurface>
  );
}
