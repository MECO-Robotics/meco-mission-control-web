import { useMemo } from "react";

import type { BootstrapPayload } from "@/types/bootstrap";
import { indexRecordsById } from "@/features/workspace/shared/model/indexRecordsById";

export function useWorkspaceDerivedData(bootstrap: BootstrapPayload) {
  const students = useMemo(
    () =>
      bootstrap.members.filter(
        (member) => member.role === "student" || member.role === "lead",
      ),
    [bootstrap.members],
  );

  const rosterMentors = useMemo(
    () =>
      bootstrap.members.filter(
        (member) => member.role === "mentor" || member.role === "admin",
      ),
    [bootstrap.members],
  );

  const externalMembers = useMemo(
    () => bootstrap.members.filter((member) => member.role === "external"),
    [bootstrap.members],
  );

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
    externalMembers,
    mechanismsById,
    membersById,
    partDefinitionsById,
    rosterMentors,
    students,
    subsystemsById,
  };
}
