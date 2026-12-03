import { useState } from "react";
import { OutreachEvidenceDialog } from "../../views/outreach/OutreachEvidenceDialog";
import { ArtifactInventoryView } from "@/features/workspace/views/ArtifactInventoryView";
import { WorkspaceSectionPanel } from "../../WorkspaceContentPanelShells";
import type { WorkspaceContentPanelsViewProps } from "../workspaceContentPanelsViewTypes";

const DOCUMENT_ARTIFACT_KINDS = ["document", "nontechnical"] as const;

export function WorkspaceDocumentsSection(props: WorkspaceContentPanelsViewProps) {
  const [openProject, setOpenProject] = useState("");
  const project = props.selectedProject;
  return (
    <WorkspaceSectionPanel disableAnimations={props.disablePanelAnimations} isActive={props.activeTab === "documents"} tabSwitchDirection={props.tabSwitchDirection}>
      {project?.projectType === "outreach" && openProject === project.id &&
        <OutreachEvidenceDialog key={project.id} projectId={project.id} onUnauthorized={props.handleUnauthorized} onClose={() => setOpenProject("")} />}
      <ArtifactInventoryView
        onOpenOutreach={project?.projectType === "outreach" ? () => setOpenProject(project.id) : undefined}
        artifacts={props.artifacts}
        createKind="document"
        kinds={DOCUMENT_ARTIFACT_KINDS}
        openCreateArtifactModal={props.openCreateArtifactModal}
        openEditArtifactModal={props.openEditArtifactModal}
        title="Documents"
      />
    </WorkspaceSectionPanel>
  );
}
