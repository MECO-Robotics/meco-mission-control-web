import { ClearResultsButton } from "../../shared/filters/ClearResultsButton";
import { formatTaskDetailStatus } from "@/features/workspace/shared/model/workspaceOptions";
import React, { useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Link2, TriangleAlert } from "lucide-react";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskRecord } from "@/types/recordsExecution";
import { ModalDialog } from "@/components/ModalDialog";
import { IconChevronRight } from "@/components/shared/Icons";
import { formatLoggedTime, localTodayDate } from "@/lib/dateUtils";
import { endOfTimelineWeek } from "@/features/workspace/shared/timeline/timelineDateUtils";
import { TimelineDateHeader, TimelineDayGrid, TimelineHoverRegion } from "./TimelineDayColumns";
import { indexRecordsById } from "@/lib/recordIds";
import { TaskAssigneeSummary } from "@/features/workspace/shared/task/TaskAssigneeSummary";
import { TeamIcon } from "@/features/workspace/shared/team/TeamIcon";
import { useTimelineShellSizing } from "./hooks/useTimelineShellSizing";
import { buildTimelineTaskToneStyle } from "./model/timelineTaskColors";
import { TaskStatusLogo } from "@/features/workspace/shared/task/TaskStatusLogo";
import { TASK_STATUS_ORDER } from "../../shared/task/taskStatusOrder";
import type { TaskStatusSignal } from "@/features/workspace/shared/task/taskPlanning";
import { ProductTimelineDependencies } from "./ProductTimelineDependencies";
import { buildProductTimeline, getProductTimelineInspection, timelineHandoffIds } from "./model/productTimelineModel";
import type { TaskGroupBy } from "@/features/workspace/shared/task/taskGroups";

interface ProductTimelineGridProps {
  onClearResults?: () => void;
  bootstrap: BootstrapPayload;
  handoffBootstrap: BootstrapPayload;
  tasks: TaskRecord[];
  days: string[];
  groupBy: TaskGroupBy;
  zoom?: number;
  selectedDate: string | null;
  onSelectDate: (day: string) => void;
  onOpenTask: (task: TaskRecord) => void;
  milestoneLane?: ReactNode;
  isAllProjectsView: boolean;
}

export function ProductTimelineGrid({ onClearResults, bootstrap, handoffBootstrap, tasks, days, groupBy, zoom = 1, selectedDate, onSelectDate, onOpenTask, milestoneLane, isAllProjectsView }: ProductTimelineGridProps) {
  const shellRef = useRef<HTMLDivElement | null>(null);
  const datesRef = useRef<HTMLDivElement | null>(null);
  const projectHeaderRef = useRef<HTMLDivElement | null>(null);
  const workHeaderRef = useRef<HTMLDivElement | null>(null);
  const shellWidth = useTimelineShellSizing(shellRef);
  const projectWidth = useTimelineShellSizing(projectHeaderRef);
  const workWidth = useTimelineShellSizing(workHeaderRef);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const membersById = useMemo(() => indexRecordsById(bootstrap.members), [bootstrap.members]);
  const today = localTodayDate();
  const weekEnds = useMemo(() => new Set(days.filter(day => endOfTimelineWeek(day) === day)), [days]);
  const handoffs = useMemo(() => timelineHandoffIds(handoffBootstrap), [handoffBootstrap]);
  const { projects, contexts, dependencies } = useMemo(
    () => buildProductTimeline(bootstrap, tasks, days, groupBy, today, handoffs),
    [bootstrap, tasks, days, groupBy, today, handoffs],
  );
  const inspectionTask = inspectedId ? tasks.find((task) => task.id === inspectedId) : undefined;
  const inspection = inspectionTask ? getProductTimelineInspection(inspectionTask, handoffBootstrap, bootstrap.tasks) : null;
  const clampedZoom = Math.min(4, Math.max(1, zoom));
  const fixedWidth = (isAllProjectsView ? projectWidth : 0) + workWidth;
  const gridWidth = shellWidth ? fixedWidth + Math.max(1, shellWidth - fixedWidth) * clampedZoom : undefined;
  const style = { "--schedule-project-width": isAllProjectsView ? "64px" : "0px", "--schedule-day-count": Math.max(1, days.length), "--schedule-zoom": clampedZoom, width: gridWidth } as CSSProperties;
  const toggle = (id: string) => setCollapsed((previous) => {
    const next = new Set(previous);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const summary = (name: string, records: TaskRecord[], id: string) => {
    const isCollapsed = collapsed.has(id);
    const team = groupBy === "team" && records.length ? contexts[records[0].id].team : undefined;
    const stateCounts = new Map<TaskStatusSignal, number>();
    let overdue = 0;
    for (const task of records) {
      const context = contexts[task.id];
      if (context.overdue) overdue++;
      stateCounts.set(context.signal, (stateCounts.get(context.signal) ?? 0) + 1);
    }
    const statuses = TASK_STATUS_ORDER.flatMap((signal) => {
      const count = stateCounts.get(signal);
      if (!count) return [];
      const label = formatTaskDetailStatus(signal);
      return [{ signal, count, label, text: `${count} task${count === 1 ? "" : "s"} ${label.toLowerCase()}` }];
    });
    const total = `${records.length} task${records.length === 1 ? "" : "s"}`;
    const overdueLabel = overdue ? `${overdue} overdue task${overdue === 1 ? "" : "s"}` : "";
    const details = [total, ...statuses.map(({ text }) => text), overdueLabel].filter(Boolean).join(" · ");
    const counts = <span className="product-timeline-count">
      <span className="product-timeline-count-total">{total}</span>
      {statuses.map(({ signal, count, label, text }) => (
        <span key={signal} className="product-timeline-state-count" role="img" aria-label={text} title={label}>
          <TaskStatusLogo compact signal={signal} />{count}
        </span>
      ))}
      {overdue > 0 && <span className="product-timeline-state-count is-overdue" role="img" aria-label={overdueLabel} title="Overdue"><TriangleAlert size={12} aria-hidden="true" />{overdue}</span>}
    </span>;
    return (
    <div className={`product-timeline-row product-timeline-summary${isCollapsed ? " is-collapsed" : ""}`} key={id}>
      <div className="product-timeline-work">
        <button type="button" className="product-timeline-collapse" aria-expanded={!isCollapsed} onClick={() => toggle(id)}>
          <IconChevronRight />{team && <TeamIcon team={team} />}<span>{name}</span>
        </button>
        {counts}
      </div>
      <div className="product-timeline-track">
        {isCollapsed && (() => {
          const spans = records.map(task => {
            const { span, signal } = contexts[task.id];
            return { task, span, signal };
          }).sort((a, b) => a.span.start - b.span.start || a.task.id.localeCompare(b.task.id));
          if (!spans.length) return null;
          const start = spans[0].span.start;
          const end = Math.max(...spans.map(({ span }) => span.start + span.span));
          const representativeCount = Math.min(4, spans.length);
          const representatives = Array.from({ length: representativeCount }, (_, index) => spans[Math.round(index * (spans.length - 1) / Math.max(1, representativeCount - 1))]);
          const dated = records.filter((task) => task.startDate && task.dueDate);
          const dates = dated.length
            ? `${dated.reduce((first, task) => task.startDate! < first ? task.startDate! : first, dated[0].startDate!)} – ${dated.reduce((last, task) => task.dueDate! > last ? task.dueDate! : last, dated[0].dueDate!)}`
            : "Dates unknown";
          return <button type="button" aria-label={`Expand ${name}`} aria-description={`${details} · ${dates}`} title={`${name} · ${details} · ${dates}`} data-group-key={id} data-task-ids={spans.map(({ task }) => task.id).join(" ")} onClick={() => toggle(id)} className="product-timeline-summary-span is-multiple" style={{ left: `${start / days.length * 100}%`, width: `${(end - start) / days.length * 100}%` }}>
            {representatives.map(({ task, span, signal }, index) => <span key={task.id} aria-hidden="true" className="product-timeline-summary-line" style={{ ...buildTimelineTaskToneStyle(signal), left: `${(span.start - start) / (end - start) * 100}%`, width: `${span.span / (end - start) * 100}%`, top: `${35 + index * (45 / Math.max(1, representatives.length - 1))}%` } as CSSProperties} />)}
          </button>;
        })()}
      </div>
    </div>
  );
  };

  return <>
    <TimelineHoverRegion shellRef={shellRef} datesRef={datesRef} days={days}>
    <div className="product-timeline-grid" style={style}>
      {milestoneLane && <div className="product-timeline-milestone-lane">{milestoneLane}</div>}
      <div className="product-timeline-row product-timeline-header">
        {isAllProjectsView && <div ref={projectHeaderRef} className="product-timeline-project-column">Project</div>}
        <div ref={workHeaderRef} className="product-timeline-work">Work</div>
        <TimelineDateHeader datesRef={datesRef} days={days} today={today} selectedDate={selectedDate} weekEnds={weekEnds} onSelectDate={onSelectDate} />
      </div>
      <ProductTimelineDependencies dependencies={dependencies}>
      {projects.length > 0 && <TimelineDayGrid days={days} today={today} weekEnds={weekEnds} />}
      {projects.length ? projects.map((project) => {
        const projectContentHeight = project.groups.reduce((height, group) => height + (collapsed.has(`${project.id}:${group.id}`) ? 24 : 40 + group.tasks.length * 44), 0);
        const useHorizontalProjectName = projectContentHeight < 72;
        const groups = project.groups.map((group) => {
            const groupKey = `${project.id}:${group.id}`;
            return <React.Fragment key={groupKey}>
              {summary(group.label.name, group.tasks, groupKey)}
              {!collapsed.has(groupKey) && (
                <TimelineTaskRows tasks={group.tasks} contexts={contexts} groupKey={groupKey}
                  groupBy={groupBy} dayCount={days.length} membersById={membersById}
                  onInspect={setInspectedId} onOpenTask={onOpenTask} />
              )}
            </React.Fragment>;
        });
        if (!isAllProjectsView) return <React.Fragment key={project.id}>{groups}</React.Fragment>;
        return <div className="product-timeline-project-section" key={project.id}>
          <div className="product-timeline-project-header">
            <div className={`product-timeline-project-name${useHorizontalProjectName ? " is-horizontal" : ""}`} title={project.name}><span>{project.name}</span></div>
          </div>
          <div className="product-timeline-project-content">
            {groups}
          </div>
        </div>;
      }) : (
        <p className="product-timeline-empty">
          No tasks match this schedule.
          <ClearResultsButton onClick={onClearResults} />
        </p>
      )}
      </ProductTimelineDependencies>
    </div>
    </TimelineHoverRegion>
    {inspectionTask && inspection && <ModalDialog label={`Handoffs for ${inspectionTask.title}`} onClose={() => setInspectedId(null)} dismissOnBackdrop>
      <section className="modal-card product-timeline-handoffs-modal">
        <div className="panel-header compact-header roster-modal-header">
          <h3>Handoffs for {inspectionTask.title}</h3>
          <button type="button" className="secondary-action" aria-label="Close handoffs" onClick={() => setInspectedId(null)}>Close</button>
        </div>
        <div className="product-timeline-handoffs-body">
          {inspection.blockers.length > 0 && <div><strong>Recorded blockers</strong><ul>{inspection.blockers.map((risk) => <li key={risk.id}>{risk.title}</li>)}</ul></div>}
          {inspectionTask.isBlocked && !inspection.blockers.length && <p>Recorded as blocked. Open task details for context.</p>}
          {([ ["Prerequisites", inspection.incoming], ["Downstream work", inspection.downstream] ] as const).map(([label, items]) => <div key={label}><strong>{label}</strong>{items.length ? <ul>{items.map((item) => <li key={item.id}>{item.task ? <button type="button" className="product-timeline-related-title" onClick={() => { setInspectedId(null); onOpenTask(item.task!); }}>{item.label}</button> : <span>{item.label}</span>}<span className="product-timeline-relationship">{item.state}</span></li>)}</ul> : <p>None recorded.</p>}</div>)}
        </div>
      </section>
    </ModalDialog>}
  </>;
}

const TimelineTaskRows = React.memo(function TimelineTaskRows({
  tasks, contexts, groupKey, groupBy, dayCount, membersById, onInspect, onOpenTask,
}: Pick<ProductTimelineGridProps, "tasks" | "groupBy" | "onOpenTask"> & {
  contexts: ReturnType<typeof buildProductTimeline>["contexts"];
  groupKey: string;
  dayCount: number;
  membersById: Record<string, BootstrapPayload["members"][number]>;
  onInspect: (taskId: string) => void;
}) {
  return tasks.map(task => {
    const context = contexts[task.id];
    const { span, signal } = context;
    const rowKey = `${groupKey}:${task.id}`;
    const end = span.start + span.span;
    // On compact charts place the handoff beside the dated bar, inside its end only for a full-range task.
    const inspectStyle = end < dayCount ? { left: `${end / dayCount * 100}%` }
      : { right: span.start ? `${(1 - span.start / dayCount) * 100}%` : 0 };
    const logged = formatLoggedTime(task.actualHours);
    const hoursLabel = `${logged} logged / ${task.estimatedHours}h allocated`;
    const warning = [context.overdueLabel, context.unavailableTargets.length ? `Unavailable target: ${context.unavailableTargets.join(", ")}` : ""].filter(Boolean).join(" · ");
    return <div key={rowKey} className="product-timeline-row product-timeline-task" data-task-id={task.id} data-group-key={groupKey}>
        <div className="product-timeline-work">
          <span className="product-timeline-task-assignees">
            <TaskAssigneeSummary compact task={task} membersById={membersById} />
            {warning && <span className={`product-timeline-warning${context.overdue ? " is-overdue" : ""}`} role="img" aria-label={warning} title={warning}><TriangleAlert size={14} aria-hidden="true" /></span>}
            {context.hasHandoffs && <button type="button" className="product-timeline-inspect" style={inspectStyle} aria-haspopup="dialog" aria-label={`Inspect handoffs for ${task.title}`} title="Inspect handoffs" onClick={() => onInspect(task.id)}><Link2 size={14} aria-hidden="true" /></button>}
            <span className="product-timeline-hours" role="img" aria-label={hoursLabel} title={hoursLabel}>{logged}/{task.estimatedHours}h</span>
          </span>
        </div>
        <div className="product-timeline-track">
          <button type="button" data-tutorial-target="timeline-task-bar" className={`product-timeline-bar${context.hasHandoffs && !span.start && end === dayCount ? " has-inset-handoff" : ""}${task.status === "complete" ? " is-complete" : ""}${span.spillsLeft ? " spills-left" : ""}${span.spillsRight ? " spills-right" : ""}`} data-status-signal={signal} style={{ ...buildTimelineTaskToneStyle(signal), left: `${span.start / dayCount * 100}%`, width: `${span.span / dayCount * 100}%` }} onClick={() => onOpenTask(task)} aria-label={`Open ${context.description}`} title={context.description}>
            <span className="product-timeline-status" role="img" aria-label={context.state} title={context.state}><TaskStatusLogo compact signal={signal} status={task.status} /></span>
            {groupBy === "subsystem" && task.responsibleGroupId && <TeamIcon team={context.team} />}
            <span className="product-timeline-bar-title">{task.title}</span>
          </button>
        </div>
      </div>;
  });
});
