import { RosterView } from "@/features/workspace/views/RosterView";
import { WorkspaceSectionPanel, WorkspaceSubPanel } from "../../WorkspaceContentPanelShells";
import type { WorkspaceContentPanelsViewProps } from "../workspaceContentPanelsViewTypes";

export function WorkspaceRosterSection(props: WorkspaceContentPanelsViewProps) {
  const disablePanelAnimations = props.disablePanelAnimations ?? false;
  return (
    <WorkspaceSectionPanel
      disableAnimations={disablePanelAnimations}
      isActive={props.activeTab === "roster"}
      tabSwitchDirection={props.tabSwitchDirection}
    >
      <WorkspaceSubPanel disableAnimations={disablePanelAnimations} isActive>
        <RosterView
          availabilityBootstrap={props.availabilityBootstrap}
          canAssignTasks={props.canAssignTasks}
          onTaskForMember={props.openTaskForMember}
          onOpenTask={props.openTimelineTaskDetailsModal}
          bootstrap={props.bootstrap}
          selectedProject={props.selectedProject}
          handleCreateMember={props.handleCreateMember}
          handleReactivateMemberForSeason={props.handleReactivateMemberForSeason}
          handleDeleteMember={props.handleDeleteMember}
          handleUpdateMember={props.handleUpdateMember}
          isAddPersonOpen={props.isAddPersonOpen}
          isDeletingMember={props.isDeletingMember}
          isEditPersonOpen={props.isEditPersonOpen}
          isSavingMember={props.isSavingMember}
          memberEditDraft={props.memberEditDraft}
          memberForm={props.memberForm}
          requestMemberPhotoUpload={props.requestMemberPhotoUpload}
          selectMember={props.selectMember}
          selectedSeasonId={props.selectedSeasonId}
          selectedMemberId={props.selectedMemberId}
          setIsAddPersonOpen={props.setIsAddPersonOpen}
          setIsEditPersonOpen={props.setIsEditPersonOpen}
          setMemberEditDraft={props.setMemberEditDraft}
          setMemberForm={props.setMemberForm}
        />
      </WorkspaceSubPanel>
    </WorkspaceSectionPanel>
  );
}
