import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskPayload } from "@/types/payloads/task";
import { createLookupById, uniqueIds } from "../internal";

type Targets = Pick<TaskPayload, "subsystemIds" | "mechanismIds" | "partInstanceIds">;

export function resolveTaskTargetIds(bootstrap: BootstrapPayload, targets: Targets): Targets {
  const partsById = createLookupById(bootstrap.partInstances);
  const mechanismsById = createLookupById(bootstrap.mechanisms);
  const partInstanceIds = uniqueIds(targets.partInstanceIds);
  const parts = partInstanceIds.flatMap(id => partsById[id] ?? []);
  const mechanismIds = uniqueIds([...targets.mechanismIds, ...parts.map(part =>
    part.location.kind === "installed" ? part.location.mechanismId : part.intendedMechanismId)]);
  const subsystemIds = uniqueIds([...targets.subsystemIds, ...mechanismIds.map(id => mechanismsById[id]?.subsystemId),
    ...parts.map(part => part.location.kind === "installed" ? part.location.subsystemId : part.intendedSubsystemId)]);
  return { partInstanceIds, mechanismIds, subsystemIds };
}

export function normalizeTaskTargetPayload(payload: TaskPayload, bootstrap: BootstrapPayload, targets: Targets) {
  return { ...payload, ...resolveTaskTargetIds(bootstrap, targets) };
}
