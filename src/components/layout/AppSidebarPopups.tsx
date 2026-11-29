import type { CSSProperties, RefObject } from "react";
import { createPortal } from "react-dom";

import { useModalPortalTarget } from "@/components/useModalPortalTarget";
import type { ProjectRecord, SeasonRecord } from "@/types/recordsOrganization";
import { AppSidebarScopeMenuPopup } from "./AppSidebarScopeMenuPopup";

interface AppSidebarPopupsProps {
  isOpen: boolean;
  onSelectSeason: (seasonId: string | null) => void;
  onSelectProject: (projectId: string | null) => void;
  projects: ProjectRecord[];
  selectedProjectId: string | null;
  onCreateSeason: () => void;
  popupRef: RefObject<HTMLDivElement | null>;
  popupLeft?: number;
  popupTop: number;
  seasons: SeasonRecord[];
  selectedSeasonId: string | null;
}

export function AppSidebarPopups({
  isOpen,
  onSelectSeason,
  onSelectProject,
  projects,
  selectedProjectId,
  onCreateSeason,
  popupRef,
  popupLeft = 0,
  popupTop,
  seasons,
  selectedSeasonId,
}: AppSidebarPopupsProps) {
  const portalTarget = useModalPortalTarget();
  const popup = isOpen ? (
    <div
      className="sidebar-compact-popup sidebar-scope-popup-shell"
      ref={popupRef}
      style={{
        top: `${popupTop}px`,
        left: `${popupLeft}px`,
        "--sidebar-popup-left": `${popupLeft}px`,
        "--shell-sidebar-width": `${popupLeft}px`,
        "--shell-topbar-height": "58px",
      } as CSSProperties}
    >
      <AppSidebarScopeMenuPopup
        onSelectSeason={onSelectSeason}
        onSelectProject={onSelectProject}
        projects={projects}
        selectedProjectId={selectedProjectId}
        onCreateSeason={onCreateSeason}
        seasons={seasons}
        selectedSeasonId={selectedSeasonId}
      />
    </div>
  ) : null;

  return popup && portalTarget ? createPortal(popup, portalTarget) : popup;
}
