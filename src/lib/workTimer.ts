import { createClientOperationId } from "./appUtils/clientOperationId";
import { localTodayDate, workspaceNow } from "./dateUtils";

export interface WorkTimer {
  taskId: string;
  submissionId: string;
  started: number;
  minutes?: number;
}

export function timerKey(owner: string) {
  return "meco.work-timer.v1:" + owner;
}

export function readTimer(key: string): WorkTimer | null {
  const raw = sessionStorage.getItem(key);
  if (!raw) return null;
  const timer = JSON.parse(raw);
  if (!Number.isSafeInteger(timer?.started) || timer.started <= 0 ||
      typeof timer.taskId !== "string" || typeof timer.submissionId !== "string" ||
      (timer.minutes !== undefined && (!Number.isSafeInteger(timer.minutes) || timer.minutes < 0))) {
    throw new Error("Invalid work timer.");
  }
  return timer;
}

export function startTimer(key: string, taskId: string) {
  const timer = { taskId, submissionId: createClientOperationId(), started: Date.now() };
  sessionStorage.setItem(key, JSON.stringify(timer));
  return timer;
}

export function stopTimer(key: string, timer: WorkTimer) {
  const minutes = timer.minutes ?? Math.max(0, Math.floor((Date.now() - timer.started) / 60_000));
  const stopped = { ...timer, minutes };
  sessionStorage.setItem(key, JSON.stringify(stopped));
  return stopped;
}

export type TimedLogDraft = ReturnType<typeof timerDraft>;

export function timerDraft(timer: WorkTimer & { minutes: number }) {
  return { date: localTodayDate(workspaceNow(new Date(timer.started))), hours: timer.minutes / 60, submissionId: timer.submissionId };
}

export function clearTimer(key: string, submissionId: string) {
  if (readTimer(key)?.submissionId === submissionId) sessionStorage.removeItem(key);
}
