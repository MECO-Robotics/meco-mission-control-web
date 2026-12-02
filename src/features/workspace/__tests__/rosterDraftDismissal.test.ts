import React, { type ReactElement } from "react";
import { RosterAddPersonModal } from "../views/roster/RosterAddPersonModal";
import { RosterEditPersonModal } from "../views/roster/RosterEditPersonModal";
import type { MemberPayload } from "@/types/payloads";

const person: MemberPayload = {
  name: "Pat", email: "", photoUrl: "", role: "student", elevated: false,
  plannedWeeklyAttendanceHours: 0, plannedAttendanceDays: [], plannedAttendanceNotes: "",
};

it.each(["add", "edit", "reactivate"])("guards dirty %s drafts when the native dialog requests dismissal", (mode) => {
  const onClose = jest.fn();
  const initial = { current: "" };
  const ref = jest.spyOn(React, "useRef").mockImplementation(value => {
    if (!initial.current) initial.current = String(value);
    return initial;
  });
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const confirm = jest.fn(() => false);
  Object.defineProperty(globalThis, "window", { configurable: true, value: { confirm } });
  const render = (dirty: boolean) => {
    const draft = { ...person, name: dirty && mode !== "reactivate" ? "Updated name" : person.name };
    const props = { onClose, isSavingMember: false, onSubmit: jest.fn(), requestMemberPhotoUpload: jest.fn(), isElevatedRole: jest.fn(), getEmailPlaceholder: jest.fn() };
    const dialog = mode === "edit"
      ? RosterEditPersonModal({ ...props, memberEditDraft: draft, setMemberEditDraft: jest.fn(), selectedMemberId: "pat", isDeletingMember: false, onDeleteMember: jest.fn() })
      : RosterAddPersonModal({ ...props, memberForm: draft, setMemberForm: jest.fn(), inactiveMembers: [], reactivateExistingMember: mode === "reactivate", reactivateMemberId: dirty && mode === "reactivate" ? "pat" : "", setReactivateExistingMember: jest.fn(), setReactivateMemberId: jest.fn() });
    return dialog as ReactElement<{ onClose: () => void }>;
  };
  try {
    render(false).props.onClose();
    expect(confirm).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
    render(true).props.onClose();
    expect(confirm).toHaveBeenCalledWith("Discard unsaved changes?");
    expect(onClose).toHaveBeenCalledTimes(1);
    confirm.mockReturnValue(true);
    render(true).props.onClose();
    expect(onClose).toHaveBeenCalledTimes(2);
  } finally {
    ref.mockRestore();
    if (oldWindow) Object.defineProperty(globalThis, "window", oldWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
