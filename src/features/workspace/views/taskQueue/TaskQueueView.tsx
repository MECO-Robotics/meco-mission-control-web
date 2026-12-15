import { TaskFilterMenu } from "../../shared/task/TaskFilterMenu";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskWorkflowStatus } from "@/types/common";
import type { OpenEditTaskModalOptions } from "@/types/taskEditIntent";
import type { TaskRecord } from "@/types/recordsExecution";
import type { FilterSelection } from "@/features/workspace/shared/filters/workspaceFilterUtils";
import { WORKSPACE_PANEL_CLASS } from "@/features/workspace/shared/model/workspaceTypes";
import { AppTopbarSlotPortal } from "@/components/layout/AppTopbarSlotPortal";
import {
  WorkspaceTopbarControls,
  buildSingleAddMenuAction,
} from "@/features/workspace/shared/topbar";
import { WorkspaceTopbarAddMenu } from "@/features/workspace/shared/ui";
import { TaskQueueBoardSection } from "./TaskQueueBoardSection";
import { TaskQueueToolbar } from "./TaskQueueToolbar";
import {
  useTaskQueueViewState,
} from "./taskQueueViewState";

interface TaskQueueViewProps {
  activePersonFilter: FilterSelection;
  bootstrap: BootstrapPayload;
  workTypesById: Record<string, BootstrapPayload["workTypes"][number]>;
  isAllProjectsView: boolean;
  membersById: Record<string, BootstrapPayload["members"][number]>;
  openCreateTaskModal: () => void;
  openEditTaskModal: (task: TaskRecord, options?: OpenEditTaskModalOptions) => void;
  onReassignTaskStatus?: (task: TaskRecord, status: TaskWorkflowStatus) => void | Promise<void>;
  subsystemsById: Record<string, BootstrapPayload["subsystems"][number]>;
}

export function TaskQueueView({
  activePersonFilter,
  bootstrap,
  workTypesById,
  isAllProjectsView,
  membersById,
  openCreateTaskModal,
  openEditTaskModal,
  onReassignTaskStatus,
  subsystemsById,
}: TaskQueueViewProps) {
  const {
    activeFilterCount,
    disciplineFilter,
    disciplineOptions,
    focusedBoardState,
    groupBy,
    setGroupBy,
    ownerFilter,
    priorityFilter,
    processedTasks,
    projectFilter,
    projectsById,
    searchFilter,
    setTaskQueueZoom,
    setDisciplineFilter,
    setFocusedBoardState,
    setOwnerFilter,
    setPriorityFilter,
    setProjectFilter,
    setSearchFilter,
    setSortField,
    setSortOrder,
    setStatusFilter,
    setSubsystemFilter,
    sortField,
    sortOrder,
    statusFilter,
    subsystemFilter,
    subsystemFilterOptions,
    taskQueueZoom,
    taskFilterMotionClass,
    taskSortIsDefault,
    workstreamsById,
  } = useTaskQueueViewState({
    activePersonFilter,
    bootstrap,
    workTypesById,
    isAllProjectsView,
    membersById,
    subsystemsById,
  });

  const clearFilters = () => {
    setDisciplineFilter([]);
    setProjectFilter([]);
    setOwnerFilter([]);
    setPriorityFilter([]);
    setSubsystemFilter([]);
    setStatusFilter([]);
  };
  const filterMenu = (
    <TaskFilterMenu
      view="kanban"
      onClearFilters={clearFilters}
      activeFilterCount={activeFilterCount}
      bootstrap={bootstrap}
      workTypeFilter={disciplineFilter}
      workTypeFilterOptions={disciplineOptions}
      isAllProjectsView={isAllProjectsView}
      ownerFilter={ownerFilter}
      priorityFilter={priorityFilter}
      projectFilter={projectFilter}
      setWorkTypeFilter={setDisciplineFilter}
      setOwnerFilter={setOwnerFilter}
      setPriorityFilter={setPriorityFilter}
      setProjectFilter={setProjectFilter}
      setStatusFilter={setStatusFilter}
      setSubsystemFilter={setSubsystemFilter}
      statusFilter={statusFilter}
      subsystemFilter={subsystemFilter}
      subsystemFilterOptions={subsystemFilterOptions}
    />
  );
  const clearResults = activeFilterCount || searchFilter.trim() ? () => {
    clearFilters();
    setSearchFilter("");
  } : undefined;
  return (
    <section
      className={`panel dense-panel task-queue-view workspace-kanban-scroll-view ${WORKSPACE_PANEL_CLASS}`}
    >
      <AppTopbarSlotPortal slot="controls">
        <WorkspaceTopbarControls className="task-queue-toolbar">
          <TaskQueueToolbar
            filterMenu={filterMenu}
            groupBy={groupBy}
            setGroupBy={setGroupBy}
            searchFilter={searchFilter}
            setSearchFilter={setSearchFilter}
            setSortField={setSortField}
            setSortOrder={setSortOrder}
            setTaskQueueZoom={setTaskQueueZoom}
            sortField={sortField}
            sortOrder={sortOrder}
            taskSortIsDefault={taskSortIsDefault}
            taskQueueZoom={taskQueueZoom}
          />
          <WorkspaceTopbarAddMenu
            actions={buildSingleAddMenuAction({
              label: "Add task",
              onSelect: openCreateTaskModal,
            })}
            ariaLabel="Add task"
            title="Add task"
            tutorialTarget="create-task-button"
          />
        </WorkspaceTopbarControls>
      </AppTopbarSlotPortal>

      <TaskQueueBoardSection
        onClearResults={clearResults}
        groupBy={groupBy}
        bootstrap={bootstrap}
        focusedBoardState={focusedBoardState}
        membersById={membersById}
        openEditTaskModal={openEditTaskModal}
        onReassignTaskStatus={onReassignTaskStatus}
        processedTasks={processedTasks}
        projectsById={projectsById}
        taskQueueZoom={taskQueueZoom}
        setFocusedBoardState={setFocusedBoardState}
        setTaskQueueZoom={setTaskQueueZoom}
        subsystemsById={subsystemsById}
        taskFilterMotionClass={taskFilterMotionClass}
        workstreamsById={workstreamsById}
      />
    </section>
  );
}
