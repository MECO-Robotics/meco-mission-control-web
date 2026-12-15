import { Users } from "lucide-react";
import { IconParts, IconPerson, IconSubsystems, IconTasks } from "@/components/shared/Icons";
import { projectOptions } from "@/lib/projectScope";
import type { BootstrapPayload } from "@/types/bootstrap";
import { CompactFilterMenu, compactFilterDropdownMenuItem as dropdown } from "../filters/workspaceCompactFilterMenu";
import { getWorkspaceFilterToneClassName, getWorkspaceStatusToneClassName } from "../filters/workspaceFilterTone";
import type { FilterSelection } from "../filters/workspaceFilterUtils";
import { TASK_PRIORITY_OPTIONS } from "../model/workspaceOptions";
import type { DropdownOption } from "../model/workspaceTypes";
import { TASK_SIGNAL_OPTIONS } from "./taskSignalOptions";

type Select = (selection: FilterSelection) => void;

type TaskFilterMenuProps = {
  activeFilterCount: number;
  onClearFilters: () => void;
  bootstrap: BootstrapPayload;
  isAllProjectsView: boolean;
  workTypeFilter: FilterSelection;
  workTypeFilterOptions: DropdownOption[];
  setWorkTypeFilter: Select;
  projectFilter: FilterSelection;
  setProjectFilter: Select;
  subsystemFilter: FilterSelection;
  subsystemFilterOptions: DropdownOption[];
  setSubsystemFilter: Select;
  statusFilter: FilterSelection;
  setStatusFilter: Select;
  priorityFilter: FilterSelection;
  setPriorityFilter: Select;
} & ({
  view: "timeline";
  activePersonFilter: FilterSelection;
  onChangePersonFilter: Select;
  responsibleGroupFilter: FilterSelection;
  setResponsibleGroupFilter: Select;
} | {
  view: "kanban";
  ownerFilter: FilterSelection;
  setOwnerFilter: Select;
});

function tones(tone: (id: string) => string) {
  return {
    getOptionToneClassName: (option: DropdownOption) => tone(option.id),
    getSelectedToneClassName: (selection: FilterSelection) => selection.length === 1 ? tone(selection[0]) : undefined,
  };
}

export function TaskFilterMenu(props: TaskFilterMenuProps) {
  const schedule = props.view === "timeline";
  const scope = schedule ? "timeline" : "tasks";
  const items = [
    dropdown({
      allLabel: "All projects", ariaLabel: `Filter ${scope} by project`, label: "Project",
      hidden: !props.isAllProjectsView, icon: <IconParts />,
      options: projectOptions(props.bootstrap), value: props.projectFilter, onChange: props.setProjectFilter,
    }),
  ];
  if (schedule) {
    items.push(dropdown({
      allLabel: "All people", ariaLabel: "Filter person", label: "Person", icon: <IconPerson />,
      options: props.bootstrap.members, value: props.activePersonFilter, onChange: props.onChangePersonFilter,
    }));
  }
  items.push(
    dropdown({
      allLabel: "All work types", ariaLabel: `Filter ${scope} by work type`, label: "Work type",
      icon: <IconTasks />, ...tones(getWorkspaceFilterToneClassName),
      options: props.workTypeFilterOptions, value: props.workTypeFilter, onChange: props.setWorkTypeFilter,
    }),
    dropdown({
      allLabel: "All subsystems and workstreams", ariaLabel: `Filter ${scope} by subsystem or workstream`,
      label: "Subsystem or workstream", icon: <IconSubsystems />, ...tones(getWorkspaceFilterToneClassName),
      options: props.subsystemFilterOptions, value: props.subsystemFilter, onChange: props.setSubsystemFilter,
    }),
  );
  if (!schedule) {
    items.push(
      dropdown({
        allLabel: "All assignees", ariaLabel: "Filter tasks by assignee", label: "Assignee", icon: <IconPerson />,
        options: props.bootstrap.members, value: props.ownerFilter, onChange: props.setOwnerFilter,
      }),
    );
  }
  items.push(
    dropdown({
      allLabel: "All statuses", ariaLabel: `Filter ${scope} by status`, label: "Status",
      icon: <IconTasks />, ...tones(getWorkspaceStatusToneClassName),
      options: TASK_SIGNAL_OPTIONS, value: props.statusFilter, onChange: props.setStatusFilter,
    }),
    dropdown({
      allLabel: "All priorities", ariaLabel: `Filter ${scope} by priority`, label: "Priority", icon: <IconTasks />,
      options: TASK_PRIORITY_OPTIONS, value: props.priorityFilter, onChange: props.setPriorityFilter,
    }),
  );
  if (schedule) {
    items.push(dropdown({
      allLabel: "All teams", ariaLabel: "Filter schedule by responsible team", label: "Team", icon: <Users size={14} />,
      options: props.bootstrap.responsibleGroups, value: props.responsibleGroupFilter, onChange: props.setResponsibleGroupFilter,
    }));
  }
  return (
    <CompactFilterMenu
      activeCount={props.activeFilterCount}
      onClearFilters={props.onClearFilters}
      ariaLabel={schedule ? "Schedule filters" : "Task filters"}
      buttonLabel="Filters"
      className={schedule ? "materials-filter-menu timeline-roster-filter" : "task-queue-filter-menu"}
      items={items}
    />
  );
}
