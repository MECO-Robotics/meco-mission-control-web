import { PitLoanDesk } from "./materials/PitLoanDesk";
import { MaterialBuildPlan } from "./materials/MaterialBuildPlan";
import { MATERIALS_GRID_TEMPLATE } from "./materials/materialsTableLayout";
import { useMemo, useState, type CSSProperties } from "react";

import type { BootstrapPayload } from "@/types/bootstrap";
import type { MaterialRecord } from "@/types/recordsInventory";
import { AppTopbarSlotPortal } from "@/components/layout/AppTopbarSlotPortal";
import { WorkspaceEmptyState, WorkspaceTopbarAddMenu } from "@/features/workspace/shared/ui";
import { ColumnFilterDropdown } from "@/features/workspace/shared/filters/ColumnFilterDropdown";
import { CompactFilterMenu } from "@/features/workspace/shared/filters/workspaceCompactFilterMenu";
import { EditableHoverIndicator, PaginationControls, TableCell, useWorkspacePagination } from "@/features/workspace/shared/table/workspaceTableChrome";
import { useFilterChangeMotionClass } from "@/features/workspace/shared/filters/workspaceFilterUtils";
import { TopbarResponsiveSearch } from "@/features/workspace/shared/filters/TopbarResponsiveSearch";
import {
  WorkspaceTopbarControls,
  buildSingleAddMenuAction,
  buildTopbarSearchProps,
} from "@/features/workspace/shared/topbar";
import type { FilterSelection } from "@/features/workspace/shared/filters/workspaceFilterUtils";
import { getStatusPillClassName } from "@/features/workspace/shared/model/workspaceUtils";
import { ResourceRecordCell } from "@/features/workspace/shared/resourceList/ResourceRecordCell";
import { ResourceColumnHeader } from "@/features/workspace/shared/resourceList/ResourceColumnHeader";
import { ResourceSortMenu } from "@/features/workspace/shared/resourceList/ResourceSortMenu";
import { getResourceFilterOptions } from "@/features/workspace/shared/resourceList/resourceListModel";
import { createResourceFilterMenuItem } from "@/features/workspace/shared/resourceList/ResourceFilterMenuItem";
import { WORKSPACE_PANEL_CLASS } from "@/features/workspace/shared/model/workspaceTypes";
import { MATERIAL_CATEGORY_OPTIONS, MATERIAL_STOCK_OPTIONS } from "@/features/workspace/shared/model/workspaceOptions";
import {
  filterMaterialInventory,
  isMaterialBelowReorder,
  sortMaterialInventory,
  type MaterialSortDirection,
  type MaterialSortField,
} from "./materialsInventoryModel";

interface MaterialsViewProps {
  bootstrap: BootstrapPayload;
  loanScope?: string;
  handleUnauthorized?: () => void;
  loadWorkspace?: () => Promise<unknown>;
  inventoryKind?: "materials" | "tools";
  openCreateMaterialModal: (category?: "tool") => void;
  openEditMaterialModal: (item: MaterialRecord) => void;
}

export function MaterialsView({
  bootstrap,
  inventoryKind = "materials", loanScope, handleUnauthorized, loadWorkspace,
  openCreateMaterialModal,
  openEditMaterialModal,
}: MaterialsViewProps) {
  const [planning, setPlanning] = useState(false);
  const [loansOpen, setLoansOpen] = useState(false);
  const isToolsView = inventoryKind === "tools";
  const categoryOptions = MATERIAL_CATEGORY_OPTIONS.filter((option) => (option.id === "tool") === isToolsView);
  const itemLabel = isToolsView ? "Tool" : "Material";
  const itemLabelPlural = isToolsView ? "tools" : "materials";
  const inventoryItems = useMemo(
    () => bootstrap.materials.filter((item) => (item.category === "tool") === isToolsView),
    [bootstrap.materials, isToolsView],
  );
  const [search, setSearch] = useState("");
  const [name, setName] = useState<FilterSelection>([]);
  const [category, setCategory] = useState<FilterSelection>([]);
  const [quantity, setQuantity] = useState<FilterSelection>([]);
  const [location, setLocation] = useState<FilterSelection>([]);
  const [vendor, setVendor] = useState<FilterSelection>([]);
  const [stock, setStock] = useState<FilterSelection>([]);
  const [sortField, setSortField] = useState<MaterialSortField>("name");
  const [sortDirection, setSortDirection] = useState<MaterialSortDirection>("ascending");

  const columnOptions = useMemo(() => {
    const uniqueOptions = (getValue: (material: MaterialRecord) => string) =>
      getResourceFilterOptions(inventoryItems.map(getValue));
    const vendorName = (material: MaterialRecord) => material.preferredVendorId ? bootstrap.vendors.find((vendor) => vendor.id === material.preferredVendorId)?.name ?? "Unknown vendor" : "No preferred vendor";

    return {
      name: uniqueOptions((material) => material.name),
      quantity: uniqueOptions((material) => `${material.onHandQuantity ?? "Unknown"} / ${material.reorderPoint ?? "Not set"}`),
      location: uniqueOptions((material) => material.location || "Unassigned"),
      vendor: uniqueOptions(vendorName),
    };
  }, [inventoryItems, bootstrap.vendors]);

  const filteredMaterials = useMemo(() => {
    return filterMaterialInventory(inventoryItems, {
      search,
      name,
      category,
      quantity,
      location,
      vendor,
      stock,
    }, Object.fromEntries(bootstrap.vendors.map((item) => [item.id, item.name])));
  }, [inventoryItems, bootstrap.vendors, category, location, name, quantity, search, stock, vendor]);
  const sortedMaterials = useMemo(
    () => sortMaterialInventory(filteredMaterials, sortField, sortDirection, Object.fromEntries(bootstrap.vendors.map((item) => [item.id, item.name]))),
    [bootstrap.vendors, filteredMaterials, sortDirection, sortField],
  );
  const materialPagination = useWorkspacePagination(sortedMaterials);
  const materialsFilterMotionClass = useFilterChangeMotionClass([
    category,
    location,
    name,
    quantity,
    search,
    stock,
    vendor,
  ]);
  const hasMaterialFilters =
    search.trim().length > 0 ||
    name.length > 0 ||
    category.length > 0 ||
    quantity.length > 0 ||
    location.length > 0 ||
    vendor.length > 0 ||
    stock.length > 0;
  const handleSort = (field: MaterialSortField) => {
    if (field === sortField) {
      setSortDirection((current) => current === "ascending" ? "descending" : "ascending");
      return;
    }
    setSortField(field);
    setSortDirection("ascending");
  };

  return (
    <section className={`panel dense-panel ${WORKSPACE_PANEL_CLASS}`}>
      <AppTopbarSlotPortal slot="controls">
        <WorkspaceTopbarControls className="materials-toolbar">
          <TopbarResponsiveSearch
            {...buildTopbarSearchProps("materials", {
              actions: (
                <>
                  <CompactFilterMenu
                    activeCount={[name, category, quantity, location, vendor, stock].filter((value) => value.length > 0).length}
                    ariaLabel={`${itemLabel} filters`}
                    buttonLabel="Filters"
                    className="materials-filter-menu"
                    items={[
                      createResourceFilterMenuItem({ allLabel: `All ${itemLabelPlural}`, ariaLabel: `Filter ${itemLabelPlural} by name`, label: itemLabel, onChange: setName, options: columnOptions.name, value: name }),
                      createResourceFilterMenuItem({ allLabel: "All categories", ariaLabel: `Filter ${itemLabelPlural} by category`, label: "Category", onChange: setCategory, options: categoryOptions, value: category }),
                      createResourceFilterMenuItem({ allLabel: "All quantities", ariaLabel: `Filter ${itemLabelPlural} by quantity`, label: isToolsView ? "On hand" : "On hand / reorder", onChange: setQuantity, options: columnOptions.quantity, value: quantity }),
                      createResourceFilterMenuItem({ allLabel: "All locations", ariaLabel: "Filter materials by location", label: "Location", onChange: setLocation, options: columnOptions.location, value: location }),
                      createResourceFilterMenuItem({ allLabel: "All vendors", ariaLabel: "Filter materials by vendor", label: "Vendor", onChange: setVendor, options: columnOptions.vendor, value: vendor }),
                      createResourceFilterMenuItem({ allLabel: "All stock", ariaLabel: "Filter materials by stock level", label: "Status", onChange: setStock, options: MATERIAL_STOCK_OPTIONS, value: stock }),
                    ]}
                  />
                  <ResourceSortMenu
                    direction={sortDirection}
                    field={sortField}
                    label={itemLabelPlural}
                    onDirectionChange={setSortDirection}
                    onFieldChange={(field) => setSortField(field as MaterialSortField)}
                    options={[{ label: itemLabel, value: "name" }, { label: "Category", value: "category" }, { label: isToolsView ? "On hand" : "On hand / reorder", value: "quantity" }, { label: "Location", value: "location" }, { label: "Vendor", value: "vendor" }, { label: "Status", value: "status" }]}
                  />
                </>
                ),
               ariaLabel: `Search ${itemLabelPlural}`,
              onChange: setSearch,
              placeholder: `Search ${itemLabelPlural}...`,
              tutorialTarget: isToolsView ? "tools-search-input" : "materials-search-input",
              value: search,
            })}
          />
          {!isToolsView && <button type="button" className="secondary-action" onClick={() => setPlanning(true)}>Plan build</button>}
          {isToolsView && loanScope && <button type="button" className="secondary-action" onClick={() => setLoansOpen(true)}>Pit loans</button>}
          <WorkspaceTopbarAddMenu
            actions={buildSingleAddMenuAction({ label: `Add ${itemLabel.toLowerCase()}`, onSelect: () => openCreateMaterialModal(isToolsView ? "tool" : undefined) })}
            ariaLabel={`Add ${itemLabel.toLowerCase()}`}
            title={`Add ${itemLabel.toLowerCase()}`}
            tutorialTarget={isToolsView ? "create-tool-button" : "create-material-button"}
          />
        </WorkspaceTopbarControls>
      </AppTopbarSlotPortal>

      {planning && !isToolsView && <MaterialBuildPlan materials={inventoryItems} purchases={bootstrap.purchaseItems} onClose={() => setPlanning(false)} />}
      {isToolsView && loansOpen && loanScope && <PitLoanDesk key={loanScope} scope={loanScope} materials={bootstrap.materials} onUnauthorized={handleUnauthorized} refresh={loadWorkspace} onClose={() => setLoansOpen(false)} />}
      <div className={`table-shell ${materialsFilterMotionClass}`}>
        <div
          className="ops-table ops-table-header materials-table"
          style={{ "--workspace-grid-template": MATERIALS_GRID_TEMPLATE } as CSSProperties}
        >
          <ResourceColumnHeader field="name" label={itemLabel} onSort={(field) => handleSort(field as MaterialSortField)} sortDirection={sortDirection} sortField={sortField}>
            <ColumnFilterDropdown
              allLabel={`All ${itemLabelPlural}`}
              ariaLabel={`Filter ${itemLabelPlural} by name`}
              onChange={setName}
              options={columnOptions.name}
              value={name}
            />
          </ResourceColumnHeader>
          <ResourceColumnHeader field="category" label="Category" onSort={(field) => handleSort(field as MaterialSortField)} sortDirection={sortDirection} sortField={sortField}>
            <ColumnFilterDropdown
              allLabel="All categories"
              ariaLabel="Filter materials by category"
              onChange={setCategory}
              options={categoryOptions}
              value={category}
            />
          </ResourceColumnHeader>
          <ResourceColumnHeader field="quantity" label={isToolsView ? "On hand" : "On hand / reorder"} onSort={(field) => handleSort(field as MaterialSortField)} sortDirection={sortDirection} sortField={sortField}>
            <ColumnFilterDropdown
              allLabel="All quantities"
              ariaLabel={`Filter ${itemLabelPlural} by quantity`}
              onChange={setQuantity}
              options={columnOptions.quantity}
              value={quantity}
            />
          </ResourceColumnHeader>
          <ResourceColumnHeader field="location" label="Location" onSort={(field) => handleSort(field as MaterialSortField)} sortDirection={sortDirection} sortField={sortField}>
            <ColumnFilterDropdown
              allLabel="All locations"
              ariaLabel="Filter materials by location"
              onChange={setLocation}
              options={columnOptions.location}
              value={location}
            />
          </ResourceColumnHeader>
          <ResourceColumnHeader field="vendor" label="Vendor" onSort={(field) => handleSort(field as MaterialSortField)} sortDirection={sortDirection} sortField={sortField}>
            <ColumnFilterDropdown
              allLabel="All vendors"
              ariaLabel="Filter materials by vendor"
              onChange={setVendor}
              options={columnOptions.vendor}
              value={vendor}
            />
          </ResourceColumnHeader>
          <ResourceColumnHeader field="status" label="Status" onSort={(field) => handleSort(field as MaterialSortField)} sortDirection={sortDirection} sortField={sortField}>
            <ColumnFilterDropdown
              allLabel="All stock"
              ariaLabel="Filter materials by stock level"
              onChange={setStock}
              options={MATERIAL_STOCK_OPTIONS}
              value={stock}
            />
          </ResourceColumnHeader>
        </div>

        {materialPagination.pageItems.map((material) => {
          const isBelowReorder = isMaterialBelowReorder(material);
          const isUnknown = material.onHandQuantity === null;
          const isLow = material.onHandQuantity !== null && material.reorderPoint !== null && material.onHandQuantity <= material.reorderPoint;
          const materialSubtitle =
            material.notes.trim().length > 0
              ? material.notes
              : `Preferred vendor: ${material.preferredVendorId ? bootstrap.vendors.find((item) => item.id === material.preferredVendorId)?.name ?? "Unknown vendor" : "None"} | Bulk location: ${material.location || "Unassigned"}`;

          return (
            <button
              className="ops-table ops-row materials-table editable-hover-target editable-hover-target-row"
              data-tutorial-target="edit-material-row"
              key={material.id}
              onClick={() => openEditMaterialModal(material)}
              style={{ "--workspace-grid-template": MATERIALS_GRID_TEMPLATE } as CSSProperties}
              title={`Edit ${material.name}`}
              type="button"
            >
              <ResourceRecordCell label={itemLabel} photoUrl={material.photoUrl} name={material.name} subtitle={materialSubtitle} />
              <TableCell label="Category">{material.category}</TableCell>
              <TableCell label={isToolsView ? "On hand" : "On hand / reorder"} valueClassName={isBelowReorder ? "materials-stock-below-reorder" : undefined}>
                {isToolsView ? material.onHandQuantity ?? "Unknown" : `${material.onHandQuantity ?? "Unknown"} / ${material.reorderPoint ?? "Not set"}`}
              </TableCell>
              <TableCell label="Location">{material.location || "Unassigned"}</TableCell>
              <TableCell label="Preferred vendor">{material.preferredVendorId ? bootstrap.vendors.find((item) => item.id === material.preferredVendorId)?.name ?? "Unknown vendor" : "None"}</TableCell>
              <TableCell label="Status" valueClassName="table-cell-pill">
                {isUnknown ? <span className="muted-copy">Quantity unknown</span> : isToolsView ? <span className={getStatusPillClassName("complete")}>In inventory</span> : material.reorderPoint === null ? <span className="muted-copy">Reorder point not set</span> : <span className={getStatusPillClassName(isLow ? "critical" : "complete")}>
                  {isLow ? "Low stock" : "Stock OK"}
                </span>}
              </TableCell>
              <EditableHoverIndicator />
            </button>
          );
        })}

        {filteredMaterials.length === 0 ? (
          <WorkspaceEmptyState
            reason={
              hasMaterialFilters
                ? "The current search or filters hide every material record in this scope."
                : isToolsView ? "No shop tools have been added for this workspace yet." : "No stock, vendor, location, or reorder threshold records have been added for this workspace yet."
            }
            title={
              hasMaterialFilters
                ? `No ${itemLabelPlural} match these filters`
                : isToolsView ? "Track reusable shop tools here" : "Manage fabrication stock here"
            }
          />
        ) : null}
        <PaginationControls
          label={itemLabelPlural}
          onPageChange={materialPagination.setPage}
          onPageSizeChange={materialPagination.setPageSize}
          page={materialPagination.page}
          pageSize={materialPagination.pageSize}
          pageSizeOptions={materialPagination.pageSizeOptions}
          rangeEnd={materialPagination.rangeEnd}
          rangeStart={materialPagination.rangeStart}
          totalItems={materialPagination.totalItems}
          totalPages={materialPagination.totalPages}
        />
      </div>
    </section>
  );
}
