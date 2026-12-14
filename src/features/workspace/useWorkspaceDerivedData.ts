import { useMemo } from "react";

import type { BootstrapPayload } from "@/types/bootstrap";
import { indexRecordsById } from "@/lib/recordIds";

export function useWorkspaceDerivedData(bootstrap: BootstrapPayload) {
  const membersById = useMemo(() => indexRecordsById(bootstrap.members), [bootstrap.members]);
  const subsystemsById = useMemo(() => indexRecordsById(bootstrap.subsystems), [bootstrap.subsystems]);
  const workTypesById = useMemo(() => indexRecordsById(bootstrap.workTypes), [bootstrap.workTypes]);
  const mechanismsById = useMemo(() => indexRecordsById(bootstrap.mechanisms), [bootstrap.mechanisms]);
  const partDefinitionsById = useMemo(
    () => indexRecordsById(bootstrap.partDefinitions),
    [bootstrap.partDefinitions],
  );
  return {
    workTypesById,
    mechanismsById,
    membersById,
    partDefinitionsById,
    subsystemsById,
  };
}
