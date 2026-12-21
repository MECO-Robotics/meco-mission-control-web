import { memo } from "react";

import { useRememberedViewState } from "@/features/workspace/shared/navigation/WorkspaceViewMemory";

import { RobotMapView } from "@/features/workspace/views/robotMap/RobotMapView";
import { TaskQueueView } from "@/features/workspace/views/taskQueue/TaskQueueView";
import { TimelineView } from "@/features/workspace/views/timeline/TimelineView";
import { WorkspaceSectionPanel, WorkspaceSubPanel } from "../../WorkspaceContentPanelShells";
import type { WorkspaceContentPanelsViewProps } from "../workspaceContentPanelsViewTypes";

const MemoizedTimelineView = memo(TimelineView);

export function WorkspaceTaskSection(props: WorkspaceContentPanelsViewProps) {
  const disablePanelAnimations = props.disablePanelAnimations ?? false;
  const [scheduleSearchFilter, setScheduleSearchFilter] = useRememberedViewState("schedule-search", "");
  const {
    activePersonFilter,
    bootstrap,
    workTypesById,
    handleTaskStatusChange,
    handleTimelineMilestoneDelete,
    handleTimelineMilestoneSave,
    isAllProjectsView,
    membersById,
    openCreateTaskModal,
    openCreateTaskModalFromTimeline,
    openCreateMechanismModal,
    openCreatePartInstanceModal,
    openCreateSubsystemModal,
    handleDeleteMechanism,
    openEditMechanismModal,
    openEditPartInstanceModal,
    openEditSubsystemModal,
    onOpenDrilldownTarget,
    removePartInstanceFromMechanism,
    savePartImage,
    saveSubsystemLayout,
    updateSubsystemConfiguration,
    openTimelineTaskDetailsModal,
    setActivePersonFilter,
    subsystemsById,
    taskSwipeDirection,
    taskView,
    timelineMilestoneCreateSignal,
  } = props;

  return (
    <WorkspaceSectionPanel
      disableAnimations={disablePanelAnimations}
      isActive={props.activeTab === "tasks"}
      tabSwitchDirection={props.tabSwitchDirection}
    >
      {taskView === "timeline" ? (
        <div className="workspace-schedule-scroll" data-tutorial-target="schedule-view">
          <WorkspaceSubPanel disableAnimations={disablePanelAnimations} isActive swipeDirection={taskSwipeDirection}>
            <MemoizedTimelineView
              onUnauthorized={props.handleUnauthorized}
              reloadAttendance={props.canRecordAttendance ? props.loadWorkspace : undefined}
              onSaveMeeting={props.handleMeetingSave}
              activePersonFilter={activePersonFilter}
              bootstrap={bootstrap}
              handoffBootstrap={props.availabilityBootstrap}
              isAllProjectsView={isAllProjectsView}
              onTaskEditCanceled={props.onTaskEditCanceled}
              onTaskEditSaved={props.onTaskEditSaved}
              onCreateMilestoneReport={props.openCreateMilestoneReportModal}
              onDeleteTimelineMilestone={handleTimelineMilestoneDelete}
              onSaveTimelineMilestone={handleTimelineMilestoneSave}
              searchFilter={scheduleSearchFilter}
              onSearchChange={setScheduleSearchFilter}
              openCreateTaskModal={openCreateTaskModalFromTimeline}
              openTaskDetailModal={openTimelineTaskDetailsModal}
              setActivePersonFilter={setActivePersonFilter}
              triggerCreateMilestoneToken={timelineMilestoneCreateSignal}
            />
          </WorkspaceSubPanel>
        </div>
      ) : null}
      <WorkspaceSubPanel
        disableAnimations={disablePanelAnimations}
        isActive={taskView === "robot-map"}
        swipeDirection={taskSwipeDirection}
      >
        <RobotMapView
          onUnauthorized={props.handleUnauthorized}
          bootstrap={bootstrap}
          availableRobotProjects={props.availableRobotProjects}
          openTask={openTimelineTaskDetailsModal}
          seasonId={props.selectedSeasonId}
          onCreateRobot={props.handleCreateRobot}
          onEditSelectedRobot={props.handleEditSelectedRobot}
          onSelectProject={props.onSelectProject}
          selectedProjectId={props.selectedProjectId}
          openCreateMechanismModal={openCreateMechanismModal}
          openCreatePartInstanceModal={openCreatePartInstanceModal}
          openCreateSubsystemModal={openCreateSubsystemModal}
          handleDeleteMechanism={handleDeleteMechanism}
          openEditMechanismModal={openEditMechanismModal}
          openEditPartInstanceModal={openEditPartInstanceModal}
          openEditSubsystemModal={openEditSubsystemModal}
          onOpenDrilldownTarget={onOpenDrilldownTarget}
          onOpenCadWorkspace={() => onOpenDrilldownTarget({ tab: "cad" })}
          removePartInstanceFromMechanism={removePartInstanceFromMechanism}
          onSavePartImage={savePartImage}
          saveSubsystemLayout={saveSubsystemLayout}
          updateSubsystemConfiguration={updateSubsystemConfiguration}
        />
      </WorkspaceSubPanel>

      <WorkspaceSubPanel
        disableAnimations={disablePanelAnimations}
        isActive={taskView === "kanban"}
        swipeDirection={taskSwipeDirection}
      >
        <TaskQueueView
          activePersonFilter={activePersonFilter}
          bootstrap={bootstrap}
          workTypesById={workTypesById}
          isAllProjectsView={isAllProjectsView}
          membersById={membersById}
          openCreateTaskModal={openCreateTaskModal}
          openEditTaskModal={openTimelineTaskDetailsModal}
          onReassignTaskStatus={handleTaskStatusChange}
          subsystemsById={subsystemsById}
        />
      </WorkspaceSubPanel>
    </WorkspaceSectionPanel>
  );
}
