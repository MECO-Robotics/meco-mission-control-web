import { referenceName } from "@/features/workspace/shared/model/referenceName";
import { DriveEvidencePanel } from "./DriveEvidencePanel";
import { practiceStats } from "@/lib/practiceComparison";
import { type CSSProperties } from "react";

import type { BootstrapPayload } from "@/types/bootstrap";
import type { ReportRecord } from "@/types/recordsReporting";
import { TableCell } from "@/features/workspace/shared/table/workspaceTableChrome";
import { ChevronRight } from "lucide-react";
import { WorkspaceEmptyState } from "@/features/workspace/shared/ui";
import { FindingRetestAction } from "./FindingRetestAction";
import "./ResultsReportList.css";

const QA_REPORT_GRID = "minmax(220px, 2fr) minmax(120px, 1fr) minmax(90px, 0.7fr) minmax(120px, 0.9fr)";

interface ResultsReportListProps {
  bootstrap: BootstrapPayload;
  entries: ResultsListEntry[];
  canReviewFindings?: boolean;
  localActorMemberId?: string | null;
  operationScope?: string;
  viewScope?: string;
  handleUnauthorized?: () => void;
  loadWorkspace?: () => Promise<unknown>;
  setDataMessage?: (message: string | null) => void;
  readFinding: (findingId: string, sourceType: "qa" | "test") => Promise<import("@/types/recordsReporting").QaFindingRecord | null>;
  onOpenTask?: (taskId: string) => void;
  onOpenMilestone?: (milestoneId: string) => void;
}

export type ResultsListEntry =
  | { kind: "report"; report: ReportRecord }
  | { kind: "test-finding"; finding: BootstrapPayload["testFindings"][number]; testResult: BootstrapPayload["testResults"][number] | null };

const reportDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function reportTime(value: string) {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp)
    ? <time dateTime={value} title={value}>{reportDate.format(timestamp)}</time>
    : value || "Date unavailable";
}

export function resultsEntryDate(entry: ResultsListEntry) {
  if (entry.kind === "test-finding") return entry.finding.createdAt;
  const report = entry.report;
  return report.reportType === "qa" && report.status === "reviewed"
    ? report.reviewedAt ?? report.createdAt
    : report.createdAt;
}

export function ResultsReportList({ bootstrap, entries, canReviewFindings = false, localActorMemberId, operationScope = "local-anonymous", viewScope = "", handleUnauthorized, loadWorkspace, setDataMessage, readFinding, onOpenTask, onOpenMilestone }: ResultsReportListProps) {
  const gridStyle = { "--workspace-grid-template": QA_REPORT_GRID } as CSSProperties;
  if (entries.length === 0) return <WorkspaceEmptyState title="No results yet" reason="QA reports, milestone reports, and test findings recorded for this workspace will appear here." />;

  return (
    <div className="table-shell results-report-list">
      <div className="ops-table ops-table-header" style={gridStyle}>
        {(["Report", "Target", "Outcome", "Date"] as const).map((label) => <span className="table-column-title" key={label}>{label}</span>)}
      </div>
      {entries.map((entry) => {
        const report = entry.kind === "report" ? entry.report : null;
        const finding = entry.kind === "test-finding" ? entry.finding : null;
        const testResult = entry.kind === "test-finding" ? entry.testResult : null;
        const targetRefs = report?.targetRefs ?? (finding?.targetRefs.length ? finding.targetRefs : testResult?.targetRefs ?? []);
        const taskTargets = targetRefs.filter((target) => target.kind === "task");
        const milestoneTargets = targetRefs.filter((target) => target.kind === "milestone");
        const targetNames = targetRefs.map(target => referenceName(target, bootstrap));
        const isQaReport = report?.reportType === "qa";
        const reportTypeLabel = isQaReport
          ? "QA report"
          : report ? milestoneTargets.length > 0 ? "Milestone report" : `${report.reportType} report` : "Test finding";
        const effectiveDate = resultsEntryDate(entry);
        const title = report?.summary || finding?.title;
        const target = targetNames[0] || (finding && !testResult ? "Target unavailable" : "Workspace");
        const rawOutcome = finding
          ? testResult ? `${finding.status} · test ${testResult.status}` : finding.status
          : isQaReport && report
            ? report.status === "reviewed" ? report.result || "Reviewed" : report.status === "submitted" ? "Submitted · waiting for review" : "Draft · not approved"
            : report?.result || report?.status || "Unknown";

        const outcome = finding || isQaReport
          ? rawOutcome.charAt(0).toUpperCase() + rawOutcome.slice(1).replaceAll("-", " ")
          : rawOutcome;

        return (
          <details className="results-report-disclosure" key={report ? `report:${report.id}` : finding?.id}>
            <summary className="ops-table ops-row" style={gridStyle}>
              <span className="table-cell table-cell-primary" data-label="Report">
                <span className="results-report-title">
                  <ChevronRight aria-hidden="true" size={16} />
                  <span className="requested-item-meta">
                    <strong className="requested-item-title">{title || reportTypeLabel}</strong>
                    {title && <small className="requested-item-subtitle">{reportTypeLabel}</small>}
                  </span>
                </span>
              </span>
              <TableCell label="Target">{target}{targetNames.length > 1 && ` +${targetNames.length - 1}`}</TableCell>
              <TableCell label="Outcome">{outcome}</TableCell>
              <TableCell label="Date">
                {reportTime(effectiveDate)}
                {isQaReport && typeof report.reviewOrder === "number" && report.status === "reviewed" && <small className="qa-review-order-note">Review {report.reviewOrder}</small>}
              </TableCell>
            </summary>
            <div className="results-report-details">
              {targetNames.length > 1 && <p>Targets: {targetNames.join(", ")}</p>}
              {report?.notes && <p>{report.notes}</p>}
              {finding && <p>Observed: {reportTime(finding.createdAt)}</p>}
              {taskTargets.map((target) => onOpenTask ? <button className="secondary-action" key={target.id} onClick={() => onOpenTask(target.id)} type="button">Open task{taskTargets.length > 1 && ` · ${referenceName(target, bootstrap)}`}</button> : null)}
              {milestoneTargets.map((target) => onOpenMilestone ? <button className="secondary-action" key={target.id} onClick={() => onOpenMilestone(target.id)} type="button">Open milestone{milestoneTargets.length > 1 && ` · ${referenceName(target, bootstrap)}`}</button> : null)}
              {report ? <>
                <p>Observed: {reportTime(report.createdAt)}</p>
                {(report.reportType === "practice" || report.reportType === "competition") && report.status !== "draft" && bootstrap.projects.some(project => project.id === report.projectId && project.projectType === "robot") && <DriveEvidencePanel key={report.id} sourceId={report.id} />}
                {report.practiceComparison && <div className="results-finding-details">
                  <h3>{report.practiceComparison.drill}</h3>
                  <p>{report.practiceComparison.metric} ({report.practiceComparison.unit})</p>
                  <p>{report.practiceComparison.setupA} · {practiceStats(report.practiceComparison, "A")}</p>
                  <p>{report.practiceComparison.setupB} · {practiceStats(report.practiceComparison, "B")}</p>
                  <p>Decision: {report.practiceComparison.decision === "retest" ? "Run another test" : report.practiceComparison.decision === "A" ? report.practiceComparison.setupA : report.practiceComparison.setupB} · {report.practiceComparison.rationale}</p>
                  <details><summary>Recorded runs ({report.practiceComparison.trials.length})</summary><ol>
                    {report.practiceComparison.trials.map((trial, index) => <li key={index}>
                      {trial.setup === "A" ? report.practiceComparison!.setupA : report.practiceComparison!.setupB} · {trial.status === "excluded" ? "Excluded: " + trial.reason : trial.value + " " + report.practiceComparison!.unit}
                    </li>)}
                  </ol></details>
                </div>}
                {report.evidenceNotes ? <p>Evidence: {report.evidenceNotes}</p> : null}
                {isQaReport && report.status === "reviewed" ? <p>Reviewed by: {bootstrap.members.find((member) => member.id === report.reviewedById)?.name ?? "Reviewer unavailable"}</p> : null}
                {isQaReport && report.status === "reviewed" && <p>{report.reviewedAt ? <>Reviewed: {reportTime(report.reviewedAt)}</> : "Review date unavailable"} · {typeof report.reviewOrder === "number" ? `Review ${report.reviewOrder}` : "Review order unavailable"}</p>}
                {report.participantIds.length ? <p>Participants: {report.participantIds.map((id) => bootstrap.members.find((member) => member.id === id)?.name ?? "Unknown member").join(", ")}</p> : null}
              </> : null}
              {report && isQaReport ? bootstrap.qaFindings.filter((finding) => finding.reportId === report.id).map((finding) => {
                const inspectedIds = report.inspectedPartInstanceIds;
                const currentPartIds = bootstrap.tasks.filter((task) => taskTargets.some((target) => target.id === task.id)).flatMap((task) => task.partInstanceIds);
                const missingParts = inspectedIds ? currentPartIds.filter((id) => !inspectedIds.includes(id)) : [];
                const verificationUnknown = report.needsReverification === true || !inspectedIds || report.reviewOrder === undefined || (taskTargets.length > 0 && currentPartIds.length === 0);
                const coverageMessage = verificationUnknown
                  ? "This review needs another check before it can be relied on."
                  : missingParts.length
                    ? "Some current parts were added after this review. Check them before closing the finding."
                    : "This review includes the current inspected parts.";
                const needsVerification = finding.status !== "resolved" || verificationUnknown || missingParts.length > 0;
                const correctiveTask = finding.correctiveTaskId ? bootstrap.tasks.find((task) => task.id === finding.correctiveTaskId) : null;
                const linkedRisk = finding.riskId ? bootstrap.risks.find((risk) => risk.id === finding.riskId) : null;
                return <div className="results-finding-details" key={finding.id}>
                  <p><strong>{finding.title}</strong>: {finding.detail} <span className="table-cell-pill">{finding.status}</span></p>
                  <p>{coverageMessage}</p>
                  {correctiveTask ? <p>Follow-up: {onOpenTask ? <button className="secondary-action" type="button" onClick={() => onOpenTask(correctiveTask.id)}>Open {correctiveTask.title}</button> : correctiveTask.title}</p> : null}
                  {linkedRisk ? <p>Linked risk: {linkedRisk.title}</p> : null}
                  {needsVerification || finding.retests?.length ? <FindingRetestAction key={`${viewScope}:qa:${finding.id}`} finding={finding} sourceType="qa" scope={operationScope} viewScope={viewScope} canReview={canReviewFindings} handleUnauthorized={handleUnauthorized} localActorMemberId={localActorMemberId} members={bootstrap.members} loadWorkspace={loadWorkspace} setDataMessage={setDataMessage} readFinding={readFinding} /> : null}
                </div>;
              }) : null}
              {report?.photoUrl ? <a href={report.photoUrl} rel="noreferrer" target="_blank">View attached evidence</a> : null}
              {finding ? <div className="results-finding-details">
                <p>{finding.detail} <span className="table-cell-pill">{finding.status}</span></p>
                <p>{testResult ? `Test result: ${testResult.title} · ${testResult.status}` : "Test result unavailable"}</p>
                <FindingRetestAction key={`${viewScope}:test:${finding.id}`} finding={finding} sourceType="test" scope={operationScope} viewScope={viewScope} canReview={canReviewFindings} handleUnauthorized={handleUnauthorized} localActorMemberId={localActorMemberId} members={bootstrap.members} loadWorkspace={loadWorkspace} setDataMessage={setDataMessage} readFinding={readFinding} />
              </div> : null}
            </div>
          </details>
        );
      })}
    </div>
  );
}
