import {
  PrototypeSurface,
  PrototypeTable,
} from "@/features/workspace/shared/loading/PrototypePrimitives";
import { PART_DEFINITION_GRID_TEMPLATE } from "./parts/partsViewTypes";

export function PartsViewPrototype() {
  return (
    <PrototypeSurface className="parts-prototype">
      <PrototypeTable
        cells={["primary", "line", "line", "line", "line", "line"]}
        columns={PART_DEFINITION_GRID_TEMPLATE}
      />
    </PrototypeSurface>
  );
}
