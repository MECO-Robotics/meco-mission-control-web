import { setTaskPrimaryTargetSelection } from "@/lib/appUtils/taskTargets/selection";
import type { CSSProperties, Dispatch, SetStateAction } from "react";
import { indexRecordsById } from "@/features/workspace/shared/model/indexRecordsById";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskPayload } from "@/types/payloads/task";
import type { TaskRecord } from "@/types/recordsExecution";
import { formatIterationVersion } from "@/lib/appUtils/common";
import { TASK_PRIORITY_OPTIONS } from "../../../../shared/model/workspaceOptions";
import {
  getTaskSelectedAssigneeIds,
  getTaskSelectedPrimaryTargetId,
} from "../../../../shared/task/taskTargeting";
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
  const selectedAssigneeIds = getTaskSelectedAssigneeIds(editableTask);
  const priorityText = taskDraft?.priority ?? activeTask.priority;
  const priorityPillClassName = `pill priority-${priorityText}`;
  const selectedPrimaryTargetId = getTaskSelectedPrimaryTargetId(editableTask);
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
  const ownerIdText = taskDraft?.ownerId ?? activeTask.ownerId ?? "";
  const ownerText = ownerIdText
    ? membersById[ownerIdText]?.name ?? "Unknown"
    : isDraftEditing
      ? "Choose owner"
      : "Unassigned";
  const mentorIdText = taskDraft?.mentorId ?? activeTask.mentorId ?? "";
  const mentorText = mentorIdText
    ? membersById[mentorIdText]?.name ?? "Unknown"
    : isDraftEditing
      ? "Choose mentor"
      : "Unassigned";
  const ownerName = editableTask.ownerId
    ? membersById[editableTask.ownerId]?.name ?? "Unknown"
    : "Unassigned";
  const mentorName = editableTask.mentorId
    ? membersById[editableTask.mentorId]?.name ?? "Unknown"
    : "Unassigned";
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
  const editableMentorOptions = bootstrap.members.filter(member => member.role === "mentor");
  const editableMemberOptions = bootstrap.members.filter(member => member.role === "student" || member.role === "lead");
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
        ? Array.from(new Set([...current.assigneeIds, ownerId]))
        : current.assigneeIds,
    }));
    setEditingField(null);
  };

  const handleAssignedChange = (selection: string[]) => {
    // Owner should remain assigned when present so owner/assignee views stay aligned.
    setTaskDraft?.((current) => ({
      ...current,
      assigneeIds: Array.from(
        new Set(
          [...selection, current.ownerId].filter(
            (memberId): memberId is string => Boolean(memberId),
          ),
        ),
      ),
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
    editableTask,
    handleAssignedChange,
    handleMentorChange,
    handleOwnerChange,
    handleSubsystemChange,
    mentorIdText,
    mentorName,
    mentorText,
    ownerIdText,
    ownerName,
    ownerText,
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
