import { workspaceNow } from "@/lib/dateUtils";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskPlanningState } from "@/types/common";
import type { TaskRecord } from "@/types/recordsExecution";

import { getRemainingHours, isBlockingRisk } from "@/lib/taskWorkload";
import { getTaskWaitingOnDependencies } from "@/lib/taskDependencies";
import { uniqueIds } from "@/lib/recordIds";

export function getOpenTaskBlockers(taskId: string, bootstrap: BootstrapPayload) {
  return bootstrap.risks.filter((risk) =>
    isBlockingRisk(risk) && risk.relatedTargets.some((target) => target.kind === "task" && target.id === taskId),
  );
}

export type TaskStatusSignal = TaskRecord["status"] | "blocked" | "waiting-on-dependency";

export function getTaskStatusSignal(task: TaskRecord, bootstrap: BootstrapPayload): TaskStatusSignal {
  if (task.status === "complete" || task.status === "unrecorded") return task.status;
  if (task.isBlocked || getOpenTaskBlockers(task.id, bootstrap).length) return "blocked";
  if (task.isWaitingOnDependency || getTaskWaitingOnDependencies(task.id, bootstrap).length) return "waiting-on-dependency";
  return task.status;
}

function getBlockingUpstreamTaskIds(taskId: string, bootstrap: BootstrapPayload) {
  return uniqueIds(
    bootstrap.taskDependencies
      .filter(
        (dependency) =>
          dependency.taskId === taskId &&
          dependency.kind === "task" &&
          dependency.dependencyType === "hard",
      )
      .map((dependency) => dependency.refId),
  );
}

function getCriticalPathHours(
  taskId: string,
  bootstrap: BootstrapPayload,
  memo: Map<string, number>,
  visiting: Set<string>,
) {
  if (memo.has(taskId)) {
    return memo.get(taskId) ?? 0;
  }

  if (visiting.has(taskId)) {
    return 0;
  }

  visiting.add(taskId);
  const task = bootstrap.tasks.find(item => item.id === taskId);
  if (!task || task.status === "complete") {
    memo.set(taskId, 0);
    visiting.delete(taskId);
    return 0;
  }

  let longestUpstream = 0;
  getBlockingUpstreamTaskIds(taskId, bootstrap).forEach((upstreamTaskId) => {
    const upstreamHours = getCriticalPathHours(upstreamTaskId, bootstrap, memo, visiting);
    if (upstreamHours > longestUpstream) {
      longestUpstream = upstreamHours;
    }
  });

  const total = getRemainingHours(task) + longestUpstream;
  memo.set(taskId, total);
  visiting.delete(taskId);
  return total;
}

export function getTaskPlanningState(
  task: TaskRecord,
  bootstrap: BootstrapPayload,
  now: Date = workspaceNow(),
): TaskPlanningState {
  if (task.status === "complete") {
    return "ready";
  }

  const signal = getTaskStatusSignal(task, bootstrap);
  if (signal === "blocked" || signal === "waiting-on-dependency") return signal;

  if (!task.dueDate) return "ready";
  const deadline = new Date(`${task.dueDate}T12:00:00Z`);
  const hoursUntilDeadline = (deadline.getTime() - now.getTime()) / 3_600_000;

  if (hoursUntilDeadline <= 0) {
    return "overdue";
  }

  const criticalPathHours = getCriticalPathHours(
    task.id,
    bootstrap,
    new Map<string, number>(),
    new Set<string>(),
  );

  if (criticalPathHours > hoursUntilDeadline) {
    return "at-risk";
  }

  return "ready";
}

export function groupTasksByPlanningState(tasks: TaskRecord[], bootstrap: BootstrapPayload) {
  const grouped: Record<TaskPlanningState, TaskRecord[]> = {
    ready: [],
    "waiting-on-dependency": [],
    blocked: [],
    overdue: [],
    "at-risk": [],
  };

  tasks.forEach((task) => {
    const planningState = getTaskPlanningState(task, bootstrap);
    grouped[planningState].push(task);
  });

  return grouped;
}
