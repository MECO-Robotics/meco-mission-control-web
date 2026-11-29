import { lazy } from "react";
import { WorkspaceViewPrototype } from "@/features/workspace/components/WorkspaceViewPrototype";
import type { InventoryViewTab, TaskViewTab, ViewTab, WorklogsViewTab } from "@/lib/workspaceNavigation";

export const AppTopbar = lazy(() =>
  import("@/components/layout/AppTopbar").then((module) => ({
    default: module.AppTopbar,
  })),
);

const appSidebarModule = import("@/components/layout/AppSidebar").then((module) => ({
  default: module.AppSidebar,
}));

export const AppSidebar = lazy(() => appSidebarModule);

export const WorkspaceContent = lazy(() =>
  import("@/features/workspace/WorkspaceContent").then((module) => ({
    default: module.WorkspaceContent,
  })),
);

// Keep modal host lazily loaded from its component module to avoid re-export indirection.
const loadWorkspaceModalHost = () =>
  import("@/features/workspace/components/WorkspaceModalHostView").then((module) => ({
    default: module.WorkspaceModalHost,
  }));

export const WorkspaceModalHost = lazy(loadWorkspaceModalHost);

export function preloadWorkspaceModalHost() {
  return loadWorkspaceModalHost();
}

export function WorkspaceTopbarPrototype({
  activeViewLabel,
  isSidebarCollapsed,
}: {
  activeViewLabel: string | null;
  isSidebarCollapsed: boolean;
}) {
  return (
    <header
      aria-hidden="true"
      className="topbar app-topbar workspace-loading-topbar"
      data-collapsed={isSidebarCollapsed ? "true" : "false"}
    >
      <div className="app-topbar-brand"><span className="workspace-loading-block workspace-loading-brand" /></div>
      <div className="app-topbar-left">
        <div className="app-topbar-view-title"><h1>{activeViewLabel?.trim() || "Workspace"}</h1></div>
      </div>
      <div className="app-topbar-search-slot">
        <span className="workspace-loading-block workspace-loading-search" />
      </div>
      <div className="app-topbar-add-root">
        <span className="workspace-loading-block workspace-loading-add" />
      </div>
    </header>
  );
}

export function WorkspaceSidebarPrototype({ isCollapsed }: { isCollapsed: boolean }) {
  return (
    <aside aria-hidden="true" className="sidebar-shell workspace-loading-sidebar-shell">
      <div className="sidebar workspace-loading-sidebar" data-collapsed={isCollapsed ? "true" : "false"}>
        {[0, 1, 2, 3, 4, 5].map((item) => (
          <div className="workspace-loading-nav-row" key={item}>
            <span className="workspace-loading-block workspace-loading-nav-icon" />
            {!isCollapsed ? <span className="workspace-loading-block workspace-loading-nav-label" /> : null}
          </div>
        ))}
      </div>
    </aside>
  );
}

export function WorkspaceLoadingIndicator({ label }: { label: string }) {
  return (
    <div className="workspace-refresh-status" role="status" aria-live="polite" aria-atomic="true">
      <span className="workspace-refresh-spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function WorkspaceShellLoading({
  activeTab,
  taskView,
  worklogsView,
  inventoryView,
}: {
  activeTab: ViewTab;
  taskView: TaskViewTab;
  worklogsView: WorklogsViewTab;
  inventoryView: InventoryViewTab;
}) {
  return (
    <section className="workspace-shell-loading">
      <WorkspaceViewPrototype
        activeTab={activeTab}
        taskView={taskView}
        worklogsView={worklogsView}
        inventoryView={inventoryView}
      />
    </section>
  );
}
