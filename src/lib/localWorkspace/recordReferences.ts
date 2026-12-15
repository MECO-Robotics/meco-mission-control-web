import { taskPartPlacement } from "@/lib/appUtils/taskTargets/normalization";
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
  if (snapshot.risks.some(risk => risk.mitigationTaskId === id) ||
      snapshot.reports.some(report => report.followUpTaskId === id) ||
      [...snapshot.qaFindings, ...snapshot.testFindings].some(finding => finding.correctiveTaskId === id)) {
    throw localCommandError("Retarget linked corrective work before deleting this task.", 409);
  }
  if (snapshot.materialTransactions.some(entry => entry.taskId === id)) throw localCommandError("Tasks referenced in material history cannot be deleted.", 409);
  if (snapshot.purchaseItems.some(item => item.taskId === id)) throw localCommandError("A linked purchase must be retargeted before deleting its task.", 409);
}

export function taskIncludesPlacement(
  task: Pick<BootstrapPayload["tasks"][number], "subsystemIds" | "mechanismIds">,
  placement: ReturnType<typeof taskPartPlacement>,
) {
  return task.subsystemIds.includes(placement.subsystemId ?? "") &&
    (!placement.mechanismId || task.mechanismIds.includes(placement.mechanismId));
}

export function validatePartReferences(
  snapshot: BootstrapPayload,
  part: Record<string, unknown>,
  previous?: BootstrapPayload["partInstances"][number],
) {
  if (!snapshot.partDefinitions.some(definition => definition.id === part.partDefinitionId)) {
    throw localCommandError("Choose an existing part definition.", 400);
  }
  function validatePlacement(subsystemId: unknown, mechanismId: unknown) {
    if (subsystemId != null && !snapshot.subsystems.some(row => row.id === subsystemId)) {
      throw localCommandError("Choose an existing subsystem.", 400);
    }
    if (mechanismId != null && !snapshot.mechanisms.some(row => row.id === mechanismId && row.subsystemId === subsystemId)) {
      throw localCommandError("Choose a mechanism in the selected subsystem.", 400);
    }
  }
  validatePlacement(part.intendedSubsystemId, part.intendedMechanismId);
  const location = part.location as BootstrapPayload["partInstances"][number]["location"];
  if (!location?.kind) throw localCommandError("Choose a part location.", 400);
  if (location.kind === "installed") {
    if (!location.subsystemId) throw localCommandError("Choose a subsystem for the installed part.", 400);
    validatePlacement(location.subsystemId, location.mechanismId);
  }
  if (!previous) return;
  const before = taskPartPlacement(previous);
  const after = taskPartPlacement({ ...previous, ...part, location });
  if (before.subsystemId === after.subsystemId && before.mechanismId === after.mechanismId) return;
  if (snapshot.tasks.some(task => task.partInstanceIds.includes(previous.id) && !taskIncludesPlacement(task, after))) {
    throw localCommandError("Retarget linked tasks before changing this part placement.", 409);
  }
}

export function updateMechanismPlacements(snapshot: BootstrapPayload, mechanismId: string, subsystemId: string | null) {
  for (const part of snapshot.partInstances) {
    if (part.intendedMechanismId === mechanismId) {
      if (subsystemId === null) part.intendedMechanismId = null;
      else part.intendedSubsystemId = subsystemId;
    }
    if (part.location.kind === "installed" && part.location.mechanismId === mechanismId) {
      if (subsystemId === null) part.location.mechanismId = null;
      else part.location.subsystemId = subsystemId;
    }
  }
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
  }
  if (resource === "subsystems" || resource === "part-definitions") {
    const mechanisms = new Set(snapshot.mechanisms.filter(m => resource === "subsystems" && m.subsystemId === id).map(m => m.id));
    const removedParts = snapshot.partInstances.filter(part => {
      if (resource === "part-definitions") return part.partDefinitionId === id;
      const placement = taskPartPlacement(part);
      return placement.subsystemId === id || (placement.mechanismId && mechanisms.has(placement.mechanismId));
    });
    const removedIds = new Set(removedParts.map(part => part.id));
    if (resource === "subsystems") {
      const removedTasks = snapshot.tasks.filter(task =>
        task.subsystemIds.includes(id) || task.mechanismIds.some(target => mechanisms.has(target)) ||
        task.partInstanceIds.some(partId => removedIds.has(partId)),
      );
      const removedTaskIds = new Set(removedTasks.map(task => task.id));
      snapshot.tasks = snapshot.tasks.filter(task => !removedTaskIds.has(task.id));
      for (const task of removedTasks) clearReferences(snapshot, "tasks", task.id, removed);
      snapshot.mechanisms = snapshot.mechanisms.filter(m => !mechanisms.has(m.id));
      for (const mechanismId of mechanisms) clearReferences(snapshot, "mechanisms", mechanismId, removed);
      for (const part of snapshot.partInstances) if (part.intendedSubsystemId === id) part.intendedSubsystemId = null;
    }
    snapshot.partInstances = snapshot.partInstances.filter(part => !removedIds.has(part.id));
    for (const part of removedParts) clearReferences(snapshot, "part-instances", part.id, removed);
  }
  const kind = ({ "responsible-groups": "responsible-group", subsystems: "subsystem", mechanisms: "mechanism", tasks: "task", "part-instances": "part-instance", "part-definitions": "part-definition", materials: "material", artifacts: "artifact", milestones: "milestone", meetings: "meeting", events: "event", risks: "risk", "workstreams": "workstream", vendors: "vendor" } as Record<string, string>)[resource];
  const matches = (ref: { kind: string; id?: string }) =>
    ref.id === id && (ref.kind === kind || (kind === "task" && ref.kind === "manufacturing-details"));
  if (kind === "mechanism" || kind === "subsystem" || kind === "part-instance" || kind === "part-definition" || kind === "task") {
    if (snapshot.risks.some(risk => risk.source.kind !== "manual" && matches(risk.source))) {
      throw localCommandError("Retarget the linked risk source before deleting this record.", 409);
    }
    const evidence = [snapshot.testResults, snapshot.qaFindings, snapshot.testFindings, snapshot.designIterations,
      snapshot.reports.filter(report => report.status === "reviewed")];
    if (evidence.some(rows => rows.some(row => row.targetRefs.some(matches)))) {
      throw localCommandError("Records linked to evidence cannot be deleted.", 409);
    }
  }
  if (kind === "part-instance" && snapshot.purchaseItems.some(item =>
    item.receipts?.some(receipt => receipt.partInstanceIds.includes(id)))) {
    throw localCommandError("Part instances recorded in purchase receipt history cannot be deleted.", 409);
  }
  if (kind === "part-definition" && snapshot.purchaseItems.some(item => item.partDefinitionId === id)) {
    throw localCommandError("Retarget or remove linked purchases before deleting this part definition.", 409);
  }
  if (resource === "mechanisms") updateMechanismPlacements(snapshot, id, null);
  if (resource === "responsible-groups") {
    for (const task of snapshot.tasks) if (task.responsibleGroupId === id) task.responsibleGroupId = null;
    for (const risk of snapshot.risks) if (risk.ownerGroupId === id) risk.ownerGroupId = null;
  }
  if (resource === "tasks") {
    assertLocalTaskCanBeDeleted(snapshot, id);
    snapshot.workLogs = snapshot.workLogs.filter((log) => log.taskId !== id);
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
  if (kind === "task" || kind === "milestone" || kind === "part-instance") removed[kind].add(id);
  if (kind) {
    for (const record of targetRecords(snapshot)) {
      if (Array.isArray(record.targetRefs)) record.targetRefs = record.targetRefs.filter(target => !matches(target));
    }
    for (const risk of snapshot.risks) {
      if (Array.isArray(risk.relatedTargets)) risk.relatedTargets = risk.relatedTargets.filter(target => !matches(target));
    }
    for (const task of snapshot.tasks) {
      if (kind === "workstream") task.workstreamIds = task.workstreamIds.filter(targetId => targetId !== id);
      task.scheduleRefs = task.scheduleRefs.filter((reference) => reference.kind !== kind || reference.id !== id);
      task.partInstanceIds = task.partInstanceIds.filter((targetId) => kind !== "part-instance" || targetId !== id);
      task.subsystemIds = task.subsystemIds.filter((targetId) => kind !== "subsystem" || targetId !== id);
      task.mechanismIds = task.mechanismIds.filter((targetId) => kind !== "mechanism" || targetId !== id);
    }
  }
}
