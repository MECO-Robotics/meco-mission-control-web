import { useMemo } from "react";
import { projectOptions, scopedOptions } from "@/lib/projectScope";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskRecord } from "@/types/recordsExecution";
import { FilterDropdown } from "../../shared/filters/FilterDropdown";
import { taskTargetOptions } from "../../shared/task/taskFilters";

function reportTaskOptions(bootstrap: BootstrapPayload) {
  const projects = new Map(projectOptions(bootstrap).map(({ id, name }) => [id, name]));
  const targets = new Map(taskTargetOptions(bootstrap).map(({ id, name }) => [id, name]));
  const tasks = bootstrap.tasks.map(({ id, title, projectId, subsystemIds, workstreamIds }) => {
    const context = [
      ...subsystemIds.map(key => targets.get(`subsystem:${key}`)),
      ...workstreamIds.map(key => targets.get(`workstream:${key}`)),
    ].filter(Boolean).join(", ");
    return { id, projectId, name: context ? `${title} · ${context}` : title };
  });
  return scopedOptions(tasks, task => projects.get(task.projectId) ?? task.projectId);
}

export function ReportTaskField({ bootstrap, taskId, selectedTask, photoUrl, onSelect }: {
  bootstrap: BootstrapPayload;
  taskId?: string;
  selectedTask?: TaskRecord;
  photoUrl?: string;
  onSelect: (task: TaskRecord, photoUrl: string) => void;
}) {
  const options = useMemo(() => reportTaskOptions(bootstrap), [bootstrap]);
  return (
    <label className="field modal-wide">
      <span>Task</span>
      <FilterDropdown
        allLabel="Choose a task"
        ariaLabel="Task"
        portalMenu
        singleSelect
        showAllOption={false}
        options={options}
        buttonContent={!selectedTask ? <span>Choose a task</span> : undefined}
        value={selectedTask ? [selectedTask.id] : []}
        onChange={([id]) => {
          const task = bootstrap.tasks.find(candidate => candidate.id === id);
          if (!task) return;
          const sameProject = selectedTask?.projectId === task.projectId;
          if (photoUrl && !sameProject && !window.confirm("Remove the attached media to change projects?")) return;
          onSelect(task, sameProject ? photoUrl ?? "" : "");
        }}
      />
      {!options.length ? <small>No tasks are available in this filtered workspace.</small>
        : taskId && !selectedTask ? <small role="alert">This task is no longer available. Choose another task.</small>
        : selectedTask && <small>{selectedTask.summary}</small>}
    </label>
  );
}
