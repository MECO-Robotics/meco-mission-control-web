import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskPayload } from "@/types/payloads/task";
import { normalizeTaskTargetPayload, taskPartPlacement } from "./normalization";

export function setTaskSubsystem(
  payload: TaskPayload,
  bootstrap: BootstrapPayload,
  subsystemId: string,
): TaskPayload {
  if (subsystemId === (payload.subsystemIds[0] ?? "")) return payload;
  if (!subsystemId) {
    return { ...payload, subsystemIds: [], mechanismIds: [], partInstanceIds: [] };
  }

  if (!bootstrap.subsystems.some(item => item.id === subsystemId && item.projectId === payload.projectId)) return payload;
  const mechanismIds = payload.mechanismIds.filter(id =>
    bootstrap.mechanisms.some(item => item.id === id && item.subsystemId === subsystemId),
  );
  const partInstanceIds = payload.partInstanceIds.filter(id =>
    bootstrap.partInstances.some(part => part.id === id && taskPartPlacement(part).subsystemId === subsystemId),
  );

  return normalizeTaskTargetPayload(payload, bootstrap, {
    subsystemIds: [subsystemId],
    mechanismIds,
    partInstanceIds,
  });
}

export function removeTaskMechanism(
  payload: TaskPayload,
  mechanismId: string,
  partsById: Record<string, BootstrapPayload["partInstances"][number]>,
): TaskPayload {
  // Any remaining child would imply this mechanism again when saved.
  return {
    ...payload,
    mechanismIds: payload.mechanismIds.filter(id => id !== mechanismId),
    partInstanceIds: payload.partInstanceIds.filter(id => {
      const part = partsById[id];
      return !part || taskPartPlacement(part).mechanismId !== mechanismId;
    }),
  };
}
