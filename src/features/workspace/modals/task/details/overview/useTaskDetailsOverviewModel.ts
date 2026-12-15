import { taskPeople, taskProjectTargets } from "@/lib/appUtils/taskTargets/payloadDefaults";
import { includeSelectedOptions } from "../../../../shared/filters/workspaceFilterUtils";
import { setTaskSubsystem } from "@/lib/appUtils/taskTargets/selection";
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
  const selectedAssigneeIds = taskAssigneeIds(editableTask);
  const priorityText = taskDraft?.priority ?? activeTask.priority;
  const priorityPillClassName = `pill priority-${priorityText}`;
  const project = bootstrap.projects.find(item => item.id === editableTask.projectId);
  const { isRobot, subsystems, workstreams } = taskProjectTargets(bootstrap, project);
  const targetLabel = isRobot ? "Subsystem" : "Workstream";
  const targetIds = isRobot ? editableTask.subsystemIds : editableTask.workstreamIds;
  const targets: { id: string; name: string; color?: string }[] = isRobot
    ? subsystems.sort((a, b) => a.name.localeCompare(b.name) || a.iteration - b.iteration)
      .map(({ id, name, color, iteration }) => ({ id, name: `${name} (${formatIterationVersion(iteration)})`, color }))
    : workstreams.filter(row => !row.isArchived || targetIds.includes(row.id));
  const unavailable = (id: string) => `Unavailable ${targetLabel.toLowerCase()} · ${id}`;
  const targetOptions = includeSelectedOptions(targets, targetIds, unavailable);
  const targetsById = indexRecordsById(targets);
  const emptyTarget = `No ${targetLabel.toLowerCase()} linked`;
  const targetText = targetIds.map(id => targetsById[id]?.name ?? unavailable(id)).join(", ") ||
    (isDraftEditing ? `Choose ${targetLabel.toLowerCase()}` : emptyTarget);

  function person(id: string | null, placeholder: string) {
    return {
      id,
      name: id ? membersById[id]?.name ?? "Unknown" : isDraftEditing ? placeholder : "Unassigned",
    };
  }
  const assigneeNames = selectedAssigneeIds
    .map((memberId) => membersById[memberId]?.name)
    .filter((name): name is string => Boolean(name));
  const { owners, mentors, assignees } = taskPeople(bootstrap, project);
  const savedName = (id: string) => membersById[id]?.name ?? `Unavailable member · ${id}`;
  const editableMentorOptions = includeSelectedOptions(mentors, uniqueIds([editableTask.mentorId]), savedName);
  const editableMemberOptions = includeSelectedOptions(owners, uniqueIds([editableTask.ownerId]), savedName);
  const assigneeOptions = includeSelectedOptions(assignees, selectedAssigneeIds, savedName);
  const targetTone = targetIds.length ? getStableToneClassName(targetIds[0]) : "filter-tone-neutral";
  const targetPillClassName = `pill task-detail-subsystem-pill ${targetTone}`;
  const targetPillStyle = {
    "--task-detail-pill-accent": targetsById[targetIds[0]]?.color,
  } as CSSProperties;

  const setSummary = (summary: string) => {
    setTaskDraft?.((current) => ({ ...current, summary }));
  };

  const setPriority = (priority: TaskPayload["priority"]) => {
    setTaskDraft?.((current) => ({ ...current, priority }));
  };

  const handleTargetChange = (selection: string[]) => {
    setTaskDraft?.(current => isRobot
      ? setTaskSubsystem(current, bootstrap, selection[0] ?? "")
      : { ...current, workstreamIds: uniqueIds(selection) });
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
    handleTargetChange,
    isRobot,
    emptyTarget,
    targetLabel,
    mentor: person(editableTask.mentorId, "Choose mentor"),
    owner: person(editableTask.ownerId, "Choose owner"),
    targetOptions,
    priorityPillClassName,
    priorityText,
    selectedAssigneeIds,
    targetIds,
    setPriority,
    setSummary,
    targetPillClassName,
    targetPillStyle,
    targetText,
    taskSummary: taskDraft?.summary ?? activeTask.summary,
    taskPriorityOptions: TASK_PRIORITY_OPTIONS,
  };
}

export type TaskDetailsOverviewModel = ReturnType<typeof useTaskDetailsOverviewModel>;
