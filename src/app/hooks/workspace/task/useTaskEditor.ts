import { robotManufacturingProject } from "@/lib/taskDisciplines";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";

import { toErrorMessage } from "@/lib/appUtils/common";
import { createTask, updateTaskRecord, deleteTaskRecord } from "@/lib/auth/records/task";
import { shouldHandleLocally } from "@/lib/localWorkspace/session";
import { createClientOperationId } from "@/lib/appUtils/clientOperationId";
import { normalizeTaskPayload, taskChanges, type TaskOpening } from "@/lib/appUtils/taskTargets/commands";
import type { TaskRecord } from "@/types/recordsExecution";
import { buildTaskEditSuccessNotice } from "@/features/workspace/workspaceEditToastNotice";

import { buildEmptyTaskPayload } from "@/lib/appUtils/taskTargets/payloadDefaults";
import { taskToPayload } from "@/lib/appUtils/taskTargets/conversions";
import { EMPTY_BOOTSTRAP } from "@/features/workspace/shared/model/bootstrapDefaults";
import { useCatalogEditorLifecycle } from "@/app/workspaceCatalog/useCatalogEditorLifecycle";
import { newTaskDependency } from "@/lib/appUtils/taskTargets/dependencies";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskPayload } from "@/types/payloads/task";
import type { TaskWorkflowStatus } from "@/types/common";
import type { OpenEditTaskModalOptions } from "@/types/taskEditIntent";
import type { WorkspaceLoader } from "@/app/hooks/workspace/loader/useAppWorkspaceLoaderWorkspaceTypes";
import type { WorkspaceEditToastNotice } from "@/features/workspace/workspaceEditToastNotice";

export function useTaskEditor({ canApplyTaskDelta, bootstrap, scopedBootstrap, selectedProjectId, selectedSeasonId,
  setBootstrap, handleUnauthorized, loadWorkspace, setDataMessage, enqueueTaskEditNotice,
}: {
  canApplyTaskDelta: boolean;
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
  const opening = useRef<TaskOpening | null>(null);
  const pendingEdit = useRef<TaskPayload | null>(null);
  const pendingCreate = useRef<{ operationId: string; payload: TaskPayload } | null>(null);
  const [taskSaveError, setTaskSaveError] = useState<string | null>(null);
  const [showTimelineCreateToggleInTaskModal, setShowTimelineCreateToggleInTaskModal] = useState(false);
  const [timelineMilestoneCreateSignal, setTimelineMilestoneCreateSignal] = useState(0);
  const { beginOperation, captureWorkspace, captureEditor, resetEditor, isSaving: isSavingTask, isDeleting: isDeletingTask } =
    useCatalogEditorLifecycle({ loadWorkspace, selectedProjectId, selectedSeasonId });
  const editableSnapshot = useRef<BootstrapPayload | null>(null);
  useLayoutEffect(() => {
    editableSnapshot.current = canApplyTaskDelta ? bootstrap : null;
  }, [bootstrap, canApplyTaskDelta]);
  const activeTask = activeTaskId ? scopedBootstrap.tasks.find(task => task.id === activeTaskId) ?? null : null;
  const activeTimelineTaskDetail = activeTimelineTaskDetailId
    ? scopedBootstrap.tasks.find(task => task.id === activeTimelineTaskDetailId) ?? null : null;

  const resetTaskEditor = useCallback(() => {
    resetEditor();
    opening.current = null;
    pendingEdit.current = null;
    pendingCreate.current = null;
    setTaskSaveError(null);
  }, [resetEditor]);

  const closeTaskModal = useCallback(() => {
    resetTaskEditor();
    setTaskModalMode(null);
    setActiveTaskId(null);
    setShowTimelineCreateToggleInTaskModal(false);
  }, [resetTaskEditor]);

  useEffect(() => closeTaskModal(), [closeTaskModal, selectedProjectId, selectedSeasonId]);
  useEffect(() => {
    if (bootstrap === EMPTY_BOOTSTRAP || (taskModalMode === "edit" && !bootstrap.tasks.some((task) => task.id === activeTaskId))) closeTaskModal();
    if (activeTimelineTaskDetailId && !activeTimelineTaskDetail) setActiveTimelineTaskDetailId(null);
  }, [activeTaskId, activeTimelineTaskDetail, activeTimelineTaskDetailId, bootstrap, closeTaskModal, taskModalMode]);

  function openCreateTaskModal(options: { memberId?: string; fromTimeline?: boolean } = {}) {
    resetTaskEditor();
    setActiveTimelineTaskDetailId(null);
    setActiveTaskId(null);
    setTaskDraft(buildEmptyTaskPayload(scopedBootstrap, selectedProjectId, options.memberId));
    setShowTimelineCreateToggleInTaskModal(options.fromTimeline ?? false);
    setTaskModalMode("create");
  }
  function openEditTaskModal(task: TaskRecord, options?: OpenEditTaskModalOptions) {
    resetTaskEditor();
    setActiveTimelineTaskDetailId(null);
    setActiveTaskId(task.id);
    // Dependency edits compare the complete opening set, including hidden targets.
    const draft = taskToPayload(task, bootstrap);
    opening.current = { taskId: task.id, original: task, draft: normalizeTaskPayload(draft) };
    setTaskDraft(options?.intentState === "waiting-on-dependency"
      ? { ...draft, taskDependencies: [...(draft.taskDependencies ?? []), newTaskDependency("task")] }
      : draft);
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

  const isRobotManufacturing = taskModalMode && robotManufacturingProject(bootstrap, taskDraft);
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
    const publish = (record: TaskRecord, action?: BootstrapPayload["actions"][number]) => setBootstrap(current => {
      if (!workspace.isCurrent()) return current;
      const index = current.tasks.findIndex(task => task.id === record.id);
      const tasks = current.tasks.slice();
      tasks[index < 0 ? tasks.length : index] = record;
      return { ...current, tasks, actions: action ? [action, ...current.actions] : current.actions };
    });
    setTaskSaveError(null);

    try {
      const payload = normalizeTaskPayload(taskDraft);
      if (payload.taskDependencies?.some(edge => !edge.refId)) {
        throw new Error("Choose a target for each dependency or remove the unfinished dependency.");
      }
      const isEdit = taskModalMode === "edit";
      let initial = opening.current;
      if (!isEdit) {
        // Replay the exact POST after an ambiguous response. New edits belong in the conditional PATCH.
        const pending = pendingCreate.current ?? { operationId: createClientOperationId(), payload };
        if (!shouldHandleLocally("/tasks")) pendingCreate.current = pending;
        const record = await createTask(pending.payload, pending.operationId, handleUnauthorized);
        if (!workspace.isCurrent()) return;
        publish(record);
        // A replay may return a newer record. Only the submitted fields are safe expectations.
        initial = {
          taskId: record.id,
          original: pending.payload,
          draft: { ...pending.payload, taskDependencies: [] },
        };
        if (operation.isCurrent()) {
          pendingCreate.current = null;
          opening.current = initial;
          setActiveTaskId(record.id);
          setTaskModalMode("edit");
        }
      }
      if (!initial) return;
      // A lost acknowledgement can make a later revert look unchanged. Resolve the earlier
      // command first, then compare the current draft against what was actually submitted.
      const attempts = isEdit && pendingEdit.current ? [pendingEdit.current, payload] : [payload];
      let appliedDelta = false;
      for (const draft of attempts) {
        const change = taskChanges(initial, draft);
        if (!change) continue;
        if (operation.isCurrent() && !shouldHandleLocally("/tasks")) pendingEdit.current = draft;
        const { item, delta } = await updateTaskRecord(initial.taskId, change.command, handleUnauthorized);
        if (!workspace.isCurrent()) return;
        // A replay, changed filter or intervening command needs authoritative reconciliation.
        appliedDelta = isEdit && attempts.length === 1 && operation.isCurrent() &&
          canApplyTaskDelta && editableSnapshot.current === bootstrap &&
          delta?.previousActionId === (bootstrap.actions[0]?.id ?? null);
        publish(item, appliedDelta ? delta?.action : undefined);
        initial = change.nextOpening;
        if (operation.isCurrent()) {
          pendingEdit.current = null;
          opening.current = initial;
        }
      }
      const refreshed = appliedDelta || await operation.refresh();
      if (operation.isCurrent()) {
        if (isEdit && refreshed) enqueueTaskEditNotice(buildTaskEditSuccessNotice());
        closeTaskModal();
      }
    } catch (error) {
      if (operation.isCurrent()) {
        const status = error instanceof Error && "statusCode" in error ? error.statusCode : null;
        if (status === 400 || status === 409) pendingEdit.current = null;
        if (status === 400) pendingCreate.current = null;
        setTaskSaveError(toErrorMessage(error));
        if (status === 409) await operation.refresh();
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
    openTaskForMember(memberId: string, task?: TaskRecord) {
      if (!task) return openCreateTaskModal({ memberId });
      openEditTaskModal(task);
      setTaskDraft(current => ({
        ...current,
        ownerId: memberId,
        assigneeIds: Array.from(new Set([...current.assigneeIds, memberId])),
      }));
    },
    openCreateTaskModalFromTimeline: () => openCreateTaskModal({ fromTimeline: true }),
    openTimelineTaskDetailsModal: (task: TaskRecord) => restoreTimelineTaskDetails(task.id),
    closeTimelineTaskDetailsModal: () => restoreTimelineTaskDetails(null),
    switchTaskCreateToMilestone, handleTaskSubmit, handleDeleteTask, handleTaskStatusChange,
  };
}
