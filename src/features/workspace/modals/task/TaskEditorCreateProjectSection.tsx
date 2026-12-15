import { robotManufacturingProject } from "@/lib/taskDisciplines";
import type { Dispatch, SetStateAction } from "react";

import { IconTasks } from "@/components/shared/Icons";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskPayload } from "@/types/payloads/task";

import { FilterDropdown } from "../../shared/filters/FilterDropdown";
import { changeTaskProject, getTaskProjectOptions } from "@/lib/appUtils/taskTargets/payloadDefaults";

interface TaskEditorCreateProjectSectionProps {
  bootstrap: BootstrapPayload;
  setTaskDraft: Dispatch<SetStateAction<TaskPayload>>;
  taskDraft: TaskPayload;
}

export function TaskEditorCreateProjectSection({
  bootstrap,
  setTaskDraft,
  taskDraft,
}: TaskEditorCreateProjectSectionProps) {
  const selectedProject = bootstrap.projects.find(({ id }) => id === taskDraft.projectId);
  const { workTypes, groups } = getTaskProjectOptions(bootstrap, selectedProject);

  function changeSelection(next: TaskPayload) {
    if (next.manufacturingDetails && !robotManufacturingProject(bootstrap, next)) {
      if (!window.confirm("Discard the manufacturing details to change this task?")) return;
      setTaskDraft({ ...next, manufacturingDetails: null });
    } else {
      setTaskDraft(next);
    }
  }

  return (
    <div className="task-details-section-grid modal-wide">
      <label className="field task-detail-row task-detail-row-chip">
        <span style={{ color: "var(--text-title)" }}>Project</span>
        <FilterDropdown
          allLabel="Choose project"
          ariaLabel="Set project"
          buttonInlineEditField="project"
          className="task-queue-filter-menu-submenu"
          icon={<IconTasks />}
          showAllOption={false}
          singleSelect
          onChange={([id]) => {
            if (id) changeSelection(changeTaskProject(taskDraft, bootstrap, id));
          }}
          options={bootstrap.projects}
          value={taskDraft.projectId ? [taskDraft.projectId] : []}
        />
      </label>
      <label className="field task-detail-row task-detail-row-chip">
        <span style={{ color: "var(--text-title)" }}>Work type</span>
        <select
          onChange={(event) => changeSelection({ ...taskDraft, workTypeId: event.target.value })}
          value={taskDraft.workTypeId}
        >
          {workTypes.map((workType) => <option key={workType.id} value={workType.id}>{workType.name}</option>)}
        </select>
      </label>
      <label className="field task-detail-row task-detail-row-chip">
        <span style={{ color: "var(--text-title)" }}>Responsible group</span>
        <select
          onChange={(event) => setTaskDraft((current) => ({ ...current, responsibleGroupId: event.target.value || null }))}
          value={taskDraft.responsibleGroupId ?? ""}
        >
          <option value="">Unassigned group</option>
          {groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
        </select>
      </label>
    </div>
  );
}
