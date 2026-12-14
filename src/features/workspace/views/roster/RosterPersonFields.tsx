import { isElevatedMemberRole } from "@/app/state/workspaceMemberRoleUtils";
import { PhotoUploadField } from "@/features/workspace/shared/media/PhotoUploadField";
import { MEMBER_ROLE_LABELS } from "@/types/common";
import type { MemberPayload } from "@/types/payloads";
import { RosterAttendanceFields } from "./RosterAttendanceFields";

interface RosterPersonFieldsProps {
  value: MemberPayload;
  onChange: (patch: Partial<MemberPayload>) => void;
  onUpload: (file: File) => Promise<string>;
  requireName: boolean;
}

export function RosterPersonFields({ value, onChange, onUpload, requireName }: RosterPersonFieldsProps) {
  const placeholder = value.role === "unknown" ? "" : value.role === "external" ? "name@example.org" : "name@mecorobotics.org";
  return (
    <>
      <PhotoUploadField
        currentUrl={value.photoUrl ?? ""}
        label="Profile photo"
        onChange={photoUrl => onChange({ photoUrl })}
        onUpload={onUpload}
      />
      <label className="field">
        <span>Name</span>
        <input onChange={event => onChange({ name: event.target.value })} required={requireName} value={value.name} />
      </label>
      <label className="field">
        <span>Email</span>
        <input
          onChange={event => onChange({ email: event.target.value })}
          placeholder={placeholder}
          type="email"
          value={value.email}
        />
      </label>
      <label className="field">
        <span>Role</span>
        <select
          onChange={event => {
            const role = event.target.value as MemberPayload["role"];
            onChange({ role, elevated: isElevatedMemberRole(role) });
          }}
          value={value.role}
        >
          {Object.entries(MEMBER_ROLE_LABELS).map(([role, label]) => <option key={role} value={role}>{label}</option>)}
        </select>
      </label>
      <details className="modal-wide">
        <summary>Attendance planning</summary>
        <RosterAttendanceFields onChange={onChange} value={value} />
      </details>
    </>
  );
}
