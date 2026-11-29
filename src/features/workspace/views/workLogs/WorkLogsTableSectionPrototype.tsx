import {
  PrototypeSurface,
  PrototypeTable,
} from "@/features/workspace/shared/loading/PrototypePrimitives";
import { GRID_TEMPLATE } from "./workLogsTableLayout";

export function WorkLogsTableSectionPrototype() {
  return (
    <PrototypeSurface className="worklogs-prototype worklogs-prototype-logs">
      <PrototypeTable
        cells={["primary", "primary", "line", "line"]}
        columns={GRID_TEMPLATE}
      />
    </PrototypeSurface>
  );
}
