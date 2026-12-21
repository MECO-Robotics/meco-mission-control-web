import { localTodayDate, parseLocalDate } from "@/lib/dateUtils";
import { taskWorkHistory } from "../../shared/task/handoff";
import { ReportTaskField } from "./ReportTaskField";
import { ModalDialog } from "@/components/ModalDialog";
import { useMemo, useRef, type Dispatch, type FormEvent, type SetStateAction } from "react";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { QaReportPayload } from "@/types/payloads";
import { PhotoUploadField } from "@/features/workspace/shared/media/PhotoUploadField";
import { FilterDropdown } from "@/features/workspace/shared/filters/FilterDropdown";

interface QaReportEditorModalProps {
  bootstrap: BootstrapPayload;
  closeQaReportModal: () => void;
  handleQaReportSubmit: (milestone: FormEvent<HTMLFormElement>, status: QaReportPayload["status"]) => void | Promise<void>;
  canReviewQa?: boolean;
  isSavingQaReport: boolean;
  requestPhotoUpload: (projectId: string, file: File) => Promise<string>;
  qaReportDraft: QaReportPayload;
  setQaReportDraft: Dispatch<SetStateAction<QaReportPayload>>;
}

export function QaReportEditorModal({
  bootstrap,
  closeQaReportModal: onClose,
  handleQaReportSubmit,
  isSavingQaReport,
  canReviewQa = false,
  requestPhotoUpload,
  qaReportDraft,
  setQaReportDraft,
}: QaReportEditorModalProps) {
  const initialDraft = useRef(JSON.stringify(qaReportDraft));
  const closeQaReportModal = () => {
    if (JSON.stringify(qaReportDraft) !== initialDraft.current && !window.confirm("Discard unsaved changes?")) return;
    onClose();
  };
  const taskRef = qaReportDraft.targetRefs.find((ref) => ref.kind === "task");
  const selectedTask = bootstrap.tasks.find((task) => task.id === taskRef?.id);
  const history = useMemo(() => selectedTask && taskWorkHistory(bootstrap, selectedTask.id), [bootstrap, selectedTask]);
  const workPhoto = history?.photo;
  const source = qaReportDraft.photoUrl && history?.recorded.find(log => log.photoUrl === qaReportDraft.photoUrl);
  const disableSave = isSavingQaReport || !selectedTask || !qaReportDraft.participantIds.length || !bootstrap.members.length;
  const participantOptions = bootstrap.members.map((member) => ({ id: member.id, name: member.name }));

  return (
    <ModalDialog label="Add QA report" onClose={closeQaReportModal}>
      <section
        className="modal-card task-details-modal modal-panel-surface"
      >
        <div className="panel-header compact-header task-details-header">
          <div>
            <p className="eyebrow" style={{ color: "var(--meco-blue)" }}>
              QA report
            </p>
            <h2 style={{ color: "var(--text-title)" }}>Add QA report</h2>
          </div>
          <button
            aria-label="Close QA report modal"
            className="icon-button task-details-close-button"
            onClick={closeQaReportModal}
            type="button"
          >
            {"\u00D7"}
          </button>
        </div>
        <form
          className="modal-form task-details-grid"
          onSubmit={(event) => {
            const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
            const status = submitter?.value === "draft" || submitter?.value === "reviewed" ? submitter.value : "submitted";
            handleQaReportSubmit(event, status);
          }}
          style={{ color: "var(--text-copy)" }}
        >
          <ReportTaskField
            bootstrap={bootstrap}
            selectedTask={selectedTask}
            taskId={taskRef?.id}
            photoUrl={qaReportDraft.photoUrl}
            onSelect={(task, photoUrl) => setQaReportDraft((current) => ({
              ...current, targetRefs: [{ kind: "task", id: task.id }], projectId: task.projectId, photoUrl,
            }))}
          />
          <label className="field">
            <span>Result</span>
            <select
              onChange={(milestone) =>
                setQaReportDraft((current) => ({
                  ...current,
                  result: milestone.target.value as QaReportPayload["result"],
                }))
              }
              style={{
                background: "var(--bg-row-alt)",
                color: "var(--text-title)",
                border: "1px solid var(--border-base)",
              }}
              value={qaReportDraft.result ?? ""}
            >
              <option value="pass">Pass</option>
              <option value="minor-fix">Minor fix</option>
              <option value="iteration-worthy">Iteration worthy</option>
            </select>
          </label>
          <label className="field">
            <span>Observed date</span>
            <input
              onChange={(milestone) =>
                setQaReportDraft((current) => ({
                  ...current,
                  createdAt: parseLocalDate(milestone.target.value)?.toISOString() ?? current.createdAt,
                }))
              }
              type="date"
              value={qaReportDraft.createdAt ? localTodayDate(new Date(qaReportDraft.createdAt)) : ""}
            />
          </label>
          <label className="field modal-wide">
            <span>Participants</span>
            <FilterDropdown allLabel="Select participants" ariaLabel="Participants" portalMenu compactSummary buttonContent={<span>{qaReportDraft.participantIds.length ? `Participants (${qaReportDraft.participantIds.length})` : "Select participants"}</span>} onChange={(selection) => setQaReportDraft((current) => ({ ...current, participantIds: selection }))} options={participantOptions} showAllOption={false} value={qaReportDraft.participantIds} />
            {qaReportDraft.participantIds.length ? <small>{qaReportDraft.participantIds.map((id) => participantOptions.find((option) => option.id === id)?.name).filter(Boolean).join(", ")}</small> : null}
          </label>
          <small className="modal-wide">{canReviewQa ? "Choose whether to save, submit, or approve this report." : "Submit this report for review by a mentor or admin."}</small>
          <label className="field modal-wide">
            <span>Notes</span>
            <textarea
              onChange={(milestone) =>
                setQaReportDraft((current) => ({
                  ...current,
                  notes: milestone.target.value,
                }))
              }
              placeholder="QA observations and follow-up."
              rows={3}
              value={qaReportDraft.notes}
            />
          </label>
          {selectedTask && (
            <PhotoUploadField
              key={selectedTask.id}
              accept="image/*,video/*"
              currentUrl={qaReportDraft.photoUrl ?? ""}
              label={source ? `QA report media · Work photo from ${source.date}` : "QA report media"}
              emptyAction={workPhoto?.photoUrl && (
                <button type="button" className="secondary-action" disabled={isSavingQaReport}
                  onClick={() => setQaReportDraft(current => ({ ...current, photoUrl: workPhoto.photoUrl }))}>
                  Use work photo · {workPhoto.date}
                </button>
              )}
              onChange={(photoUrl) => setQaReportDraft((current) => ({ ...current, photoUrl }))}
              onUpload={(file) => requestPhotoUpload(selectedTask.projectId, file)}
            />
          )}
          <div className="modal-actions modal-wide">
            <button className="secondary-action" onClick={closeQaReportModal} type="button">Cancel</button>
            <button className="secondary-action" disabled={disableSave} type="submit" value="draft">{isSavingQaReport ? "Saving…" : "Save draft"}</button>
            <button className="primary-action" disabled={disableSave} type="submit" value="submitted">{isSavingQaReport ? "Saving…" : "Submit for review"}</button>
            {canReviewQa ? <button className="primary-action" disabled={disableSave} type="submit" value="reviewed">{isSavingQaReport ? "Saving…" : "Review and approve"}</button> : null}
          </div>
        </form>
      </section>
    </ModalDialog>
  );
}
