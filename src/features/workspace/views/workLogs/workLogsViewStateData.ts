import type { BootstrapPayload } from "@/types/bootstrap";
import type { WorkLogRecord } from "@/types/recordsExecution";
import type { FilterSelection } from "@/features/workspace/shared/filters/workspaceFilterUtils";
import { filterSelectionIncludes, filterSelectionIntersects } from "@/features/workspace/shared/filters/workspaceFilterUtils";
import { formatDate } from "@/lib/appUtils/common";
import type { MembersById, SubsystemsById } from "@/features/workspace/shared/model/workspaceTypes";
import type { WorkLogSortMode, WorkLogsViewState } from "./workLogsViewState";

export function filterTestFindingsForHistory(
  testFindings: BootstrapPayload["testFindings"],
  testResults: BootstrapPayload["testResults"],
  activePersonFilter: FilterSelection,
  search: string,
  taskById: Record<string, BootstrapPayload["tasks"][number]>,
) {
  const query = search.trim().toLowerCase();
  const testResultById = new Map(testResults.map((result) => [result.id, result]));
  return testFindings.flatMap((finding) => {
    const result = testResultById.get(finding.testResultId);
    const targetRefs = finding.targetRefs.length ? finding.targetRefs : result?.targetRefs ?? [];
    const tasks = targetRefs.flatMap((ref) => ref.kind === "task" && taskById[ref.id] ? [taskById[ref.id]] : []);
    const searchable = [finding.title, finding.detail, finding.status, result?.title, result?.status, ...tasks.flatMap((task) => [task.title, task.summary])].join(" ").toLowerCase();
    const matchesPerson = activePersonFilter.length === 0 || tasks.some((task) =>
      [task.requestedById, task.ownerId, task.mentorId, ...task.assigneeIds].some((memberId) => memberId && filterSelectionIncludes(activePersonFilter, memberId)),
    );
    return (!query || searchable.includes(query)) && matchesPerson ? [{ finding, testResult: result ?? null }] : [];
  });
}

export function filterAndSortWorkLogs({
  activePersonFilter,
  membersById,
  projectById,
  search,
  sortMode,
  subsystemFilter,
  subsystemsById,
  taskById,
  workLogs,
}: Pick<WorkLogsViewState, "projectById" | "search" | "subsystemFilter" | "taskById"> & {
  activePersonFilter: FilterSelection;
  membersById: MembersById;
  sortMode: WorkLogSortMode;
  subsystemsById: SubsystemsById;
  workLogs: WorkLogRecord[];
}) {
  const query = search.trim().toLowerCase();
  const filtered = workLogs.filter((log) => {
    const task = taskById[log.taskId];
    const subsystemIds = task?.subsystemIds ?? [];
    if (!filterSelectionIntersects(activePersonFilter, log.participantIds) ||
        !filterSelectionIntersects(subsystemFilter, subsystemIds)) return false;
    if (!query) return true;

    return [
      log.notes,
      log.date,
      log.date && formatDate(log.date),
      log.sourceReference,
      log.recordType,
      task?.title,
      task?.summary,
      task && projectById[task.projectId]?.name,
      ...log.participantIds.map(id => membersById[id]?.name),
      ...subsystemIds.map(id => subsystemsById[id]?.name),
    ].join(" ").toLowerCase().includes(query);
  });

  const compareDate = (left: string | null, right: string | null) => (left ?? "").localeCompare(right ?? "");
  return filtered.sort((left, right) => {
    if (sortMode === "longest") {
      return (right.hours ?? -1) - (left.hours ?? -1) || compareDate(right.date, left.date);
    }

    if (sortMode === "shortest") {
      return (left.hours ?? Number.POSITIVE_INFINITY) - (right.hours ?? Number.POSITIVE_INFINITY) || compareDate(right.date, left.date);
    }

    if (sortMode === "oldest") {
      return compareDate(left.date, right.date) || compareDate(left.taskId, right.taskId);
    }

    return compareDate(right.date, left.date) || compareDate(left.taskId, right.taskId);
  });
}
