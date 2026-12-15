import React, { type ReactNode } from "react";
import { ArrowDownUp } from "lucide-react";
import { TopbarResponsiveSearch } from "@/features/workspace/shared/filters/TopbarResponsiveSearch";
import { CompactFilterMenu } from "@/features/workspace/shared/filters/workspaceCompactFilterMenu";
import { FilterDropdown } from "@/features/workspace/shared/filters/FilterDropdown";
import { formatTimelineZoomLabel, TIMELINE_ZOOM_MAX, TIMELINE_ZOOM_MIN } from "@/features/workspace/shared/timeline/timelineZoom";
import type { TimelineViewInterval } from "@/features/workspace/shared/timeline/timelineDateUtils";
import { SchedulePeriodControls } from "@/features/workspace/views/taskCalendar/SchedulePeriodControls";
import { WorkspaceTopbarZoom } from "@/features/workspace/shared/topbar";
import { TASK_GROUP_OPTIONS, type TaskGroupBy } from "@/features/workspace/shared/task/taskGroups";

interface TimelineToolbarProps {
  filterMenu: ReactNode;
  groupBy: TaskGroupBy;
  onGroupByChange: (value: TaskGroupBy) => void;
  onAdjustZoom: (direction: 1 | -1) => void;
  onIntervalChange: (value: TimelineViewInterval) => void;
  onSearchChange: (value: string) => void;
  onShiftPeriod: (direction: -1 | 1) => void;
  onToday: () => void;
  searchFilter: string;
  timelinePeriodLabel: string;
  timelineZoom: number;
  viewInterval: TimelineViewInterval;
}

export const TimelineToolbar: React.FC<TimelineToolbarProps> = ({
  filterMenu,
  groupBy,
  onGroupByChange,
  onAdjustZoom,
  onIntervalChange,
  onSearchChange,
  onShiftPeriod,
  onToday,
  searchFilter,
  timelinePeriodLabel,
  timelineZoom,
  viewInterval,
}) => (
  <div className="panel-actions filter-toolbar timeline-toolbar timeline-topbar-controls">
    <TopbarResponsiveSearch
      actionCount={2}
      actions={
        <>
          {filterMenu}
          <CompactFilterMenu
            activeCount={0}
            ariaLabel="Sort schedule"
            buttonLabel="Sort"
            className="task-queue-sort-menu"
            icon={<ArrowDownUp size={14} />}
            iconOnly
            items={[{
              label: "Group by",
              content: <FilterDropdown
                allLabel="Group schedule by"
                ariaLabel="Group schedule by"
                className="task-queue-filter-menu-submenu"
                onChange={(selection) => onGroupByChange(selection[0] === "subsystem" ? "subsystem" : "team")}
                options={TASK_GROUP_OPTIONS}
                showAllOption={false}
                singleSelect
                value={[groupBy]}
              />,
            }]}
          />
        </>
      }
      ariaLabel="Search schedule"
      compactPlaceholder="Search"
      compactSwitchWidth={220}
      onChange={onSearchChange}
      placeholder="Search schedule..."
      value={searchFilter}
    />
    <SchedulePeriodControls
      onRangeChange={onIntervalChange}
      onShiftPeriod={onShiftPeriod}
      onToday={onToday}
      periodLabel={timelinePeriodLabel}
      presentation="timeline"
      range={viewInterval}
    />
    <WorkspaceTopbarZoom
      ariaLabel="Timeline zoom"
      canZoomIn={timelineZoom < TIMELINE_ZOOM_MAX}
      canZoomOut={timelineZoom > TIMELINE_ZOOM_MIN}
      decreaseLabel="Zoom out timeline"
      increaseLabel="Zoom in timeline"
      onZoomIn={() => onAdjustZoom(1)}
      onZoomOut={() => onAdjustZoom(-1)}
      toolbarClassName="workspace-topbar-zoom-slot-actions"
      value={formatTimelineZoomLabel(timelineZoom)}
    />

  </div>
);
