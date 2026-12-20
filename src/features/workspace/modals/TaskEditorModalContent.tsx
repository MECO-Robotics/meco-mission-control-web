import { LocalDraft } from "../shared/LocalDraft";
import { PhotoTextField } from "../shared/media/PhotoTextField";
import { taskCreationProblem } from "@/lib/appUtils/taskTargets/commands";
import { useCallback, useLayoutEffect, useRef, type Dispatch, type FormEvent, type SetStateAction } from "react";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskPayload } from "@/types/payloads/task";
import type { TaskRecord } from "@/types/recordsExecution";
import { TaskDetailsModal } from "./TaskDetailsModalContent";
import { PhotoUploadField } from "../shared/media/PhotoUploadField";
import { TaskEditorCreateMetadataSection } from "./task/TaskEditorCreateMetadataSection";
import { TaskEditorCreateProjectSection } from "./task/TaskEditorCreateProjectSection";

interface TaskEditorModalProps {
  activeTask: TaskRecord | null;
  bootstrap: BootstrapPayload;
  closeTaskModal: () => void;
  advancedSectionOpen: boolean;
  handleTaskSubmit: (milestone: FormEvent<HTMLFormElement>) => void;
  isDeletingTask: boolean;
  isSavingTask: boolean;
  requestPhotoUpload: (projectId: string, file: File) => Promise<string>;
  openTaskDetailsModal: (task: TaskRecord) => void;
  onTaskEditCanceled: () => void;
  setAdvancedSectionOpen: Dispatch<SetStateAction<boolean>>;
  taskDraft: TaskPayload;
  taskSaveError: string | null;
  taskModalMode: "create" | "edit";
  showCreateTypeToggle?: boolean;
  onSwitchCreateTypeToMilestone?: () => void;
  setTaskDraft: Dispatch<SetStateAction<TaskPayload>>;
}

function buildDraftTaskRecord(taskDraft: TaskPayload, activeTask: TaskRecord | null): TaskRecord {
  const { taskDependencies, ...recordDraft } = taskDraft;
  void taskDependencies;

  return {
    ...recordDraft,
    id: activeTask?.id ?? "__new-task__",
    actualHours: activeTask?.actualHours ?? 0,
  };
}

function TaskEditorFooterActions({
  canSubmit,
  onCancel,
  onSwitchCreateTypeToMilestone,
  isSaving,
  saveLabel,
  savingLabel,
}: {
  canSubmit: boolean;
  onCancel: () => void;
  onSwitchCreateTypeToMilestone?: () => void;
  isSaving: boolean;
  saveLabel: string;
  savingLabel: string;
}) {
  return (
    <>
      {onSwitchCreateTypeToMilestone ? (
        <button className="secondary-action" onClick={onSwitchCreateTypeToMilestone} type="button">
          Switch to milestone
        </button>
      ) : null}
      <button
        className="secondary-action"
        onClick={onCancel}
        style={{
          background: "var(--bg-row-alt)",
          color: "var(--text-title)",
          border: "1px solid var(--border-base)",
        }}
        type="button"
      >
        Cancel
      </button>
      <button className="primary-action" disabled={!canSubmit} type="submit">
        {isSaving ? savingLabel : saveLabel}
      </button>
    </>
  );
}

export function TaskEditorModal(props: TaskEditorModalProps) {
  const {
    activeTask,
    bootstrap,
    closeTaskModal,
    advancedSectionOpen,
    handleTaskSubmit,
    isDeletingTask,
    isSavingTask,
    openTaskDetailsModal,
    onTaskEditCanceled,
    requestPhotoUpload,
    setAdvancedSectionOpen,
    taskDraft,
    taskModalMode,
    taskSaveError,
    showCreateTypeToggle,
    onSwitchCreateTypeToMilestone,
    setTaskDraft,
  } = props;

  const initialDraft = useRef(JSON.stringify(taskDraft));
  const confirmDiscard = () => JSON.stringify(taskDraft) === initialDraft.current || window.confirm("Discard unsaved changes?");
  const isBusy = isSavingTask || isDeletingTask;
  const busyRef = useRef(isBusy);
  useLayoutEffect(() => { busyRef.current = isBusy; }, [isBusy]);
  const updateDraftWhenIdle = useCallback<Dispatch<SetStateAction<TaskPayload>>>((update) => {
    // Portaled menus and completed uploads can retain a callback from before save.
    if (!busyRef.current) setTaskDraft(update);
  }, [setTaskDraft]);
  const closeWhenIdle = () => { if (!busyRef.current && confirmDiscard()) closeTaskModal(); };

  const handleTaskEditClosed = () => {
    if (busyRef.current || !confirmDiscard()) return;
    onTaskEditCanceled();
    closeTaskModal();
  };

  const handleTaskEditCancel = () => {
    if (busyRef.current || !confirmDiscard()) return;
    onTaskEditCanceled();

    if (activeTask) {
      openTaskDetailsModal(activeTask);
    }

    closeTaskModal();
  };

  const isCreateTaskModal = taskModalMode === "create";
  const isEditTaskModal = taskModalMode === "edit";
  const createTaskRecord = isCreateTaskModal ? buildDraftTaskRecord(taskDraft, activeTask) : null;
  const createProblem = isCreateTaskModal ? taskCreationProblem(taskDraft) : null;

  const handleCreateTaskSubmit = (milestone: FormEvent<HTMLFormElement>) => {
    if (isBusy || createProblem) {
      milestone.preventDefault();
      return;
    }

    handleTaskSubmit(milestone);
  };

  const taskRecord = isCreateTaskModal ? createTaskRecord : isEditTaskModal ? activeTask : null;

  if (!taskRecord) return null;

  return (
    <form
      className={`task-editor-modal${isCreateTaskModal ? " task-editor-create-modal" : ""}`}
      onSubmit={isCreateTaskModal ? handleCreateTaskSubmit : handleTaskSubmit}
    >
      <fieldset disabled={isBusy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <TaskDetailsModal
          activeTask={taskRecord}
          bootstrap={bootstrap}
          closeTaskDetailsModal={isCreateTaskModal ? closeWhenIdle : handleTaskEditClosed}
          advancedSectionOpen={advancedSectionOpen}
          beforeOverviewContent={isCreateTaskModal ? (
            <>
              <TaskEditorCreateProjectSection
                bootstrap={bootstrap}
                setTaskDraft={updateDraftWhenIdle}
                taskDraft={taskDraft}
              />
              <LocalDraft kind="task" key={"draft-" + taskDraft.projectId}
                text={[taskDraft.title, taskDraft.summary].map(value => value.trim()).filter(Boolean).join("\n")}
                onUse={proposal => updateDraftWhenIdle(current =>
                  current.title === taskDraft.title && current.summary === taskDraft.summary && current.projectId === taskDraft.projectId
                    ? { ...current, ...proposal } : current)} />
              {!taskDraft.title.trim() && <details className="modal-wide" key={taskDraft.projectId}>
                <summary>Read title from photo</summary>
                <PhotoTextField label="Whiteboard or printed task list">{text => {
                  const lines = [...new Set(text.split("\n").map(line => line.trim()).filter(line => line.length >= 3))];
                  if (!lines.length) return <p role="status">No task lines found. Enter a title manually.</p>;
                  return <label className="field">Use a line as the task title
                    <select defaultValue="" onChange={event => {
                      const title = event.target.value;
                      updateDraftWhenIdle(current => current.title.trim() ? current : { ...current, title });
                    }}>
                      <option value="">Choose a line…</option>
                      {lines.map(line => <option key={line} value={line}>{line}</option>)}
                    </select>
                  </label>;
                }}</PhotoTextField>
              </details>}
              <details className="modal-wide">
                <summary>Optional task details</summary>
                <PhotoUploadField
                  label="Task photo"
                  currentUrl={taskDraft.photoUrl}
                  onChange={(value) => updateDraftWhenIdle((current) => ({ ...current, photoUrl: value }))}
                  onUpload={async (file) => {
                    const projectId = taskDraft.projectId || bootstrap.projects[0]?.id;
                    if (!projectId) throw new Error("No project is available for photo upload.");
                    return requestPhotoUpload(projectId, file);
                  }}
                />
              </details>
            </>
          ) : undefined}
          beforeFooterContent={<>
            {isCreateTaskModal && (<>
              <TaskEditorCreateMetadataSection
                setTaskDraft={updateDraftWhenIdle}
                taskDraft={taskDraft}
              />
              {createProblem && <p className="modal-wide" role="status">{createProblem}</p>}
            </>)}
            {taskSaveError && <p className="modal-wide" role="alert">{taskSaveError}</p>}
          </>}
          eyebrowLabel={isCreateTaskModal ? "Create Task Details" : undefined}
          footerActions={
            <TaskEditorFooterActions
              canSubmit={!isBusy && !createProblem}
              isSaving={isSavingTask}
              onCancel={isCreateTaskModal ? closeWhenIdle : handleTaskEditCancel}
              onSwitchCreateTypeToMilestone={isCreateTaskModal && showCreateTypeToggle && onSwitchCreateTypeToMilestone
                ? () => { if (!busyRef.current && confirmDiscard()) onSwitchCreateTypeToMilestone(); }
                : undefined}
              saveLabel={isCreateTaskModal ? "Create task" : "Save changes"}
              savingLabel="Saving..."
            />
          }
          modalClassName="task-editor-modal"
          onEditTask={() => undefined}
          setAdvancedSectionOpen={setAdvancedSectionOpen}
          setTaskDraft={updateDraftWhenIdle}
          showDependencyBlockersSection={isEditTaskModal}
          showEditButton={false}
          taskDraft={taskDraft}
        />
      </fieldset>
    </form>
  );
}
