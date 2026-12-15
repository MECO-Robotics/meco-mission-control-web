import * as React from "react";

import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskRecord } from "@/types/recordsExecution";
import { formatTaskStatusLabel } from "../../shared/model/workspaceOptions";
import { TASK_STATUS_ORDER } from "../../shared/task/taskStatusOrder";

import { TimelineTaskStatusLogo } from "@/features/workspace/views/timeline/TimelineTaskStatusLogo";
import { getTaskStatusSignal, type TaskStatusSignal } from "@/features/workspace/shared/task/taskPlanning";

import type { DropdownOption } from "@/features/workspace/shared/model/workspaceTypes";

export type TaskQueueBoardState = TaskStatusSignal;

export const TASK_QUEUE_STATUS_OPTIONS: DropdownOption[] = TASK_STATUS_ORDER.map(signal => ({
  id: signal,
  name: formatTaskStatusLabel(signal),
  icon: React.createElement(TimelineTaskStatusLogo, { compact: true, signal }),
}));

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
