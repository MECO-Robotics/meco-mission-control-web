import { ReportTaskField } from "./ReportTaskField";
import { ModalDialog } from "@/components/ModalDialog";
import { useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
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
  const [minutes, setMinutesText] = useState(() => String(Math.round(workLogDraft.hours * 60)));
  function setMinutes(value: string) {
    setMinutesText(value);
    setWorkLogDraft((current) => ({ ...current, hours: Number(value) / 60 }));
  }
  const selectedTask = bootstrap.tasks.find((task) => task.id === workLogDraft.taskId);
  const participantOptions = bootstrap.members.map((member) => ({ id: member.id, name: member.name }));

  return (
    <ModalDialog label="Add work log" onClose={closeWorkLogModal}>
      <section
        className="modal-card modal-panel-surface"
      >
        <div className="panel-header compact-header">
          <h2 style={{ color: "var(--text-title)" }}>Add work log</h2>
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
          <div className="field">
            <label htmlFor="work-log-minutes">Minutes</label>
            {workLogDraft.submissionId && !workLogDraft.hours && <small>Less than one minute recorded. Enter the actual duration (minimum one minute).</small>}
            <input
              id="work-log-minutes"
              min="1"
              inputMode="numeric"
              onChange={(event) => setMinutes(event.currentTarget.value)}
              required
              type="number"
              value={minutes}
            />
            <div role="group" aria-label="Quick duration" style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
              {[5, 15, 30, 60].map((value) => (
                <button key={value} type="button" className="secondary-action"
                  aria-pressed={minutes === String(value)}
                  onClick={() => setMinutes(String(value))}>{value}m</button>
              ))}
            </div>
          </div>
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
              placeholder="What changed? What should the next person do?"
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
