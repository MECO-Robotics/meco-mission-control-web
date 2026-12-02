import { ModalDialog } from "@/components/ModalDialog";
import React from "react";

import { PhotoUploadField } from "@/features/workspace/shared/media/PhotoUploadField";
import type { MemberPayload } from "@/types/payloads";
import type { MemberRecord } from "@/types/recordsOrganization";
import { RosterAttendanceFields } from "./RosterAttendanceFields";

interface RosterAddPersonModalProps {
  memberForm: MemberPayload;
  setMemberForm: React.Dispatch<React.SetStateAction<MemberPayload>>;
  inactiveMembers: MemberRecord[];
  reactivateExistingMember: boolean;
  setReactivateExistingMember: React.Dispatch<React.SetStateAction<boolean>>;
  reactivateMemberId: string;
  setReactivateMemberId: React.Dispatch<React.SetStateAction<string>>;
  isSavingMember: boolean;
  requestMemberPhotoUpload: (file: File) => Promise<string>;
  onClose: () => void;
  onSubmit: (milestone: React.FormEvent<HTMLFormElement>) => void;
  isElevatedRole: (role: MemberPayload["role"]) => boolean;
  getEmailPlaceholder: (role: MemberPayload["role"]) => string;
}

export const RosterAddPersonModal: React.FC<RosterAddPersonModalProps> = ({
  memberForm,
  setMemberForm,
  inactiveMembers,
  reactivateExistingMember,
  setReactivateExistingMember,
  reactivateMemberId,
  setReactivateMemberId,
  isSavingMember,
  requestMemberPhotoUpload,
  onClose,
  onSubmit,
  isElevatedRole,
  getEmailPlaceholder,
}) => {
  const signature = JSON.stringify([memberForm, reactivateExistingMember, reactivateMemberId]);
  const initialDraft = React.useRef(signature);
  const dismiss = () => {
    if (isSavingMember) return;
    if (signature !== initialDraft.current && !window.confirm("Discard unsaved changes?")) return;
    onClose();
  };

  return (
    <ModalDialog label="Add person" onClose={dismiss} dismissOnBackdrop>
      <section  className="modal-card roster-edit-modal" >
        <div className="panel-header compact-header roster-modal-header">
          <div className="queue-section-header">
            <h3>Add person</h3>
            <p className="section-copy">Create a new roster entry or reactivate one for this season.</p>
          </div>
        </div>
        <form className="compact-form roster-inline-form" onSubmit={onSubmit}>
          <div className="field modal-wide">
            <span>Mode</span>
            <label className="checkbox-field">
              <input
                checked={reactivateExistingMember}
                onChange={(milestone) => {
                  const isChecked = milestone.target.checked;
                  setReactivateExistingMember(isChecked);
                  if (!isChecked) {
                    setReactivateMemberId("");
                  }
                }}
                type="checkbox"
              />
              <span>Reactivate existing inactive person for this season</span>
            </label>
          </div>
          {reactivateExistingMember ? (
            <>
              <label className="field">
                <span>Inactive person</span>
                <select onChange={(milestone) => setReactivateMemberId(milestone.target.value)} required value={reactivateMemberId}>
                  <option value="">Select person</option>
                  {inactiveMembers.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name}
                      {member.email ? ` (${member.email})` : ""}
                    </option>
                  ))}
                </select>
              </label>
              {inactiveMembers.length === 0 ? (
                <p className="section-copy">No inactive roster people are available for this season.</p>
              ) : null}
            </>
          ) : (
            <>
              <PhotoUploadField
                currentUrl={memberForm.photoUrl}
                label="Profile photo"
                onChange={(value) => setMemberForm((curr) => ({ ...curr, photoUrl: value }))}
                onUpload={requestMemberPhotoUpload}
              />
              <label className="field">
                <span>Name</span>
                <input onChange={(e) => setMemberForm((curr) => ({ ...curr, name: e.target.value }))} required value={memberForm.name} />
              </label>
              <label className="field">
                <span>Email</span>
                <input
                  onChange={(e) => setMemberForm((curr) => ({ ...curr, email: e.target.value }))}
                  placeholder={getEmailPlaceholder(memberForm.role)}
                  type="email"
                  value={memberForm.email}
                />
              </label>
              <label className="field">
                <span>Role</span>
                <select
                  onChange={(e) => {
                    const nextRole = e.target.value as MemberPayload["role"];
                    setMemberForm((curr) => ({ ...curr, role: nextRole, elevated: isElevatedRole(nextRole) }));
                  }}
                  value={memberForm.role}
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
                  onChange={(patch) => setMemberForm((curr) => ({ ...curr, ...patch }))}
                  value={memberForm}
                />
              </details>
            </>
          )}
          <div className="modal-actions modal-wide">
            <button className="secondary-action" onClick={dismiss} type="button">
              Cancel
            </button>
            <button
              className="primary-action"
              disabled={isSavingMember || (reactivateExistingMember && (reactivateMemberId.length === 0 || inactiveMembers.length === 0))}
              type="submit"
            >
              {isSavingMember ? "Saving..." : reactivateExistingMember ? "Reactivate person" : "Add person"}
            </button>
          </div>
        </form>
      </section>
    </ModalDialog>
  );
};
