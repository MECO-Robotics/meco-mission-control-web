import { MachineQualifications } from "../../shared/machineTraining/MachineQualifications";
import type { MachinesProps } from "../../shared/machineTraining/useMachineRecord";
import { getLocalWorkspaceMode } from "@/lib/localWorkspace/session";
import { ModalDialog } from "@/components/ModalDialog";
import React from "react";

import { IconTrash } from "@/components/shared/Icons";
import { PhotoUploadField } from "@/features/workspace/shared/media/PhotoUploadField";
import type { MemberPayload } from "@/types/payloads";
import { RosterAttendanceFields } from "./RosterAttendanceFields";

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
  isElevatedRole: (role: MemberPayload["role"]) => boolean;
  getEmailPlaceholder: (role: MemberPayload["role"]) => string;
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
  isElevatedRole,
  getEmailPlaceholder,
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
          <PhotoUploadField
            currentUrl={memberEditDraft.photoUrl ?? ""}
            label="Profile photo"
            onChange={(value) => setMemberEditDraft((curr) => (curr ? { ...curr, photoUrl: value } : null))}
            onUpload={requestMemberPhotoUpload}
          />
          <label className="field">
            <span>Name</span>
            <input onChange={(e) => setMemberEditDraft((curr) => (curr ? { ...curr, name: e.target.value } : null))} value={memberEditDraft.name} />
          </label>
          <label className="field">
            <span>Email</span>
            <input
              onChange={(e) => setMemberEditDraft((curr) => (curr ? { ...curr, email: e.target.value } : null))}
              placeholder={getEmailPlaceholder(memberEditDraft.role)}
              type="email"
              value={memberEditDraft.email}
            />
          </label>
          <label className="field">
            <span>Role</span>
            <select
              onChange={(e) => {
                const nextRole = e.target.value as MemberPayload["role"];
                setMemberEditDraft((curr) =>
                  curr ? { ...curr, role: nextRole, elevated: isElevatedRole(nextRole) } : null,
                );
              }}
              value={memberEditDraft.role}
            >
              <option value="student">Student</option>
              <option value="lead">Lead</option>
              <option value="mentor">Mentor</option>
              <option value="admin">Admin</option>
              <option value="external">External access</option>
              <option value="unknown">Unknown role</option>
            </select>
          </label>
          <details className="modal-wide">
            <summary>Attendance planning</summary>
            <RosterAttendanceFields
              onChange={(patch) => setMemberEditDraft((curr) => (curr ? { ...curr, ...patch } : null))}
              value={memberEditDraft}
            />
          </details>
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
