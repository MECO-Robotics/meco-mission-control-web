import { isStudentRole } from "@/lib/appUtils/common";
import { rosterBadge } from "./rosterDirectoryViewModel";
import React from "react";

import { IconEdit } from "@/components/shared/Icons";
import type { MemberRecord } from "@/types/recordsOrganization";
import type { ResponsibleGroupRecord } from "@/types/recordsOrganization";

interface RosterMemberRowProps {
  member: MemberRecord;
  selectedMemberId: string | null;
  memberGroups: ResponsibleGroupRecord[];
  onEditMember: (id: string) => void;
}

const getInitials = (name: string): string => {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.slice(0, 1).toUpperCase())
    .join("");
  return initials || name.slice(0, 1).toUpperCase();
};

export const RosterMemberRow: React.FC<RosterMemberRowProps> = ({
  member,
  selectedMemberId,
  memberGroups,
  onEditMember,
}) => {
  const roleBadge = rosterBadge(member);
  const primaryGroup = isStudentRole(member.role) ? memberGroups.find((group) => group.primaryMemberIds.includes(member.id)) : undefined;
  const groupNames = [
    ...(primaryGroup ? [`${primaryGroup.name} · Primary`] : []),
    ...memberGroups.filter((group) => group.id !== primaryGroup?.id).map((group) => group.name),
  ];
  const rowClassName =
    member.id === selectedMemberId ? "member-row active editable-action-host" : "member-row editable-action-host";

  return (
    <div className={rowClassName} key={member.id}>
      <button className="member-row-main" onClick={() => onEditMember(member.id)} type="button">
        {member.photoUrl ? (
          <img alt={`${member.name} profile picture`} className="profile-avatar" loading="lazy" src={member.photoUrl} />
        ) : (
          <div aria-hidden="true" className="profile-avatar profile-avatar-fallback">
            {getInitials(member.name)}
          </div>
        )}
        <span className="member-row-copy">
          <strong>{member.name}</strong>
          {groupNames.length > 0 ? <span className="member-row-discipline">{groupNames.join(", ")}</span> : null}
        </span>
      </button>
      <div className="member-row-trailing">
        <div className="member-row-actions editable-action-reveal">
          <button
            aria-label={`Edit ${member.name}`}
            className="member-action-button"
            data-tutorial-target="edit-roster-member-button"
            onClick={() => onEditMember(member.id)}
            title="Edit"
            type="button"
          >
            <IconEdit />
          </button>
        </div>
        {roleBadge ? <span className="member-role-badge" title={roleBadge.title}>{roleBadge.label}</span> : null}
      </div>
    </div>
  );
};
