import { WorkRecap } from "./workLogs/WorkRecap";
import { EventRetrospectivesDialog } from "./workLogs/EventRetrospectivesDialog";
import { ModalDialog } from "@/components/ModalDialog";
import { getLocalWorkspaceMode } from "@/lib/localWorkspace/session";
import { DriveEvidencePanel } from "./workLogs/DriveEvidencePanel";
import { useCallback, useState } from "react";
import type { BootstrapPayload } from "@/types/bootstrap";
import { fetchFindingForRetest } from "@/lib/auth/bootstrap";
import type { TaskRecord } from "@/types/recordsExecution";
import type { WorklogsViewTab } from "@/lib/workspaceNavigation";
import type { FilterSelection } from "@/features/workspace/shared/filters/workspaceFilterUtils";
import type { MembersById, SubsystemsById } from "@/features/workspace/shared/model/workspaceTypes";
import { WORKSPACE_PANEL_CLASS } from "@/features/workspace/shared/model/workspaceTypes";
import { AppTopbarSlotPortal } from "@/components/layout/AppTopbarSlotPortal";
import { TopbarResponsiveSearch } from "@/features/workspace/shared/filters/TopbarResponsiveSearch";
import { useWorkLogsViewState } from "./workLogs/workLogsViewState";
import { filterTestFindingsForHistory } from "./workLogs/workLogsViewStateData";
import { WorkLogsActivitySection } from "./workLogs/WorkLogsActivitySection";
import { WorkLogsActivityToolbar } from "./workLogs/WorkLogsActivityToolbar";
import { WorkLogsTableSection } from "./workLogs/WorkLogsTableSection";
import { WorkLogsToolbar } from "./workLogs/WorkLogsToolbar";
import { ResultsReportList, type ResultsListEntry } from "./workLogs/ResultsReportList";
import { WorkspaceSortMenu } from "@/features/workspace/shared/filters/WorkspaceSortMenu";
import { WorkspaceTopbarAddMenu } from "@/features/workspace/shared/ui";
import { useRememberedViewState } from "@/features/workspace/shared/navigation/WorkspaceViewMemory";
import { WorkspaceTopbarControls, buildTopbarAddMenuActions, makeAddMenuAction } from "@/features/workspace/shared/topbar";

function resultsEntryDate(entry: ResultsListEntry) {
  if (entry.kind === "test-finding") return entry.finding.createdAt;
  const report = entry.report;
  return report.reportType === "qa" && report.status === "reviewed"
    ? report.reviewedAt ?? report.createdAt
    : report.createdAt;
}

function resultsEntryTitle(entry: ResultsListEntry) {
  return entry.kind === "test-finding" ? entry.finding.title : entry.report.summary;
}

function compareRecentResults(left: ResultsListEntry, right: ResultsListEntry, direction: "asc" | "desc") {
  const factor = direction === "desc" ? -1 : 1;
  const dateOrder = resultsEntryDate(left).localeCompare(resultsEntryDate(right));
  return dateOrder * factor || resultsEntryTitle(left).localeCompare(resultsEntryTitle(right));
}

interface WorkLogsViewProps {
  activePersonFilter: FilterSelection;
  bootstrap: BootstrapPayload;
  canReviewFindings?: boolean;
  canCreateQaReport?: boolean;
  localActorMemberId?: string | null;
  operationScope?: string;
  viewScope?: string;
  selectedSeasonId?: string | null;
  selectedProjectId?: string | null;
  handleUnauthorized?: () => void;
  loadWorkspace?: () => Promise<unknown>;
  setDataMessage?: (message: string | null) => void;
  membersById: MembersById;
  openCreateQaReportModal: () => void;
  openCreateMilestoneReportModal: () => void;
  openCreateWorkLogModal: () => void;
  openEditTaskModal: (task: TaskRecord) => void;
  onOpenSchedule?: (milestoneId: string) => void;
  subsystemsById: SubsystemsById;
  view: WorklogsViewTab;
}
export function WorkLogsView({ activePersonFilter, bootstrap, canReviewFindings, canCreateQaReport = true, localActorMemberId, operationScope = "local-anonymous", viewScope = "", selectedSeasonId = null, selectedProjectId = null, handleUnauthorized, loadWorkspace, setDataMessage, membersById, openCreateMilestoneReportModal, openCreateQaReportModal, openCreateWorkLogModal, openEditTaskModal, onOpenSchedule, subsystemsById, view }: WorkLogsViewProps) {
  const [recap, setRecap] = useState(false);
  const state = useWorkLogsViewState({ activePersonFilter, bootstrap, membersById, subsystemsById });
  const filtered = activePersonFilter.length || state.subsystemFilter.length || state.search.trim();
  const readFinding = useCallback((findingId: string, sourceType: "qa" | "test") => fetchFindingForRetest(findingId, sourceType, selectedSeasonId, selectedProjectId, handleUnauthorized), [handleUnauthorized, selectedProjectId, selectedSeasonId]);
  const [reportSort, setReportSort] = useRememberedViewState("history.sort", "recent");
  const [reportSortDirection, setReportSortDirection] = useRememberedViewState<"asc" | "desc">("history.sortDirection", "desc");
  const reports = bootstrap.reports.filter((report) => {
    const matchesPerson = activePersonFilter.length === 0 || [report.requestedById, report.mentorId, ...report.participantIds]
      .some((id) => id && activePersonFilter.includes(id));
    const targets = report.targetRefs.map((ref) => ref.kind === "task"
      ? state.taskById[ref.id]?.title ?? ""
      : ref.kind === "milestone"
        ? bootstrap.milestones.find((milestone) => milestone.id === ref.id)?.title ?? ""
        : ref.id);
    return matchesPerson && [report.summary, report.notes, report.result, report.status, ...targets]
      .join(" ").toLowerCase().includes(state.search.toLowerCase());
  });
  const testFindings = filterTestFindingsForHistory(bootstrap.testFindings, bootstrap.testResults, activePersonFilter, state.search, state.taskById);
  const results: ResultsListEntry[] = [
    ...reports.map((report) => ({ kind: "report" as const, report })),
    ...testFindings.map(({ finding, testResult }) => ({ kind: "test-finding" as const, finding, testResult })),
  ].sort((left, right) => reportSort === "title"
    ? resultsEntryTitle(left).localeCompare(resultsEntryTitle(right)) * (reportSortDirection === "asc" ? 1 : -1)
    : compareRecentResults(left, right, reportSortDirection));
  const [retrospectives, setRetrospectives] = useState<"browse" | "plan" | null>(null);
  const projectChoices = bootstrap.projects.filter(project => !selectedSeasonId || project.seasonId === selectedSeasonId);
  const [alignmentDialog,setAlignmentDialog]=useState<string|null>(null);
  const [signingAlignment,setSigningAlignment]=useState(false);
  const driveSources=bootstrap.reports.filter(r=>r.status!=="draft" && (r.reportType==="practice"||r.reportType==="competition") && bootstrap.projects.some(p=>p.id===r.projectId && p.projectType==="robot"));
  const closeAlignment=()=>{if(!signingAlignment)setAlignmentDialog(null);};
  const addReportLabel = canCreateQaReport ? "Add report" : "Add milestone report";
  return <section className={`panel dense-panel ${WORKSPACE_PANEL_CLASS}`}>
    <AppTopbarSlotPortal slot="controls"><WorkspaceTopbarControls>
      {view === "logs" ? <WorkLogsToolbar bootstrap={bootstrap} renderMode="topbar" search={state.search} setSearch={state.setSearch} setSortMode={state.setSortMode} setSubsystemFilter={state.setSubsystemFilter} sortMode={state.sortMode} sortOptions={state.sortOptions} subsystemFilter={state.subsystemFilter} /> : view === "activity" ? <WorkLogsActivityToolbar activitySortMode={state.activitySortMode} activitySortDirection={state.activitySortDirection} search={state.search} setActivitySortMode={state.setActivitySortMode} setActivitySortDirection={state.setActivitySortDirection} setSearch={state.setSearch} /> : <TopbarResponsiveSearch actions={<WorkspaceSortMenu direction={reportSortDirection} field={reportSort} label="results" onDirectionChange={setReportSortDirection} onFieldChange={setReportSort} options={[{ label: "Recent", value: "recent" }, { label: "Title", value: "title" }]} />} ariaLabel="Search results" compactPlaceholder="Search" onChange={state.setSearch} placeholder="Search results…" value={state.search} />}
      {view === "reports" ? <WorkspaceTopbarAddMenu actions={buildTopbarAddMenuActions(
        makeAddMenuAction("Add milestone report",openCreateMilestoneReportModal),
        ...(canCreateQaReport?[makeAddMenuAction("Add QA report",openCreateQaReportModal)]:[]),
        ...(driveSources.length && !getLocalWorkspaceMode()?[makeAddMenuAction("Align video and log",()=>setAlignmentDialog(""))]:[]),
      )} ariaLabel={addReportLabel} title={addReportLabel} /> : view === "logs" ? <WorkspaceTopbarAddMenu actions={buildTopbarAddMenuActions(
        makeAddMenuAction("Log work",openCreateWorkLogModal),
        makeAddMenuAction("Draft daily recap", () => setRecap(true)),
        ...(projectChoices.length && !getLocalWorkspaceMode() ? [makeAddMenuAction("Plan corrective action",()=>setRetrospectives("plan"))] : []),
      )} ariaLabel="Log work" title="Log work" /> : null}
      {view === "logs" && projectChoices.length > 0 && <button type="button" className="secondary-action" onClick={() => setRetrospectives("browse")}>Event retrospectives</button>}
    </WorkspaceTopbarControls></AppTopbarSlotPortal>
    {view==="reports" && alignmentDialog!==null && <ModalDialog label="Align video and log" onClose={closeAlignment}><section className="modal-card modal-panel-surface">
      <header className="panel-header compact-header"><h2>Align video and log</h2><button type="button" disabled={signingAlignment} onClick={closeAlignment}>Close</button></header>
      {alignmentDialog ? <><p>{driveSources.find(r=>r.id===alignmentDialog)?.summary}</p><DriveEvidencePanel key={alignmentDialog} sourceId={alignmentDialog} startAlignment onBusy={setSigningAlignment}/></> :
        <label className="field">Source robot result<select value="" onChange={e=>setAlignmentDialog(e.target.value)}><option value="">Choose result</option>{driveSources.map(r=><option key={r.id} value={r.id}>{r.summary} · {r.createdAt}</option>)}</select></label>}
    </section></ModalDialog>}
    {view === "logs" && retrospectives && <EventRetrospectivesDialog key={String(selectedProjectId) + String(selectedSeasonId)} create={retrospectives==="plan"} projects={projectChoices} selectedId={selectedProjectId} onClose={() => setRetrospectives(null)} />}
    {view === "logs" ? <>
      {recap && <WorkRecap key={viewScope} logs={filtered ? state.filteredLogs : undefined} bootstrap={bootstrap} onClose={() => setRecap(false)} />}
      <WorkLogsTableSection
        membersById={membersById}
        openEditTaskModal={openEditTaskModal}
        projectById={state.projectById}
        subsystemsById={subsystemsById}
        taskById={state.taskById}
        workLogFilterMotionClass={state.workLogFilterMotionClass}
        workLogPagination={state.workLogPagination}
        onClearResults={state.search.trim() || state.subsystemFilter.length ? () => {
          state.setSearch("");
          state.setSubsystemFilter([]);
        } : undefined}
      />
    </> : view === "activity" ? <WorkLogsActivitySection actions={state.activityActions} activityPagination={state.activityPagination} membersById={membersById} openEditTaskModal={openEditTaskModal} subsystemsById={subsystemsById} taskById={state.taskById} /> : <ResultsReportList entries={results} bootstrap={bootstrap} canReviewFindings={canReviewFindings} localActorMemberId={localActorMemberId} operationScope={operationScope} viewScope={viewScope} handleUnauthorized={handleUnauthorized} loadWorkspace={loadWorkspace} setDataMessage={setDataMessage} readFinding={readFinding} onOpenTask={id => { const task = state.taskById[id]; if (task) openEditTaskModal(task); }} onOpenMilestone={onOpenSchedule} />}
  </section>;
}
