import type { Dispatch, ReactNode, SetStateAction } from "react";
import { IconSort } from "@/components/shared/Icons";
import { WorkspaceTopbarZoom } from "@/features/workspace/shared/topbar";
import { TopbarResponsiveSearch } from "@/features/workspace/shared/filters/TopbarResponsiveSearch";
import { CompactFilterMenu } from "@/features/workspace/shared/filters/workspaceCompactFilterMenu";
import { SortDirectionToggle } from "@/features/workspace/shared/filters/SortDirectionToggle";

import {
  clampTaskQueueZoom,
  formatTaskQueueZoomLabel,
  TASK_QUEUE_ZOOM_MAX,
  TASK_QUEUE_ZOOM_MIN,
  TASK_QUEUE_ZOOM_STEP,
  TASK_SORT_OPTIONS,
  type TaskSortField,
} from "./taskQueueViewState";

import { TASK_GROUP_OPTIONS, DEFAULT_TASK_GROUP_BY, type TaskGroupBy } from "@/features/workspace/shared/task/taskGroups";

interface TaskQueueToolbarProps {
  filterMenu: ReactNode;
  groupBy: TaskGroupBy;
  setGroupBy: Dispatch<SetStateAction<TaskGroupBy>>;
  searchFilter: string;
  setSearchFilter: Dispatch<SetStateAction<string>>;
  setSortField: Dispatch<SetStateAction<TaskSortField>>;
  setSortOrder: Dispatch<SetStateAction<"asc" | "desc">>;
  setTaskQueueZoom: Dispatch<SetStateAction<number>>;
  sortField: TaskSortField;
  sortOrder: "asc" | "desc";
  taskSortIsDefault: boolean;
  taskQueueZoom: number;
}

export function TaskQueueToolbar({
  filterMenu,
  groupBy,
  setGroupBy,
  searchFilter,
  setSearchFilter,
  setSortField,
  setSortOrder,
  setTaskQueueZoom,
  sortField,
  sortOrder,
  taskSortIsDefault,
  taskQueueZoom,
}: TaskQueueToolbarProps) {
  return (
    <div className="panel-actions filter-toolbar task-queue-toolbar">
      <TopbarResponsiveSearch
        actionCount={2}
        actions={
          <>
            {filterMenu}
            <CompactFilterMenu
              activeCount={(taskSortIsDefault ? 0 : 1) + (groupBy === DEFAULT_TASK_GROUP_BY ? 0 : 1)}
              ariaLabel="Sort tasks"
              buttonLabel="Sort"
              className="task-queue-sort-menu task-queue-group-sort-menu"
              icon={<IconSort />}
              items={[
                {
                  label: "Group by",
                  content: (
                    <select
                      aria-label="Group tasks by"
                      className="task-queue-sort-menu-select"
                      onChange={(event) => setGroupBy(event.target.value as TaskGroupBy)}
                      value={groupBy}
                    >
                      {TASK_GROUP_OPTIONS.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
                    </select>
                  ),
                },
                {
                  label: "Sort by",
                  labelControl: (
                    <SortDirectionToggle direction={sortOrder} label="tasks" onChange={setSortOrder} />
                  ),
                  content: (
                    <select
                      aria-label="Sort tasks by"
                      className="task-queue-sort-menu-select"
                      onChange={(milestone) => setSortField(milestone.target.value as TaskSortField)}
                      value={sortField}
                    >
                      {TASK_SORT_OPTIONS.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.name}
                        </option>
                      ))}
                    </select>
                  ),
                },
              ]}
            />
          </>
        }
        ariaLabel="Search tasks"
        compactPlaceholder="Search"
        onChange={setSearchFilter}
        placeholder="Search tasks..."
        tutorialTarget="task-queue-search-input"
        value={searchFilter}
      />

      <WorkspaceTopbarZoom
        ariaLabel="Task queue zoom"
        canZoomIn={taskQueueZoom < TASK_QUEUE_ZOOM_MAX}
        canZoomOut={taskQueueZoom > TASK_QUEUE_ZOOM_MIN}
        decreaseLabel="Zoom out task queue"
        increaseLabel="Zoom in task queue"
        onZoomIn={() => setTaskQueueZoom((current) => clampTaskQueueZoom(current + TASK_QUEUE_ZOOM_STEP))}
        onZoomOut={() => setTaskQueueZoom((current) => clampTaskQueueZoom(current - TASK_QUEUE_ZOOM_STEP))}
        toolbarClassName="workspace-topbar-zoom-slot-actions"
        value={formatTaskQueueZoomLabel(taskQueueZoom)}
      />
    </div>
  );
}
