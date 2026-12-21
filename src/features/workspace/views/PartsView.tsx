import { useRememberedViewState } from "@/features/workspace/shared/navigation/WorkspaceViewMemory";
import { useMemo, useState } from "react";
import { AppTopbarSlotPortal } from "@/components/layout/AppTopbarSlotPortal";
import { ModalDialog } from "@/components/ModalDialog";
import type { BootstrapPayload } from "@/types/bootstrap";
import { WORKSPACE_PANEL_CLASS } from "@/features/workspace/shared/model/workspaceTypes";
import { useWorkspacePagination } from "@/features/workspace/shared/table/workspaceTableChrome";
import { filterPartDefinitions, groupPartInstances, partMaterialLabel } from "./parts/partsViewData";
import { PartsDefinitionSection } from "./parts/PartsDefinitionSection";
import { PartsToolbar } from "./parts/PartsToolbar";
import { buildSingleAddMenuAction } from "@/features/workspace/shared/topbar";
import { WorkspaceTopbarAddMenu } from "@/features/workspace/shared/ui";
import { filterSelectionIncludes, type FilterSelection } from "@/features/workspace/shared/filters/workspaceFilterUtils";
import { ResourceSortMenu } from "@/features/workspace/shared/resourceList/ResourceSortMenu";
import { compareResourceValues, getResourceFilterOptions } from "@/features/workspace/shared/resourceList/resourceListModel";
import type { ResourceSortDirection } from "@/features/workspace/shared/resourceList/ResourceColumnHeader";
import { formatIterationVersion } from "@/lib/appUtils/common";
import { PART_DEFINITION_COLUMNS, type PartsViewProps, type PartDefinitionColumnFilters, type PartDefinitionSortField } from "./parts/partsViewTypes";

const emptyColumnFilters: PartDefinitionColumnFilters = { name: [], number: [], revision: [], iteration: [], type: [], material: [] };

export function PartsView({ bootstrap, openOccurrence, openCreatePartDefinitionModal, openEditPartDefinitionModal, openEditPartInstanceModal, openCreatePartInstanceModal, mechanismsById, partDefinitionsById, subsystemsById }: PartsViewProps) {
  const [partSearch, setPartSearch] = useRememberedViewState("parts.partSearch", "");
  const [showArchivedPartDefinitions, setShowArchivedPartDefinitions] = useRememberedViewState("parts.showArchivedPartDefinitions", false);
  const [partSubsystem, setPartSubsystem] = useRememberedViewState<string[]>("parts.partSubsystem", []);
  const [partStatus, setPartStatus] = useRememberedViewState<string[]>("parts.partStatus", []);
  const [mapping, setMapping] = useRememberedViewState("parts.mapping", "all");
  const [columnFilters, setColumnFilters] = useState(emptyColumnFilters);
  const [sortField, setSortField] = useState<PartDefinitionSortField>("name");
  const [sortDirection, setSortDirection] = useState<ResourceSortDirection>("ascending");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mechanismId, setMechanismId] = useState("");
  const instancesByDefinition = useMemo(() => groupPartInstances(bootstrap.partInstances), [bootstrap.partInstances]);
  const materialNames = useMemo(
    () => new Map(bootstrap.materials.map(material => [material.id, material.name])),
    [bootstrap.materials],
  );
  const columnOptions = useMemo(() => {
    const parts = bootstrap.partDefinitions;
    return {
      name: getResourceFilterOptions(parts.map((part) => part.name)),
      number: getResourceFilterOptions(parts.map((part) => part.partNumber)),
      revision: getResourceFilterOptions(parts.map((part) => part.revision)),
      iteration: getResourceFilterOptions(parts.map((part) => formatIterationVersion(part.iteration))),
      type: getResourceFilterOptions(parts.map((part) => part.type)),
      material: getResourceFilterOptions(parts.map(part => partMaterialLabel(materialNames, part.materialId))),
    };
  }, [materialNames, bootstrap.partDefinitions]);
  const filtered = useMemo(() => filterPartDefinitions({
    definitions: bootstrap.partDefinitions, instancesByDefinition, mechanismsById, materialNames,
    mapping, partSearch, partStatus, partSubsystem, showArchivedPartDefinitions,
  })
    .filter((part) => {
      const material = partMaterialLabel(materialNames, part.materialId);
      return filterSelectionIncludes(columnFilters.name, part.name) &&
        filterSelectionIncludes(columnFilters.number, part.partNumber) &&
        filterSelectionIncludes(columnFilters.revision, part.revision) &&
        filterSelectionIncludes(columnFilters.iteration, formatIterationVersion(part.iteration)) &&
        filterSelectionIncludes(columnFilters.type, part.type) &&
        filterSelectionIncludes(columnFilters.material, material);
    }), [bootstrap.partDefinitions, instancesByDefinition, mechanismsById, materialNames, columnFilters, mapping, partSearch, partStatus, partSubsystem, showArchivedPartDefinitions]);
  const sorted = useMemo(() => {
    const value = (part: BootstrapPayload["partDefinitions"][number]) => {
      if (sortField === "iteration") return part.iteration;
      if (sortField === "material") return partMaterialLabel(materialNames, part.materialId);
      return sortField === "name" ? part.name : sortField === "number" ? part.partNumber : sortField === "revision" ? part.revision : part.type;
    };
    const multiplier = sortDirection === "ascending" ? 1 : -1;
    return [...filtered].sort((left, right) => {
      const a = value(left); const b = value(right);
      return multiplier * compareResourceValues(a, b);
    });
  }, [materialNames, filtered, sortDirection, sortField]);
  const pagination = useWorkspacePagination(sorted);
  const selected = selectedId ? partDefinitionsById[selectedId] : undefined;
  const instances = selectedId ? instancesByDefinition.get(selectedId) ?? [] : [];
  const activeFilterCount = [partStatus, partSubsystem, ...Object.values(columnFilters)]
    .filter(value => value.length > 0).length + Number(mapping !== "all");
  function clearFilters() {
    setPartStatus([]);
    setPartSubsystem([]);
    setMapping("all");
    setColumnFilters(emptyColumnFilters);
    setShowArchivedPartDefinitions(false);
  }
  function clearResults() {
    clearFilters();
    setPartSearch("");
  }
  const setColumnFilter = (field: PartDefinitionSortField, value: FilterSelection) => setColumnFilters((current) => ({ ...current, [field]: value }));
  const handleSort = (field: PartDefinitionSortField) => {
    if (field === sortField) setSortDirection((current) => current === "ascending" ? "descending" : "ascending");
    else { setSortField(field); setSortDirection("ascending"); }
  };
  return <section className={`panel dense-panel part-manager-shell ${WORKSPACE_PANEL_CLASS}`}>
    <AppTopbarSlotPortal slot="controls"><div className="panel-actions filter-toolbar">
      <PartsToolbar bootstrap={bootstrap} mapping={mapping} partSearch={partSearch} partStatus={partStatus} partSubsystem={partSubsystem} setPartSearch={setPartSearch} setMapping={setMapping} setPartStatus={setPartStatus} setPartSubsystem={setPartSubsystem} setShowArchivedPartDefinitions={setShowArchivedPartDefinitions} showArchivedPartDefinitions={showArchivedPartDefinitions} activeFilterCount={activeFilterCount + Number(showArchivedPartDefinitions)} onClearFilters={clearFilters} columnFilters={columnFilters} columnOptions={columnOptions} setColumnFilter={setColumnFilter} sortMenu={<ResourceSortMenu direction={sortDirection} field={sortField} label="parts" onDirectionChange={setSortDirection} onFieldChange={(field) => setSortField(field as PartDefinitionSortField)} options={PART_DEFINITION_COLUMNS.map(({ field, label }) => ({ label, value: field }))} />} />
      <WorkspaceTopbarAddMenu
        actions={buildSingleAddMenuAction({ label: "Add part", onSelect: openCreatePartDefinitionModal })}
        ariaLabel="Add part"
        title="Add part"
        tutorialTarget="create-part-button"
      />
    </div></AppTopbarSlotPortal>
    <PartsDefinitionSection materialNames={materialNames} hasDefinitions={bootstrap.partDefinitions.length > 0} filteredPartDefinitions={pagination.pageItems} onClearResults={activeFilterCount || partSearch.trim() ? clearResults : undefined} onShowArchived={() => setShowArchivedPartDefinitions(true)} onEditPartDefinition={part => setSelectedId(part.id)} partDefinitionFilterMotionClass="" pageChangeHandlers={{ onPageChange: pagination.setPage, onPageSizeChange: pagination.setPageSize, page: pagination.page, pageSize: pagination.pageSize, pageSizeOptions: pagination.pageSizeOptions, rangeEnd: pagination.rangeEnd, rangeStart: pagination.rangeStart, totalItems: pagination.totalItems, totalPages: pagination.totalPages }} columnFilters={columnFilters} columnOptions={columnOptions} setColumnFilter={setColumnFilter} sortField={sortField} sortDirection={sortDirection} onSort={(field) => handleSort(field as PartDefinitionSortField)} />
    {selected ? <ModalDialog label={selected.name} onClose={() => setSelectedId(null)} className="modal-scrim workspace-detail-dialog"><section className="modal-card workspace-detail-card">
      <div className="workspace-section-heading"><h2>{selected.name}</h2><button className="ghost-button" onClick={() => setSelectedId(null)} type="button">Close</button></div>
      <p>{selected.partNumber} · Revision {selected.revision} · {selected.type}</p><p>{selected.description}</p>
      <button className="ghost-button" onClick={() => { setSelectedId(null); openEditPartDefinitionModal(selected); }} type="button">Edit definition</button>
      <h3>Part instances</h3>
      {instances.length ? <ul className="workspace-record-list">{instances.map(instance => {
        const location = instance.location;
        const locationLabel = location.kind === "installed"
          ? `${subsystemsById[location.subsystemId]?.name ?? "Unknown subsystem"} · ${location.mechanismId ? mechanismsById[location.mechanismId]?.name ?? "Unknown mechanism" : "No mechanism"}`
          : location.kind === "stock" || location.kind === "repair" || location.kind === "retired"
            ? `${location.kind} · ${location.location ?? "No location"}`
            : location.kind;
        return <li key={instance.id}><div><strong>{selected.name} · {instance.id}</strong><small>{locationLabel} · Readiness: {instance.readinessStatus ?? "not assessed"}</small></div>
          {openOccurrence && !selected.isArchived && /^step-occurrence-\d+$/.test(instance.id) &&
            <button className="ghost-button" type="button" onClick={() => { setSelectedId(null); openOccurrence(instance.id); }}>Show in CAD</button>}
          <button className="ghost-button" type="button" onClick={() => { setSelectedId(null); openEditPartInstanceModal?.(instance); }}>Edit instance</button>
        </li>;
      })}</ul> : <p>No physical instances yet.</p>}
      {openCreatePartInstanceModal ? <div className="workspace-presentation-controls"><label>Mechanism <select aria-label="Allocate to mechanism" value={mechanismId} onChange={event => setMechanismId(event.target.value)}><option value="">Choose mechanism</option>{bootstrap.mechanisms.map(mechanism => <option key={mechanism.id} value={mechanism.id}>{subsystemsById[mechanism.subsystemId]?.name} / {mechanism.name}</option>)}</select></label><button className="primary-action" disabled={!mechanismsById[mechanismId]} type="button" onClick={() => { const mechanism = mechanismsById[mechanismId]; if (mechanism) { setSelectedId(null); openCreatePartInstanceModal(mechanism, selected.id); } }}>Add instance</button></div> : null}
    </section></ModalDialog> : null}
  </section>;
}
