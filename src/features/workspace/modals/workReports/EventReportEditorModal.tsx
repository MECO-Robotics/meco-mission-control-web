import { comparisonProblem } from "@/lib/practiceComparison";
import { emptyComparison, PracticeComparisonFields } from "./PracticeComparisonFields";
import { ModalDialog } from "@/components/ModalDialog";
import { useRef, type Dispatch, type FormEvent, type SetStateAction } from "react";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TestResultPayload } from "@/types/payloads";
import { PhotoUploadField } from "@/features/workspace/shared/media/PhotoUploadField";
import { WorkReportEditorActions } from "./WorkReportEditorActions";

interface MilestoneReportEditorModalProps {
  bootstrap: BootstrapPayload;
  closeMilestoneReportModal: () => void;
  milestoneReportDraft: TestResultPayload;
  milestoneReportFindings: string;
  handleMilestoneReportSubmit: (milestone: FormEvent<HTMLFormElement>) => void;
  isSavingMilestoneReport: boolean;
  requestPhotoUpload: (projectId: string, file: File) => Promise<string>;
  setMilestoneReportDraft: Dispatch<SetStateAction<TestResultPayload>>;
  setMilestoneReportFindings: (value: string) => void;
}

export function MilestoneReportEditorModal({
  bootstrap,
  closeMilestoneReportModal: onClose,
  milestoneReportDraft,
  milestoneReportFindings,
  handleMilestoneReportSubmit,
  isSavingMilestoneReport,
  requestPhotoUpload,
  setMilestoneReportDraft,
  setMilestoneReportFindings,
}: MilestoneReportEditorModalProps) {
  const initialDraft = useRef(JSON.stringify([milestoneReportDraft, milestoneReportFindings]));
  const closeMilestoneReportModal = () => {
    if (JSON.stringify([milestoneReportDraft, milestoneReportFindings]) !== initialDraft.current && !window.confirm("Discard unsaved changes?")) return;
    onClose();
  };
  const milestoneRef = milestoneReportDraft.targetRefs.find((ref) => ref.kind === "milestone");
  const selectedMilestone = bootstrap.milestones.find((item) => item.id === milestoneRef?.id);
  const milestoneReportPhotoProjectId =
    selectedMilestone?.projectIds[0] ?? bootstrap.projects[0]?.id ?? null;

  return (
    <ModalDialog label="Add milestone report" onClose={closeMilestoneReportModal}>
      <section
        className="modal-card task-details-modal modal-panel-surface"
      >
        <div className="panel-header compact-header task-details-header">
          <div>
            <p className="eyebrow" style={{ color: "var(--meco-blue)" }}>
              Milestone report
            </p>
            <h2 style={{ color: "var(--text-title)" }}>Add milestone report</h2>
          </div>
          <button
            aria-label="Close milestone report modal"
            className="icon-button task-details-close-button"
            onClick={closeMilestoneReportModal}
            type="button"
          >
            {"\u00D7"}
          </button>
        </div>
        <form
          className="modal-form task-details-grid"
          onSubmit={handleMilestoneReportSubmit}
          style={{ color: "var(--text-copy)" }}
        >
          <label className="field modal-wide">
            <span>Milestone</span>
            <select
              aria-label="Milestone"
              onChange={(milestone) =>
                setMilestoneReportDraft((current) => ({
                  ...current,
                  projectId: bootstrap.milestones.find((item) => item.id === milestone.target.value)?.projectIds[0] ?? current.projectId,
                  targetRefs: [{ kind: "milestone", id: milestone.target.value }],
                }))
              }
              required
              style={{
                background: "var(--bg-row-alt)",
                color: "var(--text-title)",
                border: "1px solid var(--border-base)",
              }}
              value={milestoneRef?.id ?? ""}
            >
              <option disabled value="">
                Choose a milestone
              </option>
              {bootstrap.milestones.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
            {selectedMilestone ? (
              <small style={{ color: "var(--text-copy)" }}>{selectedMilestone.description}</small>
            ) : null}
          </label>
          <label className="field modal-wide">
            <span>Title</span>
            <input
              onChange={(milestone) =>
                setMilestoneReportDraft((current) => ({
                  ...current,
                  summary: milestone.target.value,
                }))
              }
              value={milestoneReportDraft.summary}
            />
          </label>
          <label className="field">
            <span>Status</span>
            <select
              onChange={(milestone) =>
                setMilestoneReportDraft((current) => ({
                  ...current,
                  status: milestone.target.value as TestResultPayload["status"],
                }))
              }
              style={{
                background: "var(--bg-row-alt)",
                color: "var(--text-title)",
                border: "1px solid var(--border-base)",
              }}
              value={milestoneReportDraft.status}
            >
              <option value="draft">Draft</option>
              <option value="submitted">Submitted</option>
              <option value="reviewed">Reviewed</option>
            </select>
          </label>
          <label className="field modal-wide">
            <span>Findings (one per line)</span>
            <textarea
              onChange={(milestone) => setMilestoneReportFindings(milestone.target.value)}
              placeholder="Add findings from this milestone."
              rows={4}
              value={milestoneReportFindings}
            />
          </label>
          {selectedMilestone?.type === "practice" && <>
            <label className="checkbox-field modal-wide"><input type="checkbox" checked={Boolean(milestoneReportDraft.practiceComparison)}
              onChange={e => { const comparison = e.target.checked ? emptyComparison() : undefined; setMilestoneReportDraft(current => ({ ...current, practiceComparison: comparison })); }} />Compare robot configurations</label>
            {milestoneReportDraft.practiceComparison && <PracticeComparisonFields value={milestoneReportDraft.practiceComparison} change={comparison => setMilestoneReportDraft(current => ({ ...current, practiceComparison: comparison }))} />}
          </>}
          <PhotoUploadField
            accept="image/*,video/*"
            currentUrl={milestoneReportDraft.photoUrl ?? ""}
            label="Milestone report media"
            onChange={(value) =>
              setMilestoneReportDraft((current) => ({ ...current, photoUrl: value }))
            }
            onUpload={async (file) => {
              if (!milestoneReportPhotoProjectId) {
                throw new Error("No project is available for photo upload.");
              }

              return requestPhotoUpload(milestoneReportPhotoProjectId, file);
            }}
          />
          <WorkReportEditorActions
            disabled={isSavingMilestoneReport || bootstrap.milestones.length === 0 || Boolean(selectedMilestone?.type === "practice" && milestoneReportDraft.practiceComparison && comparisonProblem(milestoneReportDraft.practiceComparison))}
            isSaving={isSavingMilestoneReport}
            onCancel={closeMilestoneReportModal}
            submitLabel="Add milestone report"
          />
        </form>
      </section>
    </ModalDialog>
  );
}
