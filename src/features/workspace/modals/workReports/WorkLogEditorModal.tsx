import { ReportTaskField } from "./ReportTaskField";
import { ModalDialog } from "@/components/ModalDialog";
import { useRef, type Dispatch, type FormEvent, type SetStateAction } from "react";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { WorkLogPayload } from "@/types/payloads";
import { PhotoUploadField } from "@/features/workspace/shared/media/PhotoUploadField";
import { WorkReportEditorActions } from "./WorkReportEditorActions";
import { FilterDropdown } from "@/features/workspace/shared/filters/FilterDropdown";

interface WorkLogEditorModalProps {
  bootstrap: BootstrapPayload;
  closeWorkLogModal: () => void;
  handleWorkLogSubmit: (milestone: FormEvent<HTMLFormElement>) => void;
  isSavingWorkLog: boolean;
  requestPhotoUpload: (projectId: string, file: File) => Promise<string>;
  setWorkLogDraft: Dispatch<SetStateAction<WorkLogPayload>>;
  workLogDraft: WorkLogPayload;
}

export function WorkLogEditorModal({
  bootstrap,
  closeWorkLogModal: onClose,
  handleWorkLogSubmit,
  isSavingWorkLog,
  requestPhotoUpload,
  setWorkLogDraft,
  workLogDraft,
}: WorkLogEditorModalProps) {
  const initialDraft = useRef(JSON.stringify(workLogDraft));
  const closeWorkLogModal = () => {
    if (JSON.stringify(workLogDraft) !== initialDraft.current && !window.confirm("Discard unsaved changes?")) return;
    onClose();
  };
  const selectedTask = bootstrap.tasks.find((task) => task.id === workLogDraft.taskId);
  const participantOptions = bootstrap.members.map((member) => ({ id: member.id, name: member.name }));

  return (
    <ModalDialog label="Add work log" onClose={closeWorkLogModal}>
      <section
        className="modal-card modal-panel-surface"
      >
        <div className="panel-header compact-header">
          <div>
            <p className="eyebrow" style={{ color: "var(--meco-blue)" }}>
              Work log editor
            </p>
            <h2 style={{ color: "var(--text-title)" }}>Add work log</h2>
          </div>
          <button
            className="icon-button"
            onClick={closeWorkLogModal}
            type="button"
            style={{ color: "var(--text-copy)", background: "transparent" }}
          >
            Close
          </button>
        </div>
        <form
          className="modal-form"
          onSubmit={handleWorkLogSubmit}
          style={{ color: "var(--text-copy)" }}
        >
          <ReportTaskField
            bootstrap={bootstrap}
            selectedTask={selectedTask}
            taskId={workLogDraft.taskId}
            photoUrl={workLogDraft.photoUrl}
            onSelect={(task, photoUrl) => setWorkLogDraft((current) => ({
              ...current, taskId: task.id, photoUrl,
            }))}
          />
          <label className="field">
            <span>Date</span>
            <input
              onChange={(milestone) =>
                setWorkLogDraft((current) => ({
                  ...current,
                  date: milestone.target.value,
                }))
              }
              required
              type="date"
              value={workLogDraft.date}
            />
          </label>
          <label className="field">
            <span>Hours</span>
            <input
              min="0.5"
              onChange={(milestone) =>
                setWorkLogDraft((current) => ({
                  ...current,
                  hours: Number(milestone.target.value),
                }))
              }
              required
              step="0.5"
              type="number"
              value={workLogDraft.hours}
            />
          </label>
          <label className="field modal-wide">
            <span>Participants</span>
            <FilterDropdown allLabel="Select participants" ariaLabel="Participants" portalMenu compactSummary buttonContent={<span>{workLogDraft.participantIds.length ? `Participants (${workLogDraft.participantIds.length})` : "Select participants"}</span>} onChange={(selection) => setWorkLogDraft((current) => ({ ...current, participantIds: selection }))} options={participantOptions} showAllOption={false} value={workLogDraft.participantIds} />
            {workLogDraft.participantIds.length ? <small>{workLogDraft.participantIds.map((id) => participantOptions.find((option) => option.id === id)?.name).filter(Boolean).join(", ")}</small> : null}
          </label>
          <label className="field modal-wide">
            <span>Notes</span>
            <textarea
              onChange={(milestone) =>
                setWorkLogDraft((current) => ({
                  ...current,
                  notes: milestone.target.value,
                }))
              }
              placeholder="What got done?"
              rows={3}
              value={workLogDraft.notes}
            />
          </label>
          {selectedTask && (
            <PhotoUploadField
              key={selectedTask.projectId}
              currentUrl={workLogDraft.photoUrl ?? ""}
              label="Work log photo"
              onChange={(photoUrl) => setWorkLogDraft((current) => ({ ...current, photoUrl }))}
              onUpload={(file) => requestPhotoUpload(selectedTask.projectId, file)}
            />
          )}
          <WorkReportEditorActions
            disabled={isSavingWorkLog || !selectedTask || !workLogDraft.participantIds.length || !bootstrap.members.length}
            isSaving={isSavingWorkLog}
            onCancel={closeWorkLogModal}
            submitLabel="Add work log"
          />
        </form>
      </section>
    </ModalDialog>
  );
}
