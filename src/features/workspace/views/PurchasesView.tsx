import { indexRecordsById } from "@/lib/recordIds";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import type { BootstrapPayload } from "@/types/bootstrap";
import type { PurchaseItemRecord } from "@/types/recordsInventory";
import { WorkspaceTopbarAddMenu } from "@/features/workspace/shared/ui";
import { SlipDialog, type SlipLines } from "./purchases/SlipDialog";
import { useWorkspacePagination } from "@/features/workspace/shared/table/workspaceTableChrome";
import { filterSelectionIncludes, filterSelectionMatchesTaskPeople, useFilterChangeMotionClass } from "@/features/workspace/shared/filters/workspaceFilterUtils";
import type { FilterSelection } from "@/features/workspace/shared/filters/workspaceFilterUtils";
import { WORKSPACE_PANEL_CLASS } from "@/features/workspace/shared/model/workspaceTypes";
import { getResourceFilterOptions } from "@/features/workspace/shared/resourceList/resourceListModel";
import type { ResourceSortDirection } from "@/features/workspace/shared/resourceList/ResourceColumnHeader";
import { PURCHASE_COLUMNS, filterPurchaseItems, getPurchaseFilterValue, getPurchaseVendorName, searchPurchases, sortPurchaseItems, type PurchaseColumn, type PurchaseColumnFilters, type PurchaseListContext } from "./purchases/purchaseListModel";
import { PurchaseFiltersToolbar } from "./purchases/PurchaseFiltersToolbar";
import { PurchaseTable } from "./purchases/PurchaseTable";
import { ModalDialog } from "@/components/ModalDialog";
import { receivePurchaseItemRecord } from "@/lib/auth/records/production";
import { createClientOperationId } from "@/lib/appUtils/clientOperationId";
import { createStableReceiptOperation, receiptPreview, persistReceiptOperation, receiptOperationStorageKey, reconcileAcknowledgedReceiptOperation, reconcilePendingReceiptOperation, restoreReceiptOperation, submitPersistedPurchaseReceipt, receiptBalance } from "./purchases/submitPurchaseReceipt";

interface PurchasesViewProps {
  activePersonFilter: FilterSelection;
  bootstrap: BootstrapPayload;
  receiptOperationScope?: string;
  receiptViewScope?: string;
  openCreatePurchaseModal: () => void;
  openEditPurchaseModal: (item: PurchaseItemRecord) => void;
  canReceivePurchases?: boolean;
  handleUnauthorized?: () => void;
  loadWorkspace?: () => Promise<unknown>;
  setDataMessage?: (message: string | null) => void;
}

function getReceiptStorage() {
  try { return globalThis.localStorage; } catch { return undefined; }
}

export function PurchasesView({ activePersonFilter, bootstrap, receiptOperationScope = "local-anonymous", receiptViewScope = "", openCreatePurchaseModal, openEditPurchaseModal, canReceivePurchases = false, handleUnauthorized, loadWorkspace, setDataMessage }: PurchasesViewProps) {
  const [search, setSearch] = useState("");
  const [project, setProject] = useState<FilterSelection>([]);
  const [orderStatus, setOrderStatus] = useState<FilterSelection>([]);
  const [vendor, setVendor] = useState<FilterSelection>([]);
  const [approval, setApproval] = useState<FilterSelection>([]);
  const [columnFilters, setColumnFilters] = useState<PurchaseColumnFilters>({});
  const [sortField, setSortField] = useState<PurchaseColumn>("item");
  const [sortDirection, setSortDirection] = useState<ResourceSortDirection>("ascending");
  const [slip, setSlip] = useState<SlipLines | null>(null);
  const [receivingId, setReceivingId] = useState<string | null>(null);
  const receivingItem = bootstrap.purchaseItems.find(item => item.id === receivingId) ?? null;
  const [receiptQuantity, setReceiptQuantity] = useState("1");
  const [packSize, setPackSize] = useState<string | null>(null);
  const [locationOverride, setReceiptLocation] = useState<string | null>(null);
  const [receiptOutcomeUnknown, setReceiptOutcomeUnknown] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [receiptStorageBlocked, setReceiptStorageBlocked] = useState(false);
  const [isReceiving, setIsReceiving] = useState(false);
  const [acknowledgedReceiptIds, setAcknowledgedReceiptIds] = useState(() => new Set(bootstrap.purchaseItems.filter((item) => reconcileAcknowledgedReceiptOperation(getReceiptStorage(), receiptOperationScope, item.id, item.receipts)).map((item) => item.id)));
  const bootstrapRef = useRef(bootstrap);
  const [receiptOperations] = useState(() => new Map<string, ReturnType<typeof createStableReceiptOperation>>());
  const receiptWriteLocks = useRef(new Set<string>());
  const dialogGeneration = useRef(0);
  const receivingItemRef = useRef(receivingItem);
  const receiptScopeRef = useRef(receiptOperationScope);
  const receiptViewScopeRef = useRef(receiptViewScope);
  const receiptScopeChanged = receiptScopeRef.current !== receiptOperationScope;
  const receiptViewScopeChanged = receiptViewScopeRef.current !== receiptViewScope;
  if (receiptScopeChanged) {
    receiptScopeRef.current = receiptOperationScope;
    dialogGeneration.current += 1;
  }
  if (receiptViewScopeChanged) {
    receiptViewScopeRef.current = receiptViewScope;
    dialogGeneration.current += 1;
  }
  receivingItemRef.current = receivingItem;
  useEffect(() => {
    if (!receiptScopeChanged) return;
    receiptOperations.clear();
    setSlip(null);
    setReceivingId(null);
    receivingItemRef.current = null;
    setReceiptOutcomeUnknown(false);
    setReceiptStorageBlocked(false);
    setReceiptError(null);
    setIsReceiving(false);
    setAcknowledgedReceiptIds(new Set(bootstrap.purchaseItems.filter((item) => reconcileAcknowledgedReceiptOperation(getReceiptStorage(), receiptOperationScope, item.id, item.receipts)).map((item) => item.id)));
  }, [bootstrap.purchaseItems, receiptOperationScope, receiptOperations, receiptScopeChanged]);
  useEffect(() => {
    if (!receiptViewScopeChanged) return;
    setSlip(null);
    setReceivingId(null);
    receivingItemRef.current = null;
    setReceiptOutcomeUnknown(false);
    setReceiptStorageBlocked(false);
    setReceiptError(null);
    setIsReceiving(false);
  }, [receiptViewScope, receiptViewScopeChanged]);
  const clearSavedReceiptOperation = (scope: string, itemId: string) => {
    try { getReceiptStorage()?.removeItem(receiptOperationStorageKey(scope, itemId)); } catch { /* The request outcome is already confirmed. */ }
  };
  const operationMapKey = (scope: string, itemId: string) => `${scope}\u0000${itemId}`;
  bootstrapRef.current = bootstrap;
  useEffect(() => {
    const ids = new Set(bootstrap.purchaseItems.filter((item) => reconcileAcknowledgedReceiptOperation(getReceiptStorage(), receiptOperationScope, item.id, item.receipts)).map((item) => item.id));
    setAcknowledgedReceiptIds((current) => current.size === ids.size && [...current].every((id) => ids.has(id)) ? current : ids);
  }, [bootstrap.purchaseItems, receiptOperationScope]);
  useEffect(() => {
    const reconciledItems = bootstrap.purchaseItems.filter((item) => reconcilePendingReceiptOperation(getReceiptStorage(), receiptOperationScope, item.id, item.receipts));
    if (!reconciledItems.length) return;
    reconciledItems.forEach((item) => receiptOperations.delete(operationMapKey(receiptOperationScope, item.id)));
    if (receivingItem && reconciledItems.some((item) => item.id === receivingItem.id) && receiptScopeRef.current === receiptOperationScope) {
      setReceivingId(null);
      setReceiptOutcomeUnknown(false);
      setReceiptError(null);
      setIsReceiving(false);
    }
  }, [bootstrap.purchaseItems, receiptOperationScope, receiptOperations, receivingItem]);
  const context = useMemo<PurchaseListContext>(() => ({
    tasksById: indexRecordsById(bootstrap.tasks),
    vendorsById: indexRecordsById(bootstrap.vendors),
  }), [bootstrap.tasks, bootstrap.vendors]);

  const uniqueVendors = useMemo(() => getResourceFilterOptions(bootstrap.vendors.filter((item) => !item.isArchived).map((item) => item.name)), [bootstrap.vendors]);
  const columnOptions = useMemo(() => Object.fromEntries(PURCHASE_COLUMNS.map(({ field }) => [
    field, getResourceFilterOptions(bootstrap.purchaseItems.map(item => getPurchaseFilterValue(item, field, context))),
  ])), [bootstrap.purchaseItems, context]) as Record<PurchaseColumn, Array<{ id: string; name: string }>>;

  const sorted = useMemo(
    () => sortPurchaseItems(bootstrap.purchaseItems, sortField, sortDirection, context),
    [bootstrap.purchaseItems, context, sortDirection, sortField],
  );
  const matches = useMemo(() => searchPurchases(sorted, search, context), [sorted, search, context]);
  const filtered = useMemo(() => {
    const purchaseItems = matches.filter((item) => {
      const task = item.taskId ? context.tasksById[item.taskId] : undefined;
      return filterSelectionIncludes(project, task?.projectId ?? item.projectId ?? null) &&
        filterSelectionIncludes(orderStatus, item.orderStatus) &&
        (!vendor.length || filterSelectionIncludes(vendor, getPurchaseVendorName(item, context))) &&
        filterSelectionIncludes(approval, item.approvalStatus) &&
        (!activePersonFilter.length || (task !== undefined && filterSelectionMatchesTaskPeople(activePersonFilter, task)));
    });
    return filterPurchaseItems(purchaseItems, columnFilters, context);
  }, [activePersonFilter, approval, columnFilters, context, matches, orderStatus, project, vendor]);
  const pagination = useWorkspacePagination(filtered);
  const filters = [approval, orderStatus, project, vendor, ...Object.values(columnFilters)];
  const filterMotionClass = useFilterChangeMotionClass([activePersonFilter, ...filters, search]);
  const activeFilterCount = filters.filter(value => value.length > 0).length;
  function clearFilters() {
    setApproval([]);
    setOrderStatus([]);
    setProject([]);
    setVendor([]);
    setColumnFilters({});
  }
  function clearResults() {
    clearFilters();
    setSearch("");
  }
  const setColumnFilter = (field: PurchaseColumn, value: FilterSelection) => setColumnFilters((current) => ({ ...current, [field]: value }));
  const handleSort = (field: string) => {
    const column = field as PurchaseColumn;
    if (column === sortField) setSortDirection((current) => current === "ascending" ? "descending" : "ascending");
    else { setSortField(column); setSortDirection("ascending"); }
  };
  const closeReceiptDialog = () => {
    dialogGeneration.current += 1;
    receivingItemRef.current = null;
    setReceivingId(null);
    setReceiptOutcomeUnknown(false);
    setReceiptError(null);
    setReceiptStorageBlocked(false);
    setIsReceiving(false);
  };
  const openReceipt = (item: PurchaseItemRecord, suggestedQuantity?: string) => {
    dialogGeneration.current += 1;
    const storage = getReceiptStorage();
    if (reconcileAcknowledgedReceiptOperation(storage, receiptOperationScope, item.id, item.receipts)) {
      setAcknowledgedReceiptIds((current) => new Set(current).add(item.id));
      return;
    }
    const mapKey = operationMapKey(receiptOperationScope, item.id);
    let operation = receiptOperations.get(mapKey);
    let invalidSavedOperation = false;
    if (!operation) {
      const restored = restoreReceiptOperation(storage, receiptOperationScope, item.id);
      invalidSavedOperation = restored.kind === "invalid";
      operation = createStableReceiptOperation(createClientOperationId, restored.kind === "valid" ? { payload: restored.payload, outcomeUnknown: true } : undefined);
      receiptOperations.set(mapKey, operation);
    }
    const savedPayload = operation.currentPayload();
    const { remaining } = receiptBalance(item);
    setReceiptQuantity(savedPayload ? String(savedPayload.quantity) : suggestedQuantity ?? String(Math.min(1, remaining ?? 1)));
    setPackSize(null);
    setReceiptLocation(savedPayload?.location ?? null);
    setReceiptStorageBlocked(invalidSavedOperation);
    setReceiptOutcomeUnknown(operation.isOutcomeUnknown() || invalidSavedOperation);
    setReceiptError(invalidSavedOperation
      ? "Saved receipt details could not be read. Check the purchase history before trying again."
      : operation.isOutcomeUnknown() ? "We couldn't confirm whether this receipt was recorded. Choose Check again to confirm it safely with the same details." : null);
    receivingItemRef.current = item;
    setReceivingId(item.id);
    setIsReceiving(receiptWriteLocks.current.has(mapKey));
  };
  const preview = receivingItem ? receiptPreview(receivingItem, bootstrap.materials, receiptQuantity, packSize) : null;
  const receiptLocation = locationOverride ?? preview?.stock?.location ?? "";
  const submitReceipt = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canReceivePurchases || !receivingItem || !preview || isReceiving || acknowledgedReceiptIds.has(receivingItem.id)) return;
    const { quantity, valid, discrete, remaining } = preview;
    const location = receiptLocation.trim();
    if (receiptStorageBlocked || remaining === null || !location || location.length > 200) return;
    if (!valid && !receiptOutcomeUnknown) {
      setReceiptError(discrete ? "Enter whole units within the remaining quantity." :
        "Enter a positive quantity within the remaining balance, using at most 12 decimal places.");
      return;
    }
    const mapKey = operationMapKey(receiptOperationScope, receivingItem.id);
    if (receiptWriteLocks.current.has(mapKey)) return;
    const receiptOperation = receiptOperations.get(mapKey) ?? createStableReceiptOperation(createClientOperationId);
    receiptOperations.set(mapKey, receiptOperation);
    const operation = receiptOperation.payloadFor(quantity, location);
    const retryingUnknownOutcome = receiptOperation.isOutcomeUnknown();
    const submittedReceiptScope = receiptOperationScope;
    const submittedViewScope = receiptViewScope;
    const submittedEditorGeneration = dialogGeneration.current;
    const isCurrentScope = () => receiptScopeRef.current === submittedReceiptScope;
    const isCurrentReceipt = () => isCurrentScope() && receiptViewScopeRef.current === submittedViewScope && receivingItemRef.current?.id === receivingItem.id;
    const isCurrentEditor = () => isCurrentReceipt() && dialogGeneration.current === submittedEditorGeneration && receiptViewScopeRef.current === submittedViewScope;
    receiptWriteLocks.current.add(mapKey);
    setIsReceiving(true);
    setReceiptLocation(operation.location);
    setReceiptOutcomeUnknown(false);
    const outcome = await submitPersistedPurchaseReceipt({
      storage: getReceiptStorage(),
      scope: receiptOperationScope,
      itemId: receivingItem.id,
      payload: operation,
      write: () => receivePurchaseItemRecord(receivingItem.id, operation, handleUnauthorized),
      acknowledge: () => {
        receiptOperations.delete(mapKey);
        persistReceiptOperation(getReceiptStorage(), receiptOperationScope, receivingItem.id, operation, "acknowledged");
        if (isCurrentScope()) setAcknowledgedReceiptIds((current) => new Set(current).add(receivingItem.id));
        if (isCurrentEditor()) {
          setSlip(current => current?.length === 1 ? null : current);
          closeReceiptDialog();
        }
      },
      refresh: () => isCurrentScope() ? loadWorkspace?.() ?? Promise.resolve() : Promise.resolve(),
      hasReceipt: () => bootstrapRef.current.purchaseItems.find((item) => item.id === receivingItem.id)?.receipts?.some((receipt) => receipt.operationId === operation.operationId) ?? false,
      retainUnknownOnRejection: retryingUnknownOutcome,
      reportError: (message) => {
        if (isCurrentReceipt()) {
          setReceiptError(message);
          setDataMessage?.(message);
        } else if (isCurrentScope() && !receivingItemRef.current) {
          setDataMessage?.(message);
        }
      },
    });
    if (outcome === "not-sent") {
      if (!retryingUnknownOutcome) receiptOperation.reset();
      if (isCurrentReceipt()) {
        setIsReceiving(false);
        setReceiptOutcomeUnknown(retryingUnknownOutcome);
        setReceiptError("We couldn't save this receipt safely. Check your browser storage settings and try again.");
      }
      receiptWriteLocks.current.delete(mapKey);
      return;
    }
    if (outcome === "unknown") receiptOperation.markOutcomeUnknown();
    if (outcome === "rejected" || outcome === "location-rejected") {
      if (outcome === "location-rejected" && isCurrentReceipt()) setReceiptLocation(null);
      receiptOperation.reset();
      clearSavedReceiptOperation(receiptOperationScope, receivingItem.id);
    }
    if (isCurrentReceipt()) {
      setReceiptOutcomeUnknown(outcome === "unknown");
      setIsReceiving(false);
    }
    receiptWriteLocks.current.delete(mapKey);
  };

  const receiptAlreadyRecorded = receivingItem !== null && acknowledgedReceiptIds.has(receivingItem.id);
  const locked = isReceiving || receiptOutcomeUnknown || receiptStorageBlocked || receiptAlreadyRecorded;
  const beginNewReceiptOperation = () => {
    if (receivingItem) {
      receiptOperations.get(operationMapKey(receiptOperationScope, receivingItem.id))?.reset();
      clearSavedReceiptOperation(receiptOperationScope, receivingItem.id);
    }
    setReceiptError(null);
  };

  return (
    <section className={`panel dense-panel ${WORKSPACE_PANEL_CLASS}`}>
      <PurchaseFiltersToolbar activeFilterCount={activeFilterCount} onClearFilters={clearFilters} approval={approval} bootstrap={bootstrap} search={search} setApproval={setApproval} setSearch={setSearch} setOrderStatus={setOrderStatus} setProject={setProject} setVendor={setVendor} orderStatus={orderStatus} project={project} uniqueVendors={uniqueVendors} vendor={vendor} sortField={sortField} sortDirection={sortDirection} onSortFieldChange={(field) => setSortField(field as PurchaseColumn)} onSortDirectionChange={setSortDirection} />
      <WorkspaceTopbarAddMenu actions={[
        { label: "Add purchase", onSelect: openCreatePurchaseModal },
        ...(canReceivePurchases ? [{ label: "Scan packing slip", onSelect: () => setSlip([]) }] : []),
      ]} ariaLabel="Add purchase" title="Add purchase" tutorialTarget="create-purchase-button" />
      <PurchaseTable onClearResults={activeFilterCount || search.trim() ? clearResults : undefined} bootstrap={bootstrap} filterMotionClass={filterMotionClass} searchMatchCount={matches.length} context={context} openEditPurchaseModal={openEditPurchaseModal} canReceivePurchases={canReceivePurchases} onReceive={openReceipt} acknowledgedReceiptIds={acknowledgedReceiptIds} pagination={pagination} columnFilters={columnFilters} columnOptions={columnOptions} setColumnFilter={setColumnFilter} sortField={sortField} sortDirection={sortDirection} onSort={handleSort} />
      {slip && !receivingItem && canReceivePurchases && !receiptScopeChanged && !receiptViewScopeChanged &&
        <SlipDialog materials={bootstrap.materials} lines={slip} onLines={setSlip} items={bootstrap.purchaseItems} acknowledged={acknowledgedReceiptIds} onReceive={openReceipt} onClose={() => setSlip(null)} />}
      {receivingItem && preview && canReceivePurchases ? <ModalDialog label={`Receive ${receivingItem.title}`} onClose={closeReceiptDialog} dismissOnBackdrop><form className="modal-card stock-dialog" onSubmit={submitReceipt}>
        <div className="panel-header compact-header"><h2>Receive {receivingItem.title}</h2><button className="secondary-action" type="button" onClick={closeReceiptDialog}>Close</button></div>
        {preview.stock && <>
          <p>{preview.stock.name} · {preview.remaining ?? "Unknown"} {preview.unit} remaining on order</p>
          <label><input type="checkbox" disabled={locked} checked={packSize !== null} onChange={event => {
            setPackSize(event.target.checked ? "" : null);
            setReceiptQuantity("");
            beginNewReceiptOperation();
          }} /> Count full packs</label>
        </>}
        <label className="field"><span>{packSize === null ? `Quantity received (${preview.unit})` : "Packs received"}</span>
          <input autoFocus disabled={locked || preview.remaining === null} min={preview.discrete || packSize !== null ? 1 : undefined}
            max={Math.min(1000, preview.remaining ?? 0)} step={preview.discrete || packSize !== null ? "1" : "any"}
            required type="number" value={receiptQuantity} onChange={event => { setReceiptQuantity(event.target.value); beginNewReceiptOperation(); }} />
        </label>
        {packSize !== null && <label className="field"><span>Units per pack ({preview.unit})</span>
          <input disabled={locked} type="number" min="1" max="1000" step="1" required value={packSize}
            onChange={event => { setPackSize(event.target.value); beginNewReceiptOperation(); }} />
        </label>}
        {preview.stock && !locked && <p role="status">
          {preview.valid ? <>
            Receive {preview.quantity} {preview.unit} · {preview.outstanding} remaining after receipt<br />
            {preview.after === null ? "On-hand count unknown" : <>On hand {preview.stock.onHandQuantity} → {preview.after} {preview.unit}</>}
          </> : preview.discrete && Number.isFinite(preview.quantity) && !Number.isInteger(preview.quantity)
            ? "Enter a whole number for this stock item."
            : Number.isFinite(preview.quantity) && preview.quantity > 0
            ? `Check ${preview.quantity} ${preview.unit} against the remaining order and 1,000 unit limit.`
            : "Enter the received quantity to preview stock."}
        </p>}
        <label className="field"><span>Location</span><input disabled={locked} maxLength={200} required value={receiptLocation} onChange={(event) => { setReceiptLocation(event.target.value); beginNewReceiptOperation(); }} /></label>
        {receiptError ? <p role="alert">{receiptError}</p> : null}
        {receiptOutcomeUnknown ? <p>These details are held so Check again can confirm the delivery safely.</p> : null}
        {receiptAlreadyRecorded ? <p role="status">This receipt was accepted. Refresh the purchase history before recording another delivery.</p> : null}
        <div className="modal-actions"><button className="secondary-action" type="button" onClick={closeReceiptDialog}>Cancel</button><button className="primary-action" disabled={isReceiving || receiptStorageBlocked || receiptAlreadyRecorded || (!preview.valid && !receiptOutcomeUnknown) || !receiptLocation.trim()} type="submit">{isReceiving ? "Receiving…" : receiptOutcomeUnknown ? "Check again" : "Record receipt"}</button></div>
      </form></ModalDialog> : null}
    </section>
  );
}
