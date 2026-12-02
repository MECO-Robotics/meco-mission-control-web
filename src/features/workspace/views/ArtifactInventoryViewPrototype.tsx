import {
  PrototypeSurface,
  PrototypeTable,
} from "@/features/workspace/shared/loading/PrototypePrimitives";
import { ARTIFACT_GRID_TEMPLATE } from "./artifacts/artifactInventoryModel";

export function ArtifactInventoryViewPrototype() {
  return (
    <PrototypeSurface className="documents-prototype">
      <PrototypeTable
        cells={["primary", "line", "status", "line", "line"]}
        columns={ARTIFACT_GRID_TEMPLATE}
      />
    </PrototypeSurface>
  );
}
