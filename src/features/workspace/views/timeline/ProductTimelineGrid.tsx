import React, { useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Link2, TriangleAlert } from "lucide-react";
import type { BootstrapPayload } from "@/types/bootstrap";
import type { TaskRecord } from "@/types/recordsExecution";
import { ModalDialog } from "@/components/ModalDialog";
import { IconChevronRight } from "@/components/shared/Icons";
import { localTodayDate } from "@/lib/dateUtils";
import { endOfTimelineWeek, startOfTimelineWeek } from "@/features/workspace/shared/timeline/timelineDateUtils";
import { indexRecordsById } from "@/features/workspace/shared/model/indexRecordsById";
import { TaskAssigneeSummary } from "@/features/workspace/shared/task/TaskAssigneeSummary";
import { TeamIcon } from "@/features/workspace/shared/team/TeamIcon";
import { useTimelineShellSizing } from "./hooks/useTimelineShellSizing";
import { buildTimelineTaskToneStyle } from "./model/timelineTaskColors";
import { getTimelineTaskStatusLabel, TimelineTaskStatusLogo } from "./TimelineTaskStatusLogo";
import type { TimelineTaskStatusSignal } from "./timelineGridBodyUtils";
import { ProductTimelineDependencies } from "./ProductTimelineDependencies";
import { getProductTimelineTaskLinks } from "./model/productTimelineDependencies";
import { buildProductTimelineProjects, getProductTimelineInspection, getProductTimelineTaskContext, getProductTimelineTaskSpan } from "./model/productTimelineModel";
import type { GroupBy } from "./model/productTimelineModel";

interface ProductTimelineGridProps {
  bootstrap: BootstrapPayload;
  tasks: TaskRecord[];
  days: string[];
  groupBy: GroupBy;
  zoom?: number;
  selectedDate: string | null;
  onSelectDate: (day: string) => void;
  onOpenTask: (task: TaskRecord) => void;
  milestoneLane?: ReactNode;
  isAllProjectsView: boolean;
}

export function ProductTimelineGrid({ bootstrap, tasks, days, groupBy, zoom = 1, selectedDate, onSelectDate, onOpenTask, milestoneLane, isAllProjectsView }: ProductTimelineGridProps) {
  const shellRef = useRef<HTMLDivElement | null>(null);
  const datesRef = useRef<HTMLDivElement | null>(null);
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);
  const projectHeaderRef = useRef<HTMLDivElement | null>(null);
  const workHeaderRef = useRef<HTMLDivElement | null>(null);
  const shellWidth = useTimelineShellSizing(shellRef);
  const projectWidth = useTimelineShellSizing(projectHeaderRef);
  const workWidth = useTimelineShellSizing(workHeaderRef);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const membersById = useMemo(() => indexRecordsById(bootstrap.members), [bootstrap.members]);
  const projects = useMemo(() => buildProductTimelineProjects(bootstrap, tasks, days, groupBy), [bootstrap, tasks, days, groupBy]);
  const today = localTodayDate();
  const weekEnds = new Set(days.filter((day) => endOfTimelineWeek(day) === day));
  const contexts = useMemo(() => Object.fromEntries(tasks.map((task) => [task.id, getProductTimelineTaskContext(task, bootstrap, today)])), [bootstrap, tasks, today]);
  const inspectionTask = inspectedId ? tasks.find((task) => task.id === inspectedId) : undefined;
  const inspection = inspectionTask ? getProductTimelineInspection(inspectionTask, bootstrap) : null;
  const clampedZoom = Math.min(4, Math.max(1, zoom));
  const fixedWidth = (isAllProjectsView ? projectWidth : 0) + workWidth;
  const gridWidth = shellWidth ? fixedWidth + Math.max(1, shellWidth - fixedWidth) * clampedZoom : undefined;
  const style = { "--schedule-project-width": isAllProjectsView ? "64px" : "0px", "--schedule-day-count": Math.max(1, days.length), "--schedule-zoom": clampedZoom, width: gridWidth } as CSSProperties;
  const toggle = (id: string) => setCollapsed((previous) => {
    const next = new Set(previous);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const dateLabel = (day: string, options: Intl.DateTimeFormatOptions) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, options);

  const renderCounts = (records: TaskRecord[]) => {
    const stateCounts = new Map<TimelineTaskStatusSignal, { count: number; status: TaskRecord["status"] }>();
    for (const task of records) {
      const signal = contexts[task.id].signal;
      const current = stateCounts.get(signal);
      stateCounts.set(signal, { count: (current?.count ?? 0) + 1, status: current?.status ?? task.status });
    }
    const stateOrder: TimelineTaskStatusSignal[] = ["not-started", "in-progress", "waiting-for-qa", "waiting-on-dependency", "blocked", "complete"];
    const overdue = records.filter((task) => contexts[task.id].overdue).length;
    return <span className="product-timeline-count">
      <span className="product-timeline-count-total">{records.length} task{records.length === 1 ? "" : "s"}</span>
      {stateOrder.map((signal) => {
        const state = stateCounts.get(signal);
        return state ? <span key={signal} className="product-timeline-state-count" role="img" aria-label={`${state.count} task${state.count === 1 ? "" : "s"} ${getTimelineTaskStatusLabel(signal).toLowerCase()}`} title={getTimelineTaskStatusLabel(signal)}><TimelineTaskStatusLogo compact signal={signal} status={state.status} />{state.count}</span> : null;
      })}
      {overdue > 0 && <span className="product-timeline-state-count is-overdue" role="img" aria-label={`${overdue} overdue task${overdue === 1 ? "" : "s"}`} title="Overdue"><TriangleAlert size={12} aria-hidden="true" />{overdue}</span>}
    </span>;
  };

  const summary = (name: string, records: TaskRecord[], id: string, project = false) => {
    const isCollapsed = collapsed.has(id);
    const team = groupBy === "team" && !project && records.length ? contexts[records[0].id].team : undefined;
    const overdue = records.filter((task) => contexts[task.id].overdue).length;
    const stateCounts = new Map<TimelineTaskStatusSignal, { count: number; status: TaskRecord["status"] }>();
    for (const task of records) {
      const signal = contexts[task.id].signal;
      const current = stateCounts.get(signal);
      stateCounts.set(signal, { count: (current?.count ?? 0) + 1, status: current?.status ?? task.status });
    }
    const stateOrder: TimelineTaskStatusSignal[] = ["not-started", "in-progress", "waiting-for-qa", "waiting-on-dependency", "blocked", "complete"];
    const stateDetails = stateOrder.flatMap((signal) => {
      const state = stateCounts.get(signal);
      return state ? [`${state.count} task${state.count === 1 ? "" : "s"} ${getTimelineTaskStatusLabel(signal).toLowerCase()}`] : [];
    });
    const details = [`${records.length} task${records.length === 1 ? "" : "s"}`, ...stateDetails, ...(overdue ? [`${overdue} overdue task${overdue === 1 ? "" : "s"}`] : [])].join(" · ");
    const counts = renderCounts(records);
    return (
    <div className={`product-timeline-row product-timeline-summary${project ? " is-project" : ""}${isCollapsed ? " is-collapsed" : ""}`} key={id}>
      {!project && <div className="product-timeline-work">
        <button type="button" className="product-timeline-collapse" aria-expanded={!isCollapsed} onClick={() => toggle(id)}>
          <IconChevronRight />{team && <TeamIcon team={team} />}<span>{name}</span>
        </button>
        {counts}
      </div>}
      <div className="product-timeline-track">
        {isCollapsed && (() => {
          const spans = records.flatMap((task) => {
            const span = getProductTimelineTaskSpan(task, days);
            return span ? [{ task, span, signal: contexts[task.id].signal }] : [];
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

  const renderTask = (task: TaskRecord, groupKey: string) => {
    const context = contexts[task.id];
    const span = getProductTimelineTaskSpan(task, days);
    const rowKey = `${groupKey}:${task.id}`;
    const signal = context.signal;
    const warning = [context.overdueLabel, context.unavailableTargets.length ? `Unavailable target: ${context.unavailableTargets.join(", ")}` : ""].filter(Boolean).join(" · ");
    return <div key={rowKey} className="product-timeline-row product-timeline-task" data-task-id={task.id} data-group-key={groupKey}>
        <div className="product-timeline-work">
          <span className="product-timeline-task-assignees">
            <TaskAssigneeSummary compact task={task} membersById={membersById} />
            {warning && <span className={`product-timeline-warning${context.overdue ? " is-overdue" : ""}`} role="img" aria-label={warning} title={warning}><TriangleAlert size={14} aria-hidden="true" /></span>}
            {context.hasHandoffs && <button type="button" className="product-timeline-inspect" aria-haspopup="dialog" aria-label={`Inspect handoffs for ${task.title}`} title="Inspect handoffs" onClick={() => setInspectedId(task.id)}><Link2 size={14} aria-hidden="true" /></button>}
            <span className="product-timeline-hours" role="img" aria-label={`${task.actualHours}h logged / ${task.estimatedHours}h allocated`} title={`${task.actualHours}h logged / ${task.estimatedHours}h allocated`}>{task.actualHours}h/{task.estimatedHours}h</span>
          </span>
        </div>
        <div className="product-timeline-track">
          {span ? <button type="button" data-tutorial-target="timeline-task-bar" className={`product-timeline-bar${task.status === "complete" ? " is-complete" : ""}${span.spillsLeft ? " spills-left" : ""}${span.spillsRight ? " spills-right" : ""}`} data-status-signal={signal} style={{ ...buildTimelineTaskToneStyle(signal), left: `${span.start / days.length * 100}%`, width: `${span.span / days.length * 100}%` }} onClick={() => onOpenTask(task)} aria-label={`Open ${context.description}`} title={context.description}>
            <span className="product-timeline-status" role="img" aria-label={context.state} title={context.state}><TimelineTaskStatusLogo compact signal={signal} status={task.status} /></span>
            {groupBy === "subsystem" && task.responsibleGroupId && <TeamIcon team={context.team} />}
            <span className="product-timeline-bar-title">{task.title}</span>
          </button> : null}
        </div>
      </div>;
  };

  return <>
    <div ref={shellRef} className="product-timeline-shell" data-tutorial-target="timeline-grid" role="region" aria-label="Product timeline" tabIndex={0}
      onPointerMove={(event) => {
        const dates = datesRef.current?.getBoundingClientRect();
        const overTrack = event.target instanceof Element && event.target.closest(".product-timeline-dates, .product-timeline-track, .schedule-milestone-track");
        const index = dates && dates.width > 0 ? Math.floor((event.clientX - dates.left) / dates.width * days.length) : -1;
        setHoveredDay(event.pointerType !== "touch" && overTrack && index >= 0 && index < days.length ? days[index] : null);
      }}
      onPointerLeave={() => setHoveredDay(null)} onPointerCancel={() => setHoveredDay(null)} onScroll={() => setHoveredDay(null)}>
    <div className="product-timeline-grid" style={style}>
      {milestoneLane && <div className="product-timeline-milestone-lane">{milestoneLane}</div>}
      <div className="product-timeline-row product-timeline-header">
        {isAllProjectsView && <div ref={projectHeaderRef} className="product-timeline-project-column">Project</div>}
        <div ref={workHeaderRef} className="product-timeline-work">Work</div>
        <div ref={datesRef} className="product-timeline-dates">
          {days.map((day) => <button type="button" key={day} className={`product-timeline-day${day === today ? " is-today" : ""}${day === selectedDate ? " is-selected" : ""}${weekEnds.has(day) ? " is-week-end" : ""}${day === startOfTimelineWeek(day) ? " is-week-start" : ""}${day === hoveredDay ? " is-hovered" : ""}`} aria-label={`${dateLabel(day, { weekday: "narrow" })} ${day.slice(8)} — Show agenda for ${dateLabel(day, { dateStyle: "full" })}`} aria-pressed={day === selectedDate} title={dateLabel(day, { dateStyle: "full" })} onClick={() => onSelectDate(day)}>
            <span>{dateLabel(day, { weekday: "narrow" })} </span><span>{day.slice(8)}</span>
          </button>)}
        </div>
      </div>
      <ProductTimelineDependencies dependencies={getProductTimelineTaskLinks(bootstrap)}>
      {projects.length > 0 && <div className="product-timeline-day-grid" aria-hidden="true">{days.map((day) => <span key={day} className={[day === today ? "is-today" : "", weekEnds.has(day) ? "is-week-end" : "", day === hoveredDay ? "is-hovered" : ""].filter(Boolean).join(" ") || undefined} />)}</div>}
      {projects.length ? projects.map((project) => {
        const projectTasks = Array.from(new Map(project.groups.flatMap((group) => group.tasks).map((task) => [task.id, task])).values());
        const projectContentHeight = project.groups.reduce((height, group) => height + (collapsed.has(`${project.id}:${group.id}`) ? 24 : 40 + group.tasks.length * 44), 0);
        const useHorizontalProjectName = projectContentHeight < 72;
        const renderGroups = () => project.groups.map((group) => {
            const groupKey = `${project.id}:${group.id}`;
            return <React.Fragment key={groupKey}>{summary(group.name, group.tasks, groupKey)}{!collapsed.has(groupKey) && group.tasks.map((task) => renderTask(task, groupKey))}</React.Fragment>;
        });
        if (!isAllProjectsView) return <React.Fragment key={project.id}>{renderGroups()}</React.Fragment>;
        return <div className="product-timeline-project-section" key={project.id}>
          <div className="product-timeline-project-header">
            <div className={`product-timeline-project-name${useHorizontalProjectName ? " is-horizontal" : ""}`} title={project.name}><span>{project.name}</span></div>
          </div>
          <div className="product-timeline-project-content">
            {project.groups.length ? renderGroups() : summary(project.name, projectTasks, `project:${project.id}`, true)}
          </div>
        </div>;
      }) : <p className="product-timeline-empty">No tasks match this schedule.</p>}
      </ProductTimelineDependencies>
    </div>
    </div>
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
