import type { BootstrapPayload } from "@/types/bootstrap";
import { isTaskDependencySatisfied } from "@/features/workspace/shared/task/taskPlanningInternals";

function hasLocalBlockingRisk(snapshot: BootstrapPayload, task: BootstrapPayload["tasks"][number]) {
  return snapshot.risks.some((risk) => risk.projectId === task.projectId && risk.blocksWork && risk.status !== "resolved" &&
    risk.relatedTargets.some((target) => target.kind === "task" && target.id === task.id));
}

function hasUnfinishedHardDependency(snapshot: BootstrapPayload, taskId: string) {
  return snapshot.taskDependencies.some((dependency) =>
    dependency.taskId === taskId && dependency.dependencyType === "hard" && !isTaskDependencySatisfied(dependency, snapshot),
  );
}

export function isLocalTaskBlockedForQa(snapshot: BootstrapPayload, task: BootstrapPayload["tasks"][number]) {
  return task.isBlocked || task.isWaitingOnDependency || hasLocalBlockingRisk(snapshot, task) || hasUnfinishedHardDependency(snapshot, task.id);
}

export function refreshLocalTaskState(snapshot: BootstrapPayload) {
  const loggedHours = new Map<string, number>();
  for (const log of snapshot.workLogs) {
    if (log.recordType === "reconstructed" || log.hours === null) continue;
    loggedHours.set(log.taskId, (loggedHours.get(log.taskId) ?? 0) + log.hours);
  }
  for (const task of snapshot.tasks) {
    task.actualHours = loggedHours.get(task.id) ?? 0;
    task.isBlocked = hasLocalBlockingRisk(snapshot, task);
    task.isWaitingOnDependency = task.status !== "complete" && hasUnfinishedHardDependency(snapshot, task.id);
  }
}
