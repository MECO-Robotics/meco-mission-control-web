import { ClearResultsButton } from "@/features/workspace/shared/filters/ClearResultsButton";
import { PURCHASE_GRID_TEMPLATE } from "./purchaseTableLayout";
import { Fragment, type CSSProperties } from "react";

import { ColumnFilterDropdown } from "@/features/workspace/shared/filters/ColumnFilterDropdown";
import type { FilterSelection } from "@/features/workspace/shared/filters/workspaceFilterUtils";
import { getStatusPillClassName } from "@/features/workspace/shared/model/workspaceUtils";
import { WorkspaceEmptyState } from "@/features/workspace/shared/ui";
import { EditableHoverIndicator, PaginationControls, TableCell, type useWorkspacePagination } from "@/features/workspace/shared/table/workspaceTableChrome";
import { formatCurrency } from "@/lib/appUtils/common";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { PurchaseItemRecord } from "@/types/recordsInventory";
import { sumReceiptQuantities } from "./submitPurchaseReceipt";
import { ResourceRecordCell } from "@/features/workspace/shared/resourceList/ResourceRecordCell";
import { ResourceColumnHeader, type ResourceSortDirection } from "@/features/workspace/shared/resourceList/ResourceColumnHeader";
import { getPurchaseVendorName, getSelectedPurchaseQuote, type PurchaseColumn, type PurchaseColumnFilters, type PurchaseListContext } from "./purchaseListModel";

type PurchasePagination = ReturnType<typeof useWorkspacePagination<PurchaseItemRecord>>;

interface PurchaseTableProps {
  bootstrap: BootstrapPayload;
  filterMotionClass: string;
  searchMatchCount: number;
  onClearResults?: () => void;
  context: PurchaseListContext;
  openEditPurchaseModal: (item: PurchaseItemRecord) => void;
  pagination: PurchasePagination;
  columnFilters: PurchaseColumnFilters;
  columnOptions: Record<PurchaseColumn, Array<{ id: string; name: string }>>;
  setColumnFilter: (field: PurchaseColumn, value: FilterSelection) => void;
  sortField: PurchaseColumn | null;
  sortDirection: ResourceSortDirection;
  onSort: (field: string) => void;
  canReceivePurchases: boolean;
  onReceive: (item: PurchaseItemRecord) => void;
  acknowledgedReceiptIds: Set<string>;
}

export function PurchaseTable({ bootstrap, filterMotionClass, searchMatchCount, onClearResults, context, openEditPurchaseModal, pagination, columnFilters, columnOptions, setColumnFilter, sortField, sortDirection, onSort, canReceivePurchases, onReceive, acknowledgedReceiptIds }: PurchaseTableProps) {
  const header = (field: PurchaseColumn, label: string, allLabel: string) => (
    <ResourceColumnHeader field={field} label={label} onSort={onSort} sortDirection={sortDirection} sortField={sortField}>
      <ColumnFilterDropdown allLabel={allLabel} ariaLabel={`Filter purchases by ${label.toLowerCase()}`} onChange={(value) => setColumnFilter(field, value)} options={columnOptions[field]} value={columnFilters[field] ?? []} />
    </ResourceColumnHeader>
  );

  return (
    <div className={`table-shell ${filterMotionClass}`}>
      <div className="ops-table ops-table-header materials-table" style={{ "--workspace-grid-template": PURCHASE_GRID_TEMPLATE } as CSSProperties}>
        {header("item", "Item", "All items")}
        {header("task", "Procurement task", "All tasks")}
        {header("vendor", "Vendor", "All vendors")}
        {header("quantity", "Qty", "All quantities")}
        {header("approval", "Approval", "All approvals")}
        {header("order", "Order", "All order statuses")}
        {header("final", "Final cost", "All final costs")}
      </div>
      {pagination.pageItems.map((item) => {
        const part = bootstrap.partDefinitions.find((definition) => definition.id === item.partDefinitionId);
        const task = item.taskId ? context.tasksById[item.taskId] : undefined;
        const projectName = bootstrap.projects.find((project) => project.id === (task?.projectId ?? item.projectId))?.name ?? "Unknown project";
        const quote = getSelectedPurchaseQuote(item);
        const finalCost = item.finalCost ? `${formatCurrency(item.finalCost.amount)} ${item.finalCost.currency ?? ""}`.trim() : "Pending";
        const receipts = item.receipts ?? [];
        const received = sumReceiptQuantities(receipts.map((receipt) => receipt.quantity));
        const remaining = item.quantity === null ? null : Math.max(0, sumReceiptQuantities([item.quantity - received]));
        const canReceive = canReceivePurchases && item.quantity !== null && !acknowledgedReceiptIds.has(item.id) && remaining! > 0 && ["ordered", "shipped", "delivered"].includes(item.orderStatus);
        return (
          <Fragment key={item.id}>
          <button className="ops-table ops-row materials-table editable-hover-target editable-hover-target-row" data-tutorial-target="edit-purchase-row" disabled={Boolean(item.sourceReference)} onClick={() => openEditPurchaseModal(item)} style={{ "--workspace-grid-template": PURCHASE_GRID_TEMPLATE } as CSSProperties} title={item.sourceReference ? `Source record: ${item.title}` : `Edit ${item.title}`} type="button">
            <ResourceRecordCell label="Item" name={item.title} photoUrl={part?.photoUrl} subtitle={`${item.quantity ?? "Quantity not listed"} · ${item.kind === "cots-goods" ? "COTS goods" : "Manufacturing service"}${item.sourceStatus ? ` · Source: ${item.sourceStatus}` : ""}`} />
            <ResourceRecordCell label="Procurement task" name={task?.title ?? (item.sourceReference ? "Historical source record" : "Missing procurement task")} subtitle={projectName} />
            <TableCell label="Vendor">{getPurchaseVendorName(item, context)}{quote?.amount ? <small>{formatCurrency(quote.amount.amount)} {quote.amount.currency ?? ""}</small> : null}</TableCell>
            <TableCell label="Qty">{item.quantity ?? "—"}</TableCell>
            <TableCell label="Approval" valueClassName="table-cell-pill"><span className={getStatusPillClassName(item.approvalStatus)}>{item.approvalStatus}</span></TableCell>
            <TableCell label="Order" valueClassName="table-cell-pill"><span className={getStatusPillClassName(item.orderStatus)}>{item.orderStatus}</span></TableCell>
            <TableCell label="Final">{finalCost}</TableCell>
            {item.sourceReference ? null : <EditableHoverIndicator />}
          </button>
          <div className="purchase-receipt-summary">
            {item.purchaseOrderNumber && <span>PO {item.purchaseOrderNumber}</span>}
            {item.trackingNumber && <span>Tracking {item.trackingNumber}</span>}
            <span>Received {received} of {item.quantity ?? "unknown quantity"}</span>
            <span>{remaining === null ? "Remaining unknown" : `${remaining} remaining`}</span>
            {receipts.length ? <span>Receipts: {receipts.map((receipt) => `${receipt.location} · ${receipt.quantity} · ${receipt.receivedAt ? new Date(receipt.receivedAt).toLocaleDateString() : "date not recorded"}`).join("; ")}</span> : <span>No receipts recorded</span>}
            {canReceive && <button className="secondary-action" type="button" onClick={() => onReceive(item)}>Receive</button>}
          </div>
          </Fragment>
        );
      })}
      {pagination.totalItems === 0 && (
        !bootstrap.purchaseItems.length ? (
          <WorkspaceEmptyState title="No purchases yet" reason="There are no purchase records in this project scope." />
        ) : (
          <WorkspaceEmptyState
            title={searchMatchCount === 0 ? "No purchases match your search" : "No purchases match these filters"}
            reason={searchMatchCount === 0
              ? "Try an item, task, vendor, PO number or tracking number."
              : "Check the project, person and purchase filters, including column selections."}
          >
            <ClearResultsButton onClick={onClearResults} />
          </WorkspaceEmptyState>
        )
      )}
      <PaginationControls label="purchases" onPageChange={pagination.setPage} onPageSizeChange={pagination.setPageSize} page={pagination.page} pageSize={pagination.pageSize} pageSizeOptions={pagination.pageSizeOptions} rangeEnd={pagination.rangeEnd} rangeStart={pagination.rangeStart} totalItems={pagination.totalItems} totalPages={pagination.totalPages} />
    </div>
  );
}
