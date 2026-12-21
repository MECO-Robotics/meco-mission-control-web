import { ModalDialog } from "@/components/ModalDialog";
import { ClearResultsButton } from "@/features/workspace/shared/filters/ClearResultsButton";
import { PitLoanDesk } from "./materials/PitLoanDesk";
import { MaterialBuildPlan } from "./materials/MaterialBuildPlan";
import { MATERIALS_GRID_TEMPLATE } from "./materials/materialsTableLayout";
import { useMemo, useState, type CSSProperties } from "react";

import type { BootstrapPayload } from "@/types/bootstrap";
import { wholeUnits } from "@/lib/stockUnits";
import { additionalPurchase, openMaterialOrders } from "./materials/materialSupplyPlan";
import type { MaterialRecord, PurchaseItemRecord } from "@/types/recordsInventory";
import { AppTopbarSlotPortal } from "@/components/layout/AppTopbarSlotPortal";
import { WorkspaceEmptyState, WorkspaceTopbarAddMenu } from "@/features/workspace/shared/ui";
import { ColumnFilterDropdown } from "@/features/workspace/shared/filters/ColumnFilterDropdown";
import { CompactFilterMenu } from "@/features/workspace/shared/filters/workspaceCompactFilterMenu";
import { EditableHoverIndicator, PaginationControls, TableCell, useWorkspacePagination } from "@/features/workspace/shared/table/workspaceTableChrome";
import { useFilterChangeMotionClass } from "@/features/workspace/shared/filters/workspaceFilterUtils";
import { TopbarResponsiveSearch } from "@/features/workspace/shared/filters/TopbarResponsiveSearch";
import {
  WorkspaceTopbarControls,
  buildTopbarAddMenuActions,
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
  isMaterialLow,
  sortMaterialInventory,
  type MaterialSortDirection,
  type MaterialSortField,
} from "./materialsInventoryModel";

interface MaterialsViewProps {
  bootstrap: BootstrapPayload;
  loanScope?: string;
  onReviewOrder?: (order: PurchaseItemRecord) => void;
  onReorder?: (material: MaterialRecord, quantity?: number) => void;
  handleUnauthorized?: () => void;
  loadWorkspace?: () => Promise<unknown>;
  inventoryKind?: "materials" | "tools";
  openCreateMaterialModal: (category?: "tool") => void;
  openEditMaterialModal: (item: MaterialRecord) => void;
}

export function MaterialsView({
  bootstrap,
  onReviewOrder, onReorder, inventoryKind = "materials", loanScope, handleUnauthorized, loadWorkspace,
  openCreateMaterialModal,
  openEditMaterialModal,
}: MaterialsViewProps) {
  const [reordering, setReordering] = useState(false);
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
  const lowStock = onReorder ? inventoryItems.filter(isMaterialLow) : [];
  const [search, setSearch] = useState("");
  const [name, setName] = useState<FilterSelection>([]);
  const [category, setCategory] = useState<FilterSelection>([]);
  const [quantity, setQuantity] = useState<FilterSelection>([]);
  const [location, setLocation] = useState<FilterSelection>([]);
  const [vendor, setVendor] = useState<FilterSelection>([]);
  const [stock, setStock] = useState<FilterSelection>([]);
  const [sortField, setSortField] = useState<MaterialSortField>("name");
  const [sortDirection, setSortDirection] = useState<MaterialSortDirection>("ascending");

  const vendorNames = useMemo(() => Object.fromEntries(bootstrap.vendors.map(item => [item.id, item.name])), [bootstrap.vendors]);
  const columnOptions = useMemo(() => {
    const uniqueOptions = (getValue: (material: MaterialRecord) => string) =>
      getResourceFilterOptions(inventoryItems.map(getValue));
    const vendorName = (material: MaterialRecord) => material.preferredVendorId ? vendorNames[material.preferredVendorId] ?? "Unknown vendor" : "No preferred vendor";

    return {
      name: uniqueOptions((material) => material.name),
      quantity: uniqueOptions((material) => `${material.onHandQuantity ?? "Unknown"} / ${material.reorderPoint ?? "Not set"}`),
      location: uniqueOptions((material) => material.location || "Unassigned"),
      vendor: uniqueOptions(vendorName),
    };
  }, [inventoryItems, vendorNames]);

  const filteredMaterials = useMemo(
    () => filterMaterialInventory(inventoryItems, { search, name, category, quantity, location, vendor, stock }, vendorNames),
    [inventoryItems, vendorNames, category, location, name, quantity, search, stock, vendor],
  );
  const sortedMaterials = useMemo(
    () => sortMaterialInventory(filteredMaterials, sortField, sortDirection, vendorNames),
    [vendorNames, filteredMaterials, sortDirection, sortField],
  );
  const materialPagination = useWorkspacePagination(sortedMaterials);
  const filters = [name, category, quantity, location, vendor, stock];
  const materialsFilterMotionClass = useFilterChangeMotionClass([...filters, search]);
  const activeFilterCount = filters.filter(value => value.length > 0).length;
  function clearFilters() {
    setName([]);
    setCategory([]);
    setQuantity([]);
    setLocation([]);
    setVendor([]);
    setStock([]);
  }
  function clearResults() {
    clearFilters();
    setSearch("");
  }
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
                    activeCount={activeFilterCount}
                    onClearFilters={clearFilters}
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
            actions={buildTopbarAddMenuActions(
              { label: `Add ${itemLabel.toLowerCase()}`, onSelect: () => openCreateMaterialModal(isToolsView ? "tool" : undefined) },
              ...(lowStock.length ? [{ label: "Reorder low stock", onSelect: () => setReordering(true) }] : []),
            )}
            ariaLabel={`Add ${itemLabel.toLowerCase()}`}
            title={`Add ${itemLabel.toLowerCase()}`}
            tutorialTarget={isToolsView ? "create-tool-button" : "create-material-button"}
          />
        </WorkspaceTopbarControls>
      </AppTopbarSlotPortal>

      {reordering && onReorder && <ModalDialog label="Reorder low stock" onClose={() => setReordering(false)}>
        <section className="modal-card modal-panel-surface stock-dialog">
          <div className="panel-header compact-header">
            <h2>Reorder low stock</h2>
            <button type="button" className="icon-button" onClick={() => setReordering(false)}>Close</button>
          </div>
          {lowStock.map(item => {
            const pending = openMaterialOrders(item, bootstrap.purchaseItems);
            const deficit = item.reorderPoint === null || item.onHandQuantity === null ? null : item.reorderPoint - item.onHandQuantity;
            const quantity = additionalPurchase(deficit, pending, wholeUnits(item.unit));
            return <fieldset key={item.id}>
              <legend>{item.name} · {item.onHandQuantity} / {item.reorderPoint} {item.unit}</legend>
              {onReviewOrder && pending.map(({ order, remaining }) =>
                <button type="button" key={order.id} className="secondary-action"
                  onClick={() => { setReordering(false); onReviewOrder(order); }}>
                  Review {order.purchaseOrderNumber || order.title} · {order.orderStatus} · {remaining === null ? "Quantity unknown" : remaining + " " + item.unit + " open"}
                </button>)}
              <button className="secondary-action" type="button"
                onClick={() => { setReordering(false); onReorder(item, quantity ? Math.max(1, quantity) : undefined); }}>
                {quantity ? `Reorder · ${Math.max(1, quantity)} ${item.unit}` : "Request additional stock"}
              </button>
            </fieldset>;
          })}
        </section>
      </ModalDialog>}
      {planning && !isToolsView && <MaterialBuildPlan onReorder={onReorder} onReviewOrder={onReviewOrder} materials={inventoryItems} purchases={bootstrap.purchaseItems} onClose={() => setPlanning(false)} />}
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
          const isLow = isMaterialLow(material);
          const materialSubtitle =
            material.notes.trim().length > 0
              ? material.notes
              : `Preferred vendor: ${material.preferredVendorId ? vendorNames[material.preferredVendorId] ?? "Unknown vendor" : "None"} | Bulk location: ${material.location || "Unassigned"}`;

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
              <TableCell label="Preferred vendor">{material.preferredVendorId ? vendorNames[material.preferredVendorId] ?? "Unknown vendor" : "None"}</TableCell>
              <TableCell label="Status" valueClassName="table-cell-pill">
                {isUnknown ? <span className="muted-copy">Quantity unknown</span> : isToolsView ? <span className={getStatusPillClassName("complete")}>In inventory</span> : material.reorderPoint === null ? <span className="muted-copy">Reorder point not set</span> : <span className={getStatusPillClassName(isLow ? "critical" : "complete")}>
                  {isLow ? "Low stock" : "Stock OK"}
                </span>}
              </TableCell>
              <EditableHoverIndicator />
            </button>
          );
        })}

        {filteredMaterials.length === 0 && (inventoryItems.length ? (
          <WorkspaceEmptyState title={`No ${itemLabelPlural} match these filters`} reason="Try another name, vendor or location.">
            <ClearResultsButton onClick={clearResults} />
          </WorkspaceEmptyState>
        ) : (
          <WorkspaceEmptyState
            title={isToolsView ? "Track reusable shop tools here" : "Manage fabrication stock here"}
            reason={isToolsView ? "No shop tools have been added for this workspace yet." : "No stock, vendor, location, or reorder threshold records have been added for this workspace yet."}
          />
        ))}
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
