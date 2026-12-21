import { selectPurchaseVendor, orderOptions, purchaseLocked, purchaseTaskError } from "@/lib/purchaseTask";
import { useCallback, useRef, useState } from "react";

import { buildEmptyPurchasePayload } from "@/lib/appUtils/payloadBuilders";
import { purchaseToPayload } from "@/lib/appUtils/payloadConversions";
import { toErrorMessage } from "@/lib/appUtils/common";
import { submitPurchaseRequest, transitionPurchaseItemRecord } from "@/lib/auth/records/production";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { WorkspaceLoader } from "@/app/hooks/workspace/loader/useAppWorkspaceLoaderWorkspaceTypes";
import { EMPTY_BOOTSTRAP } from "@/features/workspace/shared/model/bootstrapDefaults";
import { useCatalogEditorLifecycle } from "./useCatalogEditorLifecycle";
import type { PurchaseItemPayload } from "@/types/payloads";
import type { MaterialRecord, PurchaseItemRecord } from "@/types/recordsInventory";
import { useCatalogDraftEditor } from "./useCatalogDraftEditor";

export function usePurchaseActions({ bootstrap, handleUnauthorized, loadWorkspace, setDataMessage, selectedProjectId, selectedSeasonId }: {
  bootstrap: BootstrapPayload;
  handleUnauthorized: () => void;
  loadWorkspace: WorkspaceLoader;
  setDataMessage: (message: string | null) => void;
  selectedProjectId: string | null;
  selectedSeasonId: string | null;
}) {
  const originalOrder = useRef<PurchaseItemRecord | null>(null);
  const [purchaseFinalCost, setPurchaseFinalCost] = useState("");
  const { beginOperation, resetEditor, isSaving: isSavingPurchase } =
    useCatalogEditorLifecycle({ loadWorkspace, selectedProjectId, selectedSeasonId });
  const {
    acknowledgeCreate,
    modalMode: purchaseModalMode,
    activeRecordId: activePurchaseId,
    draft: purchaseDraft,
    setDraft: setPurchaseDraft,
    openCreate: openCreatePurchaseModal,
    openEdit: openEditPurchaseModal,
    close: closePurchaseModal,
  } = useCatalogDraftEditor({
    bootstrapIsEmpty: bootstrap === EMPTY_BOOTSTRAP,
    makeCreateDraft: buildEmptyPurchasePayload,
    makeInitialDraft: buildEmptyPurchasePayload,
    records: bootstrap.purchaseItems,
    resetOperation: resetEditor,
    selectedProjectId,
    selectedSeasonId,
    toDraft: purchaseToPayload,
  });
  const openCreatePurchaseModalAndResetFinalCost = useCallback((material?: MaterialRecord, plannedQuantity?: number) => {
    originalOrder.current = null;
    openCreatePurchaseModal();
    if (material) {
      const quantity = plannedQuantity ?? null;
      const vendor = bootstrap.vendors.find(row => !row.isArchived && row.id === material.preferredVendorId);
      setPurchaseDraft(current => {
        const draft = { ...current, materialId: material.id, title: `Reorder ${material.name}`, quantity };
        return vendor ? selectPurchaseVendor(draft, vendor.id, null) : draft;
      });
    }
    setPurchaseFinalCost("");
  }, [bootstrap.vendors, openCreatePurchaseModal, setPurchaseDraft]);

  const openEditPurchaseModalAndSetFinalCost = useCallback((item: PurchaseItemRecord) => {
    originalOrder.current = item;
    openEditPurchaseModal(item);
    setPurchaseFinalCost(item.finalCost ? String(item.finalCost.amount) : "");
  }, [openEditPurchaseModal]);

  const handlePurchaseSubmit = useCallback(async (milestone: React.FormEvent<HTMLFormElement>) => {
    milestone.preventDefault();
    if (!purchaseModalMode) return;
    const operation = beginOperation();
    if (!operation) return;
    setDataMessage(null);

    try {
      const title = purchaseDraft.title.trim();
      if (title.length < 3) {
        setDataMessage("Enter a purchase title with at least three characters.");
        return;
      }
      if (purchaseModalMode === "create") {
        const task = bootstrap.tasks.find((candidate) => candidate.id === purchaseDraft.taskId);
        const taskError = task ? purchaseTaskError(purchaseDraft.kind, task, bootstrap) : "Choose the Kanban Task that represents this procurement work.";
        if (taskError) {
          setDataMessage(taskError);
          return;
        }
      }

      const trackingUrl = purchaseDraft.trackingUrl?.trim() || null;
      if (trackingUrl && !/^https?:\/\//i.test(trackingUrl)) {
        setDataMessage("Enter an HTTP or HTTPS tracking URL.");
        return;
      }
      const payload: PurchaseItemPayload = {
        ...purchaseDraft,
        trackingUrl, trackingNumber: purchaseDraft.trackingNumber?.trim() || null,
        title,
        approvalStatus: "pending", approvedById: null, approvedAt: null,
        orderStatus: "not-ordered", purchaseOrderNumber: null, finalCost: null, orderedAt: null, deliveredAt: null,
      };

      const desiredFinalCost = purchaseFinalCost.trim().length > 0
        ? { amount: Number(purchaseFinalCost), currency: purchaseDraft.finalCost ? purchaseDraft.finalCost.currency : "USD" }
        : null;
      if (desiredFinalCost && (!Number.isFinite(desiredFinalCost.amount) || desiredFinalCost.amount < 0)) {
        setDataMessage("Final cost must be a nonnegative number.");
        return;
      }
      const original = originalOrder.current;
      const { orderStatus, purchaseOrderNumber, approvalStatus } = purchaseDraft;
      const current = original?.orderStatus ?? "not-ordered";
      if (!orderOptions(current, approvalStatus === "approved").includes(orderStatus)) {
        setDataMessage("Choose a valid next order status.");
        return;
      }
      const changes: Parameters<typeof transitionPurchaseItemRecord>[1] = {};
      if ((original?.purchaseOrderNumber ?? null) !== purchaseOrderNumber) changes.purchaseOrderNumber = purchaseOrderNumber;
      if ((original?.finalCost?.amount ?? null) !== (desiredFinalCost?.amount ?? null)) changes.finalCost = desiredFinalCost;
      if (current !== orderStatus || Object.keys(changes).length) changes.orderStatus = orderStatus;
      if (original && purchaseLocked(original)) {
        for (const field of ["trackingNumber", "trackingUrl", "expectedDeliveryDate"] as const) {
          if (original[field] !== payload[field]) changes[field] = payload[field];
        }
        if (Object.keys(changes).length) await transitionPurchaseItemRecord(original.id, changes, handleUnauthorized);
      } else {
        const review = {
          decision: approvalStatus === "pending" ? undefined : approvalStatus,
          transition: Object.keys(changes).length ? changes : undefined,
        };
        if (original) {
          const fields = ["title", "quantity", "quotes", "selectedQuoteId", "partDefinitionId", "materialId",
            "trackingNumber", "trackingUrl", "expectedDeliveryDate"] as const;
          const edits = Object.fromEntries(fields.filter(key => JSON.stringify(original[key] ?? null) !== JSON.stringify(payload[key] ?? null))
            .map(key => [key, payload[key]]));
          await submitPurchaseRequest({ ...edits, expected: original, ...review }, handleUnauthorized);
        } else {
          const saved = await submitPurchaseRequest({ ...payload, ...review }, handleUnauthorized);
          if (operation.isCurrent()) {
            originalOrder.current = saved;
            acknowledgeCreate(saved.id);
          }
        }
      }
      await operation.refresh();
      if (operation.isCurrent()) closePurchaseModal();
    } catch (error) {
      if (operation.isCurrent()) await operation.refresh();
      if (operation.isCurrent()) setDataMessage(toErrorMessage(error));
    } finally {
      operation.finish();
    }
  }, [bootstrap, closePurchaseModal, handleUnauthorized, purchaseDraft, purchaseFinalCost, purchaseModalMode, setDataMessage, beginOperation, acknowledgeCreate]);

  return {
    purchaseModalMode,
    activePurchaseId,
    purchaseDraft,
    purchaseFinalCost,
    setPurchaseDraft,
    isSavingPurchase,
    setPurchaseFinalCost,
    closePurchaseModal,
    handlePurchaseSubmit,
    openCreatePurchaseModal: openCreatePurchaseModalAndResetFinalCost,
    openEditPurchaseModal: openEditPurchaseModalAndSetFinalCost,
  };
}
