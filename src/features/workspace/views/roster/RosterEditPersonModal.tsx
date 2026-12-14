import { MachineQualifications } from "../../shared/machineTraining/MachineQualifications";
import type { MachinesProps } from "../../shared/machineTraining/useMachineRecord";
import { getLocalWorkspaceMode } from "@/lib/localWorkspace/session";
import { ModalDialog } from "@/components/ModalDialog";
import React from "react";

import { IconTrash } from "@/components/shared/Icons";
import type { MemberPayload } from "@/types/payloads";
import { RosterPersonFields } from "./RosterPersonFields";

interface RosterEditPersonModalProps extends MachinesProps {
  memberEditDraft: MemberPayload;
  setMemberEditDraft: React.Dispatch<React.SetStateAction<MemberPayload | null>>;
  selectedMemberId: string | null;
  isSavingMember: boolean;
  isDeletingMember: boolean;
  requestMemberPhotoUpload: (file: File) => Promise<string>;
  onClose: () => void;
  onSubmit: (milestone: React.FormEvent<HTMLFormElement>) => void;
  onDeleteMember: (id: string) => void;
}

export const RosterEditPersonModal: React.FC<RosterEditPersonModalProps> = ({
  machines,
  memberEditDraft,
  setMemberEditDraft,
  selectedMemberId,
  isSavingMember,
  isDeletingMember,
  requestMemberPhotoUpload,
  onClose,
  onSubmit,
  onDeleteMember,
}) => {
  const signature = JSON.stringify(memberEditDraft);
  const initialDraft = React.useRef(signature);
  const dismiss = () => {
    if (isSavingMember || isDeletingMember) return;
    if (signature !== initialDraft.current && !window.confirm("Discard unsaved changes?")) return;
    onClose();
  };

  return (
    <ModalDialog label="Edit person" onClose={dismiss} dismissOnBackdrop>
      <section  className="modal-card roster-edit-modal" >
        <div className="panel-header compact-header roster-modal-header">
          <div className="queue-section-header">
            <h3>Edit selected person</h3>
            <p className="section-copy">Update the name, email, or role for the selected team member.</p>
          </div>
        </div>
        <form className="compact-form roster-inline-form" onSubmit={onSubmit}>
          <RosterPersonFields
            value={memberEditDraft}
            onChange={patch => setMemberEditDraft(current => current ? { ...current, ...patch } : null)}
            onUpload={requestMemberPhotoUpload}
            requireName={false}
          />
          <div className="modal-actions modal-wide">
            <button
              className="danger-action modal-actions-leading"
              disabled={isDeletingMember}
              onClick={() => {
                if (selectedMemberId) {
                  onDeleteMember(selectedMemberId);
                }
              }}
              type="button"
            >
              <IconTrash />
              {isDeletingMember ? "Deleting..." : "Delete"}
            </button>
            <button className="secondary-action" onClick={dismiss} type="button">
              Cancel
            </button>
            <button className="primary-action" disabled={isSavingMember} type="submit">
              {isSavingMember ? "Saving..." : "Update person"}
            </button>
          </div>
        </form>
        {selectedMemberId && !getLocalWorkspaceMode() && <MachineQualifications key={selectedMemberId} memberId={selectedMemberId} machines={machines} />}
      </section>
    </ModalDialog>
  );
};
