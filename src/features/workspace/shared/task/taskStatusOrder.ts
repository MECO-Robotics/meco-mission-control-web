import type { TaskStatusSignal } from "@/features/workspace/shared/task/taskPlanning";

export const TASK_STATUS_ORDER: readonly TaskStatusSignal[] = [
  "unrecorded",
  "not-started",
  "in-progress",
  "blocked",
  "waiting-on-dependency",
  "waiting-for-qa",
  "complete",
];
