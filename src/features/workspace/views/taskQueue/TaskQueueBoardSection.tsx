import { ClearResultsButton } from "../../shared/filters/ClearResultsButton";
import { useCallback, useLayoutEffect, useRef } from "react";
import type { CSSProperties, Dispatch, SetStateAction } from "react";

import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskWorkflowStatus } from "@/types/common";
import type { OpenEditTaskModalOptions } from "@/types/taskEditIntent";
import type { TaskRecord } from "@/types/recordsExecution";
import { KanbanScrollFrame } from "../kanban/KanbanScrollFrame";
import { TaskQueueKanbanBoard } from "./TaskQueueKanbanBoard";
import {
  useTaskQueueBoardZoomInput,
} from "./useTaskQueueBoardInteractions";
import {
  clampTaskQueueZoom,
  TASK_QUEUE_ZOOM_STEP,
} from "./taskQueueViewState";
import type { TaskQueueBoardState } from "./taskQueueKanbanBoardState";

import type { TaskGroupBy } from "@/features/workspace/shared/task/taskGroups";

interface TaskQueueBoardSectionProps {
  onClearResults?: () => void;
  groupBy: TaskGroupBy;
  bootstrap: BootstrapPayload;
  focusedBoardState: TaskQueueBoardState | null;
  membersById: Record<string, BootstrapPayload["members"][number]>;
  openEditTaskModal: (task: TaskRecord, options?: OpenEditTaskModalOptions) => void;
  onReassignTaskStatus?: (task: TaskRecord, status: TaskWorkflowStatus) => void | Promise<void>;
  processedTasks: TaskRecord[];
  projectsById: Record<string, BootstrapPayload["projects"][number]>;
  setFocusedBoardState: Dispatch<SetStateAction<TaskQueueBoardState | null>>;
  setTaskQueueZoom: Dispatch<SetStateAction<number>>;
  subsystemsById: Record<string, BootstrapPayload["subsystems"][number]>;
  taskFilterMotionClass: string;
  taskQueueZoom: number;
  workstreamsById: Record<string, BootstrapPayload["workstreams"][number]>;
}

export function TaskQueueBoardSection({
  onClearResults,
  groupBy,
  bootstrap,
  focusedBoardState,
  membersById,
  openEditTaskModal,
  onReassignTaskStatus,
  processedTasks,
  projectsById,
  setFocusedBoardState,
  setTaskQueueZoom,
  subsystemsById,
  taskFilterMotionClass,
  taskQueueZoom,
  workstreamsById,
}: TaskQueueBoardSectionProps) {
  const taskQueueBoardShellRef = useRef<HTMLDivElement>(null);
  const startedBoard = useRef(false);
  const overviewPosition = useRef<{ left: number; headerIndex: number } | null>(null);
  const headerSelector = ".kanban-swimlane-statuses [role=button]";
  const focusColumn = (state: TaskQueueBoardState) => {
    const shell = taskQueueBoardShellRef.current;
    if (shell) {
      overviewPosition.current = {
        left: shell.scrollLeft,
        headerIndex: Array.from(shell.querySelectorAll(headerSelector)).findIndex((header) => header === document.activeElement),
      };
    }
    setFocusedBoardState(state);
  };
  const hasTasks = processedTasks.length > 0;
  useLayoutEffect(() => {
    const shell = taskQueueBoardShellRef.current;
    if (!shell || !hasTasks) return;
    const previous = overviewPosition.current;
    if (focusedBoardState) {
      if (previous && previous.headerIndex >= 0) shell.querySelector<HTMLElement>(".task-queue-board-focused-exit")?.focus({ preventScroll: true });
      return;
    }
    if (previous) {
      overviewPosition.current = null;
      shell.scrollLeft = previous.left;
      shell.querySelectorAll<HTMLElement>(headerSelector)[previous.headerIndex]?.focus({ preventScroll: true });
      return;
    }
    if (startedBoard.current) return;
    startedBoard.current = true;
    if (shell.clientWidth > 700) return;
    const headers = shell.querySelector(".kanban-swimlane-statuses");
    const first = headers?.firstElementChild;
    const populated = headers?.querySelector("[data-populated-header]");
    if (first && populated) {
      shell.scrollLeft = populated.getBoundingClientRect().left - first.getBoundingClientRect().left;
    }
  }, [hasTasks, focusedBoardState]);

  const zoomBoard = useCallback(
    (direction: 1 | -1) => {
      setTaskQueueZoom((current) => clampTaskQueueZoom(current + direction * TASK_QUEUE_ZOOM_STEP));
    },
    [setTaskQueueZoom],
  );
  const isFocused = focusedBoardState !== null;
  const boardStyle = {
    "--task-queue-zoom": taskQueueZoom,
    "--task-queue-board-column-width": `calc(13.5rem * ${taskQueueZoom})`,
    "--task-queue-board-focused-card-width": `calc(13.5rem * ${taskQueueZoom})`,
  } as CSSProperties;

  useTaskQueueBoardZoomInput(taskQueueBoardShellRef, zoomBoard);

  return (
    <KanbanScrollFrame
      motionClassName={taskFilterMotionClass}
      isFocused={isFocused}
      shellRef={taskQueueBoardShellRef}
      style={boardStyle}
    >
      {processedTasks.length > 0 ? (
        <TaskQueueKanbanBoard
          groupBy={groupBy}
          bootstrap={bootstrap}
          focusedState={focusedBoardState}
          membersById={membersById}
          openEditTaskModal={openEditTaskModal}
          projectsById={projectsById}
          onClearFocus={() => setFocusedBoardState(null)}
          onFocusState={focusColumn}
          onReassignTaskStatus={onReassignTaskStatus}
          subsystemsById={subsystemsById}
          tasks={processedTasks}
          workstreamsById={workstreamsById}
        />
      ) : (
        <p className="empty-state">
          No tasks match the current filters.
          <ClearResultsButton onClick={onClearResults} />
        </p>
      )}

    </KanbanScrollFrame>
  );
}
