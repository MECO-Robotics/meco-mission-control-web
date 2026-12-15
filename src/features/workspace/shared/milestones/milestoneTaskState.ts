import type { BootstrapPayload } from "@/types/bootstrap";
import type { DomainReference } from "@/types/common";
import type { MilestoneRecord, MilestoneRequirementRecord, TaskRecord } from "@/types/recordsExecution";
import { formatTaskStatusLabel } from "../model/workspaceOptions";
import { getTaskStatusSignal, type TaskStatusSignal } from "../task/taskPlanning";

function getComparableIterationForTarget(
  target: DomainReference,
  bootstrap: BootstrapPayload,
) {
  if (target.kind === "subsystem") {
    return bootstrap.subsystems.find((subsystem) => subsystem.id === target.id)?.iteration ?? null;
  }

  if (target.kind === "mechanism") {
    return bootstrap.mechanisms.find((mechanism) => mechanism.id === target.id)?.iteration ?? null;
  }

  if (target.kind === "part-instance") {
    const partInstance = bootstrap.partInstances.find((entry) => entry.id === target.id);
    if (!partInstance) {
      return null;
    }

    return (
      bootstrap.partDefinitions.find((partDefinition) => partDefinition.id === partInstance.partDefinitionId)
        ?.iteration ?? null
    );
  }

  return null;
}

function matchesIteration(actual: number | null, condition: string) {
  const match = condition.trim().match(/^iteration\s*(?:([<>]=?|==|=)\s*)?(\d+)$/i);
  if (!match || actual === null) return false;
  const expected = Math.max(1, Number(match[2]));
  if (!Number.isFinite(expected)) return false;
  switch (match[1]) {
    case ">=": return actual >= expected;
    case ">": return actual > expected;
    case "<=": return actual <= expected;
    case "<": return actual < expected;
    default: return actual === expected;
  }
}

function normalizeState(value: string) {
  return value.trim().toUpperCase().replace(/[^A-Z0-9_]/g, "_");
}

// Evaluate each requirement target once, then match tasks in their original order.
function matchesRequirements(requirements: MilestoneRequirementRecord[], bootstrap: BootstrapPayload) {
  const targets = new Set<string>();
  const evidenceTasks = new Set<string>();
  for (const { conditionType, conditionValue, targetRefs } of requirements) {
    const expected = normalizeState(conditionValue.replace(/^state\s*=\s*/i, ""));
    for (const ref of targetRefs) {
      if (conditionType === "iteration" && !matchesIteration(getComparableIterationForTarget(ref, bootstrap), conditionValue)) continue;
      if (ref.kind === "artifact") {
        const artifact = bootstrap.artifacts.find(item => item.id === ref.id);
        if (!artifact) continue;
        const published = artifact.status === "published" && (expected === "COMPLETE" || expected === "QA_PASSED");
        if (conditionType !== "custom" && !published && normalizeState(artifact.status) !== expected) continue;
        for (const target of artifact.targetRefs) {
          if (target.kind === "task") evidenceTasks.add(target.id);
        }
        continue;
      }
      if (conditionType !== "custom" && conditionType !== "iteration") {
        if (ref.kind !== "part-instance") continue;
        const status = bootstrap.partInstances.find(part => part.id === ref.id)?.readinessStatus;
        if (!status || normalizeState(status) !== expected) continue;
      }
      targets.add(`${ref.kind}:${ref.id}`);
    }
  }

  return (task: TaskRecord) =>
    evidenceTasks.has(task.id) ||
    targets.has(`project:${task.projectId}`) ||
    task.workstreamIds.some(id => targets.has(`workstream:${id}`)) ||
    task.subsystemIds.some(id => targets.has(`subsystem:${id}`)) ||
    task.mechanismIds.some(id => targets.has(`mechanism:${id}`)) ||
    task.partInstanceIds.some(id => targets.has(`part-instance:${id}`)) ||
    task.scheduleRefs.some(ref => ref.kind === "milestone" && targets.has(`milestone:${ref.id}`));
}

export function getMilestoneRequirementsForMilestone(
  milestone: MilestoneRecord,
  bootstrap: BootstrapPayload,
) {
  return (bootstrap.milestoneRequirements ?? [])
    .filter((requirement) => requirement.milestoneId === milestone.id)
    .sort((left, right) => left.sortOrder - right.sortOrder || left.id.localeCompare(right.id));
}

export function getMilestoneRequirementTasks(
  requirement: MilestoneRequirementRecord,
  bootstrap: BootstrapPayload,
) {
  return bootstrap.tasks.filter(matchesRequirements([requirement], bootstrap));
}

export function getMilestoneTasksForState(milestone: MilestoneRecord, bootstrap: BootstrapPayload) {
  const requirements = getMilestoneRequirementsForMilestone(milestone, bootstrap);
  const matches = matchesRequirements(requirements, bootstrap);
  return bootstrap.tasks.filter(task =>
    task.scheduleRefs.some(ref => ref.kind === "milestone" && ref.id === milestone.id) ||
    (requirements.length > 0 && matches(task)),
  );
}

export function getMilestoneTaskBoardState(tasks: TaskRecord[], bootstrap: BootstrapPayload): TaskStatusSignal {
  const states = new Set(tasks.map(task => getTaskStatusSignal(task, bootstrap)));
  if (states.size === 1 && states.has("unrecorded")) return "unrecorded";
  if (states.size === 1 && states.has("complete")) return "complete";
  for (const state of ["blocked", "in-progress", "waiting-on-dependency", "waiting-for-qa"] as const) {
    if (states.has(state)) return state;
  }
  return "not-started";
}

export function getMilestoneTaskBoardStateLabel(state: TaskStatusSignal) {
  return state === "waiting-for-qa" ? "Waiting for QA" : formatTaskStatusLabel(state);
}
