import "./workspaceConsolidation.css";
import { WorkspaceViewMemory } from "./shared/navigation/WorkspaceViewMemory";
import { useEffect, useRef, type Dispatch, type SetStateAction } from "react";

import type { ArtifactKind, TaskWorkflowStatus } from "@/types/common";
import type { ArtifactRecord, MaterialRecord, PartDefinitionRecord, PurchaseItemRecord } from "@/types/recordsInventory";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { MeetingPayload, MemberPayload, MilestonePayload, RiskPayload } from "@/types/payloads";
import type { TaskRecord } from "@/types/recordsExecution";
import type { SubsystemLayoutFields } from "@/lib/appUtils/subsystemLayout";
import {
  getEffectiveInventoryView,
  type InventoryViewTab,
  type NavigationTarget,
  type TaskViewTab,
  type ViewTab,
  type WorklogsViewTab,
} from "@/lib/workspaceNavigation";
import type { FilterSelection } from "@/features/workspace/shared/filters/workspaceFilterUtils";
import type {
  WorkspaceToastDismissReason,
  WorkspaceToastNotice,
} from "@/features/workspace/workspaceToastQueue";
import { WorkspaceContentPanelsView } from "./components/WorkspaceContentPanelsView";

type SwipeDirection = "left" | "right" | null;
type TabSwitchDirection = "up" | "down";

function getSwipeDirection<T extends string>(
  previousView: T,
  currentView: T,
  viewOrder: readonly T[],
): SwipeDirection {
  if (previousView === currentView) {
    return null;
  }

  const previousIndex = viewOrder.indexOf(previousView);
  const currentIndex = viewOrder.indexOf(currentView);

  if (previousIndex < 0 || currentIndex < 0) {
    return null;
  }

  return currentIndex > previousIndex ? "left" : "right";
}

export interface WorkspaceContentProps {
  workspaceOperationScope?: string;
  receiptOperationScope?: string;
  receiptViewScope?: string;
  canReviewQa?: boolean;
  canCreateQaReport?: boolean;
  localActorMemberId?: string | null;
  activePersonFilter: FilterSelection;
  activeTab: ViewTab;
  tabSwitchDirection: TabSwitchDirection;
  availableRobotProjects: BootstrapPayload["projects"];
  availabilityBootstrap: BootstrapPayload;
  bootstrap: BootstrapPayload;
  workTypesById: Record<string, BootstrapPayload["workTypes"][number]>;
  handleCreateMember: (milestone: React.FormEvent<HTMLFormElement>) => void;
  handleReactivateMemberForSeason: (memberId: string) => Promise<void>;
  handleDeleteMember: (id: string) => void;
  handleMeetingSave: (payload: MeetingPayload) => Promise<void>;
  handleTaskStatusChange: (task: TaskRecord, status: TaskWorkflowStatus) => Promise<void>;
  handleTimelineMilestoneDelete: (milestoneId: string) => Promise<void>;
  handleTimelineMilestoneSave: (
    mode: "create" | "edit",
    milestoneId: string | null,
    payload: MilestonePayload,
  ) => Promise<void>;
  handleUpdateMember: (milestone: React.FormEvent<HTMLFormElement>) => void;
  loadWorkspace: () => Promise<unknown>;
  handleUnauthorized: () => void;
  setDataMessage: (message: string | null) => void;
  isAddPersonOpen: boolean;
  isDeletingMember: boolean;
  isEditPersonOpen: boolean;
  isLoadingData: boolean;
  isAllProjectsView: boolean;
  isNonRobotProject: boolean;
  isSavingMember: boolean;
  memberEditDraft: MemberPayload | null;
  memberForm: MemberPayload;
  membersById: Record<string, BootstrapPayload["members"][number]>;
  mechanismsById: Record<string, BootstrapPayload["mechanisms"][number]>;
  openCreateArtifactModal: (kind: ArtifactKind) => void;
  openCreateMaterialModal: (category?: "tool") => void;
  openCreateMechanismModal: (subsystemId?: string) => void;
  openCreatePartInstanceModal: (mechanism: BootstrapPayload["mechanisms"][number], partDefinitionId?: string) => void;
  openCreateSubsystemModal: () => void;
  handleCreateRobot: () => void;
  handleEditSelectedRobot: () => void;
  handleDeleteMechanism: (mechanismId: string) => Promise<void>;
  openCreatePartDefinitionModal: () => void;
  openCreatePurchaseModal: (material?: MaterialRecord, quantity?: number) => void;
  openCreateTaskModal: () => void;
  canAssignTasks: boolean;
  canRecordAttendance: boolean;
  openTaskForMember: (memberId: string, task?: TaskRecord) => void;
  openCreateTaskModalFromTimeline: () => void;
  openCreateWorkLogModal: (taskId?: string) => void;
  openCreateQaReportModal: (taskId?: string) => void;
  openCreateMilestoneReportModal: (milestoneId?: string, onReturn?: () => void) => void;
  openCreateWorkstreamModal: () => void;
  openEditWorkstreamModal: (workstream: BootstrapPayload["workstreams"][number]) => void;
  onDeleteRisk: (riskId: string) => Promise<void>;
  onCreateRisk: (payload: RiskPayload) => Promise<void>;
  openEditArtifactModal: (artifact: ArtifactRecord) => void;
  openEditMaterialModal: (item: MaterialRecord) => void;
  openEditMechanismModal: (mechanism: BootstrapPayload["mechanisms"][number]) => void;
  openEditPartInstanceModal: (partInstance: BootstrapPayload["partInstances"][number]) => void;
  openEditSubsystemModal: (subsystem: BootstrapPayload["subsystems"][number]) => void;
  removePartInstanceFromMechanism: (partInstanceId: string) => Promise<boolean>;
  savePartImage?: (partId: string, revision: string, imageUrl: string) => Promise<void>;
  saveSubsystemLayout: (
    subsystemId: string,
    layout: SubsystemLayoutFields,
  ) => Promise<boolean>;
  updateSubsystemConfiguration: (
    subsystemId: string,
    patch: Partial<
      Pick<
        BootstrapPayload["subsystems"][number],
        "name" | "description" | "layoutX" | "layoutY" | "layoutZone" | "layoutView" | "sortOrder"
      >
    >,
  ) => Promise<boolean>;
  openEditPartDefinitionModal: (item: PartDefinitionRecord) => void;
  openEditPurchaseModal: (item: PurchaseItemRecord) => void;
  canReceivePurchases: boolean;
  openTimelineTaskDetailsModal: (task: TaskRecord) => void;
  onUpdateRisk: (riskId: string, payload: Partial<RiskPayload>) => Promise<void>;
  partDefinitionsById: Record<string, BootstrapPayload["partDefinitions"][number]>;
  showCncMentorQuickActions: boolean;
  setActiveTab: Dispatch<SetStateAction<ViewTab>>;
  setInventoryView: Dispatch<SetStateAction<InventoryViewTab>>;
  setTaskView: Dispatch<SetStateAction<TaskViewTab>>;
  setWorklogsView: Dispatch<SetStateAction<WorklogsViewTab>>;
  inventoryView: InventoryViewTab;
  taskView: TaskViewTab;
  worklogsView: WorklogsViewTab;
  selectMember: (id: string | null, payload: BootstrapPayload) => void;
  selectedSeasonId: string | null;
  selectedProjectId: string | null;
  onSelectProject: (projectId: string | null) => void;
  selectedMemberId: string | null;
  selectedProject: BootstrapPayload["projects"][number] | null;
  requestMemberPhotoUpload: (file: File) => Promise<string>;
  setActivePersonFilter: (value: FilterSelection) => void;
  setIsAddPersonOpen: (open: boolean) => void;
  setIsEditPersonOpen: (open: boolean) => void;
  setMemberEditDraft: Dispatch<SetStateAction<MemberPayload | null>>;
  setMemberForm: Dispatch<SetStateAction<MemberPayload>>;
  subsystemsById: Record<string, BootstrapPayload["subsystems"][number]>;
  timelineMilestoneCreateSignal: number;
  disablePanelAnimations?: boolean;
  onStartInteractiveTutorial?: () => void;
  onStartInteractiveTutorialChapter?: (chapterId: string) => void;
  interactiveTutorialChapters?: Array<{
    id: string;
    title: string;
    summary: string;
    completed?: boolean;
  }>;
  isInteractiveTutorialActive?: boolean;
  onDismissDataMessage: () => void;
  onDismissNotificationHistoryItem: (noticeId: string) => void;
  onDismissTaskEditNotice: (noticeId: string, reason?: WorkspaceToastDismissReason) => void;
  onTaskEditCanceled: () => void;
  onTaskEditSaved: () => void;
  dataMessage: string | null;
  isNotificationQueueOpen: boolean;
  pendingRequests: ReturnType<typeof import("./shared/task/taskRequests").pendingTaskRequests>;
  onOpenRequest: (task: TaskRecord) => void;
  notificationHistory: WorkspaceToastNotice[];
  taskEditNotices: WorkspaceToastNotice[];
}

export function WorkspaceContent({
  activeTab,
  inventoryView,
  isNonRobotProject,
  setActiveTab,
  setInventoryView,
  setTaskView,
  setWorklogsView,
  taskView,
  ...props
}: WorkspaceContentProps) {
  const effectiveInventoryView = getEffectiveInventoryView(inventoryView, isNonRobotProject);
  const previousTaskViewRef = useRef(taskView);
  const previousInventoryViewRef = useRef(effectiveInventoryView);

  const taskSwipeDirection = getSwipeDirection(previousTaskViewRef.current, taskView, [
    "timeline",
    "robot-map",
    "kanban",
  ]);
  const inventorySwipeDirection = getSwipeDirection(
    previousInventoryViewRef.current,
    effectiveInventoryView,
    ["materials", "tools", "documents", "parts", "part-mappings", "purchases"],
  );

  useEffect(() => {
    previousTaskViewRef.current = taskView;
  }, [taskView]);
  useEffect(() => {
    previousInventoryViewRef.current = effectiveInventoryView;
  }, [effectiveInventoryView]);

  const handleOpenDrilldownTarget = (target: NavigationTarget) => {
    const params = new URLSearchParams(window.location.search);
    if (target.cadOccurrenceId) params.set("occurrence", target.cadOccurrenceId);
    else params.delete("occurrence");
    if (target.milestoneId) params.set("milestone", target.milestoneId);
    else params.delete("milestone");
    if (target.riskId) params.set("risk", target.riskId);
    else params.delete("risk");
    window.history.replaceState(window.history.state, "", `${window.location.pathname}?${params.toString()}${window.location.hash}`);
    if (target.taskView) {
      setTaskView(target.taskView);
    }

    if (target.worklogsView) {
      setWorklogsView(target.worklogsView);
    }

    if (target.inventoryView) {
      setInventoryView(target.inventoryView);
    }

    setActiveTab(target.tab);
  };

  return (
    <WorkspaceViewMemory key={`${props.selectedSeasonId}:${props.selectedProject?.id ?? "all"}`}>
    <WorkspaceContentPanelsView
      {...props}
      activeTab={activeTab}
      effectiveInventoryView={effectiveInventoryView}
      inventorySwipeDirection={inventorySwipeDirection}
      taskSwipeDirection={taskSwipeDirection}
      taskView={taskView}
      inventoryView={inventoryView}
      isNonRobotProject={isNonRobotProject}
      onOpenDrilldownTarget={handleOpenDrilldownTarget}
      setActiveTab={setActiveTab}
      setInventoryView={setInventoryView}
      setTaskView={setTaskView}
      setWorklogsView={setWorklogsView}
    />
    </WorkspaceViewMemory>
  );
}
