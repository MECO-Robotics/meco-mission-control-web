import { RobotFaultDialog } from "./RobotFaultDialog";
import { useState } from "react";
import type { Dispatch, FormEvent, SetStateAction } from "react";

import type { BootstrapPayload } from "@/types/bootstrap";
import type { SubsystemPayload } from "@/types/payloads";

import { EditorModalShell } from "../EditorModalShell";
import { SubsystemEditorModalActions } from "./SubsystemEditorModalActions";
import { SubsystemEditorModalFields } from "./SubsystemEditorModalFields";
import { buildSubsystemEditorModalState } from "./buildSubsystemEditorModalState";

interface SubsystemEditorModalProps {
  activeSubsystemId: string | null;
  bootstrap: BootstrapPayload;
  closeSubsystemModal: () => void;
  handleToggleSubsystemArchived: (subsystemId: string) => void;
  handleSubsystemSubmit: (milestone: FormEvent<HTMLFormElement>) => void;
  isSavingSubsystem: boolean;
  requestPhotoUpload: (projectId: string, file: File) => Promise<string>;
  subsystemDraft: SubsystemPayload;
  subsystemModalMode: "create" | "edit";
  setSubsystemDraft: Dispatch<SetStateAction<SubsystemPayload>>;
}

export function SubsystemEditorModal({
  activeSubsystemId,
  bootstrap,
  closeSubsystemModal,
  handleToggleSubsystemArchived,
  handleSubsystemSubmit,
  isSavingSubsystem,
  requestPhotoUpload,
  subsystemDraft,
  subsystemModalMode,
  setSubsystemDraft,
}: SubsystemEditorModalProps) {
  const [showFaults, setShowFaults] = useState(false);
  const subsystemState = buildSubsystemEditorModalState({
    activeSubsystemId,
    bootstrap,
    subsystemDraft,
    subsystemModalMode,
  });

  const robotSubsystem = bootstrap.projects.some(project => project.id === subsystemState.currentSubsystem?.projectId && project.projectType === "robot");

  return (
    <>
    <EditorModalShell
      eyebrowLabel="Subsystem editor"
      onClose={closeSubsystemModal}
      onSubmit={handleSubsystemSubmit}
      title={subsystemState.title}
    >
      <SubsystemEditorModalFields
        bootstrap={bootstrap}
        requestPhotoUpload={requestPhotoUpload}
        subsystemDraft={subsystemDraft}
        subsystemModalMode={subsystemModalMode}
        setSubsystemDraft={setSubsystemDraft}
        subsystemState={subsystemState}
      />
      {robotSubsystem && subsystemModalMode === "edit" && activeSubsystemId && <button type="button" className="secondary-action" onClick={() => setShowFaults(true)}>Fault investigations</button>}
      <SubsystemEditorModalActions
        activeSubsystemId={activeSubsystemId}
        closeSubsystemModal={closeSubsystemModal}
        handleToggleSubsystemArchived={handleToggleSubsystemArchived}
        isSavingSubsystem={isSavingSubsystem}
        subsystemDraft={subsystemDraft}
        subsystemModalMode={subsystemModalMode}
      />
    </EditorModalShell>
    {showFaults && activeSubsystemId && <RobotFaultDialog key={activeSubsystemId} subsystemId={activeSubsystemId} name={subsystemDraft.name} onClose={() => setShowFaults(false)} />}
    </>
  );
}
