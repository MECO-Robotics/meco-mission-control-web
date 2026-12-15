import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

import type { MilestonePayload } from "@/types/payloads";
import type { MilestoneRecord } from "@/types/recordsExecution";
import { DEFAULT_EVENT_TYPE as DEFAULT_MILESTONE_TYPE } from "@/features/workspace/shared/events/eventStyles";
import { buildMilestoneInterval, compareDateTimes, datePortion, localTodayDate, timePortion } from "@/features/workspace/shared/timeline/timelineDateUtils";

export type MilestoneDraft = Pick<MilestoneRecord, "title" | "type" | "status" | "description" | "projectIds">;

function newMilestoneDraft(projectIds: string[] = []): MilestoneDraft {
  return { title: "", type: DEFAULT_MILESTONE_TYPE, status: "planned", description: "", projectIds };
}

export type MilestoneEditorArgs = {
  onTaskEditCanceled: () => void;
  onTaskEditSaved: () => void;
  onDeleteTimelineMilestone: (milestoneId: string) => Promise<void>;
  onSaveTimelineMilestone: (
    mode: "create" | "edit",
    milestoneId: string | null,
    payload: MilestonePayload,
  ) => Promise<void>;
  createProjectIds?: string[];
  scopedProjectIds: string[];
};

export function useMilestoneEditor({
  onTaskEditCanceled,
  onTaskEditSaved,
  onDeleteTimelineMilestone,
  onSaveTimelineMilestone,
  scopedProjectIds,
  createProjectIds = scopedProjectIds,
}: MilestoneEditorArgs) {
  const [milestoneModalMode, setMilestoneModalMode] = useState<"create" | "detail" | "edit" | null>(null);
  const [activeMilestoneId, setActiveMilestoneId] = useState<string | null>(null);
  const [milestoneDraft, setMilestoneDraft] = useState<MilestoneDraft>(newMilestoneDraft);
  const [milestoneStartDate, setMilestoneStartDate] = useState("");
  const [milestoneStartTime, setMilestoneStartTime] = useState("");
  const [milestoneEndDate, setMilestoneEndDate] = useState("");
  const [milestoneEndTime, setMilestoneEndTime] = useState("");
  const [milestoneError, setMilestoneError] = useState<string | null>(null);
  const [isSavingMilestone, setIsSavingMilestone] = useState(false);
  const [isDeletingMilestone, setIsDeletingMilestone] = useState(false);

  const session = useRef<{ pending: boolean; original?: MilestoneRecord }>({ pending: false });
  useEffect(() => () => { session.current = { pending: false }; }, []);
  const beginSession = useCallback((original?: MilestoneRecord) => {
    session.current = { pending: false, original };
    setIsSavingMilestone(false);
    setIsDeletingMilestone(false);
  }, []);

  const closeMilestoneModal = useCallback(() => {
    beginSession();
    setMilestoneModalMode(null);
    setActiveMilestoneId(null);
    setMilestoneError(null);
  }, [beginSession]);

  const cancelMilestoneEdit = () => {
    if (milestoneModalMode === "edit") {
      onTaskEditCanceled();
    }

    closeMilestoneModal();
  };

  const openCreateMilestoneModalForDay = useCallback((day = localTodayDate()) => {
    beginSession();
    setMilestoneModalMode("create");
    setActiveMilestoneId(null);
    setMilestoneDraft(newMilestoneDraft(createProjectIds));
    setMilestoneStartDate(day);
    setMilestoneStartTime("");
    setMilestoneEndDate("");
    setMilestoneEndTime("");
    setMilestoneError(null);
  }, [beginSession, createProjectIds]);

  const openMilestoneDetailsModal = (milestone: MilestoneRecord) => {
    beginSession();
    setMilestoneModalMode("detail");
    setActiveMilestoneId(milestone.id);
    setMilestoneError(null);
  };

  const leaveMilestoneDetails = (milestone: MilestoneRecord) => {
    closeMilestoneModal();
    const returnSession = session.current;
    return () => {
      if (session.current !== returnSession) return;
      openMilestoneDetailsModal(milestone);
    };
  };

  const openEditMilestoneModal = useCallback((milestone: MilestoneRecord) => {
    beginSession(milestone);
    setMilestoneModalMode("edit");
    setActiveMilestoneId(milestone.id);
    const { title, type, status, description, projectIds } = milestone;
    setMilestoneDraft({ title, type, status, description, projectIds });
    setMilestoneStartDate(datePortion(milestone.startAt ?? milestone.date ?? ""));
    setMilestoneStartTime(milestone.startAt ? timePortion(milestone.startAt) : "");
    setMilestoneEndDate(milestone.endAt ? datePortion(milestone.endAt) : "");
    setMilestoneEndTime(milestone.endAt ? timePortion(milestone.endAt) : "");
    setMilestoneError(null);
  }, [beginSession]);

  const handleMilestoneSubmit = async (milestone: FormEvent<HTMLFormElement>) => {
    milestone.preventDefault();
    if (session.current.pending || !milestoneModalMode || milestoneModalMode === "detail") {
      return;
    }

    const original = session.current.original;
    const originallyUndated = original && !original.startAt && !original.date;
    if (!milestoneStartDate && (!originallyUndated || milestoneStartTime || milestoneEndDate || milestoneEndTime)) {
      setMilestoneError("Start date is required.");
      return;
    }

    const normalizedTitle = milestoneDraft.title.trim();
    if (normalizedTitle.length < 2) {
      setMilestoneError("Enter a title with at least 2 characters.");
      return;
    }

    if ((milestoneEndDate || milestoneEndTime) && !milestoneStartTime) {
      setMilestoneError("Enter a start time to schedule an end.");
      return;
    }
    if (milestoneEndDate && !milestoneEndTime) {
      setMilestoneError("Enter an end time for the selected end date.");
      return;
    }

    const interval = buildMilestoneInterval(
      milestoneStartTime ? `${milestoneStartDate}T${milestoneStartTime}` : null,
      milestoneEndTime ? `${milestoneEndDate || milestoneStartDate}T${milestoneEndTime}` : null,
      original,
    );

    if (!interval) {
      setMilestoneError("This time does not exist on the selected date in your time zone. Choose another time.");
      return;
    }
    const { startAt, endAt } = interval;
    if (startAt && endAt && compareDateTimes(endAt, startAt) < 0) {
      setMilestoneError("End date/time must be after the start date/time.");
      return;
    }

    const savingSession = session.current;
    savingSession.pending = true;
    setIsSavingMilestone(true);
    setMilestoneError(null);

    try {
      const payload: MilestonePayload = {
        title: normalizedTitle,
        type: milestoneDraft.type,
        status: milestoneDraft.status,
        date: original?.startAt && startAt === original.startAt ? original.date ?? null : milestoneStartDate || null,
        startAt,
        endAt,
        description: milestoneDraft.description.trim(),
        projectIds: Array.from(new Set(milestoneDraft.projectIds)),
      };

      await onSaveTimelineMilestone(milestoneModalMode, activeMilestoneId, payload);
      if (session.current !== savingSession) return;
      if (milestoneModalMode === "edit") {
        onTaskEditSaved();
      }
      closeMilestoneModal();
    } catch (error) {
      if (session.current !== savingSession) return;
      setMilestoneError(
        error instanceof Error ? error.message : "Could not save the milestone. Please try again.",
      );
    } finally {
      if (session.current === savingSession) {
        savingSession.pending = false;
        setIsSavingMilestone(false);
      }
    }
  };

  const handleMilestoneDelete = async () => {
    if (session.current.pending || milestoneModalMode !== "edit" || !activeMilestoneId) {
      return;
    }

    const shouldDelete = window.confirm(
      "Delete this milestone? Any tasks targeting this milestone will be unlinked.",
    );
    if (!shouldDelete) {
      return;
    }

    const deletingSession = session.current;
    deletingSession.pending = true;
    setIsDeletingMilestone(true);
    setMilestoneError(null);

    try {
      await onDeleteTimelineMilestone(activeMilestoneId);
      if (session.current !== deletingSession) return;
      closeMilestoneModal();
    } catch (error) {
      if (session.current !== deletingSession) return;
      setMilestoneError(
        error instanceof Error ? error.message : "Could not delete the milestone. Please try again.",
      );
    } finally {
      if (session.current === deletingSession) {
        deletingSession.pending = false;
        setIsDeletingMilestone(false);
      }
    }
  };

  return {
    activeMilestoneId,
    cancelMilestoneEdit,
    closeMilestoneModal,
    milestoneEndDate,
    milestoneEndTime,
    milestoneError,
    milestoneModalMode,
    milestoneStartDate,
    milestoneStartTime,
    handleMilestoneDelete,
    handleMilestoneSubmit,
    isDeletingMilestone,
    isSavingMilestone,
    leaveMilestoneDetails,
    milestoneDraft,
    openCreateMilestoneModalForDay,
    openMilestoneDetailsModal,
    openEditMilestoneModal,
    setMilestoneEndDate,
    setMilestoneEndTime,
    setMilestoneStartDate,
    setMilestoneStartTime,
    setMilestoneDraft,
  };
}
