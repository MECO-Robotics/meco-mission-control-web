import { isMemberActiveInSeason } from "@/lib/appUtils/common";
import { ModalDialog } from "@/components/ModalDialog";
import React from "react";

import type { MemberPayload } from "@/types/payloads";
import type { MemberRecord } from "@/types/recordsOrganization";
import { RosterPersonFields } from "./RosterPersonFields";

interface RosterAddPersonModalProps {
  memberForm: MemberPayload;
  setMemberForm: React.Dispatch<React.SetStateAction<MemberPayload>>;
  isSavingMember: boolean;
  requestMemberPhotoUpload: (file: File) => Promise<string>;
  onClose: () => void;
  members: MemberRecord[];
  seasonId: string | null;
  onReactivate: (id: string) => Promise<void>;
  onCreate: (event: React.FormEvent<HTMLFormElement>) => void;
}

export const RosterAddPersonModal: React.FC<RosterAddPersonModalProps> = ({
  memberForm,
  setMemberForm,
  isSavingMember,
  requestMemberPhotoUpload,
  onClose,
  members,
  seasonId,
  onReactivate,
  onCreate,
}) => {
  const [reactivateMemberId, setReactivateMemberId] = React.useState<string | null>(null);
  const reactivateExistingMember = reactivateMemberId !== null;
  const inactiveMembers = React.useMemo(() => seasonId
    ? members.filter(member => !isMemberActiveInSeason(member, seasonId)).sort((a, b) => a.name.localeCompare(b.name))
    : [], [members, seasonId]);
  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    if (!reactivateExistingMember) return onCreate(event);
    event.preventDefault();
    if (reactivateMemberId) void onReactivate(reactivateMemberId);
  };
  const signature = JSON.stringify([memberForm, reactivateMemberId]);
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
                onChange={event => setReactivateMemberId(event.target.checked ? "" : null)}
                type="checkbox"
              />
              <span>Reactivate existing inactive person for this season</span>
            </label>
          </div>
          {reactivateExistingMember ? (
            <>
              <label className="field">
                <span>Inactive person</span>
                <select onChange={event => setReactivateMemberId(event.target.value)} required value={reactivateMemberId}>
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
            <RosterPersonFields
              value={memberForm}
              onChange={patch => setMemberForm(current => ({ ...current, ...patch }))}
              onUpload={requestMemberPhotoUpload}
              requireName
            />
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
