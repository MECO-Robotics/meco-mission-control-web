import type { BootstrapPayload } from "@/types/bootstrap";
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

export function assertLocalTaskCanBeDeleted(snapshot: BootstrapPayload, id: string) {
  if (snapshot.materialTransactions.some(entry => entry.taskId === id)) throw localCommandError("Tasks referenced in material history cannot be deleted.", 409);
  if (snapshot.purchaseItems.some(item => item.taskId === id)) throw localCommandError("A linked purchase must be retargeted before deleting its task.", 409);
}

export function removeReferences(snapshot: BootstrapPayload, resource: string, id: string) {
  if (resource === "subsystems") {
    for (const child of snapshot.subsystems.filter((subsystem) => subsystem.parentSubsystemId === id)) {
      snapshot.subsystems = snapshot.subsystems.filter((subsystem) => subsystem.id !== child.id);
      removeReferences(snapshot, "subsystems", child.id);
    }
    for (const mechanism of snapshot.mechanisms.filter((record) => record.subsystemId === id)) {
      snapshot.mechanisms = snapshot.mechanisms.filter((record) => record.id !== mechanism.id);
      removeReferences(snapshot, "mechanisms", mechanism.id);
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
      const removedTasks = snapshot.tasks.filter((task) => task.partInstanceIds.some((partId) => removedIds.has(partId)));
      for (const task of removedTasks) assertLocalTaskCanBeDeleted(snapshot, task.id);
      const removedTaskIds = new Set(removedTasks.map((task) => task.id));
      snapshot.tasks = snapshot.tasks.filter((task) => !removedTaskIds.has(task.id));
      for (const task of removedTasks) removeReferences(snapshot, "tasks", task.id);
    }
    snapshot.partInstances = snapshot.partInstances.filter((part) => !removedIds.has(part.id));
    for (const part of removedParts) removeReferences(snapshot, "part-instances", part.id);
  }
  if (resource === "subsystems" || resource === "mechanisms") {
    const removedTasks = snapshot.tasks.filter((task) => resource === "subsystems" ? task.subsystemIds.includes(id) : task.mechanismIds.includes(id));
    for (const task of removedTasks) assertLocalTaskCanBeDeleted(snapshot, task.id);
    const removedIds = new Set(removedTasks.map((task) => task.id));
    snapshot.tasks = snapshot.tasks.filter((task) => !removedIds.has(task.id));
    for (const task of removedTasks) removeReferences(snapshot, "tasks", task.id);
  }
  if (resource === "responsible-groups") {
    for (const task of snapshot.tasks) if (task.responsibleGroupId === id) task.responsibleGroupId = null;
    for (const risk of snapshot.risks) if (risk.ownerGroupId === id) risk.ownerGroupId = null;
  }
  if (resource === "tasks") {
    snapshot.taskDependencies = snapshot.taskDependencies.filter((dependency) => dependency.taskId !== id);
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
  if (kind) {
    for (const record of [...snapshot.qaRequests, ...snapshot.reports, ...snapshot.qaFindings, ...snapshot.testFindings, ...snapshot.testResults, ...snapshot.artifacts, ...snapshot.milestoneRequirements, ...snapshot.designIterations, ...snapshot.risks]) {
      if ("targetRefs" in record && Array.isArray(record.targetRefs)) record.targetRefs = record.targetRefs.filter((target) => target.kind !== kind || target.id !== id);
      if ("relatedTargets" in record && Array.isArray(record.relatedTargets)) record.relatedTargets = record.relatedTargets.filter((target) => target.kind !== kind || target.id !== id);
    }
    for (const task of snapshot.tasks) {
      task.scheduleRefs = task.scheduleRefs.filter((reference) => reference.kind !== kind || reference.id !== id);
      task.partInstanceIds = task.partInstanceIds.filter((targetId) => kind !== "part-instance" || targetId !== id);
      task.subsystemIds = task.subsystemIds.filter((targetId) => kind !== "subsystem" || targetId !== id);
      task.mechanismIds = task.mechanismIds.filter((targetId) => kind !== "mechanism" || targetId !== id);
    }
  }
}
