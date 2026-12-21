import { documentTargets } from "../../views/artifacts/artifactInventoryModel";
import { SponsorAgreementsDialog } from "../../views/sponsors/SponsorAgreementsDialog";
import { GrantApplicationsDialog } from "../../views/grants/GrantApplicationsDialog";
import { useMemo, useState } from "react";
import { OutreachEvidenceDialog } from "../../views/outreach/OutreachEvidenceDialog";
import { ArtifactInventoryView } from "@/features/workspace/views/ArtifactInventoryView";
import { WorkspaceSectionPanel } from "../../WorkspaceContentPanelShells";
import type { WorkspaceContentPanelsViewProps } from "../workspaceContentPanelsViewTypes";

export function WorkspaceDocumentsSection(props: WorkspaceContentPanelsViewProps) {
  const [openProject, setOpenProject] = useState("");
  const [grantProject, setGrantProject] = useState("");
  const [sponsorProject, setSponsorProject] = useState("");
  const project = props.selectedProject;
  const targets = useMemo(() => documentTargets(props.bootstrap), [props.bootstrap]);
  return (
    <WorkspaceSectionPanel disableAnimations={props.disablePanelAnimations} isActive={props.activeTab === "documents"} tabSwitchDirection={props.tabSwitchDirection}>
      {project?.projectType === "outreach" && openProject === project.id &&
        <OutreachEvidenceDialog milestones={props.bootstrap.milestones} key={project.id} projectId={project.id} onUnauthorized={props.handleUnauthorized} onClose={() => setOpenProject("")} />}
      {project && grantProject === project.id && <GrantApplicationsDialog key={project.id} projectId={project.id} onUnauthorized={props.handleUnauthorized} onClose={() => setGrantProject("")} />}
      {project && sponsorProject === project.id && <SponsorAgreementsDialog key={project.id} projectId={project.id} onClose={()=>setSponsorProject("")} onUnauthorized={props.handleUnauthorized} />}
      <ArtifactInventoryView
        onOpenSponsors={project && project.projectType !== "robot" ? () => setSponsorProject(project.id) : undefined}
        onOpenGrants={project && project.projectType !== "robot" ? () => setGrantProject(project.id) : undefined}
        onOpenOutreach={project?.projectType === "outreach" ? () => setOpenProject(project.id) : undefined}
        artifacts={props.bootstrap.artifacts}
        targets={targets}
        openCreateArtifactModal={props.openCreateArtifactModal}
        openEditArtifactModal={props.openEditArtifactModal}
      />
    </WorkspaceSectionPanel>
  );
}
