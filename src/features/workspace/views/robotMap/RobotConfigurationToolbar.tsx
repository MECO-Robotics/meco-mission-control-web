import { Bot } from "lucide-react";
import { IconEdit } from "@/components/shared/Icons";
import { TopbarResponsiveSearch } from "@/features/workspace/shared/filters/TopbarResponsiveSearch";
import { AppTopbarSlotPortal } from "@/components/layout/AppTopbarSlotPortal";
import { FilterDropdown } from "@/features/workspace/shared/filters/FilterDropdown";
import { WorkspaceSortMenu } from "@/features/workspace/shared/filters/WorkspaceSortMenu";
import { TopbarAction, WorkspaceTopbarControls } from "@/features/workspace/shared/topbar/WorkspaceTopbarControls";
import type { BootstrapPayload } from "@/types/bootstrap";

interface RobotConfigurationToolbarProps {
  availableRobotProjects: BootstrapPayload["projects"];
  onSelectProject?: (projectId: string | null) => void;
  onBatteryFleet?: () => void;
  onEditSelectedRobot?: () => void;
  onSearchChange: (value: string) => void;
  search: string;
  sortDirection: "asc" | "desc";
  sortField: string;
  onSortDirectionChange: (value: "asc" | "desc") => void;
  onSortFieldChange: (value: string) => void;
  selectedProjectId: string | null;
}

export function RobotConfigurationToolbar({
  availableRobotProjects,
  onSelectProject,
  onBatteryFleet,
  onEditSelectedRobot,
  onSearchChange,
  search,
  sortDirection,
  sortField,
  onSortDirectionChange,
  onSortFieldChange,
  selectedProjectId,
}: RobotConfigurationToolbarProps) {
  return (
    <AppTopbarSlotPortal slot="controls">
      <WorkspaceTopbarControls
        actionsStart={
          availableRobotProjects.length > 0 && onSelectProject ? (
            <FilterDropdown
              allLabel="All robots"
              ariaLabel="Select robot project"
              buttonDataTutorialTarget="robot-select"
              className="task-queue-filter-menu robot-project-menu"
              icon={<Bot size={14} strokeWidth={2} />}
              onChange={(selection) => onSelectProject(selection[0] ?? null)}
              options={availableRobotProjects}
              singleSelect
              value={selectedProjectId ? [selectedProjectId] : []}
            />
          ) : null
        }
        actionsEnd={<>{onBatteryFleet && <TopbarAction label="Battery fleet" shortLabel="Fleet" onClick={onBatteryFleet} />}{selectedProjectId && onEditSelectedRobot ? (
          <button
            aria-label="Edit robot name"
            className="secondary-action icon-button"
            onClick={onEditSelectedRobot}
            title="Edit robot name"
            type="button"
          >
            <IconEdit />
          </button>
        ) : null}</>}
        search={
          <TopbarResponsiveSearch
            actions={
              <WorkspaceSortMenu
                direction={sortDirection}
                field={sortField}
                label="robot map"
                onDirectionChange={onSortDirectionChange}
                onFieldChange={onSortFieldChange}
                options={[
                  { label: "Layout", value: "layout" },
                  { label: "Name", value: "name" },
                  { label: "Mechanisms", value: "mechanisms" },
                  { label: "Parts", value: "parts" },
                ]}
              />
            }
            ariaLabel="Search subsystems, mechanisms, and parts"
            compactPlaceholder="Search"
            onChange={onSearchChange}
            placeholder="Search subsystem or mechanism..."
            value={search}
          />
        }
      />
    </AppTopbarSlotPortal>
  );
}
