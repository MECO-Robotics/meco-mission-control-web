import { Timer, TimerOff } from "lucide-react";
import { useEffect, useState } from "react";
import { clearTimer, readTimer, startTimer, stopTimer, timerDraft } from "@/lib/workTimer";
import type { TaskRecord } from "@/types/recordsExecution";

interface Props {
  storageKey: string;
  task?: TaskRecord;
  collapsed?: boolean;
  tasks: TaskRecord[];
  onReview: (taskId: string, draft: ReturnType<typeof timerDraft>) => void;
}

export function TaskTimer({ storageKey, task, tasks, collapsed, onReview }: Props) {
  const [timer, setTimer] = useState(() => {
    try { return readTimer(storageKey); } catch { return undefined; }
  });
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!timer || timer.minutes !== undefined) return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [timer]);

  if (timer === undefined) return task ? <span role="alert">Timer unavailable. Log work manually.</span> : null;
  function update(discard = false) {
    try {
      const current = readTimer(storageKey);
      if (current?.submissionId !== timer?.submissionId) {
        setTimer(current);
        return;
      }
      if (!timer) {
        if (task) setTimer(startTimer(storageKey, task.id));
      } else if (discard) {
        if (!window.confirm("Discard the timer without logging this work?")) return;
        clearTimer(storageKey, timer.submissionId);
        setTimer(null);
      } else {
        const stopped = stopTimer(storageKey, timer);
        setTimer(stopped);
        onReview(stopped.taskId, timerDraft(stopped));
      }
    } catch { setTimer(undefined); }
  }

  if (!timer) return !task || task.status === "complete" ? null :
    <button type="button" className="secondary-action" onClick={() => update()}>Start timer</button>;
  const target = tasks.find(row => row.id === timer.taskId);
  const seconds = Math.max(0, Math.floor((now - timer.started) / 1000));
  const elapsed = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  const action = timer.minutes === undefined
    ? "Stop & review · " + elapsed
    : "Review " + timer.minutes + "m";
  if (!task) {
    if (!target) return null;
    const Icon = timer.minutes === undefined ? Timer : TimerOff;
    const label = action + " · " + target.title;
    return <button type="button" className="sidebar-nav-item" title={label} aria-label={label} onClick={() => update()}>
      <span className="sidebar-nav-item-icon"><Icon aria-hidden size={14} /></span>
      {!collapsed && <span className="sidebar-nav-item-label">{timer.minutes === undefined ? "Stop " + elapsed : action}</span>}
    </button>;
  }
  return <>
    {target ? <button type="button" className="secondary-action" onClick={() => update()}>
      {action}{target.id !== task.id && " · " + target.title}
    </button> : <span role="status">Timer outside this view. Switch back to review.</span>}
    <button type="button" className="ghost-button" onClick={() => update(true)}>Discard timer</button>
  </>;
}
