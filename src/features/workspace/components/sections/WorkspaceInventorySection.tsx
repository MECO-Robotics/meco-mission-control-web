import { useSyncExternalStore } from "react";
import { getLocalWorkspaceMode, subscribeLocalWorkspace } from "@/lib/localWorkspace/session";
import { isDemoRobot } from "../../views/cad/viewer/demoAssembly";
import { MaterialsView } from "@/features/workspace/views/MaterialsView";
import { PartsView } from "@/features/workspace/views/PartsView";
import { PurchasesView } from "@/features/workspace/views/PurchasesView";
import { WorkspaceSectionPanel, WorkspaceSubPanel } from "../../WorkspaceContentPanelShells";
import type { WorkspaceContentPanelsViewProps } from "../workspaceContentPanelsViewTypes";

export function WorkspaceInventorySection(props: WorkspaceContentPanelsViewProps) {
  const localMode = useSyncExternalStore(subscribeLocalWorkspace, getLocalWorkspaceMode, () => null);
  const {
    bootstrap,
    receiptOperationScope,
    receiptViewScope,
    disablePanelAnimations = false,
    effectiveInventoryView,
    inventorySwipeDirection,
    isNonRobotProject,
    openCreateMaterialModal,
    openCreatePartInstanceModal,
    openCreatePartDefinitionModal,
    openCreatePurchaseModal,
    openEditMaterialModal,
    openEditPartDefinitionModal,
    openEditPurchaseModal,
    partDefinitionsById,
    mechanismsById,
    tabSwitchDirection,
    subsystemsById,
    activePersonFilter,
    canReceivePurchases,
    handleUnauthorized,
    loadWorkspace,
    setDataMessage,
  } = props;

  return (
    <WorkspaceSectionPanel
      disableAnimations={disablePanelAnimations}
      isActive={props.activeTab === "inventory"}
      tabSwitchDirection={tabSwitchDirection}
    >
      <WorkspaceSubPanel
        disableAnimations={disablePanelAnimations}
        isActive={effectiveInventoryView === "materials"}
        swipeDirection={inventorySwipeDirection}
      >
        <MaterialsView
          bootstrap={bootstrap}
          inventoryKind="materials"
          onReorder={openCreatePurchaseModal}
          onReviewOrder={openEditPurchaseModal}
          openCreateMaterialModal={openCreateMaterialModal}
          openEditMaterialModal={openEditMaterialModal}
        />
      </WorkspaceSubPanel>

      <WorkspaceSubPanel
        disableAnimations={disablePanelAnimations}
        isActive={effectiveInventoryView === "tools"}
        swipeDirection={inventorySwipeDirection}
      >
        <MaterialsView
          bootstrap={bootstrap}
          inventoryKind="tools"
          loanScope={receiptOperationScope}
          handleUnauthorized={handleUnauthorized}
          loadWorkspace={loadWorkspace}
          openCreateMaterialModal={openCreateMaterialModal}
          openEditMaterialModal={openEditMaterialModal}
        />
      </WorkspaceSubPanel>

      <WorkspaceSubPanel
        disableAnimations={disablePanelAnimations}
        isActive={!isNonRobotProject && (effectiveInventoryView === "parts" || effectiveInventoryView === "part-mappings")}
        swipeDirection={inventorySwipeDirection}
      >
        <PartsView
          openOccurrence={localMode && isDemoRobot(props.availableRobotProjects, props.selectedProjectId)
            ? cadOccurrenceId => props.onOpenDrilldownTarget({ tab: "cad", cadOccurrenceId }) : undefined}
          bootstrap={bootstrap}
          openCreatePartDefinitionModal={openCreatePartDefinitionModal}
          openEditPartDefinitionModal={openEditPartDefinitionModal}
          openCreatePartInstanceModal={openCreatePartInstanceModal}
          openEditPartInstanceModal={props.openEditPartInstanceModal}
          mechanismsById={mechanismsById}
          partDefinitionsById={partDefinitionsById}
          subsystemsById={subsystemsById}
        />
      </WorkspaceSubPanel>

      <WorkspaceSubPanel
        disableAnimations={disablePanelAnimations}
        isActive={effectiveInventoryView === "purchases"}
        swipeDirection={inventorySwipeDirection}
      >
        <PurchasesView
          activePersonFilter={activePersonFilter}
          bootstrap={bootstrap}
          receiptOperationScope={receiptOperationScope}
          receiptViewScope={receiptViewScope}
          openCreatePurchaseModal={openCreatePurchaseModal}
          openEditPurchaseModal={openEditPurchaseModal}
          canReceivePurchases={canReceivePurchases}
          handleUnauthorized={handleUnauthorized}
          loadWorkspace={loadWorkspace}
          setDataMessage={setDataMessage}
        />
      </WorkspaceSubPanel>
    </WorkspaceSectionPanel>
  );
}
