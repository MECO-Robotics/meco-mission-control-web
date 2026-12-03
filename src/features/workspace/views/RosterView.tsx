import { Briefcase } from "lucide-react";
import { useRememberedViewState } from "@/features/workspace/shared/navigation/WorkspaceViewMemory";
import React from "react";
import { buildAvailableStudentRoster, getPresentRosterMemberIds } from "./roster/availableStudentsRoster";
import { filterRosterMembers, sortMembersByElevation, sortMembersByName, type RosterPeopleFilter } from "./roster/rosterDirectoryViewModel";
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
import { isMemberActiveInSeason } from "@/lib/appUtils/common";

import { getLocalWorkspaceMode } from "@/lib/localWorkspace/session";
import { ModalDialog } from "@/components/ModalDialog";
import { StudentHandoffs } from "./roster/StudentHandoffs";
import { RosterAddPersonModal } from "./roster/RosterAddPersonModal";
import { RosterEditPersonModal } from "./roster/RosterEditPersonModal";
import { RosterMemberRow } from "./roster/RosterMemberRow";
import { RosterSection } from "./roster/RosterSection";

interface RosterViewProps {
  availabilityBootstrap?: BootstrapPayload;
  onCreateTaskForMember?: (memberId: string) => void;
  onOpenTask?: (task: TaskRecord) => void;
  allMembers: MemberRecord[];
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
  students: MemberRecord[];
  rosterMentors: MemberRecord[];
  externalMembers: MemberRecord[];
}

const isLeadStudent = (member: MemberRecord) =>
  member.role === "lead" || (member.role === "student" && member.elevated);

const isAdminMentor = (member: MemberRecord) =>
  member.role === "admin" || (member.role === "mentor" && member.elevated);

const isElevatedRole = (role: MemberPayload["role"]) => role === "lead" || role === "admin";

const getEmailPlaceholder = (role: MemberPayload["role"]) =>
  role === "unknown" ? "" : role === "external" ? "name@example.org" : "name@mecorobotics.org";

export const RosterView: React.FC<RosterViewProps> = ({
  availabilityBootstrap,
  onCreateTaskForMember,
  onOpenTask,
  allMembers,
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
  students,
  rosterMentors,
  externalMembers,
}) => {
  const [handoffDialog,setHandoffDialog]=React.useState<{seasonId:string;create:boolean}|null>(null);
  const handoffSeason=selectedSeasonId ?? selectedProject?.seasonId ?? (bootstrap.seasons.length===1?bootstrap.seasons[0].id:"");
  const showHandoffs=bootstrap.seasons.length>0 && !getLocalWorkspaceMode();
  const [peopleFilter, setPeopleFilter] = useRememberedViewState<RosterPeopleFilter>("people.peopleFilter", "all");
  const [peopleSort, setPeopleSort] = useRememberedViewState("people.sort", "name");
  const [peopleSortDirection, setPeopleSortDirection] = useRememberedViewState<"asc" | "desc">("people.sortDirection", "asc");
  const insights = useRosterInsights({ bootstrap, projectId: selectedProject?.id ?? null, seasonId: selectedSeasonId });
  const insightById = new Map(insights.insights.members.map(row => [row.memberId, row]));
  const attendance = buildAvailableStudentRoster(availabilityBootstrap ?? bootstrap);
  const scopedMemberIds = new Set(bootstrap.members.map(member => member.id));
  const presentMemberIds = new Set([...getPresentRosterMemberIds(availabilityBootstrap ?? bootstrap)].filter(id => scopedMemberIds.has(id)));
  const presenceById = new Map([...attendance.available, ...attendance.blockedWaiting, ...attendance.busy].filter(row => scopedMemberIds.has(row.member.id)).map(row => [row.member.id, row]));
  const [searchText, setSearchText] = useRememberedViewState("people.searchText", "");
  const [reactivateExistingMember, setReactivateExistingMember] = React.useState(false);
  const [reactivateMemberId, setReactivateMemberId] = React.useState("");

  const sortedStudents = sortMembersByElevation(students, isLeadStudent);
  const sortedMentors = sortMembersByElevation(rosterMentors, isAdminMentor);
  const sortedExternalMembers = sortMembersByName(externalMembers);
  const sortedUnknownMembers = sortMembersByName(bootstrap.members.filter(member => member.role === "unknown"));

  const responsibleGroups = React.useMemo(
    () => bootstrap.responsibleGroups.filter((group) => !group.isArchived && (!selectedProject || group.projectIds.includes(selectedProject.id))),
    [bootstrap.responsibleGroups, selectedProject],
  );
  const groupNamesByMemberId = React.useMemo(() => {
    const groups = new Map<string, string[]>();
    responsibleGroups.forEach((group) => group.memberIds.forEach((memberId) => {
      const names = groups.get(memberId) ?? [];
      names.push(group.name);
      groups.set(memberId, names);
    }));
    return groups;
  }, [responsibleGroups]);
  const filterMembers = (members: MemberRecord[]) => {
    const searchedMembers = filterRosterMembers({
      members, peopleFilter, presentMemberIds, presenceById, insightById, searchText, groupNamesByMemberId,
    });
    const groupName = (member: MemberRecord) => (groupNamesByMemberId.get(member.id) ?? []).join(", ");
    return searchedMembers.sort((a, b) => {
      const priority = peopleSort === "group" ? groupName(a).localeCompare(groupName(b)) : peopleSort === "role" ? a.role.localeCompare(b.role) : a.name.localeCompare(b.name);
      return priority * (peopleSortDirection === "asc" ? 1 : -1);
    });
  };
  const filteredSortedStudents = filterMembers(sortedStudents);
  const filteredSortedMentors = filterMembers(sortedMentors);
  const filteredSortedExternalMembers = filterMembers(sortedExternalMembers);
  const filteredSortedUnknownMembers = filterMembers(sortedUnknownMembers);

  const inactiveMembers = React.useMemo(() => {
    if (!selectedSeasonId) {
      return [];
    }

    return allMembers
      .filter((member) => !isMemberActiveInSeason(member, selectedSeasonId))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [allMembers, selectedSeasonId]);

  const openAddPersonPanel = (role: MemberPayload["role"]) => {
    setMemberForm({
      name: "",
      email: "",
      photoUrl: "",
      role,
      elevated: isElevatedRole(role),
      plannedWeeklyAttendanceHours: 0,
      plannedAttendanceDays: [],
      plannedAttendanceNotes: "",
    });
    setReactivateExistingMember(false);
    setReactivateMemberId("");
    setIsAddPersonOpen(true);
    setIsEditPersonOpen(false);
  };

  const closeAddPersonPopup = () => {
    setReactivateExistingMember(false);
    setReactivateMemberId("");
    setIsAddPersonOpen(false);
  };

  const openEditPersonPopup = (id: string) => {
    selectMember(id, bootstrap);
    setIsEditPersonOpen(true);
    setIsAddPersonOpen(false);
  };

  const handleAddMemberSubmit = (milestone: React.FormEvent<HTMLFormElement>) => {
    if (!reactivateExistingMember) {
      handleCreateMember(milestone);
      return;
    }

    milestone.preventDefault();
    if (!reactivateMemberId) {
      return;
    }
    void handleReactivateMemberForSeason(reactivateMemberId);
  };

  const renderMember = (member: MemberRecord) => {
    const load = insightById.get(member.id);
    const weeklyAttendance = buildAttendanceWeek(
      member,
      bootstrap.attendanceRecords.filter((record) => record.memberId === member.id),
    );
    return <div className="people-member" key={member.id}>
      <RosterMemberRow responsibleGroups={responsibleGroups} member={member} onEditMember={openEditPersonPopup} onSelectMember={openEditPersonPopup} selectedMemberId={selectedMemberId} />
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
          {load ? <details className="people-workload-details"><summary>Workload and recent activity</summary>
          {load.topTasks.map(task => <button className="ghost-button" key={task.id} type="button" onClick={() => { const record = bootstrap.tasks.find(item => item.id === task.id); if (record) onOpenTask?.(record); }}>{task.title}</button>)}</details> : null}
          {onCreateTaskForMember && member.role !== "external" && member.role !== "unknown" ? (
            <button
              aria-label={`Assign work to ${member.name.split(" ")[0]}`}
              className="icon-button people-assign-work-button"
              title={`Assign work to ${member.name.split(" ")[0]}`}
              type="button"
              onClick={() => onCreateTaskForMember(member.id)}
            >
              <Briefcase aria-hidden="true" size={16} />
            </button>
          ) : null}
        </div>
      </div>
    </div>;
  };

  const rosterSections: Array<{
    className?: string;
    title: string;
    members: MemberRecord[];
  }> = [
    {
      className: "roster-section-students",
      members: filteredSortedStudents,
      title: "Students",
    },
    {
      members: filteredSortedMentors,
      title: "Mentors",
    },
    {
      members: filteredSortedExternalMembers,
      title: "External access",
    },
    {
      members: filteredSortedUnknownMembers,
      title: "Role unknown",
    },
  ];
  const visibleRosterSections = rosterSections.filter((section) => section.members.length > 0);
  const hasRosterMembers = sortedStudents.length + sortedMentors.length + sortedExternalMembers.length + sortedUnknownMembers.length > 0;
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
        {visibleRosterSections.length === 0 ? (
          <p className="empty-state" role="status">
            {hasRosterMembers
              ? "No people match the current search or filters. Try clearing your search or filters."
              : "No people in this roster yet. Add a student, mentor, or external member to get started."}
          </p>
        ) : null}
        {visibleRosterSections.map((section) => (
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
      {isAddPersonOpen && <RosterAddPersonModal
        getEmailPlaceholder={getEmailPlaceholder}
        inactiveMembers={inactiveMembers}
        isElevatedRole={isElevatedRole}
        isSavingMember={isSavingMember}
        memberForm={memberForm}
        onClose={closeAddPersonPopup}
        onSubmit={handleAddMemberSubmit}
        reactivateExistingMember={reactivateExistingMember}
        reactivateMemberId={reactivateMemberId}
        requestMemberPhotoUpload={requestMemberPhotoUpload}
        setMemberForm={setMemberForm}
        setReactivateExistingMember={setReactivateExistingMember}
        setReactivateMemberId={setReactivateMemberId}
      />}
      {isEditPersonOpen && memberEditDraft && <RosterEditPersonModal
        key={selectedMemberId}
        machines={bootstrap.materials.filter(item => item.category === "tool")}
        getEmailPlaceholder={getEmailPlaceholder}
        isDeletingMember={isDeletingMember}
        isElevatedRole={isElevatedRole}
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
