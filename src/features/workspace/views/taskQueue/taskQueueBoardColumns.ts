import type { TaskQueueBoardState } from "./taskQueueKanbanBoardState";

export interface TaskQueueBoardColumn {
  label: string;
  state: TaskQueueBoardState;
}

export const TASK_QUEUE_BOARD_COLUMNS: readonly TaskQueueBoardColumn[] = [
  { state: "unrecorded", label: "Unrecorded" },
  { state: "not-started", label: "Not started" },
  { state: "in-progress", label: "In progress" },
  { state: "blocked", label: "Blocked" },
  { state: "waiting-on-dependency", label: "Waiting on dependency" },
  { state: "waiting-for-qa", label: "QA" },
  { state: "complete", label: "Complete" },
] as const;
