import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskRecord } from "@/types/recordsExecution";
import { TASK_STATUS_ORDER } from "../../shared/task/taskStatusOrder";

import { getTaskStatusSignal, type TaskStatusSignal } from "@/features/workspace/shared/task/taskPlanning";

export type TaskQueueBoardState = TaskStatusSignal;

export function groupTasksByBoardState(
  tasks: TaskRecord[],
  bootstrap: BootstrapPayload,
) {
  const grouped: Record<TaskQueueBoardState, TaskRecord[]> = {
    unrecorded: [],
    "not-started": [],
    "in-progress": [],
    blocked: [],
    "waiting-on-dependency": [],
    "waiting-for-qa": [],
    complete: [],
  };

  tasks.forEach((task) => {
    const boardState = getTaskStatusSignal(task, bootstrap);
    grouped[boardState].push(task);
  });

  return grouped;
}

export function getTaskQueueBoardStateSortValue(state: TaskQueueBoardState) {
  return TASK_STATUS_ORDER.indexOf(state);
}
