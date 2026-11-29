import type { MouseEvent as ReactMouseEvent } from "react";

import {
  type InventoryViewTab,
  type NavigationTarget,
  type TaskViewTab,
  type ViewTab,
  type WorklogsViewTab,
  resolveViewAvailabilityContext,
} from "@/lib/workspaceNavigation";
import type { SessionUser } from "@/lib/auth/types";
import type { ProjectRecord, SeasonRecord } from "@/types/recordsOrganization";
import type { WorkspaceEditToastNotice } from "@/features/workspace/workspaceEditToastNotice";

import { AppSidebarPopups } from "./AppSidebarPopups";
import { AppSidebarFooter } from "./AppSidebarFooter";
import { AppSidebarQuickActions } from "./AppSidebarQuickActions";
import { AppSidebarSections } from "./AppSidebarSections";
import { useSidebarScrollHints } from "./sidebar/useSidebarScrollHints";
import { useAppSidebarNavigationModels } from "./sidebar/useAppSidebarNavigationModels";
import { useAppSidebarPopupState } from "./useAppSidebarPopupState";

interface AppSidebarProps {
  activeTab: ViewTab;
  canSignIn: boolean;
  handleSignOut: () => void;
  isDarkMode: boolean;
  onSelectTarget: (target: NavigationTarget, options?: { keepSidebarOpen?: boolean }) => void;
  isCollapsed: boolean;
  isNotificationQueueOpen: boolean;
  notificationCount: number;
  onCreateMilestone: () => void;
  onCreatePart: () => void;
  onCreateQaReport?: () => void;
  onCreateSeason: () => void;
  onCreateTask: () => void;
  onRefreshWorkspace: () => void;
  onSignIn: () => void;
  onSelectSeason: (seasonId: string | null) => void;
  onSelectProject: (projectId: string | null) => void;
  onOpenProfileEditor: () => void;
  onOpenAuditLog: () => void;
  onToggleNotificationQueue: () => void;
  toggleSidebar: () => void;
  projects: ProjectRecord[];
  selectedProjectId: string | null;
  selectedSeasonId: string | null;
  inventoryView: InventoryViewTab;
  seasons: SeasonRecord[];
  sessionUser: SessionUser | null;
  taskView: TaskViewTab;
  toggleDarkMode: () => void;
  worklogsView: WorklogsViewTab;
  onEnqueueNotification: (notice: WorkspaceEditToastNotice) => void;
  localMode?: "demo" | "tutorial" | null;
  onResetDemo?: () => void;
}

export function AppSidebar({
  activeTab,
  canSignIn,
  handleSignOut,
  isDarkMode,
  onSelectTarget,
  isCollapsed,
  isNotificationQueueOpen,
  notificationCount,
  onCreateMilestone,
  onCreatePart,
  onCreateQaReport,
  onCreateSeason,
  onCreateTask,
  onRefreshWorkspace,
  onSignIn,
  onSelectSeason,
  onSelectProject,
  onOpenProfileEditor,
  onOpenAuditLog,
  onToggleNotificationQueue,
  toggleSidebar,
  projects,
  selectedProjectId,
  selectedSeasonId,
  inventoryView,
  seasons,
  sessionUser,
  taskView,
  toggleDarkMode,
  worklogsView,
  onEnqueueNotification,
  localMode,
  onResetDemo,
}: AppSidebarProps) {
  const selectedProject = projects.find((project) => project.id === selectedProjectId) ?? null;
  const selectedSeason = seasons.find((season) => season.id === selectedSeasonId) ?? null;
  const viewAvailabilityContext = resolveViewAvailabilityContext({
    hasProjects: projects.length > 0,
    hasSeasons: seasons.length > 0,
    selectedProjectType: selectedProject?.projectType ?? null,
  });
  const selectedSeasonLabel = selectedSeason?.name ?? "All seasons";

  const {
    activeSubItemId,
    sectionModels,
  } = useAppSidebarNavigationModels({
    activeTab,
    inventoryView,
    taskView,
    viewAvailabilityContext,
    worklogsView,
  });

  const {
    isSeasonPopupOpen,
    seasonPopupRef,
    seasonPopupLeft,
    seasonPopupTop,
    seasonTriggerRef,
    setIsSeasonPopupOpen,
    setSeasonPopupLeft,
    setSeasonPopupTop,
    sidebarShellRef,
  } = useAppSidebarPopupState();
  const {
    hasBottomHint,
    hasTopHint,
    sidebarScrollRef,
  } = useSidebarScrollHints();

  const handleSubItemSelect = (target: NavigationTarget) => {
    onSelectTarget(target);
  };

  const handleDisabledSubItemSelect = () => onEnqueueNotification({
    title: "Select Robot Project",
    message: "Select a robot project first to open this view.",
    tone: "error",
  });

  const handleSeasonTriggerClick = (event: ReactMouseEvent<HTMLButtonElement>) => {
    const targetRect = event.currentTarget.getBoundingClientRect();
    setSeasonPopupTop(targetRect.top);
    setSeasonPopupLeft(targetRect.right + 6);

    setIsSeasonPopupOpen((current) => !current);
  };

  const handleSeasonSelect = (seasonId: string | null) => {
    onSelectSeason(seasonId);
    setIsSeasonPopupOpen(false);
    seasonTriggerRef.current?.focus();
  };

  const handleHelpSelect = () => {
    setIsSeasonPopupOpen(false);
    onSelectTarget({ tab: "help" }, { keepSidebarOpen: true });
  };
  const handleSidebarFoldClick = (event: ReactMouseEvent<HTMLButtonElement>) => {
    setIsSeasonPopupOpen(false);
    toggleSidebar();
    event.currentTarget.blur();
  };

  return (
    <div
      className="sidebar-shell"
      data-collapsed={isCollapsed ? "true" : "false"}
      data-scroll-bottom-hint={hasBottomHint ? "true" : "false"}
      data-scroll-top-hint={hasTopHint ? "true" : "false"}
      ref={sidebarShellRef}
    >
      <nav
        aria-label="Workspace views"
        className="sidebar"
        data-collapsed={isCollapsed ? "true" : "false"}
        ref={sidebarScrollRef}
      >
        <AppSidebarQuickActions
          isCollapsed={isCollapsed}
          onCreateMilestone={onCreateMilestone}
          onCreatePart={onCreatePart}
          onCreateQaReport={onCreateQaReport}
          onCreateTask={onCreateTask}
          onToggleSidebar={handleSidebarFoldClick}
          onOpenProfileEditor={onOpenProfileEditor}
          sessionUser={sessionUser}
        />

        <AppSidebarSections
          activeSubItemId={activeSubItemId}
          isCollapsed={isCollapsed}
          onSubItemSelect={handleSubItemSelect}
          onDisabledSubItemSelect={handleDisabledSubItemSelect}
          sectionModels={sectionModels}
        />

        <AppSidebarFooter
          activeTab={activeTab}
          canSignIn={canSignIn}
          canSignOut={sessionUser !== null}
          isDarkMode={isDarkMode}
          isCollapsed={isCollapsed}
          isNotificationQueueOpen={isNotificationQueueOpen}
          isSeasonPopupOpen={isSeasonPopupOpen}
          onHelpSelect={handleHelpSelect}
          onSeasonTriggerClick={handleSeasonTriggerClick}
          onRefreshWorkspace={onRefreshWorkspace}
          onSignIn={onSignIn}
          onSignOut={handleSignOut}
          onToggleDarkMode={toggleDarkMode}
          onNotificationQueueToggle={onToggleNotificationQueue}
          onSelectActivity={onOpenAuditLog}
          notificationCount={notificationCount}
          seasonTriggerRef={seasonTriggerRef}
          selectedSeasonLabel={selectedSeasonLabel}
          selectedProjectLabel={selectedProject?.name ?? "All projects"}
          localMode={localMode ?? null}
          onResetDemo={onResetDemo ?? (() => undefined)}
        />
      </nav>
      <AppSidebarPopups
        isOpen={isSeasonPopupOpen}
        onSelectSeason={handleSeasonSelect}
        onSelectProject={(projectId) => {
          onSelectProject(projectId);
          setIsSeasonPopupOpen(false);
          seasonTriggerRef.current?.focus();
        }}
        projects={projects}
        selectedProjectId={selectedProjectId}
        onCreateSeason={() => {
          setIsSeasonPopupOpen(false);
          onCreateSeason();
        }}
        popupRef={seasonPopupRef}
        popupLeft={seasonPopupLeft}
        popupTop={seasonPopupTop}
        seasons={seasons}
        selectedSeasonId={selectedSeasonId}
      />
    </div>
  );
}
