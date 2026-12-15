import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskPayload } from "@/types/payloads/task";
import { indexRecordsById, uniqueIds } from "@/lib/recordIds";

type Targets = Pick<TaskPayload, "subsystemIds" | "mechanismIds" | "partInstanceIds">;

export function taskPartPlacement(part: BootstrapPayload["partInstances"][number]) {
  return part.location.kind === "installed"
    ? part.location
    : { subsystemId: part.intendedSubsystemId, mechanismId: part.intendedMechanismId };
}

export function resolveTaskTargetIds(bootstrap: BootstrapPayload, targets: Targets): Targets {
  const partsById = indexRecordsById(bootstrap.partInstances);
  const mechanismsById = indexRecordsById(bootstrap.mechanisms);
  const partInstanceIds = uniqueIds(targets.partInstanceIds);
  const placements = partInstanceIds.flatMap(id => partsById[id] ?? []).map(taskPartPlacement);
  const mechanismIds = uniqueIds([...targets.mechanismIds, ...placements.map(part => part.mechanismId)]);
  const subsystemIds = uniqueIds([...targets.subsystemIds, ...mechanismIds.map(id => mechanismsById[id]?.subsystemId),
    ...placements.map(part => part.subsystemId)]);
  return { partInstanceIds, mechanismIds, subsystemIds };
}

export function normalizeTaskTargetPayload(payload: TaskPayload, bootstrap: BootstrapPayload, targets: Targets) {
  return { ...payload, ...resolveTaskTargetIds(bootstrap, targets) };
}
