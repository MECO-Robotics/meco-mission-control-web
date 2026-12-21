import type { ReactNode } from "react";

import { AppTopbarSlotPortal } from "@/components/layout/AppTopbarSlotPortal";
import { TopbarResponsiveSearch } from "@/features/workspace/shared/filters/TopbarResponsiveSearch";
import { CompactFilterMenu } from "@/features/workspace/shared/filters/workspaceCompactFilterMenu";
import type { FilterSelection } from "@/features/workspace/shared/filters/workspaceFilterUtils";
import { createResourceFilterMenuItem } from "@/features/workspace/shared/resourceList/ResourceFilterMenuItem";

import type { ArtifactSortField } from "./artifactInventoryModel";

interface ArtifactFiltersToolbarProps {
  onOpenSponsors?: () => void;
  onOpenGrants?: () => void;
  onOpenOutreach?: () => void;
  search: string;
  setSearch: (value: string) => void;
  filters: Record<ArtifactSortField, FilterSelection>;
  clearFilters: () => void;
  sortMenu: ReactNode;
  columnOptions: Record<ArtifactSortField, Array<{ id: string; name: string }>>;
  setColumnFilter: (field: ArtifactSortField, value: FilterSelection) => void;
}

export function ArtifactFiltersToolbar({
  onOpenSponsors,
  onOpenGrants,
  onOpenOutreach,
  search,
  setSearch,
  filters,
  clearFilters,
  sortMenu,
  columnOptions,
  setColumnFilter,
}: ArtifactFiltersToolbarProps) {
  const activeFilterCount = Object.values(filters).filter(
    (value) => value.length > 0,
  ).length;

  return (
    <AppTopbarSlotPortal slot="controls">
      <div className="panel-actions filter-toolbar materials-toolbar">
        <TopbarResponsiveSearch
          actions={
            <>
            <CompactFilterMenu
              onClearFilters={clearFilters}
              activeCount={activeFilterCount}
              ariaLabel="Artifact filters"
              buttonLabel="Filters"
              className="materials-filter-menu"
              items={[
                createResourceFilterMenuItem({ allLabel: "All artifacts", ariaLabel: "Filter artifacts by title", label: "Artifact", onChange: (value) => setColumnFilter("title", value), options: columnOptions.title, value: filters.title }),
                createResourceFilterMenuItem({ allLabel: "All targets", ariaLabel: "Filter artifacts by linked target", label: "Linked to", onChange: (value) => setColumnFilter("targets", value), options: columnOptions.targets, value: filters.targets }),
                createResourceFilterMenuItem({ allLabel: "All statuses", ariaLabel: "Filter artifacts by status", label: "Status", onChange: (value) => setColumnFilter("status", value), options: columnOptions.status, value: filters.status }),
                createResourceFilterMenuItem({ allLabel: "All URIs", ariaLabel: "Filter artifacts by URI", label: "URI", onChange: (value) => setColumnFilter("uri", value), options: columnOptions.uri, value: filters.uri }),
                createResourceFilterMenuItem({ allLabel: "All dates", ariaLabel: "Filter artifacts by updated date", label: "Updated", onChange: (value) => setColumnFilter("updated", value), options: columnOptions.updated, value: filters.updated }),
              ]}
            />
            {sortMenu}
            </>
          }
          ariaLabel="Search documents"
          compactPlaceholder="Search"
          onChange={setSearch}
          placeholder="Search documents..."
          value={search}
        />
        {onOpenGrants && <select aria-label="Project records" value="" onChange={e => e.target.value === "outreach" ? onOpenOutreach?.() : e.target.value === "sponsors" ? onOpenSponsors?.() : onOpenGrants()}>
          <option value="" disabled>Project records</option>
          {onOpenOutreach && <option value="outreach">Outreach evidence</option>}<option value="grants">Grant applications</option>
          {onOpenSponsors && <option value="sponsors">Sponsor agreements</option>}
        </select>}
      </div>
    </AppTopbarSlotPortal>
  );
}
