import { isMemberActiveInSeason, isStudentRole } from "@/lib/appUtils/common";
import { isElevatedMemberRole } from "@/app/state/workspaceMemberRoleUtils";
import { getTaskStatusSignal } from "@/features/workspace/shared/task/taskPlanning";
import { Briefcase } from "lucide-react";
import { useRememberedViewState } from "@/features/workspace/shared/navigation/WorkspaceViewMemory";
import React from "react";
import { buildRosterDirectory, type RosterPeopleFilter } from "./roster/rosterDirectoryViewModel";
import { useRosterInsights } from "./roster/useRosterInsights";
import { buildAttendanceWeek } from "./roster/rosterAttendanceWeek";
import type { TaskRecord } from "@/types/recordsExecution";

import { AppTopbarSlotPortal } from "@/components/layout/AppTopbarSlotPortal";
import { WORKSPACE_PANEL_CLASS } from "@/features/workspace/shared/model/workspaceTypes";
import { CompactFilterMenu } from "@/features/workspace/shared/filters/workspaceCompactFilterMenu";
import { ALL_FILTER_LABEL } from "@/features/workspace/shared/filters/workspaceFilterUtils";
import { TopbarResponsiveSearch } from "@/features/workspace/shared/filters/TopbarResponsiveSearch";
import { WorkspaceSortMenu } from "@/features/workspace/shared/filters/WorkspaceSortMenu";
import { buildTopbarAddMenuActions, makeAddMenuAction } from "@/features/workspace/shared/topbar";
import { WorkspaceTopbarAddMenu } from "@/features/workspace/shared/ui";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { MemberPayload } from "@/types/payloads";
import type { MemberRecord } from "@/types/recordsOrganization";

import { getLocalWorkspaceMode } from "@/lib/localWorkspace/session";
import { ModalDialog } from "@/components/ModalDialog";
import { StudentHandoffs } from "./roster/StudentHandoffs";
import { RosterAddPersonModal } from "./roster/RosterAddPersonModal";
import { RosterEditPersonModal } from "./roster/RosterEditPersonModal";
import { RosterMemberRow } from "./roster/RosterMemberRow";
import { RosterSection } from "./roster/RosterSection";

interface RosterViewProps {
  availabilityBootstrap: BootstrapPayload;
  canAssignTasks?: boolean;
  onTaskForMember?: (memberId: string, task?: TaskRecord) => void;
  onOpenTask?: (task: TaskRecord) => void;
  bootstrap: BootstrapPayload;
  selectedProject: BootstrapPayload["projects"][number] | null;
  selectedMemberId: string | null;
  selectedSeasonId: string | null;
  selectMember: (id: string | null, payload: BootstrapPayload) => void;
  isAddPersonOpen: boolean;
  setIsAddPersonOpen: (open: boolean) => void;
  isEditPersonOpen: boolean;
  setIsEditPersonOpen: (open: boolean) => void;
  memberForm: MemberPayload;
  setMemberForm: React.Dispatch<React.SetStateAction<MemberPayload>>;
  memberEditDraft: MemberPayload | null;
  setMemberEditDraft: React.Dispatch<React.SetStateAction<MemberPayload | null>>;
  handleCreateMember: (e: React.FormEvent<HTMLFormElement>) => void;
  handleReactivateMemberForSeason: (memberId: string) => Promise<void>;
  handleUpdateMember: (e: React.FormEvent<HTMLFormElement>) => void;
  handleDeleteMember: (id: string) => void;
  requestMemberPhotoUpload: (file: File) => Promise<string>;
  isSavingMember: boolean;
  isDeletingMember: boolean;
}

export const RosterView: React.FC<RosterViewProps> = ({
  availabilityBootstrap,
  canAssignTasks,
  onTaskForMember,
  onOpenTask,
  bootstrap,
  selectedProject,
  selectedMemberId,
  selectedSeasonId,
  selectMember,
  isAddPersonOpen,
  setIsAddPersonOpen,
  isEditPersonOpen,
  setIsEditPersonOpen,
  memberForm,
  setMemberForm,
  memberEditDraft,
  setMemberEditDraft,
  handleCreateMember,
  handleReactivateMemberForSeason,
  handleUpdateMember,
  handleDeleteMember,
  requestMemberPhotoUpload,
  isSavingMember,
  isDeletingMember,
}) => {
  const [assignmentId, setAssignmentId] = React.useState<string | null>(null);
  const assignee = canAssignTasks && assignmentId ? bootstrap.members.find(item => item.id === assignmentId) : null;
  function readyTasks(member: MemberRecord) {
    if (!canAssignTasks || !isStudentRole(member.role)) return [];
    const projects = new Set(bootstrap.projects.filter(project => isMemberActiveInSeason(member, project.seasonId)).map(project => project.id));
    return bootstrap.tasks.filter(task => !task.ownerId && projects.has(task.projectId) &&
      ["not-started", "in-progress"].includes(getTaskStatusSignal(task, availabilityBootstrap)));
  }
  function chooseTask(task?: TaskRecord) {
    setAssignmentId(null);
    if (assignee) onTaskForMember?.(assignee.id, task);
  }
  const [handoffDialog,setHandoffDialog]=React.useState<{seasonId:string;create:boolean}|null>(null);
  const handoffSeason=selectedSeasonId ?? selectedProject?.seasonId ?? (bootstrap.seasons.length===1?bootstrap.seasons[0].id:"");
  const showHandoffs=bootstrap.seasons.length>0 && !getLocalWorkspaceMode();
  const [peopleFilter, setPeopleFilter] = useRememberedViewState<RosterPeopleFilter>("people.peopleFilter", "all");
  const [peopleSort, setPeopleSort] = useRememberedViewState("people.sort", "name");
  const [peopleSortDirection, setPeopleSortDirection] = useRememberedViewState<"asc" | "desc">("people.sortDirection", "asc");
  const insights = useRosterInsights({ bootstrap, projectId: selectedProject?.id ?? null, seasonId: selectedSeasonId });
  const insightById = new Map(insights.insights.members.map(row => [row.memberId, row]));
  const [searchText, setSearchText] = useRememberedViewState("people.searchText", "");
  const { sections, groupsByMember, presentMemberIds } = buildRosterDirectory({
    members: bootstrap.members,
    groups: bootstrap.responsibleGroups,
    team: availabilityBootstrap,
    insightById, peopleFilter, peopleSort, peopleSortDirection, searchText,
  });

  const openAddPersonPanel = (role: MemberPayload["role"]) => {
    setMemberForm({
      name: "",
      email: "",
      photoUrl: "",
      role,
      elevated: isElevatedMemberRole(role),
      plannedWeeklyAttendanceHours: 0,
      plannedAttendanceDays: [],
      plannedAttendanceNotes: "",
    });
    setIsAddPersonOpen(true);
    setIsEditPersonOpen(false);
  };

  const openEditPersonPopup = (id: string) => {
    selectMember(id, bootstrap);
    setIsEditPersonOpen(true);
    setIsAddPersonOpen(false);
  };

  const renderMember = (member: MemberRecord) => {
    const load = insightById.get(member.id);
    const taskSummary = load ? `${load.activeTaskCount} open ${load.activeTaskCount === 1 ? "task" : "tasks"}` : null;
    const weeklyAttendance = buildAttendanceWeek(
      member,
      bootstrap.attendanceRecords.filter((record) => record.memberId === member.id),
    );
    return <div className="people-member" key={member.id}>
      <RosterMemberRow memberGroups={groupsByMember.get(member.id) ?? []} member={member} onEditMember={openEditPersonPopup} selectedMemberId={selectedMemberId} />
      <div className="people-member-context">
        <div className="people-attendance-summary">
          <div aria-label="Attendance this week" className="people-attendance-days" role="group">
            {weeklyAttendance.days.map((day) => (
              <span
                aria-label={`${day.label} ${day.date}: ${day.state.replace("-", " ")}`}
                className={`people-attendance-day is-${day.state}`}
                key={day.date}
                role="img"
                title={`${day.label} ${day.date}: ${day.state.replace("-", " ")}`}
              />
            ))}
          </div>
          <span className="people-attendance-percentage">
            {weeklyAttendance.percentage === null ? "—" : `${weeklyAttendance.percentage}%`} this week
          </span>
        </div>
        <div className="people-member-activity">
          {load?.topTasks.length ? (
            <details className="people-workload-details">
              <summary>{taskSummary}</summary>
              {load.activeTaskCount > load.topTasks.length ? <small>Top {load.topTasks.length}</small> : null}
              {load.topTasks.map(task => (
                <button className="ghost-button" key={task.id} type="button" onClick={() => {
                  const record = bootstrap.tasks.find(item => item.id === task.id);
                  if (record) onOpenTask?.(record);
                }}>{task.title}</button>
              ))}
            </details>
          ) : <small>{taskSummary}</small>}
          {onTaskForMember && (isStudentRole(member.role) || member.role === "mentor") &&
            bootstrap.projects.some(project => isMemberActiveInSeason(member, project.seasonId)) ? (
            <button
              aria-label={`Assign work to ${member.name.split(" ")[0]}`}
              className="icon-button people-assign-work-button"
              title={`Assign work to ${member.name.split(" ")[0]}`}
              type="button"
              onClick={() => readyTasks(member).length ? setAssignmentId(member.id) : onTaskForMember(member.id)}
            >
              <Briefcase aria-hidden="true" size={16} />
            </button>
          ) : null}
        </div>
      </div>
    </div>;
  };

  return (
    <section className={`panel dense-panel roster-layout ${WORKSPACE_PANEL_CLASS}`}>
      <AppTopbarSlotPortal slot="controls">
        <div className="panel-actions filter-toolbar roster-directory-toolbar">
          <TopbarResponsiveSearch
            actions={<>
              <WorkspaceSortMenu direction={peopleSortDirection} field={peopleSort} label="people" onDirectionChange={setPeopleSortDirection} onFieldChange={setPeopleSort} options={[{ label: "Name", value: "name" }, { label: "Group", value: "group" }, { label: "Role", value: "role" }]} />
              <CompactFilterMenu
                activeCount={peopleFilter === "all" ? 0 : 1}
                ariaLabel="People filters"
                buttonLabel="Filter people"
                className="people-search-filter-menu"
                iconOnly
                items={[
                  {
                    label: "People",
                    content: (
                      <select
                        aria-label="Filter people"
                        className="toolbar-filter-select"
                        onChange={(event) => setPeopleFilter(event.target.value as RosterPeopleFilter)}
                        value={peopleFilter}
                      >
                        <option value="all">{ALL_FILTER_LABEL}</option>
                        <option value="present">Here today</option>
                        <option value="available">Available now</option>
                        <option value="overloaded">Overloaded</option>
                      </select>
                    ),
                  },
                ]}
              />
            </>}
            ariaLabel="Search people"
            compactPlaceholder="Search"
            onChange={setSearchText}
            placeholder="Search people..."
            value={searchText}
          />
          {showHandoffs && (
            <button className="ghost-button" type="button" onClick={() => setHandoffDialog({ seasonId: handoffSeason, create: false })}>
              Leadership handoffs
            </button>
          )}
        </div>
      </AppTopbarSlotPortal>
      <WorkspaceTopbarAddMenu
        actions={buildTopbarAddMenuActions(
          makeAddMenuAction("Add student", () => openAddPersonPanel("student")),
          makeAddMenuAction("Add mentor", () => openAddPersonPanel("mentor")),
          makeAddMenuAction("Add external member", () => openAddPersonPanel("external")),
          ...(showHandoffs ? [makeAddMenuAction("Plan leadership handoff",()=>setHandoffDialog({seasonId:handoffSeason,create:true}))] : []),
        )}
        ariaLabel="Add person"
        title="Add person"
        tutorialTarget="create-person-button"
      />

      {handoffDialog && (!selectedSeasonId || selectedSeasonId===handoffDialog.seasonId) && (handoffDialog.seasonId ?
        <StudentHandoffs key={handoffDialog.seasonId} seasonId={handoffDialog.seasonId} create={handoffDialog.create} onClose={()=>setHandoffDialog(null)}/> :
        <ModalDialog label="Choose receiving season" onClose={()=>setHandoffDialog(null)}><section className="modal-card modal-panel-surface">
          <header className="panel-header"><h2>Choose receiving season</h2><button type="button" onClick={()=>setHandoffDialog(null)}>Close</button></header>
          <label className="field">Receiving season<select value="" onChange={e=>setHandoffDialog({...handoffDialog,seasonId:e.target.value})}><option value="">Choose season</option>{bootstrap.seasons.map(season=><option key={season.id} value={season.id}>{season.name}</option>)}</select></label>
        </section></ModalDialog>)}
      <div className="roster-columns">
        {sections.length === 0 ? (
          <p className="empty-state" role="status">
            {bootstrap.members.length > 0
              ? "No people match the current search or filters. Try clearing your search or filters."
              : "No people in this roster yet. Add a student, mentor, or external member to get started."}
          </p>
        ) : null}
        {sections.map((section) => (
          <RosterSection
            className={section.className}
            count={section.members.length}
            presentCount={section.members.filter((member) => presentMemberIds.has(member.id)).length}
            key={section.title}
            members={section.members}
            renderMember={renderMember}
            title={section.title}
          />
        ))}
      </div>
      {assignee && (
        <ModalDialog label={`Assign work to ${assignee.name}`} onClose={() => setAssignmentId(null)} dismissOnBackdrop>
          <section className="modal-card">
            <div className="panel-header compact-header roster-modal-header">
              <h3>Assign work to {assignee.name}</h3>
              <button type="button" className="secondary-action" onClick={() => setAssignmentId(null)}>Cancel</button>
            </div>
            <label className="field">
              <span>Ready tasks without an owner</span>
              <select value="" onChange={event => {
                const task = bootstrap.tasks.find(item => item.id === event.target.value);
                if (task) chooseTask(task);
              }}>
                <option value="" disabled>Choose a task to review</option>
                {readyTasks(assignee).map(task => (
                  <option key={task.id} value={task.id}>
                    {bootstrap.projects.find(project => project.id === task.projectId)?.name} · {task.title}
                  </option>
                ))}
              </select>
            </label>
            <div className="modal-actions">
              <button type="button" className="secondary-action" onClick={() => chooseTask()}>Create a new task</button>
            </div>
          </section>
        </ModalDialog>
      )}
      {isAddPersonOpen && <RosterAddPersonModal
        members={availabilityBootstrap.members}
        seasonId={selectedSeasonId}
        onClose={() => setIsAddPersonOpen(false)}
        onCreate={handleCreateMember}
        onReactivate={handleReactivateMemberForSeason}
        isSavingMember={isSavingMember}
        memberForm={memberForm}
        requestMemberPhotoUpload={requestMemberPhotoUpload}
        setMemberForm={setMemberForm}
      />}
      {isEditPersonOpen && memberEditDraft && <RosterEditPersonModal
        key={selectedMemberId}
        machines={bootstrap.materials.filter(item => item.category === "tool")}
        isDeletingMember={isDeletingMember}
        isSavingMember={isSavingMember}
        memberEditDraft={memberEditDraft}
        onClose={() => setIsEditPersonOpen(false)}
        onDeleteMember={handleDeleteMember}
        onSubmit={handleUpdateMember}
        requestMemberPhotoUpload={requestMemberPhotoUpload}
        selectedMemberId={selectedMemberId}
        setMemberEditDraft={setMemberEditDraft}
      />}
    </section>
  );
};
