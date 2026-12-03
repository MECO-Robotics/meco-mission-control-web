import { buildEditCanceledNotice, buildMilestoneEditSuccessNotice, buildTaskEditSuccessNotice } from "../workspaceEditToastNotice";
import {
  appendWorkspaceToastHistory,
  appendWorkspaceToast,
  removeWorkspaceToast,
  type WorkspaceToastNotice,
} from "../workspaceToastQueue";

describe("workspaceToastQueue", () => {
  it("appends notices without replacing earlier ones", () => {
    const initial = [{ id: "toast-1", ...buildTaskEditSuccessNotice() }];
    const next = appendWorkspaceToast(initial, { id: "toast-2", ...buildMilestoneEditSuccessNotice() });
    const saved = { title: "Edit Saved", message: "Your changes were saved.", tone: "success" };
    expect(next).toEqual([{ id: "toast-1", ...saved }, { id: "toast-2", ...saved }]);
  });

  it("removes one queued notice by id", () => {
    const initial = [
      { id: "toast-1", ...buildTaskEditSuccessNotice() },
      { id: "toast-2", ...buildEditCanceledNotice() },
    ];

    expect(removeWorkspaceToast(initial, "toast-1")).toEqual([
      { id: "toast-2", title: "Edit Canceled", message: "Unsaved changes were discarded.", tone: "info" },
    ]);
  });

  it("retains active notices in history when only the live queue is pruned", () => {
    const notice = {
      id: "toast-1",
      title: "Edit Saved",
      message: "Your changes were saved.",
      tone: "success" as const,
    };
    const activeQueue = appendWorkspaceToast([], notice);
    const history = appendWorkspaceToastHistory([], notice);

    expect(removeWorkspaceToast(activeQueue, notice.id)).toEqual([]);
    expect(history).toEqual([notice]);
  });

  it("caps notification history to the latest notices", () => {
    const notices: WorkspaceToastNotice[] = Array.from({ length: 26 }, (_, index) => ({
      id: `toast-${index}`,
      title: "Edit Saved",
      message: `Notice ${index}`,
      tone: "success" as const,
    }));
    const history = notices.reduce<WorkspaceToastNotice[]>(
      (queue, notice) => appendWorkspaceToastHistory(queue, notice),
      [],
    );

    expect(history).toHaveLength(24);
    expect(history[0].id).toBe("toast-25");
    expect(history[23].id).toBe("toast-2");
  });
});
