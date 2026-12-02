import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import type { MouseEvent as ReactMouseEvent } from "react";

import { AppProfileAssembly } from "./AppProfileAssembly";
import type { SessionUser } from "@/lib/auth/types";

interface AppSidebarQuickActionsProps {
  isCollapsed: boolean;
  onToggleSidebar: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  onOpenProfileEditor: () => void;
  sessionUser: SessionUser | null;
}

export function AppSidebarQuickActions({
  isCollapsed,
  onToggleSidebar,
  onOpenProfileEditor,
  sessionUser,
}: AppSidebarQuickActionsProps) {
  return (
    <div className="sidebar-quick-actions" data-collapsed={isCollapsed ? "true" : "false"}>
      <div className="sidebar-quick-action-profile">
        <AppProfileAssembly
          onOpenProfileEditor={onOpenProfileEditor}
          sessionUser={sessionUser}
        />
      </div>

      <button
        aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        className="sidebar-quick-action sidebar-quick-action-fold"
        onClick={onToggleSidebar}
        title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        type="button"
      >
        {isCollapsed ? (
          <PanelLeftOpen aria-hidden="true" size={14} strokeWidth={2} />
        ) : (
          <PanelLeftClose aria-hidden="true" size={14} strokeWidth={2} />
        )}
      </button>
    </div>
  );
}
