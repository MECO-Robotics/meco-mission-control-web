import { isStudentRole } from "@/lib/appUtils/common";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskRecord } from "@/types/recordsExecution";

type QaRequestState =
  | { status: "available"; reason?: never }
  | { status: "blocked" | "requested"; reason: string };

export function getTaskQaRequestState(
  task: TaskRecord,
  memberId: string | null,
  bootstrap: Pick<BootstrapPayload, "members" | "qaRequests">,
  acknowledgedTaskIds: readonly string[] = [],
): QaRequestState | null {
  if (!memberId || !task.assigneeIds.includes(memberId) && task.ownerId !== memberId) return null;
  const member = bootstrap.members.find((candidate) => candidate.id === memberId);
  if (!member || !isStudentRole(member.role)) return null;
  if (task.status === "not-started") return { status: "blocked", reason: "Start this task before requesting QA." };
  if (task.status === "unrecorded") return { status: "blocked", reason: "Record task progress before requesting QA." };
  if (task.status === "complete") return { status: "blocked", reason: "Completed tasks cannot request QA." };
  if (task.isBlocked || task.isWaitingOnDependency) return { status: "blocked", reason: "Resolve this task’s blocker before requesting QA." };
  const existing = bootstrap.qaRequests.some((request) =>
    request.targetRefs.some((ref) => ref.kind === "task" && ref.id === task.id) &&
    (request.status === "requested" || request.status === "in-review"),
  );
  if (existing || acknowledgedTaskIds.includes(task.id) || task.status === "waiting-for-qa") return { status: "requested", reason: "QA has already been requested for this task." };
  const mentor = bootstrap.members.find((candidate) => candidate.id === task.mentorId && candidate.role === "mentor");
  if (!mentor) return { status: "blocked", reason: "Assign an eligible mentor before requesting QA." };
  return { status: "available" };
}
