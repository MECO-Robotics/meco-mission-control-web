import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskPayload } from "@/types/payloads/task";
import { uniqueIds } from "@/lib/recordIds";
import { taskPartPlacement } from "./normalization";

export function taskSubsystemChildren(bootstrap: BootstrapPayload, subsystemIds: string[]) {
  const selected = new Set(subsystemIds);
  return {
    projectMechanisms: bootstrap.mechanisms.filter(item => selected.has(item.subsystemId)),
    projectPartInstances: bootstrap.partInstances.filter(part => selected.has(taskPartPlacement(part).subsystemId ?? "")),
  };
}

export function setTaskSubsystems(payload: TaskPayload, bootstrap: BootstrapPayload, selection: string[]): TaskPayload {
  const subsystemIds = uniqueIds(selection);
  if (!subsystemIds.length) return { ...payload, subsystemIds, mechanismIds: [], partInstanceIds: [] };
  if (subsystemIds.some(id => !payload.subsystemIds.includes(id) &&
    !bootstrap.subsystems.some(item => item.id === id && item.projectId === payload.projectId))) return payload;
  const removed = payload.subsystemIds.filter(id => !subsystemIds.includes(id));
  if (!removed.length) return { ...payload, subsystemIds };

  // Only detach children of removed branches. Unavailable records may belong to a retained branch.
  const { projectMechanisms, projectPartInstances } = taskSubsystemChildren(bootstrap, removed);
  const mechanisms = new Set(projectMechanisms.map(item => item.id));
  const parts = new Set(projectPartInstances.map(item => item.id));
  return {
    ...payload,
    subsystemIds,
    mechanismIds: payload.mechanismIds.filter(id => !mechanisms.has(id)),
    partInstanceIds: payload.partInstanceIds.filter(id => !parts.has(id)),
  };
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
