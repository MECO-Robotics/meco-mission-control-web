import { clearTimer, timerKey, type TimedLogDraft } from "@/lib/workTimer";
import { getLocalWorkspaceMode } from "@/lib/localWorkspace/session";
import { useCallback, useEffect, useRef, useState } from "react";

import type { AppWorkspaceModel } from "@/app/hooks/useAppWorkspaceModel";
import { buildEmptyQaReportPayload, buildEmptyTestResultPayload, buildEmptyWorkLogPayload } from "@/lib/appUtils/payloadBuilders";

import { useCatalogEditorLifecycle } from "@/app/workspaceCatalog/useCatalogEditorLifecycle";
import { resolveSignedInMemberForSessionUser, toErrorMessage } from "@/lib/appUtils/common";
import { createQaReportRecord, createQaRequestRecord, createTestResultRecord, createWorkLogRecord } from "@/lib/auth/records/reporting";
import type { QaReportPayload, TestResultPayload, WorkLogPayload } from "@/types/payloads";

function getUniqueValidMemberIds(candidateIds: string[] | null | undefined, model: AppWorkspaceModel) {
  return Array.from(
    new Set(
      (candidateIds ?? []).filter((participantId) =>
        model.bootstrap.members.some((member) => member.id === participantId),
      ),
    ),
  );
}

export type AppWorkspaceReportEditor = ReturnType<typeof useAppWorkspaceReportEditor>;
type AcknowledgedQaRequest = { taskId: string; requestId: string };

export function useAppWorkspaceReportEditor(model: AppWorkspaceModel) {
  const lifecycle = useCatalogEditorLifecycle(model);
  const { resetEditor } = lifecycle;
  const { selectedProjectId, selectedSeasonId, setWorkLogModalMode, setQaReportModalMode, setMilestoneReportModalMode } = model;
  const returnToDetails = useRef<(() => void) | null>(null);
  const qaRequestLocks = useRef(new Set<string>());
  const qaRequestContext = useRef(0);
  const qaRequestMount = useRef(0);
  const latestBootstrap = useRef(model.bootstrap);
  latestBootstrap.current = model.bootstrap;
  const [acknowledgedQaRequests, setAcknowledgedQaRequests] = useState<AcknowledgedQaRequest[]>([]);
  const requestedQaTaskIds = acknowledgedQaRequests.map(({ taskId }) => taskId);
  const accountId = model.sessionUser?.accountId;
  const localMode = getLocalWorkspaceMode();
  const workTimerKey = localMode === "demo" ? timerKey("demo")
    : !localMode && accountId && model.signedInMember && !model.isPublicDemoSession
      ? timerKey(JSON.stringify([accountId, model.signedInMember.id])) : null;
  const qaRequestAccountId = useRef(accountId);
  qaRequestAccountId.current = accountId;
  const qaRequestLockScope = model.isPublicDemoSession ? "public-demo" : accountId ? `account:${accountId}` : "local";
  const localActorMemberId = model.sessionUser && !model.isPublicDemoSession
    ? resolveSignedInMemberForSessionUser(model.bootstrap.members, model.sessionUser)?.id ?? null
    : null;
  const reportIsOpen = Boolean(model.workLogModalMode || model.qaReportModalMode || model.milestoneReportModalMode);

  useEffect(() => {
    setAcknowledgedQaRequests((current) => current.filter(({ taskId, requestId }) =>
      !model.bootstrap.tasks.some((task) => task.id === taskId && task.status === "complete") &&
        !model.bootstrap.qaRequests.some((request) => request.id === requestId &&
          request.targetRefs.some((ref) => ref.kind === "task" && ref.id === taskId)),
    ));
  }, [model.bootstrap.qaRequests, model.bootstrap.tasks]);

  useEffect(() => {
    setAcknowledgedQaRequests([]);
  }, [accountId, model.isPublicDemoSession]);

  useEffect(() => {
    const mount = qaRequestMount.current;
    return () => { qaRequestMount.current = mount + 1; };
  }, []);

  useEffect(() => {
    qaRequestContext.current += 1;
    return () => { qaRequestContext.current += 1; };
  }, [accountId, model.isPublicDemoSession, selectedProjectId, selectedSeasonId]);

  // Successful submissions close through their own handlers; dismissal and save both
  // return to the record that launched this action without stacking dialogs.
  useEffect(() => {
    if (!reportIsOpen && returnToDetails.current) {
      const restore = returnToDetails.current;
      returnToDetails.current = null;
      restore();
    }
  }, [reportIsOpen]);

  useEffect(() => {
    resetEditor();
    returnToDetails.current = null;
    setWorkLogModalMode(null);
    setQaReportModalMode(null);
    setMilestoneReportModalMode(null);
  }, [workTimerKey, selectedProjectId, selectedSeasonId, setWorkLogModalMode, setQaReportModalMode, setMilestoneReportModalMode, resetEditor]);

  const leaveTaskDetails = useCallback((taskId?: string) => {
    resetEditor();
    returnToDetails.current = model.taskEditor.leaveTaskDetails(taskId);
    model.setWorkLogModalMode(null);
    model.setQaReportModalMode(null);
    model.setMilestoneReportModalMode(null);
  }, [model, resetEditor]);

  const openCreateWorkLogModal = useCallback((taskId?: string, timed?: TimedLogDraft) => {
    const draft = buildEmptyWorkLogPayload(model.scopedBootstrap, model.signedInMember?.id ?? (model.activePersonFilter.length === 1 ? model.activePersonFilter[0] : null));
    const task = model.scopedBootstrap.tasks.find((candidate) => candidate.id === taskId);
    leaveTaskDetails(timed ? model.taskEditor.activeTimelineTaskDetailId ?? undefined : task?.id);
    model.setWorkLogDraft({ ...draft, ...(task && timed), taskId: task?.id ?? "" });
    model.setWorkLogModalMode("create");
  }, [leaveTaskDetails, model]);

  const closeWorkLogModal = useCallback(() => { resetEditor(); model.setWorkLogModalMode(null); }, [model, resetEditor]);

  const openCreateQaReportModal = useCallback((taskId?: string) => {
    const canSubmitQa = Boolean(model.sessionUser && !model.isPublicDemoSession && model.signedInMember && ["lead", "mentor", "admin"].includes(model.signedInMember.role));
    if (!canSubmitQa) return;
    const draft = buildEmptyQaReportPayload(model.scopedBootstrap, model.activePersonFilter.length === 1 ? model.activePersonFilter[0] : null);
    const task = model.scopedBootstrap.tasks.find((candidate) => candidate.id === taskId);
    leaveTaskDetails(task?.id);
    model.setQaReportDraft(task ? { ...draft, targetRefs: [{ kind: "task", id: task.id }], projectId: task.projectId } : draft);
    model.setQaReportModalMode("create");
  }, [leaveTaskDetails, model]);

  const requestTaskQa = useCallback(async (taskId: string) => {
    const task = model.bootstrap.tasks.find((candidate) => candidate.id === taskId);
    const member = model.signedInMember;
    if (!model.sessionUser || model.isPublicDemoSession || !task || !member || !["student", "lead"].includes(member.role)) return;
    if (!task.assigneeIds.includes(member.id) && task.ownerId !== member.id) return;
    const mentor = model.bootstrap.members.find((candidate) => candidate.id === task.mentorId && candidate.role === "mentor");
    if (!mentor || task.status === "unrecorded" || task.status === "not-started" || task.status === "complete" || task.status === "waiting-for-qa" || task.isBlocked || task.isWaitingOnDependency) return;
    if (acknowledgedQaRequests.some((request) => request.taskId === taskId) || model.bootstrap.qaRequests.some((request) => request.targetRefs.some((ref) => ref.kind === "task" && ref.id === task.id) && ["requested", "in-review"].includes(request.status))) return;
    const context = qaRequestContext.current;
    const mount = qaRequestMount.current;
    const workspace = lifecycle.captureWorkspace();
    const isCurrent = () => context === qaRequestContext.current && workspace.isCurrent();
    const lockId = `${qaRequestLockScope}:${taskId}`;
    if (qaRequestLocks.current.has(lockId)) return;
    qaRequestLocks.current.add(lockId);
    model.setDataMessage(null);
    const rememberAcceptedRequest = (requestId: string) => {
      setAcknowledgedQaRequests((current) => {
        const bootstrap = latestBootstrap.current;
        const alreadyReconciled = bootstrap.tasks.some((candidate) => candidate.id === taskId && candidate.status === "complete") ||
          bootstrap.qaRequests.some((request) => request.id === requestId && request.targetRefs.some((ref) => ref.kind === "task" && ref.id === taskId));
        if (alreadyReconciled || current.some((request) => request.requestId === requestId)) return current;
        return [...current, { taskId, requestId }];
      });
    };
    let acceptedRequestId: string;
    try {
      const acceptedRequest = await createQaRequestRecord({
        projectId: task.projectId,
        targetRefs: [{ kind: "task", id: task.id }],
        subject: `${task.title} — QA request`,
        mentorId: mentor.id,
      }, model.handleUnauthorized, localActorMemberId);
      acceptedRequestId = acceptedRequest.id;
    } catch (error) {
      if (isCurrent()) model.setDataMessage(toErrorMessage(error));
      qaRequestLocks.current.delete(lockId);
      return;
    }
    if (!isCurrent()) {
      if (qaRequestMount.current === mount && qaRequestAccountId.current === accountId) {
        rememberAcceptedRequest(acceptedRequestId);
      }
      qaRequestLocks.current.delete(lockId);
      return;
    }
    rememberAcceptedRequest(acceptedRequestId);
    try {
      if (!await workspace.refresh(isCurrent) && isCurrent()) model.setDataMessage("QA was requested, but the task status could not be refreshed. Reload to see the latest status.");
    } catch {
      if (isCurrent()) model.setDataMessage("QA was requested, but the task status could not be refreshed. Reload to see the latest status.");
    } finally {
      qaRequestLocks.current.delete(lockId);
    }
  }, [model, acknowledgedQaRequests, lifecycle, qaRequestLockScope, accountId, localActorMemberId]);

  const closeQaReportModal = useCallback(() => { resetEditor(); model.setQaReportModalMode(null); }, [model, resetEditor]);

  const openCreateMilestoneReportModal = useCallback((milestoneId?: string, onReturn?: () => void) => {
    const draft = buildEmptyTestResultPayload(model.scopedBootstrap);
    const defaultMilestoneId = draft.targetRefs.find((ref) => ref.kind === "milestone")?.id;
    const milestone = model.scopedBootstrap.milestones.find((candidate) => candidate.id === (milestoneId ?? defaultMilestoneId));
    leaveTaskDetails();
    returnToDetails.current = onReturn ?? null;
    model.setMilestoneReportDraft({ ...draft, targetRefs: milestone ? [{ kind: "milestone", id: milestone.id }] : [], projectId: milestone?.projectIds[0] ?? draft.projectId });
    model.setMilestoneReportFindings("");
    model.setMilestoneReportModalMode("create");
  }, [leaveTaskDetails, model]);

  const closeMilestoneReportModal = useCallback(() => {
    resetEditor();
    model.setMilestoneReportModalMode(null);
    model.setMilestoneReportFindings("");
  }, [model, resetEditor]);

  const handleWorkLogSubmit = useCallback(async (milestone: React.FormEvent<HTMLFormElement>) => {
    milestone.preventDefault();
    if (!model.workLogModalMode) return;
    const operation = lifecycle.beginOperation();
    if (!operation) return;
    model.setDataMessage(null);

    try {
      const taskExists = model.scopedBootstrap.tasks.some((task) => task.id === model.workLogDraft.taskId);
      if (!taskExists) {
        model.setDataMessage("Choose a task in this workspace before saving the work log.");
        return;
      }

      const participantIds = getUniqueValidMemberIds(model.workLogDraft.participantIds, model);
      if (participantIds.length === 0) {
        model.setDataMessage("Please choose at least one participant before saving the work log.");
        return;
      }

      const payload: WorkLogPayload = {
        ...model.workLogDraft,
        notes: model.workLogDraft.notes.trim(),
        participantIds,
      };

      await createWorkLogRecord(payload, model.handleUnauthorized);
      if (workTimerKey && payload.submissionId) {
        try { clearTimer(workTimerKey, payload.submissionId); }
        catch { if (operation.isCurrent()) model.setDataMessage("Work saved. Discard the old timer before starting another."); }
      }
      await operation.refresh();
      if (operation.isCurrent()) closeWorkLogModal();
    } catch (error) {
      if (operation.isCurrent()) model.setDataMessage(toErrorMessage(error));
    } finally {
      operation.finish();
    }
  }, [model, lifecycle, closeWorkLogModal, workTimerKey]);

  const handleQaReportSubmit = useCallback(async (milestone: React.FormEvent<HTMLFormElement>, requestedStatus: QaReportPayload["status"] = "submitted") => {
    milestone.preventDefault();
    if (!model.qaReportModalMode) return;
    const canSubmitQa = Boolean(model.sessionUser && !model.isPublicDemoSession && model.signedInMember && ["lead", "mentor", "admin"].includes(model.signedInMember.role));
    const canReviewQa = Boolean(model.sessionUser && !model.isPublicDemoSession && model.signedInMember && ["mentor", "admin"].includes(model.signedInMember.role));
    if (requestedStatus === "reviewed" && !canReviewQa) {
      model.setDataMessage("Only the signed-in mentor or admin can approve a QA report.");
      return;
    }
    if (!canSubmitQa) {
      model.setDataMessage("Only a signed-in lead, mentor, or admin can submit a QA report.");
      return;
    }
    const operation = lifecycle.beginOperation();
    if (!operation) return;
    model.setDataMessage(null);

    try {
      const taskRef = model.qaReportDraft.targetRefs.find((ref) => ref.kind === "task");
      const task = model.scopedBootstrap.tasks.find((candidate) => candidate.id === taskRef?.id);
      if (!task) {
        model.setDataMessage("Choose a task in this workspace before saving the QA report.");
        return;
      }

      const participantIds = getUniqueValidMemberIds(model.qaReportDraft.participantIds, model);
      if (participantIds.length === 0) {
        model.setDataMessage("Please choose at least one participant before saving the QA report.");
        return;
      }

      const reportDate = model.qaReportDraft.createdAt;
      const payload: QaReportPayload = {
        reportType: "qa",
        projectId: task.projectId,
        targetRefs: [{ kind: "task", id: task.id }],
        createdByMemberId: model.qaReportDraft.createdByMemberId ?? null,
        requestedById: model.qaReportDraft.requestedById ?? null,
        mentorId: model.qaReportDraft.mentorId ?? null,
        result: model.qaReportDraft.result,
        summary: model.qaReportDraft.summary.trim(),
        participantIds,
        notes: model.qaReportDraft.notes.trim(),
        createdAt: reportDate,
        evidenceNotes: model.qaReportDraft.evidenceNotes?.trim() || "",
        photoUrl: model.qaReportDraft.photoUrl ?? "",
        status: requestedStatus,
        reviewedById: null,
        reviewedAt: null,
      };

      await createQaReportRecord(payload, model.handleUnauthorized, localActorMemberId);
      await operation.refresh();
      if (operation.isCurrent()) closeQaReportModal();

    } catch (error) {
      if (operation.isCurrent()) model.setDataMessage(toErrorMessage(error));
    } finally {
      operation.finish();
    }
  }, [model, lifecycle, closeQaReportModal, localActorMemberId]);

  const handleMilestoneReportSubmit = useCallback(async (milestone: React.FormEvent<HTMLFormElement>) => {
    milestone.preventDefault();
    if (!model.milestoneReportModalMode) return;
    const operation = lifecycle.beginOperation();
    if (!operation) return;
    model.setDataMessage(null);

    try {
      const milestoneRef = model.milestoneReportDraft.targetRefs.find((ref) => ref.kind === "milestone");
      const milestoneExists = model.bootstrap.milestones.some((item) => item.id === milestoneRef?.id);
      if (!milestoneExists) {
        model.setDataMessage("Please choose a real milestone before saving the milestone report.");
        return;
      }

      const normalizedSummary = model.milestoneReportDraft.summary.trim();

      const findings: string[] = Array.from(
        new Set(
          model.milestoneReportFindings
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter((line) => line.length > 0),
        ),
      );

      const milestone = model.bootstrap.milestones.find((candidate) => candidate.id === milestoneRef?.id) ?? null;
      const reportDate = model.milestoneReportDraft.createdAt;
      const payload: TestResultPayload = {
        reportType: "practice",
        projectId: milestone?.projectIds[0] ?? model.bootstrap.projects.find(project => project.id === selectedProjectId && project.seasonId === milestone?.seasonId)?.id ??
          model.bootstrap.projects.find(project => project.seasonId === milestone?.seasonId)?.id ?? model.milestoneReportDraft.projectId,
        targetRefs: milestone ? [{ kind: "milestone", id: milestone.id }] : [],
        createdByMemberId: model.milestoneReportDraft.createdByMemberId ?? null,
        requestedById: model.milestoneReportDraft.requestedById ?? null,
        mentorId: model.milestoneReportDraft.mentorId ?? null,
        practiceComparison: milestone?.type === "practice" ? model.milestoneReportDraft.practiceComparison : undefined,
        result: model.milestoneReportDraft.result,
        summary: normalizedSummary,
        notes: findings.join("\n"),
        createdAt: reportDate,
        participantIds: model.milestoneReportDraft.participantIds ?? [],
        evidenceNotes: model.milestoneReportDraft.evidenceNotes ?? "",
        status: model.milestoneReportDraft.status,
        photoUrl: model.milestoneReportDraft.photoUrl ?? "",
      };

      await createTestResultRecord(payload, model.handleUnauthorized);
      await operation.refresh();
      if (operation.isCurrent()) closeMilestoneReportModal();

    } catch (error) {
      if (operation.isCurrent()) model.setDataMessage(toErrorMessage(error));
    } finally {
      operation.finish();
    }
  }, [model, lifecycle, closeMilestoneReportModal, selectedProjectId]);

  return { workTimerKey, handleWorkLogSubmit, handleQaReportSubmit, handleMilestoneReportSubmit,
    isSavingWorkLog: lifecycle.isSaving && Boolean(model.workLogModalMode),
    isSavingQaReport: lifecycle.isSaving && Boolean(model.qaReportModalMode),
    isSavingMilestoneReport: lifecycle.isSaving && Boolean(model.milestoneReportModalMode),
    closeMilestoneReportModal, closeQaReportModal, closeWorkLogModal, openCreateMilestoneReportModal, openCreateQaReportModal, openCreateWorkLogModal, requestTaskQa, requestedQaTaskIds };
}
