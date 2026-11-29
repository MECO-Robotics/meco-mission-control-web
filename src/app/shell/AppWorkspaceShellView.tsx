import { InteractiveTutorialOverlay } from "@/app/interactiveTutorial/InteractiveTutorialOverlay";
import type { AppWorkspaceController } from "@/app/hooks/useAppWorkspaceController";
import { mergeWorkspaceShellController } from "./workspaceShellController";
import { useWorkspaceShellNavigation } from "./useWorkspaceShellNavigation";
import { Suspense, useEffect, useState } from "react";
import { resetLocalDemo } from "@/lib/localWorkspace/session";
import { AddSeasonPopup, RobotProjectPopup, SidebarOverlay } from "./AppWorkspaceShellOverlays";
import { AppTopbar, AppSidebar, WorkspaceModalHost, WorkspaceContent, WorkspaceLoadingIndicator, WorkspaceTopbarPrototype, WorkspaceSidebarPrototype, preloadWorkspaceModalHost } from "./workspaceShell";
import { WorkspaceViewPrototype } from "@/features/workspace/components/WorkspaceViewPrototype";
import { TopbarSearchOverrideProvider } from "@/features/workspace/shared/filters/TopbarSearchOverride";
import { resolveSignedInMemberForSessionUser } from "@/lib/appUtils/common";
import { AuditLogModal } from "@/features/workspace/views/workLogs/AuditLogModal";

export function AppWorkspaceShellView({ controller }: { controller: AppWorkspaceController }) {
  const [isAuditLogOpen, setIsAuditLogOpen] = useState(false);
  useEffect(() => {
    const preload = () => void preloadWorkspaceModalHost().catch(() => undefined);
    const idleWindow = window as Window & {
      requestIdleCallback?: (callback: () => void, options: { timeout: number }) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    let cancelPreload: () => void;
    if (idleWindow.requestIdleCallback) {
      const idleHandle = idleWindow.requestIdleCallback(preload, { timeout: 2500 });
      cancelPreload = () => idleWindow.cancelIdleCallback?.(idleHandle);
    } else {
      const timeoutHandle = globalThis.setTimeout(preload, 1200);
      cancelPreload = () => globalThis.clearTimeout(timeoutHandle);
    }
    return cancelPreload;
  }, []);
  const c = mergeWorkspaceShellController(controller);
  const {
    localMode,
    activeSubItemId,
    activeViewLabel,
    handleSelectNavigationTarget,
    handleOpenProfileEditor,
    handleCreateMilestone,
    handleSelectSeason,
    handleSelectProject,
  } = useWorkspaceShellNavigation(c);
  const workspaceOperationScope = JSON.stringify({
    identity: c.isPublicDemoSession ? "public-demo" : c.sessionUser ? `account:${c.sessionUser.accountId}` : localMode === "demo" ? "local-demo" : "local",
    localMode: localMode ?? "server",
    seasonId: c.selectedSeasonId ?? "all-seasons",
    projectId: c.selectedProjectId ?? "all-projects",
  });
  const receiptOperationScope = c.isPublicDemoSession ? "public-demo" : c.sessionUser ? `account:${c.sessionUser.accountId}` : localMode === "demo" ? "local-demo" : "local";
  const localActorMemberId = c.sessionUser && !c.isPublicDemoSession
    ? resolveSignedInMemberForSessionUser(c.bootstrap.members, c.sessionUser)?.id ?? null
    : null;
  const canReviewQa = Boolean(c.sessionUser && !c.isPublicDemoSession && c.signedInMember && ["mentor", "admin"].includes(c.signedInMember.role));
  const canCreateQaReport = Boolean(c.sessionUser && !c.isPublicDemoSession && c.signedInMember && ["lead", "mentor", "admin"].includes(c.signedInMember.role));
  return (
    <main
      className={`page-shell ${c.isDarkMode ? "dark-mode" : ""} ${c.isSidebarCollapsed ? "is-sidebar-collapsed" : ""} ${c.isSidebarOverlay ? "is-sidebar-overlay" : ""}`}
      data-task-view={c.taskView}
      data-navigation-view={activeSubItemId ?? "help"}
      style={c.pageShellStyle}
    >
      <TopbarSearchOverrideProvider>
      <Suspense fallback={<WorkspaceTopbarPrototype activeViewLabel={activeViewLabel} isSidebarCollapsed={c.isSidebarCollapsed || c.isSidebarOverlay} />}>
        <AppTopbar
      activeViewLabel={activeViewLabel}
      isDarkMode={c.isDarkMode}
      isSidebarCollapsed={c.isSidebarCollapsed || c.isSidebarOverlay}
      onCreateMilestone={handleCreateMilestone}
      onCreatePart={c.openCreatePartDefinitionModal}
      onCreateQaReport={canCreateQaReport ? c.openCreateQaReportModal : undefined}
      onCreateTask={c.openCreateTaskModal}
    />
      </Suspense>
      <Suspense fallback={<WorkspaceSidebarPrototype isCollapsed={c.isSidebarCollapsed} />}>
        <AppSidebar
      activeTab={c.activeTab}
      canSignIn={c.enforcedAuthConfig !== null && c.sessionUser === null}
      handleSignOut={c.handleSignOut}
      isDarkMode={c.isDarkMode}
      onSelectTarget={handleSelectNavigationTarget}
      isCollapsed={c.isSidebarCollapsed}
      isNotificationQueueOpen={c.isNotificationQueueOpen}
      notificationCount={c.notificationHistory.length}
      onCreateMilestone={handleCreateMilestone}
      onCreatePart={c.openCreatePartDefinitionModal}
      onCreateQaReport={canCreateQaReport ? c.openCreateQaReportModal : undefined}
      onCreateSeason={c.handleCreateSeason}
      onCreateTask={c.openCreateTaskModal}
      onRefreshWorkspace={c.loadWorkspace}
      onSignIn={c.requestSignIn}
      onSelectSeason={handleSelectSeason}
      onSelectProject={handleSelectProject}
      onOpenProfileEditor={handleOpenProfileEditor}
      onOpenAuditLog={() => setIsAuditLogOpen(true)}
      onToggleNotificationQueue={c.toggleNotificationQueue}
      toggleSidebar={c.toggleSidebar}
      projects={c.projectsInSelectedSeason}
      selectedProjectId={c.selectedProjectId}
      selectedSeasonId={c.selectedSeasonId}
      inventoryView={c.inventoryView}
      seasons={c.bootstrap.seasons}
      sessionUser={c.sessionUser}
      taskView={c.taskView}
      toggleDarkMode={c.toggleDarkMode}
      worklogsView={c.worklogsView}
      onEnqueueNotification={c.enqueueTaskEditNotice}
      localMode={localMode}
      onResetDemo={() => {
        try {
          resetLocalDemo();
          c.setSelectedSeasonId("default-season");
          c.setSelectedProjectId(null);
          void c.loadWorkspace({ seasonId: "default-season", projectId: null, personId: null });
        } catch (error) {
          c.setDataMessage(error instanceof Error ? error.message : "The local demo could not be reset.");
        }
       }}
    />
      </Suspense>
        {c.isAddSeasonPopupOpen ? <AddSeasonPopup controller={c} /> : null}
        {c.robotProjectModalMode ? <RobotProjectPopup controller={c} /> : null}
        <SidebarOverlay controller={c} />
        <div className="workspace-content-clip">
          <Suspense fallback={
            <WorkspaceViewPrototype
              activeTab={c.activeTab}
              taskView={c.taskView}
              worklogsView={c.worklogsView}
              inventoryView={c.inventoryView}
              isNonRobotProject={c.isNonRobotProject}
            />
          }>
          <WorkspaceContent
          {...c}
          availableRobotProjects={c.projectsInSelectedSeason.filter((project) => project.projectType === "robot")}
          onSelectProject={handleSelectProject}
          workspaceOperationScope={workspaceOperationScope}
          receiptOperationScope={receiptOperationScope}
          receiptViewScope={workspaceOperationScope}
          canReviewQa={canReviewQa}
          canCreateQaReport={canCreateQaReport}
          localActorMemberId={localActorMemberId}
          allMembers={c.bootstrap.members}
          artifacts={c.scopedArtifacts}
          availabilityBootstrap={c.bootstrap}
          bootstrap={c.scopedBootstrap}
          canReceivePurchases={c.signedInMember?.role === "mentor" || c.signedInMember?.role === "admin"}
          onDeleteRisk={c.handleDeleteRisk}
          onCreateRisk={c.handleCreateRisk}
          onUpdateRisk={c.handleUpdateRisk}
          showCncMentorQuickActions={
            c.signedInMember?.role === "mentor" ||
            c.signedInMember?.role === "admin" ||
            Boolean(c.signedInMember?.elevated)
          }
          disablePanelAnimations={c.isWorkspaceModalOpen}
          onDismissDataMessage={c.clearDataMessage}
          onDismissNotificationHistoryItem={c.dismissNotificationHistoryItem}
          onDismissTaskEditNotice={c.dismissTaskEditNotice}
          onTaskEditCanceled={c.notifyTaskEditCanceled}
          onTaskEditSaved={c.notifyTaskEditSaved}
          onStartInteractiveTutorial={() => void c.startInteractiveTutorial("planning")}
          onStartInteractiveTutorialChapter={(chapterId) => void c.startInteractiveTutorial(chapterId)}
          />
          </Suspense>
        </div>
        {c.isLoadingData ? (
          <WorkspaceLoadingIndicator label="Refreshing workspace data" />
        ) : null}
        {isAuditLogOpen ? (
          <AuditLogModal
            activePersonFilter={c.activePersonFilter}
            bootstrap={c.scopedBootstrap}
            membersById={c.membersById}
            onClose={() => setIsAuditLogOpen(false)}
            openEditTaskModal={c.openTimelineTaskDetailsModal}
            subsystemsById={c.subsystemsById}
          />
        ) : null}

      <>
      {c.interactiveTutorialOverlayProps ? (
        <InteractiveTutorialOverlay {...c.interactiveTutorialOverlayProps} />
      ) : null}

      {c.isWorkspaceModalOpen ? (
        <Suspense fallback={null}>
          <WorkspaceModalHost
            {...c}
            bootstrap={c.scopedBootstrap}
            canReviewQa={canReviewQa}
            signedInMemberId={c.sessionUser && !c.isPublicDemoSession ? c.signedInMember?.id ?? null : null}
            requestedQaTaskIds={c.requestedQaTaskIds}
            onTaskEditCanceled={c.notifyTaskEditCanceled}
          />
        </Suspense>
      ) : null}
    </>
      </TopbarSearchOverrideProvider>
    </main>
  );
}
