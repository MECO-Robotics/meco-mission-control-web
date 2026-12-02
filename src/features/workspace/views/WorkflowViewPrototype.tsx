import {
  PrototypeSurface,
  PrototypeTable,
} from "@/features/workspace/shared/loading/PrototypePrimitives";
import { WORKFLOW_GRID_TEMPLATE } from "./subsystems/subsystemsViewTypes";

export function WorkflowViewPrototype() {
  return (
    <PrototypeSurface className="workflow-prototype">
      <PrototypeTable
        cells={["primary", "line", "line", "line"]}
        columns={WORKFLOW_GRID_TEMPLATE}
      />
    </PrototypeSurface>
  );
}
