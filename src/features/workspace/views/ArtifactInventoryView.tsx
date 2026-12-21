import { useMemo, useState } from "react";

import { WorkspaceTopbarAddMenu } from "@/features/workspace/shared/ui";
import { buildSingleAddMenuAction } from "@/features/workspace/shared/topbar";
import type { ArtifactKind } from "@/types/common";
import type { ArtifactRecord } from "@/types/recordsInventory";
import { useWorkspacePagination } from "@/features/workspace/shared/table/workspaceTableChrome";
import { filterSelectionIncludes, filterSelectionIntersects, useFilterChangeMotionClass } from "@/features/workspace/shared/filters/workspaceFilterUtils";
import { WORKSPACE_PANEL_CLASS } from "@/features/workspace/shared/model/workspaceTypes";
import type { FilterSelection } from "@/features/workspace/shared/filters/workspaceFilterUtils";
import { ResourceSortMenu } from "@/features/workspace/shared/resourceList/ResourceSortMenu";
import type { ResourceSortDirection } from "@/features/workspace/shared/resourceList/ResourceColumnHeader";

import { ArtifactFiltersToolbar } from "./artifacts/ArtifactFiltersToolbar";
import { ArtifactTable } from "./artifacts/ArtifactTable";
import { type documentTargets, ARTIFACT_STATUS_OPTIONS, formatUpdatedAt, getUpdatedDateKey, sortArtifacts, type ArtifactSortField } from "./artifacts/artifactInventoryModel";

const emptyFilters: Record<ArtifactSortField, FilterSelection> = { targets: [], status: [], title: [], uri: [], updated: [] };

interface ArtifactInventoryViewProps {
  artifacts: ArtifactRecord[];
  targets: ReturnType<typeof documentTargets>;
  openCreateArtifactModal: (kind: ArtifactKind) => void;
  openEditArtifactModal: (artifact: ArtifactRecord) => void;
  onOpenSponsors?: () => void;
  onOpenGrants?: () => void;
  onOpenOutreach?: () => void;
}

export function ArtifactInventoryView({
  artifacts,
  targets: { targetOptions, linkedTargets, targetIds },
  openCreateArtifactModal,
  openEditArtifactModal,
  onOpenSponsors,
  onOpenGrants,
  onOpenOutreach,
}: ArtifactInventoryViewProps) {
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState(emptyFilters);
  const { targets: targetFilter, status: statusFilter, title: titleFilter, uri: uriFilter, updated: updatedFilter } = filters;
  const setColumnFilter = (field: ArtifactSortField, value: FilterSelection) =>
    setFilters(current => ({ ...current, [field]: value }));
  const clearFilters = () => setFilters(emptyFilters);
  const [sortField, setSortField] = useState<ArtifactSortField>("title");
  const [sortDirection, setSortDirection] = useState<ResourceSortDirection>("ascending");
  const filteredArtifacts = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return artifacts.filter((artifact) => {
      const matchesSearch =
        normalizedSearch.length === 0 ||
        [artifact.title, artifact.summary, artifact.uri, ...artifact.targetRefs.map((target) => `${target.kind} ${target.id}`), linkedTargets.get(artifact.id)]
          .join(" ")
          .toLowerCase()
          .includes(normalizedSearch);
      const matchesTarget = filterSelectionIntersects(targetFilter, targetIds.get(artifact.id) ?? []);
      const matchesStatus = filterSelectionIncludes(statusFilter, artifact.status);
      const matchesTitle = filterSelectionIncludes(titleFilter, artifact.title);
      const matchesUri = filterSelectionIncludes(uriFilter, artifact.uri || "No URI");
      const matchesUpdated = filterSelectionIncludes(updatedFilter, getUpdatedDateKey(artifact.updatedAt));

      return matchesSearch && matchesTarget && matchesStatus && matchesTitle && matchesUri && matchesUpdated;
    });
  }, [artifacts, linkedTargets, targetIds, search, statusFilter, targetFilter, titleFilter, updatedFilter, uriFilter]);
  const sortedArtifacts = useMemo(() => sortArtifacts(filteredArtifacts, sortField, sortDirection, linkedTargets), [filteredArtifacts, linkedTargets, sortDirection, sortField]);
  const artifactPagination = useWorkspacePagination(sortedArtifacts);
  const artifactFilterMotionClass = useFilterChangeMotionClass([
    search,
    statusFilter,
    targetFilter,
    titleFilter,
    uriFilter,
    updatedFilter,
  ]);

  const hasArtifactFilters = search.trim().length > 0 || Object.values(filters).some(value => value.length);
  const columnOptions = useMemo(() => ({
    title: [...new Set(artifacts.map((artifact) => artifact.title))].sort().map((value) => ({ id: value, name: value })),
    targets: targetOptions,
    status: ARTIFACT_STATUS_OPTIONS,
    uri: [...new Set(artifacts.map((artifact) => artifact.uri || "No URI"))].sort().map((value) => ({ id: value, name: value })),
    updated: [...new Map(artifacts.map((artifact) => [getUpdatedDateKey(artifact.updatedAt), formatUpdatedAt(artifact.updatedAt)]))]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([id, name]) => ({ id, name })),
  }), [artifacts, targetOptions]);
  const handleSort = (field: ArtifactSortField) => {
    if (field === sortField) setSortDirection((current) => current === "ascending" ? "descending" : "ascending");
    else { setSortField(field); setSortDirection("ascending"); }
  };
  return (
    <section className={`panel dense-panel ${WORKSPACE_PANEL_CLASS}`}>
      <ArtifactFiltersToolbar
        onOpenSponsors={onOpenSponsors}
        onOpenGrants={onOpenGrants}
        onOpenOutreach={onOpenOutreach}
        search={search}
        setSearch={setSearch}
        filters={filters}
        clearFilters={clearFilters}
        columnOptions={columnOptions}
        setColumnFilter={setColumnFilter}
        sortMenu={<ResourceSortMenu direction={sortDirection} field={sortField} label="documents" onDirectionChange={setSortDirection} onFieldChange={(field) => setSortField(field as ArtifactSortField)} options={[{ label: "Artifact", value: "title" }, { label: "Linked to", value: "targets" }, { label: "Status", value: "status" }, { label: "URI", value: "uri" }, { label: "Updated", value: "updated" }]} />}
      />

      <WorkspaceTopbarAddMenu
        actions={buildSingleAddMenuAction({
          label: "Add document",
          onSelect: () => openCreateArtifactModal("document"),
        })}
        ariaLabel="Add document"
        title="Add document"
        tutorialTarget="create-document-button"
      />

      <ArtifactTable
        linkedTargets={linkedTargets}
        filteredArtifacts={filteredArtifacts}
        filterMotionClass={artifactFilterMotionClass}
        hasArtifactFilters={hasArtifactFilters}
        openEditArtifactModal={openEditArtifactModal}
        pagination={artifactPagination}
        clearResults={() => { setSearch(""); clearFilters(); }}
        sortField={sortField}
        sortDirection={sortDirection}
        onSort={(field) => handleSort(field as ArtifactSortField)}
        columnOptions={columnOptions}
        columnFilters={filters}
        setColumnFilter={setColumnFilter}
      />
    </section>
  );
}
