import { uniqueIds } from "./recordIds";
import type { TaskRecord } from "@/types/recordsExecution";

export function getRemainingHours(task: Pick<TaskRecord, "estimatedHours" | "actualHours">) {
  return Math.max(task.estimatedHours - task.actualHours, 0);
}

export function taskContributorIds(task: TaskRecord) {
  return uniqueIds([...(task.assigneeIds ?? []), task.ownerId, task.mentorId]);
}
