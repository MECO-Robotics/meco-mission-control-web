import type { WorkspaceEditToastNotice } from "@/features/workspace/workspaceEditToastNotice";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { WorkspaceLoader } from "@/app/hooks/workspace/loader/useAppWorkspaceLoaderWorkspaceTypes";
import { EMPTY_BOOTSTRAP } from "@/features/workspace/shared/model/bootstrapDefaults";
import { useCatalogEditorLifecycle } from "./useCatalogEditorLifecycle";
import { materialTransactionRetry } from "./materialTransactionRetry";
import { createClientOperationId } from "@/lib/appUtils/clientOperationId";
import { useCallback, useState } from "react";
import { useCatalogDraftEditor } from "./useCatalogDraftEditor";
import { useCatalogRecordActions } from "./useCatalogRecordActions";

import { buildEmptyMaterialPayload } from "@/lib/appUtils/payloadBuilders";
import { materialToPayload } from "@/lib/appUtils/payloadConversions";
import { toErrorMessage } from "@/lib/appUtils/common";
import { createMaterialRecord, createMaterialTransactionRecord, deleteMaterialRecord, updateMaterialRecord } from "@/lib/auth/records/inventory";
import type { MaterialTransactionPayload } from "@/types/payloads";
import type { MaterialCategory } from "@/types/common";

export function useMaterialEditor({
  accountId, bootstrap, selectedProjectId, selectedSeasonId, notify,
  handleUnauthorized,
  loadWorkspace,
  setDataMessage,
}: {
  accountId: string | null;
  notify: (notice: WorkspaceEditToastNotice) => void;
  bootstrap: BootstrapPayload;
  selectedProjectId: string | null;
  selectedSeasonId: string | null;
  handleUnauthorized: () => void;
  loadWorkspace: WorkspaceLoader;
  setDataMessage: (message: string | null) => void;
}) {
  const { captureWorkspace, beginOperation, resetEditor, isSaving: isSavingMaterial, isDeleting: isDeletingMaterial } =
    useCatalogEditorLifecycle({ loadWorkspace, selectedProjectId, selectedSeasonId });
  const {
    modalMode: materialModalMode,
    activeRecordId: activeMaterialId,
    draft: materialDraft,
    setDraft: setMaterialDraft,
    openCreate: openCreateMaterialModal,
    openEdit: openEditMaterialModal,
    close: closeMaterialModal,
  } = useCatalogDraftEditor({
    bootstrapIsEmpty: bootstrap === EMPTY_BOOTSTRAP,
    makeCreateDraft: buildEmptyMaterialPayload,
    makeInitialDraft: buildEmptyMaterialPayload,
    records: bootstrap.materials,
    resetOperation: resetEditor,
    selectedProjectId,
    selectedSeasonId,
    toDraft: materialToPayload,
  });
  const { handleDelete: handleDeleteMaterial } = useCatalogRecordActions({
    activeRecordId: activeMaterialId,
    beginOperation,
    closeEditor: closeMaterialModal,
    deleteRecord: deleteMaterialRecord,
    handleUnauthorized,
    records: bootstrap.materials,
    setDataMessage,
  });
  const openCreateInventoryItem = useCallback((category?: MaterialCategory) => {
    openCreateMaterialModal();
    if (category) setMaterialDraft((current) => ({ ...current, category }));
  }, [openCreateMaterialModal, setMaterialDraft]);

  const handleMaterialSubmit = useCallback(async (milestone: React.FormEvent<HTMLFormElement>) => {
    milestone.preventDefault();
    if (!materialModalMode) return;
    const operation = beginOperation();
    if (!operation) return;
    setDataMessage(null);

    try {
      const payload = materialDraft;

      if (materialModalMode === "create") {
        await createMaterialRecord(payload, handleUnauthorized);
      } else if (materialModalMode === "edit" && activeMaterialId) {
        await updateMaterialRecord(activeMaterialId, payload, handleUnauthorized);
      }

      await operation.refresh();
      if (operation.isCurrent()) closeMaterialModal();
    } catch (error) {
      if (operation.isCurrent()) setDataMessage(toErrorMessage(error));
    } finally {
      operation.finish();
    }
  }, [activeMaterialId, closeMaterialModal, handleUnauthorized, beginOperation, materialDraft, materialModalMode, setDataMessage]);

  const [, updateRetry] = useState(0);
  const retry = activeMaterialId ? materialTransactionRetry(accountId, activeMaterialId) : null;
  let pendingMaterialTransaction: MaterialTransactionPayload | null = null;
  try {
    pendingMaterialTransaction = retry?.read() ?? null;
  } catch { /* The submit path reports inaccessible storage before sending a write. */ }
  const forgetMaterialTransaction = (operationId: string) => {
    try {
      retry?.remove(operationId);
      updateRetry((value) => value + 1);
    } catch (error) { setDataMessage(toErrorMessage(error)); }
  };
  const handleMaterialTransaction = async (draft: Omit<MaterialTransactionPayload, "operationId">, retryId?: string) => {
    if (!retry || !activeMaterialId || materialModalMode !== "edit") return false;
    const operation = beginOperation();
    if (!operation) return false;
    setDataMessage(null);

    try {
      const pending = retry.read();
      if (pending?.operationId !== retryId) {
        throw new Error("The previous stock movement changed. Check its status before starting another.");
      }
      const payload = pending ?? { ...draft, operationId: createClientOperationId() };
      if (!pending) retry.save(payload);
      const transaction = await createMaterialTransactionRecord(activeMaterialId, payload, handleUnauthorized);
      if (transaction?.operationId !== payload.operationId || transaction.materialId !== activeMaterialId) {
        throw new Error("Could not confirm the stock transaction. Retry to check its status.");
      }
      const refreshed = await operation.refresh();
      if (!operation.isCurrent()) return false;
      retry.remove(payload.operationId);
      notify({ title: "Stock transaction recorded", tone: refreshed ? "success" : "info",
        message: refreshed ? "The inventory ledger is up to date." : "Refresh the workspace to see the updated balance." });
      return true;
    } catch (error) {
      if (operation.isCurrent()) setDataMessage(toErrorMessage(error));
      return false;
    } finally {
      operation.finish();
    }
  };

  return {
    materialModalMode, activeMaterialId, materialDraft, setMaterialDraft, isSavingMaterial, isDeletingMaterial,
    closeMaterialModal,
    handleDeleteMaterial,
    handleMaterialSubmit,
    handleMaterialTransaction, pendingMaterialTransaction, forgetMaterialTransaction,
    refreshStock: () => captureWorkspace().refresh(), handleUnauthorized, inventoryAccountId: accountId,
    openCreateMaterialModal: openCreateInventoryItem,
    openEditMaterialModal,
  };
}
