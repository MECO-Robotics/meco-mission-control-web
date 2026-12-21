import { projectOptions } from "@/lib/projectScope";
import { applyTaskSelection } from "./applyTaskSelection";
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
            if (!id || id === taskDraft.projectId) return;
            if (taskDraft.photoUrl && !window.confirm("Remove the task photo and switch projects?")) return;
            applyTaskSelection(bootstrap, changeTaskProject(taskDraft, bootstrap, id), setTaskDraft);
          }}
          options={projectOptions(bootstrap)}
          value={taskDraft.projectId ? [taskDraft.projectId] : []}
        />
      </label>
      <label className="field task-detail-row task-detail-row-chip">
        <span style={{ color: "var(--text-title)" }}>Work type</span>
        <select
          onChange={(event) => applyTaskSelection(bootstrap, { ...taskDraft, workTypeId: event.target.value }, setTaskDraft)}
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
