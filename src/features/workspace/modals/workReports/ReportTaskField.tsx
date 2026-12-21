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
          const sameTask = selectedTask?.id === task.id;
          if (photoUrl && !sameTask && !window.confirm("Remove the attached media to change tasks?")) return;
          onSelect(task, sameTask ? photoUrl ?? "" : "");
        }}
      />
      {!options.length ? <small>No tasks are available in this filtered workspace.</small>
        : taskId && !selectedTask ? <small role="alert">This task is no longer available. Choose another task.</small>
        : selectedTask && <small>{selectedTask.summary}</small>}
    </label>
  );
}

export function ReportParticipants({ members, task, value, onChange }: {
  members: BootstrapPayload["members"];
  task?: TaskRecord;
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const assigned = new Set([task?.ownerId, ...(task?.assigneeIds ?? [])]);
  const options = members.map(({ id, name }) => ({ id, name }))
    .sort((a, b) => Number(assigned.has(b.id)) - Number(assigned.has(a.id)));
  const suggestions = options.filter(member => assigned.has(member.id) && !value.includes(member.id));
  return <div className="field modal-wide">
    <span>Participants</span>
    <FilterDropdown allLabel="Select participants" ariaLabel="Participants" portalMenu compactSummary
      buttonContent={<span>{value.length ? `Participants (${value.length})` : "Select participants"}</span>}
      onChange={onChange} options={options} showAllOption={false} value={value} />
    {!!value.length && <small>{value.map(id => options.find(member => member.id === id)?.name).filter(Boolean).join(", ")}</small>}
    {suggestions.length > 0 && suggestions.length <= 3 && (
      <div role="group" aria-label="Assigned teammates" style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
        {suggestions.map(member => <button className="secondary-action" type="button" key={member.id}
          onClick={() => onChange([...value, member.id])}>Include {member.name}</button>)}
      </div>
    )}
  </div>;
}
