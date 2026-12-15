import type { RiskRecord } from "@/types/recordsReporting";
import { uniqueIds } from "./recordIds";
import type { TaskRecord } from "@/types/recordsExecution";

export function getRemainingHours(task: Pick<TaskRecord, "estimatedHours" | "actualHours">) {
  return Math.max(task.estimatedHours - task.actualHours, 0);
}

export function taskContributorIds(task: TaskRecord) {
  return uniqueIds([...(task.assigneeIds ?? []), task.ownerId, task.mentorId]);
}

export function isBlockingRisk(risk: RiskRecord) {
  return risk.blocksWork && risk.status !== "resolved";
}

export function blockedTaskIds(risks: RiskRecord[]) {
  const ids = new Set<string>();
  for (const risk of risks) {
    if (!isBlockingRisk(risk)) continue;
    for (const target of risk.relatedTargets) {
      if (target.kind === "task") ids.add(target.id);
    }
  }
  return ids;
}
