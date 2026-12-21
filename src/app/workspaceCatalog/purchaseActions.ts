import { purchaseLocked, purchaseTaskError } from "@/lib/purchaseTask";
import { useCallback, useState } from "react";

import { buildEmptyPurchasePayload } from "@/lib/appUtils/payloadBuilders";
import { purchaseToPayload } from "@/lib/appUtils/payloadConversions";
import { toErrorMessage } from "@/lib/appUtils/common";
import { createPurchaseItemRecord, updatePurchaseItemRecord, transitionPurchaseItemRecord, approvePurchaseItemRecord } from "@/lib/auth/records/production";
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
  const openCreatePurchaseModalAndResetFinalCost = useCallback((material?: MaterialRecord) => {
    openCreatePurchaseModal();
    if (material && material.reorderPoint !== null && material.onHandQuantity !== null) {
      const deficit = Number((material.reorderPoint - material.onHandQuantity).toFixed(12));
      setPurchaseDraft(current => ({ ...current, materialId: material.id, title: `Reorder ${material.name}`, quantity: Math.max(1, deficit) }));
    }
    setPurchaseFinalCost("");
  }, [openCreatePurchaseModal, setPurchaseDraft]);

  const openEditPurchaseModalAndSetFinalCost = useCallback((item: PurchaseItemRecord) => {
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

      const payload: PurchaseItemPayload = {
        ...purchaseDraft,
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
      const existing = bootstrap.purchaseItems.find(item => item.id === activePurchaseId);
      let saved: PurchaseItemRecord;
      if (purchaseModalMode === "create") {
        saved = await createPurchaseItemRecord(payload, handleUnauthorized);
        if (operation.isCurrent()) acknowledgeCreate(saved.id);
      } else if (existing && purchaseLocked(existing)) {
        saved = existing;
      } else if (activePurchaseId) {
        const commercial: Partial<PurchaseItemPayload> = { ...payload };
        for (const field of ["taskId", "kind", "approvalStatus", "approvedById", "approvedAt", "orderStatus", "purchaseOrderNumber", "finalCost", "orderedAt", "deliveredAt"] as const) delete commercial[field];
        if (commercial.quantity === null) delete commercial.quantity;
        saved = await updatePurchaseItemRecord(activePurchaseId, commercial, handleUnauthorized);
      } else return;
      try {
        if (saved.approvalStatus !== purchaseDraft.approvalStatus) saved = await approvePurchaseItemRecord(saved.id, purchaseDraft.approvalStatus, handleUnauthorized);
        if (saved.orderStatus !== purchaseDraft.orderStatus || saved.purchaseOrderNumber !== purchaseDraft.purchaseOrderNumber || JSON.stringify(saved.finalCost) !== JSON.stringify(desiredFinalCost)) {
          saved = await transitionPurchaseItemRecord(saved.id, { orderStatus: purchaseDraft.orderStatus, finalCost: desiredFinalCost, purchaseOrderNumber: purchaseDraft.purchaseOrderNumber }, handleUnauthorized);
        }
      } catch (error) {
        await operation.refresh();
        throw error;
      }
      if (operation.isCurrent()) setPurchaseDraft(purchaseToPayload(saved));

      await operation.refresh();
      if (operation.isCurrent()) closePurchaseModal();
    } catch (error) {
      if (operation.isCurrent()) setDataMessage(toErrorMessage(error));
    } finally {
      operation.finish();
    }
  }, [activePurchaseId, bootstrap, closePurchaseModal, handleUnauthorized, purchaseDraft, purchaseFinalCost, purchaseModalMode, setDataMessage, beginOperation, acknowledgeCreate, setPurchaseDraft]);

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
