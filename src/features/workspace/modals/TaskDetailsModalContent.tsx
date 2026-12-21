import { assignmentLabel, taskHandoff } from "../shared/task/handoff";
import { formatLoggedTime } from "@/lib/dateUtils";
import { ReportHistoryList } from "../views/workLogs/ReportHistoryList";
import { ModalDialog } from "@/components/ModalDialog";
import { useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskPayload } from "@/types/payloads/task";
import type { TaskRecord } from "@/types/recordsExecution";
import { TaskDetailsAdvancedSectionView } from "./task/details/sections/TaskDetailsAdvancedSectionView";
import { TaskDetailsDependencyBlockersSection } from "./task/TaskDetailsDependencyBlockersSection";
import { TaskDetailsHeaderSection } from "./task/TaskDetailsHeaderSection";
import { TaskDetailsOverviewSectionView } from "./task/details/overview/TaskDetailsOverviewSectionView";
import type { TaskDetailsEditableField } from "./task/taskModalTypes";
import { WorkspaceAuditActionList } from "../shared/WorkspaceAuditActionList";
import { getTaskQaRequestState } from "./task/taskQaRequest";

interface TaskDetailsModalProps {
  activeTask: TaskRecord;
  bootstrap: BootstrapPayload;
  closeTaskDetailsModal: () => void;
  advancedSectionOpen: boolean;
  beforeOverviewContent?: ReactNode;
  beforeFooterContent?: ReactNode;
  eyebrowLabel?: string;
  footerActions?: ReactNode;
  headerTitle?: ReactNode;
  modalClassName?: string;
  setTaskDraft?: Dispatch<SetStateAction<TaskPayload>>;
  setAdvancedSectionOpen: Dispatch<SetStateAction<boolean>>;
  taskDraft?: TaskPayload;
  onEditTask: (task: TaskRecord) => void;
  onLogWork?: (taskId: string) => void;
  onSubmitQa?: (taskId: string) => void;
  onRequestQa?: (taskId: string) => Promise<void>;
  signedInMemberId?: string | null;
  acknowledgedQaTaskIds?: readonly string[];
  showDependencyBlockersSection?: boolean;
  showEditButton?: boolean;
}

export function TaskDetailsModal({
  activeTask,
  bootstrap,
  closeTaskDetailsModal,
  advancedSectionOpen,
  beforeOverviewContent,
  beforeFooterContent,
  eyebrowLabel,
  footerActions,
  headerTitle,
  modalClassName,
  setTaskDraft,
  setAdvancedSectionOpen,
  taskDraft,
  onEditTask,
  onLogWork,
  onSubmitQa,
  onRequestQa,
  signedInMemberId = null,
  acknowledgedQaTaskIds = [],
  showDependencyBlockersSection = true,
  showEditButton = true,
}: TaskDetailsModalProps) {
  const [editingField, setEditingField] = useState<TaskDetailsEditableField | null>(null);
  const [isRequestingQa, setIsRequestingQa] = useState(false);
  const requestLock = useRef(false);
  const qa = onRequestQa ? getTaskQaRequestState(activeTask, signedInMemberId, bootstrap, acknowledgedQaTaskIds) : null;
  const canInlineEdit = Boolean(taskDraft && setTaskDraft);
  const { history: workHistory, latest, photo, part, blockers, mitigations, findings, reviews, linkedRisks } = taskHandoff(bootstrap, activeTask);
  const linkedRiskIds = new Set(linkedRisks.map(risk => risk.id));
  const taskRisks = linkedRisks.filter(risk => !blockers.includes(risk) && !mitigations.includes(risk));
  const taskAuditActions = bootstrap.actions.filter(
    (action) =>
      action.taskId === activeTask.id ||
      (action.entityType === "task" && action.entityId === activeTask.id) ||
      (action.entityType === "risk" && linkedRiskIds.has(action.entityId)),
  );

  useEffect(() => {
    setEditingField(null);
    setIsRequestingQa(false);
    requestLock.current = false;
  }, [activeTask.id]);

  const requestQa = async () => {
    if (!onRequestQa || qa?.status !== "available" || requestLock.current) return;
    requestLock.current = true;
    setIsRequestingQa(true);
    try {
      await onRequestQa(activeTask.id);
    } finally {
      requestLock.current = false;
      setIsRequestingQa(false);
    }
  };

  const sectionProps = {
    activeTask, bootstrap, canInlineEdit, editingField, setEditingField, setTaskDraft, taskDraft,
    openTaskEditModal: () => onEditTask(activeTask),
  };

  return (
    <ModalDialog label={typeof headerTitle === "string" ? headerTitle : activeTask.title} onClose={closeTaskDetailsModal}>
      <section
        className={`modal-card task-details-modal${modalClassName ? ` ${modalClassName}` : ""} modal-panel-surface`}
      >
        <TaskDetailsHeaderSection
          {...sectionProps}
          closeTaskDetailsModal={closeTaskDetailsModal}
          eyebrowLabel={eyebrowLabel}
          headerTitle={headerTitle}
        />

        <div className="modal-form task-details-grid" style={{ color: "var(--text-copy)" }}>
          {beforeOverviewContent}

          {showDependencyBlockersSection && (latest || photo || part || blockers.length + mitigations.length + findings.length + reviews.length > 0) && (
            <section className="modal-wide task-detail-list-shell task-handoff" aria-label="Shift handoff">
              {latest && <p className="task-detail-copy"><strong>Latest work note · {latest.date}</strong> {latest.notes}</p>}
              {photo && <p className="task-detail-copy"><a href={photo.photoUrl} target="_blank" rel="noreferrer">Latest work photo · {photo.date}</a></p>}
              {part && <p className="task-detail-copy"><strong>Part</strong> {part.partNumber}{part.revision && " · Rev " + part.revision}</p>}
              {[...blockers, ...mitigations].map(risk => {
                const owner = bootstrap.members.find(member => member.id === risk.ownerMemberId)?.name
                  ?? bootstrap.responsibleGroups.find(group => group.id === risk.ownerGroupId)?.name;
                const followUp = risk.mitigationTaskId && risk.mitigationTaskId !== activeTask.id
                  ? bootstrap.tasks.find(task => task.id === risk.mitigationTaskId) : null;
                return <p className="task-detail-copy" key={risk.id}>
                  <strong>{blockers.includes(risk) ? "Blocked by" : "This task addresses"}</strong> {risk.title}
                  {owner && " · " + owner} · {risk.severity} · {risk.status.replaceAll("-", " ")}
                  {risk.detail && <><br />{risk.detail}</>}
                  {followUp && <><br /><strong>Follow-up</strong> {followUp.title} · {assignmentLabel(bootstrap, followUp)} · {followUp.status.replaceAll("-", " ")}</>}
                </p>;
              })}
              {reviews.map(({ request, line }) => <p key={request.id} className="task-detail-copy">{line}</p>)}
              {findings.map(finding => <p key={finding.kind + ":" + finding.id} className="task-detail-copy">
                <strong>Linked {finding.kind} · {finding.status}</strong> {finding.title}
              </p>)}
            </section>
          )}

          <TaskDetailsOverviewSectionView {...sectionProps} />

          {showDependencyBlockersSection ? (
            <TaskDetailsDependencyBlockersSection
              activeTask={activeTask}
              bootstrap={bootstrap}
              canInlineEdit={canInlineEdit}
              taskRisks={taskRisks}
              setTaskDraft={setTaskDraft}
              taskDraft={taskDraft}
            />
          ) : null}

          <TaskDetailsAdvancedSectionView
            {...sectionProps}
            advancedSectionOpen={advancedSectionOpen}
            setAdvancedSectionOpen={setAdvancedSectionOpen}
          />

          {!canInlineEdit ? <section className="modal-wide"><h3>Work history</h3>
            {workHistory.length ? <ul>{workHistory.map(log => (
              <li key={log.id}>
                <details>
                  <summary>
                    {log.date || "date not recorded"} · {log.recordType === "reconstructed" ? "reconstructed coverage, no time recorded" : log.hours === null ? "time not recorded" : formatLoggedTime(log.hours)} · {log.participantIds.map(id => bootstrap.members.find(member => member.id === id)?.name ?? "Unknown member").join(", ") || "participants unknown"}
                  </summary>
                  <p>{log.notes || "No notes."}</p>
                  {log.sourceReference && /^https?:\/\//i.test(log.sourceReference)
                    ? <a href={log.sourceReference} target="_blank" rel="noreferrer">Open source</a>
                    : log.sourceReference ? <p>Source: {log.sourceReference}</p> : null}
                  {log.photoUrl && <a href={log.photoUrl} target="_blank" rel="noreferrer">View work evidence</a>}
                </details>
              </li>
            ))}</ul> : <p className="muted-copy">No work logged yet.</p>}
          </section> : null}
          {!canInlineEdit ? <section className="modal-wide"><h3>QA history</h3><ReportHistoryList reports={bootstrap.reports.filter((report) => report.reportType === "qa" && report.targetRefs.some((ref) => ref.kind === "task" && ref.id === activeTask.id))} bootstrap={bootstrap} /></section> : null}

          <WorkspaceAuditActionList
            actions={taskAuditActions}
            emptyText="No task or risk reassessment audit actions are recorded yet."
          />

          {beforeFooterContent}

          <div className="modal-actions modal-wide task-details-modal-actions">
            {footerActions}
            {onLogWork ? <button className="secondary-action" type="button" onClick={() => onLogWork(activeTask.id)}>Log work</button> : null}
            {onSubmitQa ? <button className="secondary-action" type="button" onClick={() => onSubmitQa(activeTask.id)}>Submit QA</button> : null}
            {qa && (
              <button
                className="secondary-action"
                type="button"
                disabled={qa.status !== "available" || isRequestingQa}
                title={qa.reason}
                onClick={() => void requestQa()}
              >
                {isRequestingQa ? "Requesting QA…" : qa.status === "requested" ? "QA requested" : "Request QA"}
              </button>
            )}
            {qa?.status === "blocked" && <small className="muted-copy" role="status">{qa.reason}</small>}
            {showEditButton ? (
              <button
                className="primary-action task-details-edit-button"
                data-tutorial-target="timeline-edit-task-button"
                onClick={() => onEditTask(activeTask)}
                type="button"
              >
                <svg aria-hidden="true" viewBox="0 0 16 16">
                  <path
                    d="M11.854 1.646a.5.5 0 0 1 .707 0l1.793 1.793a.5.5 0 0 1 0 .707l-8.52 8.52-3.183.71.71-3.183 8.493-8.547ZM3.74 10.995l1.265-.282 7.574-7.6-1.06-1.06-7.6 7.574-.179.81ZM2 13.5h12a.5.5 0 0 1 0 1H2a.5.5 0 0 1 0-1Z"
                    fill="currentColor"
                  />
                </svg>
                Edit task
              </button>
            ) : null}
          </div>
        </div>
      </section>
    </ModalDialog>
  );
}
