import { taskPeople } from "@/lib/appUtils/taskTargets/payloadDefaults";
import { includeSelectedOptions } from "../../../../shared/filters/workspaceFilterUtils";
import { setTaskPrimaryTargetSelection } from "@/lib/appUtils/taskTargets/selection";
import type { CSSProperties, Dispatch, SetStateAction } from "react";
import { indexRecordsById, uniqueIds } from "@/lib/recordIds";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskPayload } from "@/types/payloads/task";
import type { TaskRecord } from "@/types/recordsExecution";
import { formatIterationVersion } from "@/lib/appUtils/common";
import { TASK_PRIORITY_OPTIONS } from "../../../../shared/model/workspaceOptions";
import { taskAssigneeIds } from "@/lib/appUtils/taskTargets/conversions";
import type { TaskDetailsEditableField } from "../../taskModalTypes";
import { getStableToneClassName } from "./taskDetailsOverviewTone";

interface UseTaskDetailsOverviewModelArgs {
  activeTask: TaskRecord;
  bootstrap: BootstrapPayload;
  setEditingField: Dispatch<SetStateAction<TaskDetailsEditableField | null>>;
  setTaskDraft?: Dispatch<SetStateAction<TaskPayload>>;
  taskDraft?: TaskPayload;
}

export function useTaskDetailsOverviewModel({
  activeTask,
  bootstrap,
  setEditingField,
  setTaskDraft,
  taskDraft,
}: UseTaskDetailsOverviewModelArgs) {
  const editableTask = taskDraft ?? activeTask;
  const isDraftEditing = Boolean(taskDraft);
  const membersById = indexRecordsById(bootstrap.members);
  const subsystemsById = indexRecordsById(bootstrap.subsystems);
  const selectedAssigneeIds = taskAssigneeIds(editableTask);
  const priorityText = taskDraft?.priority ?? activeTask.priority;
  const priorityPillClassName = `pill priority-${priorityText}`;
  const selectedPrimaryTargetId = editableTask.subsystemIds[0] ?? "";
  const projectSubsystems = bootstrap.subsystems
    .filter((subsystem) => subsystem.projectId === editableTask.projectId)
    .sort(
      (left, right) =>
        left.name.localeCompare(right.name) || left.iteration - right.iteration,
    );
  const primaryTargetOptions = projectSubsystems.map((subsystem) => ({
    id: subsystem.id,
    name: `${subsystem.name} (${formatIterationVersion(subsystem.iteration)})`,
  }));
  const selectedPrimaryTarget = selectedPrimaryTargetId
    ? subsystemsById[selectedPrimaryTargetId] ?? null
    : null;
  function person(id: string | null, placeholder: string) {
    return {
      id,
      name: id ? membersById[id]?.name ?? "Unknown" : isDraftEditing ? placeholder : "Unassigned",
    };
  }
  const subsystemText = selectedPrimaryTargetId
    ? selectedPrimaryTarget
      ? `${selectedPrimaryTarget.name} (${formatIterationVersion(selectedPrimaryTarget.iteration)})`
      : "No subsystem linked"
    : isDraftEditing
      ? "Choose subsystem"
      : "No subsystem linked";
  const assigneeNames = selectedAssigneeIds
    .map((memberId) => membersById[memberId]?.name)
    .filter((name): name is string => Boolean(name));
  const project = bootstrap.projects.find(item => item.id === editableTask.projectId);
  const { owners, mentors, assignees } = taskPeople(bootstrap, project);
  const savedName = (id: string) => membersById[id]?.name ?? `Unavailable member · ${id}`;
  const editableMentorOptions = includeSelectedOptions(mentors, uniqueIds([editableTask.mentorId]), savedName);
  const editableMemberOptions = includeSelectedOptions(owners, uniqueIds([editableTask.ownerId]), savedName);
  const assigneeOptions = includeSelectedOptions(assignees, selectedAssigneeIds, savedName);
  const getSubsystemOptionToneClassName = (option: { id: string }) =>
    getStableToneClassName(option.id);
  const subsystemToneClassName = selectedPrimaryTargetId
    ? getSubsystemOptionToneClassName({ id: selectedPrimaryTargetId })
    : "filter-tone-neutral";
  const subsystemPillClassName = `pill task-detail-subsystem-pill ${subsystemToneClassName}`;
  const subsystemPillStyle = {
    "--task-detail-pill-accent": selectedPrimaryTarget?.color ?? undefined,
  } as CSSProperties;

  const setSummary = (summary: string) => {
    setTaskDraft?.((current) => ({ ...current, summary }));
  };

  const setPriority = (priority: TaskPayload["priority"]) => {
    setTaskDraft?.((current) => ({ ...current, priority }));
  };

  const handleSubsystemChange = (selection: string[]) => {
    setTaskDraft?.((current) =>
      setTaskPrimaryTargetSelection(current, bootstrap, selection[0] ?? ""),
    );
    setEditingField(null);
  };

  const handleOwnerChange = (selection: string[]) => {
    const ownerId = selection[0] ?? null;
    setTaskDraft?.((current) => ({
      ...current,
      ownerId,
      assigneeIds: ownerId
        ? uniqueIds([...current.assigneeIds, ownerId])
        : current.assigneeIds,
    }));
    setEditingField(null);
  };

  const handleAssignedChange = (selection: string[]) => {
    // Owner should remain assigned when present so owner/assignee views stay aligned.
    setTaskDraft?.((current) => ({
      ...current,
      assigneeIds: uniqueIds([...selection, current.ownerId]),
    }));
    setEditingField(null);
  };

  const handleMentorChange = (selection: string[]) => {
    setTaskDraft?.((current) => ({
      ...current,
      mentorId: selection[0] ?? null,
    }));
    setEditingField(null);
  };

  return {
    assigneeNames,
    editableMemberOptions,
    editableMentorOptions,
    assigneeOptions,
    editableTask,
    handleAssignedChange,
    handleMentorChange,
    handleOwnerChange,
    handleSubsystemChange,
    mentor: person(editableTask.mentorId, "Choose mentor"),
    owner: person(editableTask.ownerId, "Choose owner"),
    primaryTargetOptions,
    priorityPillClassName,
    priorityText,
    selectedAssigneeIds,
    selectedPrimaryTargetId,
    setPriority,
    setSummary,
    subsystemPillClassName,
    subsystemPillStyle,
    subsystemText,
    getSubsystemOptionToneClassName,
    taskSummary: taskDraft?.summary ?? activeTask.summary,
    taskPriorityOptions: TASK_PRIORITY_OPTIONS,
  };
}

export type TaskDetailsOverviewModel = ReturnType<typeof useTaskDetailsOverviewModel>;
