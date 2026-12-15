import type { CSSProperties } from "react";
import type { TaskStatusSignal } from "@/features/workspace/shared/task/taskPlanning";
export const TIMELINE_STATUS_TONES: Record<TaskStatusSignal, string> = {
  unrecorded: "neutral", "not-started": "neutral", "in-progress": "warning", "waiting-for-qa": "info",
  complete: "success", blocked: "danger", "waiting-on-dependency": "warning",
};
export function buildTimelineTaskToneStyle(signal: TaskStatusSignal): CSSProperties {
  const tone = TIMELINE_STATUS_TONES[signal];
  return {
    "--timeline-task-bar-background": `var(--status-${tone}-bg)`,
    "--timeline-task-bar-text-color": `var(--status-${tone}-text)`,
  } as CSSProperties;
}
