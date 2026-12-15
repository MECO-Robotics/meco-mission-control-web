import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";

import { toErrorMessage } from "@/lib/appUtils/common";
import { createTask, updateTaskRecord, deleteTaskRecord } from "@/lib/auth/records/task";
import {
  createTaskDependencyRecord,
  deleteTaskDependencyRecord,
  updateTaskDependencyRecord,
} from "@/lib/auth/records/taskRelations";
import {
  normalizeTaskPayload, buildTaskDependencyPayload,
} from "@/features/workspace/tasks/domain/taskPayloadNormalization";
import {
  syncTaskDependencies,
  type TaskRelationPersistence,
} from "@/features/workspace/tasks/services/taskRelationsSync";
import type { TaskDependencyRecord, TaskRecord } from "@/types/recordsExecution";
import { buildTaskEditSuccessNotice } from "@/features/workspace/workspaceEditToastNotice";

import { buildEmptyTaskPayload } from "@/lib/appUtils/taskTargets/payloadDefaults";
import { taskToPayload } from "@/lib/appUtils/taskTargets/conversions";
import { EMPTY_BOOTSTRAP } from "@/features/workspace/shared/model/bootstrapDefaults";
import { useCatalogEditorLifecycle } from "@/app/workspaceCatalog/useCatalogEditorLifecycle";
import { applyTaskEditIntentToDraft } from "./taskEditIntentDraft";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskEditCommand, TaskPayload } from "@/types/payloads/task";
import type { TaskWorkflowStatus } from "@/types/common";
import type { OpenEditTaskModalOptions } from "@/types/taskEditIntent";
import type { WorkspaceLoader } from "@/app/hooks/workspace/loader/useAppWorkspaceLoaderWorkspaceTypes";
import type { WorkspaceEditToastNotice } from "@/features/workspace/workspaceEditToastNotice";

const TASK_RELATION_PERSISTENCE: TaskRelationPersistence = {
  createTaskDependencyRecord,
  updateTaskDependencyRecord,
  deleteTaskDependencyRecord,
};

export function useTaskEditor({ bootstrap, scopedBootstrap, selectedProjectId, selectedSeasonId,
  setBootstrap, handleUnauthorized, loadWorkspace, setDataMessage, enqueueTaskEditNotice,
}: {
  bootstrap: BootstrapPayload;
  scopedBootstrap: BootstrapPayload;
  selectedProjectId: string | null;
  selectedSeasonId: string | null;
  setBootstrap: Dispatch<SetStateAction<BootstrapPayload>>;
  handleUnauthorized: () => void;
  loadWorkspace: WorkspaceLoader;
  setDataMessage: (message: string | null) => void;
  enqueueTaskEditNotice: (notice: WorkspaceEditToastNotice) => void;
}) {
  const [taskModalMode, setTaskModalMode] = useState<"create" | "edit" | null>(null);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [activeTimelineTaskDetailId, setActiveTimelineTaskDetailId] = useState<string | null>(null);
  const [taskDraft, setTaskDraft] = useState<TaskPayload>(() => buildEmptyTaskPayload(EMPTY_BOOTSTRAP));
  const opening = useRef<{ record: TaskRecord; draft: TaskPayload } | null>(null);
  const [taskSaveError, setTaskSaveError] = useState<string | null>(null);
  const [showTimelineCreateToggleInTaskModal, setShowTimelineCreateToggleInTaskModal] = useState(false);
  const [timelineMilestoneCreateSignal, setTimelineMilestoneCreateSignal] = useState(0);
  const { beginOperation, captureWorkspace, captureEditor, resetEditor, isSaving: isSavingTask, isDeleting: isDeletingTask } =
    useCatalogEditorLifecycle({ loadWorkspace, selectedProjectId, selectedSeasonId });
  const activeTask = scopedBootstrap.tasks.find((task) => task.id === activeTaskId) ?? null;
  const activeTimelineTaskDetail = scopedBootstrap.tasks.find((task) => task.id === activeTimelineTaskDetailId) ?? null;

  const closeTaskModal = useCallback(() => {
    resetEditor();
    opening.current = null;
    setTaskSaveError(null);
    setTaskModalMode(null);
    setActiveTaskId(null);
    setShowTimelineCreateToggleInTaskModal(false);
  }, [resetEditor]);

  useEffect(() => closeTaskModal(), [closeTaskModal, selectedProjectId, selectedSeasonId]);
  useEffect(() => {
    if (bootstrap === EMPTY_BOOTSTRAP || (taskModalMode === "edit" && !bootstrap.tasks.some((task) => task.id === activeTaskId))) closeTaskModal();
    if (activeTimelineTaskDetailId && !activeTimelineTaskDetail) setActiveTimelineTaskDetailId(null);
  }, [activeTaskId, activeTimelineTaskDetail, activeTimelineTaskDetailId, bootstrap, closeTaskModal, taskModalMode]);

  function openCreateTaskModal(options: { memberId?: string; fromTimeline?: boolean } = {}) {
    resetEditor();
    opening.current = null;
    setTaskSaveError(null);
    setActiveTimelineTaskDetailId(null);
    setActiveTaskId(null);
    const draft = buildEmptyTaskPayload(scopedBootstrap, selectedProjectId);
    setTaskDraft(options.memberId ? { ...draft, assigneeIds: [options.memberId], ownerId: options.memberId } : draft);
    setShowTimelineCreateToggleInTaskModal(options.fromTimeline ?? false);
    setTaskModalMode("create");
  }
  function openEditTaskModal(task: TaskRecord, options?: OpenEditTaskModalOptions) {
    resetEditor();
    opening.current = null;
    setTaskSaveError(null);
    setActiveTimelineTaskDetailId(null);
    setActiveTaskId(task.id);
    // Dependency edits compare the complete opening set, including hidden targets.
    const draft = taskToPayload(task, bootstrap);
    opening.current = { record: task, draft: normalizeTaskPayload(draft) };
    setTaskDraft(applyTaskEditIntentToDraft(draft, options));
    setShowTimelineCreateToggleInTaskModal(false);
    setTaskModalMode("edit");
  }
  function restoreTimelineTaskDetails(taskId: string | null) {
    closeTaskModal();
    setActiveTimelineTaskDetailId(taskId);
  }
  function leaveTaskDetails(taskId?: string) {
    restoreTimelineTaskDetails(null);
    const editor = captureEditor();
    return () => { if (editor.isCurrent()) setActiveTimelineTaskDetailId(taskId ?? null); };
  }
  function switchTaskCreateToMilestone() {
    closeTaskModal();
    setTimelineMilestoneCreateSignal((current) => current + 1);
  }

  const isRobotManufacturing = taskModalMode &&
    bootstrap.projects.some((project) => project.id === taskDraft.projectId && project.projectType === "robot") &&
    bootstrap.workTypes.some((type) => type.id === taskDraft.workTypeId && type.code === "manufacturing");
  let manufacturingError: string | null = null;
  if (isRobotManufacturing && !taskDraft.manufacturingDetails) {
    manufacturingError = "Open Advanced and add manufacturing details before saving this task.";
  } else if (taskModalMode && !isRobotManufacturing && taskDraft.manufacturingDetails) {
    manufacturingError = "Choose the Manufacturing work type in a robot project to save these manufacturing details.";
  }

  async function handleTaskSubmit(milestone: React.FormEvent<HTMLFormElement>) {
    milestone.preventDefault();
    if (manufacturingError || !taskModalMode || (taskModalMode === "edit" && !activeTaskId)) return;
    const operation = beginOperation();
    if (!operation) return;
    const workspace = captureWorkspace();
    const publish = (update: (current: BootstrapPayload) => BootstrapPayload) =>
      setBootstrap((current) => workspace.isCurrent() ? update(current) : current);
    setTaskSaveError(null);

    try {
      const payload = normalizeTaskPayload(taskDraft);
      const isEdit = taskModalMode === "edit";
      const initial = opening.current;
      let savedTask: TaskRecord;

      if (taskModalMode === "create") {
        savedTask = await createTask(payload, handleUnauthorized);
      } else if (taskModalMode === "edit" && activeTaskId) {
        const { status, taskDependencies, ...withoutStatus } = payload;
        const fields = status === "unrecorded" ? withoutStatus : { ...withoutStatus, status };
        let patch: TaskEditCommand = fields;
        if (initial) {
          const changed = Object.entries(fields).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(initial.draft[key as keyof TaskPayload]));
          const expected = Object.fromEntries(changed.map(([key]) => [key, initial.record[key as keyof TaskRecord] ?? (key === "photoUrl" ? "" : null)]));
          const edges = (rows: TaskPayload["taskDependencies"]) => (rows ?? []).filter(edge => edge.refId).map(edge => buildTaskDependencyPayload(activeTaskId, edge));
          const before = edges(initial.draft.taskDependencies), after = edges(taskDependencies);
          patch = { ...Object.fromEntries(changed), expected, ...(JSON.stringify(before) === JSON.stringify(after) ? {} : { dependencyEdit: { before, after } }) };
        }
        savedTask = await updateTaskRecord(activeTaskId, patch, handleUnauthorized);
      } else {
        return;
      }
      if (!workspace.isCurrent()) return;

      publish((current) => ({ ...current, tasks: [...current.tasks.filter((task) => task.id !== savedTask.id), savedTask] }));
      if (operation.isCurrent()) {
        setActiveTaskId(savedTask.id);
        setTaskModalMode("edit");
      }

      if (!initial && !await syncTaskDependencies({
        taskId: savedTask.id,
        canPersist: workspace.isCurrent,
        desiredDependencies: taskDraft.taskDependencies,
        existingDependencies: (bootstrap.taskDependencies ?? []).filter(
          (dependency): dependency is TaskDependencyRecord => dependency.taskId === savedTask.id,
        ),
        handleUnauthorized,
        onPersisted: (draft, record) => {
          if (!workspace.isCurrent()) return;
          if (operation.isCurrent()) setTaskDraft((current) => operation.isCurrent() ? ({ ...current, taskDependencies: current.taskDependencies?.map((item) => item === draft || (draft.id && item.id === draft.id) ? { ...item, id: record.id } : item) }) : current);
          publish((current) => ({ ...current, taskDependencies: [...(current.taskDependencies ?? []).filter((item) => item.id !== record.id), record] }));
        },
        onDeleted: (id) => { if (workspace.isCurrent()) publish((current) => ({ ...current, taskDependencies: (current.taskDependencies ?? []).filter((item) => item.id !== id) })); },
      }, TASK_RELATION_PERSISTENCE)) return;
      if (!workspace.isCurrent()) return;
      const refreshed = await operation.refresh();
      if (operation.isCurrent()) {
        if (isEdit && refreshed) enqueueTaskEditNotice(buildTaskEditSuccessNotice());
        closeTaskModal();
      }
    } catch (error) {
      if (operation.isCurrent()) {
        setTaskSaveError(toErrorMessage(error));
        if (error instanceof Error && "statusCode" in error && error.statusCode === 409) await operation.refresh();
      }
    } finally {
      operation.finish();
    }
  }

  async function handleTaskStatusChange(task: TaskRecord, status: TaskWorkflowStatus) {
    if (task.status === status) return;
    const workspace = captureWorkspace();
    setDataMessage(null);
    try {
      await updateTaskRecord(task.id, { status, expected: { status: task.status } }, handleUnauthorized);
      const refreshed = await workspace.refresh();
      if (refreshed && workspace.isCurrent()) enqueueTaskEditNotice(buildTaskEditSuccessNotice());
    } catch (error) {
      if (workspace.isCurrent()) setDataMessage(toErrorMessage(error));
    }
  }
  async function handleDeleteTask(taskId: string) {
    const operation = beginOperation("delete");
    if (!operation) return;
    setDataMessage(null);
    try {
      await deleteTaskRecord(taskId, handleUnauthorized);
      await operation.refresh();
      if (operation.isCurrent() && activeTaskId === taskId) closeTaskModal();
    } catch (error) {
      if (operation.isCurrent()) setDataMessage(toErrorMessage(error));
    } finally {
      operation.finish();
    }
  }
  return {
    taskModalMode, activeTaskId, taskDraft, setTaskDraft, taskSaveError: manufacturingError ?? taskSaveError, activeTask,
    activeTimelineTaskDetailId, activeTimelineTaskDetail, isSavingTask, isDeletingTask,
    showTimelineCreateToggleInTaskModal, timelineMilestoneCreateSignal,
    closeTaskModal, openCreateTaskModal, openEditTaskModal, restoreTimelineTaskDetails, leaveTaskDetails,
    openCreateTaskModalForMember: (memberId: string) => openCreateTaskModal({ memberId }),
    openCreateTaskModalFromTimeline: () => openCreateTaskModal({ fromTimeline: true }),
    openTimelineTaskDetailsModal: (task: TaskRecord) => restoreTimelineTaskDetails(task.id),
    closeTimelineTaskDetailsModal: () => restoreTimelineTaskDetails(null),
    switchTaskCreateToMilestone, handleTaskSubmit, handleDeleteTask, handleTaskStatusChange,
  };
}
