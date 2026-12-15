import { formatTaskStatusLabel } from "../../shared/model/workspaceOptions";
import { getTaskStatusSignal } from "@/features/workspace/shared/task/taskPlanning";
import { useMemo, useRef, useState, type ReactNode } from "react";

import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskWorkflowStatus } from "@/types/common";
import type { OpenEditTaskModalOptions, TaskEditIntentState } from "@/types/taskEditIntent";
import type { TaskRecord } from "@/types/recordsExecution";

import { ModalDialog } from "@/components/ModalDialog";
import { getStatusPillClassName } from "@/features/workspace/shared/model/workspaceUtils";
import { KanbanProjectGroup } from "@/features/workspace/views/kanban/KanbanProjectGroup";
import { KanbanSwimlane } from "@/features/workspace/views/kanban/KanbanSwimlane";
import { TASK_STATUS_ORDER } from "../../shared/task/taskStatusOrder";
import { KanbanColumns } from "@/features/workspace/views/kanban/KanbanColumns";
import { TaskStatusLogo } from "@/features/workspace/shared/task/TaskStatusLogo";
import {
  groupTasksByBoardState,
  type TaskQueueBoardState,
} from "./taskQueueKanbanBoardState";
import { TaskQueueCard } from "./state/taskQueueKanbanCardView";
import { groupTasksByProject, type TaskGroupBy } from "@/features/workspace/shared/task/taskGroups";
import { TaskQueueSwimlaneLabel } from "./taskQueueSwimlaneLabel";
import { getProjectIconColor } from "@/components/layout/sidebarProjectIcons";

const TASK_QUEUE_TASKS_PREVIEW_LIMIT = 5;

function isTaskQueueDirectStatusState(state: TaskQueueBoardState): state is TaskWorkflowStatus {
  return state !== "unrecorded" && !isTaskQueueEditIntentState(state);
}

function isTaskQueueEditIntentState(state: TaskQueueBoardState): state is TaskEditIntentState {
  return state === "blocked" || state === "waiting-on-dependency";
}

interface TaskQueueKanbanBoardProps {
  groupBy: TaskGroupBy;
  bootstrap: BootstrapPayload;
  membersById: Record<string, BootstrapPayload["members"][number]>;
  openEditTaskModal: (task: TaskRecord, options?: OpenEditTaskModalOptions) => void;
  projectsById: Record<string, BootstrapPayload["projects"][number]>;
  subsystemsById: Record<string, BootstrapPayload["subsystems"][number]>;
  tasks: TaskRecord[];
  workstreamsById: Record<string, BootstrapPayload["workstreams"][number]>;
  focusedState: TaskQueueBoardState | null;
  onClearFocus: () => void;
  onFocusState: (state: TaskQueueBoardState) => void;
  onReassignTaskStatus?: (task: TaskRecord, status: TaskWorkflowStatus) => void | Promise<void>;
}

export function TaskQueueKanbanBoard({
  groupBy,
  tasks,
  focusedState,
  onClearFocus,
  onFocusState,
  onReassignTaskStatus,
  ...cardProps
}: TaskQueueKanbanBoardProps) {
  const pendingTaskStatusDropIdsRef = useRef<Set<string>>(new Set());
  const [pendingTaskStatusDropIds, setPendingTaskStatusDropIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [tasksDialog, setTasksDialog] = useState<{
    projectId: string;
    laneId: string;
    state: TaskQueueBoardState;
  } | null>(null);
  const tasksByState = useMemo(
    () => groupTasksByBoardState(tasks, cardProps.bootstrap),
    [cardProps.bootstrap, tasks],
  );

  const visibleTasks = focusedState === null ? tasks : tasksByState[focusedState];
  const boardSwimlanes = useMemo(
    () => groupTasksByProject(visibleTasks, cardProps.bootstrap, groupBy).map((project) => ({
      id: project.id,
      label: project.name,
      accentColor: getProjectIconColor(cardProps.projectsById[project.id] ?? null),
      lanes: project.groups.map((lane) => {
        const itemsByState = groupTasksByBoardState(lane.tasks, cardProps.bootstrap);
        const visibleItemsByState: Record<TaskQueueBoardState, TaskRecord[]> = { ...itemsByState };
        const footerByState: Partial<Record<TaskQueueBoardState, ReactNode>> = {};

        for (const state of TASK_STATUS_ORDER) {
          const stateTasks = itemsByState[state];
          visibleItemsByState[state] = stateTasks.slice(0, TASK_QUEUE_TASKS_PREVIEW_LIMIT);
          if (stateTasks.length <= TASK_QUEUE_TASKS_PREVIEW_LIMIT) continue;

          footerByState[state] = (
            <button
              aria-label={`Show more — all ${stateTasks.length} ${formatTaskStatusLabel(state).toLowerCase()} tasks in ${project.name}, ${lane.label.name}`}
              className="secondary-action task-queue-board-show-more"
              onClick={(event) => {
                event.stopPropagation();
                setTasksDialog({ projectId: project.id, laneId: lane.id, state });
              }}
              type="button"
            >
              Show more
            </button>
          );
        }

        return {
          id: lane.id,
          name: lane.label.name,
          header: <TaskQueueSwimlaneLabel {...lane.label} />,
          itemsByState,
          visibleItemsByState,
          footerByState,
        };
      }),
    })),
    [cardProps.bootstrap, cardProps.projectsById, groupBy, visibleTasks],
  );
  const boardColumns = useMemo(
    () =>
      TASK_STATUS_ORDER.map((state) => ({
        state,
        count: tasksByState[state].length,
        header: (
          <span className="task-queue-board-state-label">
            <span aria-hidden="true" className="task-queue-board-column-header-icon">
              <TaskStatusLogo compact signal={state} />
            </span>
            <span className="task-queue-board-column-header-label">
              {formatTaskStatusLabel(state)}
            </span>
          </span>
        ),
      })),
    [tasksByState],
  );
  const dialogProject = tasksDialog && boardSwimlanes.find(project => project.id === tasksDialog.projectId);
  const dialogLane = dialogProject && dialogProject.lanes.find(lane => lane.id === tasksDialog?.laneId);
  const dialogTasks = tasksDialog && dialogLane?.itemsByState[tasksDialog.state];
  if (tasksDialog && !dialogTasks?.length) setTasksDialog(null);
  const tasksDialogTitle = tasksDialog && dialogProject && dialogLane
    ? `${formatTaskStatusLabel(tasksDialog.state)} tasks · ${dialogProject.label} · ${dialogLane.name}`
    : "";
  const tasksDialogView = dialogTasks?.length ? (
    <ModalDialog
      label={tasksDialogTitle}
      onClose={() => setTasksDialog(null)}
      dismissOnBackdrop
    >
      <section className="modal-card modal-panel-surface task-queue-completed-dialog">
        <div className="panel-header compact-header">
          <div>
            <h2>{tasksDialogTitle}</h2>
            <span>{dialogTasks.length} tasks</span>
          </div>
          <button
            aria-label={`Close ${tasksDialogTitle}`}
            className="icon-button"
            onClick={() => setTasksDialog(null)}
            type="button"
          >
            Close
          </button>
        </div>
        <div className="task-queue-completed-dialog-list">
          {dialogTasks.map((task) => (
            <TaskQueueCard
              {...cardProps}
              key={task.id}
              task={task}
              openEditTaskModal={(selectedTask, options) => {
                setTasksDialog(null);
                cardProps.openEditTaskModal(selectedTask, options);
              }}
            />
          ))}
        </div>
      </section>
    </ModalDialog>
  ) : null;

  const setTaskStatusDropPending = (taskId: string, isPending: boolean) => {
    const nextPendingIds = new Set(pendingTaskStatusDropIdsRef.current);
    if (isPending) {
      nextPendingIds.add(taskId);
    } else {
      nextPendingIds.delete(taskId);
    }

    pendingTaskStatusDropIdsRef.current = nextPendingIds;
    setPendingTaskStatusDropIds(nextPendingIds);
  };

  const runTaskStatusDrop = async (task: TaskRecord, state: TaskWorkflowStatus) => {
    if (!onReassignTaskStatus || pendingTaskStatusDropIdsRef.current.has(task.id)) {
      return;
    }

    setTaskStatusDropPending(task.id, true);
    try {
      await onReassignTaskStatus(task, state);
    } finally {
      setTaskStatusDropPending(task.id, false);
    }
  };

  if (focusedState !== null) {
    return (
      <section className="task-queue-board-focused" data-board-state={focusedState}>
        <div className="task-queue-board-focused-shell">
          <header className="task-queue-board-focused-header">
            <div className="task-queue-board-focused-title-stack">
              <h2 className="task-queue-board-focused-title">
                <span className={getStatusPillClassName(focusedState)}>
                  <span aria-hidden="true" className="task-queue-board-focused-title-icon">
                    <TaskStatusLogo compact signal={focusedState} />
                  </span>
                  <span className="task-queue-board-focused-title-label">
                    {formatTaskStatusLabel(focusedState)}
                  </span>
                </span>
              </h2>
              <span className="task-queue-board-focused-count">{visibleTasks.length}</span>
            </div>
            <button
              aria-label="Exit focused column view"
              className="task-queue-board-focused-exit"
              onClick={onClearFocus}
              type="button"
            >
              {"\u00d7"}
            </button>
          </header>

          <div className="task-queue-board-focused-groups">
            {boardSwimlanes.length > 0 ? (
              boardSwimlanes.map((project) => (
                <KanbanProjectGroup heading="h3" key={project.id} label={project.label} accentColor={project.accentColor}>
                  {(isCompact) => project.lanes.map((lane) => (
                    <KanbanSwimlane
                      header={
                        <>
                          <span className="kanban-swimlane-count">{lane.itemsByState[focusedState].length}</span>
                          {lane.header}
                        </>
                      }
                      isCompact={isCompact}
                      key={lane.id}
                    >
                      <div className="task-queue-board-focused-lane-grid">
                        {lane.visibleItemsByState[focusedState].map((task) => (
                          <TaskQueueCard {...cardProps} key={task.id} task={task} />
                        ))}
                      </div>
                      {lane.footerByState[focusedState]}
                    </KanbanSwimlane>
                  ))}
                </KanbanProjectGroup>
              ))
            ) : (
              <p className="empty-state">No tasks match the current filters.</p>
            )}
          </div>
        </div>
        {tasksDialogView}
      </section>
    );
  }

  return (
    <>
    <KanbanColumns
      boardClassName="task-queue-board"
      canDragItem={(task) => !pendingTaskStatusDropIds.has(task.id)}
      canDropItem={(task, state, sourceState) => {
        if (state === "unrecorded") return false;
        if (pendingTaskStatusDropIds.has(task.id)) {
          return false;
        }

        if (isTaskQueueDirectStatusState(state)) {
          return (
            isTaskQueueDirectStatusState(sourceState) &&
            Boolean(onReassignTaskStatus) &&
            task.status !== state
          );
        }

        return getTaskStatusSignal(task, cardProps.bootstrap) !== state;
      }}
      canDropState={() => true}
      columnBodyClassName="task-queue-board-column-body"
      columnClassName="task-queue-board-column"
      columnEmptyClassName="task-queue-board-column-empty"
      columnCountClassName="task-queue-board-column-count"
      columnHeaderClassName="task-queue-board-column-header"
      columns={boardColumns}
      emptyLabel="No tasks"
      getItemDragLabel={(task) => task.title}
      getItemId={(task) => task.id}
      itemsByState={tasksByState}
      swimlaneGroups={boardSwimlanes}
      onColumnBodyClick={onFocusState}
      onItemDrop={(task, state) => {
        if (isTaskQueueDirectStatusState(state)) {
          return runTaskStatusDrop(task, state);
        }

        if (isTaskQueueEditIntentState(state)) {
          cardProps.openEditTaskModal(task, { intentState: state });
        }
      }}
      renderItem={(task, _, dragProps) => (
        <TaskQueueCard
          {...dragProps}
          {...cardProps}
          key={task.id}
          task={task}
        />
      )}
    />
    {tasksDialogView}
    </>
  );
}
