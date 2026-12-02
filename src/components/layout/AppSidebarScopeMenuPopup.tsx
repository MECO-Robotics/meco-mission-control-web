import { IconCalendar, IconPlus } from "@/components/shared/Icons";
import type { ProjectRecord, SeasonRecord } from "@/types/recordsOrganization";

interface AppSidebarScopeMenuPopupProps {
  onSelectSeason: (seasonId: string | null) => void;
  onSelectProject: (projectId: string | null) => void;
  projects: ProjectRecord[];
  selectedProjectId: string | null;
  onCreateSeason: () => void;
  seasons: SeasonRecord[];
  selectedSeasonId: string | null;
}

export function AppSidebarScopeMenuPopup({
  onSelectSeason,
  onSelectProject,
  projects,
  selectedProjectId,
  onCreateSeason,
  seasons,
  selectedSeasonId,
}: AppSidebarScopeMenuPopupProps) {
  return (
    <div aria-label="Select season or project" className="sidebar-scope-target-panel" id="sidebar-season-selection" role="dialog">
      <p className="sidebar-compact-popup-title">Seasons</p>
      <div role="group" aria-label="Seasons">
        <button
          aria-pressed={selectedSeasonId === null}
          className={`sidebar-project-option sidebar-scope-option${selectedSeasonId === null ? " is-selected" : ""}`}
          data-active={selectedSeasonId === null ? "true" : "false"}
          data-tutorial-target="season-select"
          onClick={() => onSelectSeason(null)}
          type="button"
        >
          <span aria-hidden="true" className="sidebar-project-option-icon"><IconCalendar /></span>
          <span className="sidebar-project-option-label">All seasons</span>
        </button>
        {seasons.map((season) => (
          <button
            aria-pressed={selectedSeasonId === season.id}
            className={`sidebar-project-option sidebar-scope-option${selectedSeasonId === season.id ? " is-selected" : ""}`}
            data-active={selectedSeasonId === season.id ? "true" : "false"}
            data-tutorial-target="season-select"
            key={season.id}
            onClick={() => onSelectSeason(season.id)}
            type="button"
          >
            <span aria-hidden="true" className="sidebar-project-option-icon"><IconCalendar /></span>
            <span className="sidebar-project-option-label">{season.name}</span>
          </button>
        ))}
      </div>
      <button className="sidebar-project-option sidebar-scope-option" onClick={onCreateSeason} type="button">
        <span aria-hidden="true" className="sidebar-project-option-icon"><IconPlus /></span>
        <span className="sidebar-project-option-label">Create new season</span>
      </button>
      {projects.length > 0 ? (
        <label className="sidebar-scope-project-select">
          <span className="sidebar-compact-popup-title">Project</span>
          <select
            value={selectedProjectId ?? ""}
            onChange={(event) => onSelectProject(event.target.value || null)}
          >
            <option value="">All projects</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>{project.name}</option>
            ))}
          </select>
        </label>
      ) : null}
    </div>
  );
}
