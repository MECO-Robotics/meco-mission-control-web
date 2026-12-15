import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskDependencyKind } from "@/types/common";
import { localCommandError } from "./commandValues";

const memberFields = new Set([
  "ownerId", "mentorId", "responsibleEngineerId", "createdByMemberId", "createdById", "requestedById",
  "reviewedById", "approvedById", "actorMemberId", "memberId",
]);
const memberListFields = new Set(["assigneeIds", "mentorIds", "participantIds", "memberIds"]);

export function validateRosterReferences(snapshot: BootstrapPayload, item: object) {
  const memberIds = new Set(snapshot.members.map(({ id }) => id));
  for (const [field, value] of Object.entries(item)) {
    if (memberFields.has(field) && value != null && value !== "" && !memberIds.has(String(value))) {
      throw new Error("The selected person is no longer in the local roster. Choose a current roster member.");
    }
    if (memberListFields.has(field) && (!Array.isArray(value) || value.some((id) => typeof id !== "string" || !memberIds.has(id)))) {
      throw new Error("An assigned person is no longer in the local roster. Choose current roster members.");
    }
  }
}

function targetRecords(snapshot: BootstrapPayload) {
  return [...snapshot.qaRequests, ...snapshot.reports, ...snapshot.qaFindings, ...snapshot.testFindings,
    ...snapshot.testResults, ...snapshot.artifacts, ...snapshot.milestoneRequirements, ...snapshot.designIterations];
}

export function assertDependenciesRemovable(snapshot: BootstrapPayload, removed: BootstrapPayload["taskDependencies"]) {
  if (!removed.length) return;
  const ids = new Set(removed.map(edge => edge.id));
  const referencesRemoved = (ref: { kind: string; id?: string }) =>
    ref?.kind === "task-dependency" && ref.id !== undefined && ids.has(ref.id);
  if (snapshot.risks.some(risk => referencesRemoved(risk.source) || risk.relatedTargets?.some(referencesRemoved)) ||
      targetRecords(snapshot).some(record => record.targetRefs?.some(referencesRemoved))) {
    throw localCommandError("Remove references to this dependency before removing it or changing its target.", 409);
  }
}

function assertLocalTaskCanBeDeleted(snapshot: BootstrapPayload, id: string) {
  if (snapshot.materialTransactions.some(entry => entry.taskId === id)) throw localCommandError("Tasks referenced in material history cannot be deleted.", 409);
  if (snapshot.purchaseItems.some(item => item.taskId === id)) throw localCommandError("A linked purchase must be retargeted before deleting its task.", 409);
}

type RemovedTargets = Record<TaskDependencyKind, Set<string>>;

export function removeReferences(snapshot: BootstrapPayload, resource: string, id: string) {
  const removed: RemovedTargets = { task: new Set(), milestone: new Set(), "part-instance": new Set() };
  clearReferences(snapshot, resource, id, removed);
  if (!removed.task.size && !removed.milestone.size && !removed["part-instance"].size) return;

  // Resolve the whole cascade before deciding which dependencies survive.
  const removedEdges = snapshot.taskDependencies.filter(edge => removed.task.has(edge.taskId));
  assertDependenciesRemovable(snapshot, removedEdges);
  const surviving = snapshot.taskDependencies.filter(edge => !removed.task.has(edge.taskId));
  if (surviving.some(edge => removed[edge.kind].has(edge.refId))) {
    throw localCommandError("Remove dependencies on this record before deleting it.", 409);
  }
  snapshot.taskDependencies = surviving;
}

function clearReferences(snapshot: BootstrapPayload, resource: string, id: string, removed: RemovedTargets) {
  if (resource === "subsystems") {
    for (const child of snapshot.subsystems.filter((subsystem) => subsystem.parentSubsystemId === id)) {
      snapshot.subsystems = snapshot.subsystems.filter((subsystem) => subsystem.id !== child.id);
      clearReferences(snapshot, "subsystems", child.id, removed);
    }
    for (const mechanism of snapshot.mechanisms.filter((record) => record.subsystemId === id)) {
      snapshot.mechanisms = snapshot.mechanisms.filter((record) => record.id !== mechanism.id);
      clearReferences(snapshot, "mechanisms", mechanism.id, removed);
    }
  }
  if (resource === "part-definitions" || resource === "subsystems" || resource === "mechanisms") {
    const removedParts = snapshot.partInstances.filter((part) => resource === "part-definitions"
      ? part.partDefinitionId === id
      : resource === "subsystems"
        ? part.intendedSubsystemId === id || (part.location.kind === "installed" && part.location.subsystemId === id)
        : part.intendedMechanismId === id || (part.location.kind === "installed" && part.location.mechanismId === id));
    const removedIds = new Set(removedParts.map((part) => part.id));
    if (resource !== "part-definitions") {
      const removedTasks = snapshot.tasks.filter(task =>
        (resource === "subsystems" ? task.subsystemIds : task.mechanismIds).includes(id) ||
        task.partInstanceIds.some(partId => removedIds.has(partId)),
      );
      const removedTaskIds = new Set(removedTasks.map((task) => task.id));
      snapshot.tasks = snapshot.tasks.filter((task) => !removedTaskIds.has(task.id));
      for (const task of removedTasks) clearReferences(snapshot, "tasks", task.id, removed);
    }
    snapshot.partInstances = snapshot.partInstances.filter((part) => !removedIds.has(part.id));
    for (const part of removedParts) clearReferences(snapshot, "part-instances", part.id, removed);
  }
  if (resource === "responsible-groups") {
    for (const task of snapshot.tasks) if (task.responsibleGroupId === id) task.responsibleGroupId = null;
    for (const risk of snapshot.risks) if (risk.ownerGroupId === id) risk.ownerGroupId = null;
  }
  if (resource === "tasks") {
    assertLocalTaskCanBeDeleted(snapshot, id);
    snapshot.workLogs = snapshot.workLogs.filter((log) => log.taskId !== id);
    for (const risk of snapshot.risks) if (risk.mitigationTaskId === id) risk.mitigationTaskId = null;
  }
  if (resource === "members") {
    snapshot.attendanceRecords = snapshot.attendanceRecords.filter((record) => record.memberId !== id);
    for (const collection of Object.values(snapshot)) {
      if (!Array.isArray(collection)) continue;
      for (const record of collection as unknown as Record<string, unknown>[]) {
        for (const field of memberFields) if (record[field] === id) record[field] = null;
        for (const field of memberListFields) if (Array.isArray(record[field])) record[field] = (record[field] as unknown[]).filter((memberId) => memberId !== id);
      }
    }
  }
  const kind = ({ "responsible-groups": "responsible-group", subsystems: "subsystem", mechanisms: "mechanism", tasks: "task", "part-instances": "part-instance", "part-definitions": "part-definition", materials: "material", artifacts: "artifact", milestones: "milestone", meetings: "meeting", events: "event", risks: "risk", "workstreams": "workstream", vendors: "vendor" } as Record<string, string>)[resource];
  if (kind === "task" || kind === "milestone" || kind === "part-instance") removed[kind].add(id);
  if (kind) {
    for (const record of targetRecords(snapshot)) {
      if (Array.isArray(record.targetRefs)) record.targetRefs = record.targetRefs.filter(target => target.kind !== kind || target.id !== id);
    }
    for (const risk of snapshot.risks) {
      if (Array.isArray(risk.relatedTargets)) risk.relatedTargets = risk.relatedTargets.filter(target => target.kind !== kind || target.id !== id);
    }
    for (const task of snapshot.tasks) {
      task.scheduleRefs = task.scheduleRefs.filter((reference) => reference.kind !== kind || reference.id !== id);
      task.partInstanceIds = task.partInstanceIds.filter((targetId) => kind !== "part-instance" || targetId !== id);
      task.subsystemIds = task.subsystemIds.filter((targetId) => kind !== "subsystem" || targetId !== id);
      task.mechanismIds = task.mechanismIds.filter((targetId) => kind !== "mechanism" || targetId !== id);
    }
  }
}
