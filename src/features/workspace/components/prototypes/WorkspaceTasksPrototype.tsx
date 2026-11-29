import type { TaskViewTab } from "@/lib/workspaceNavigation";
import { PrototypeLines, PrototypeColumns, PrototypeRows, PrototypeSurface, PrototypeTimeline } from "./PrototypePrimitives";

export function WorkspaceTasksPrototype({ view }: { view: TaskViewTab }) {
  return <PrototypeSurface className={`tasks-prototype tasks-prototype-${view}`}>
    {view === "timeline" ? <div className="task-timeline-prototype"><div className="task-timeline-labels"><div className="task-timeline-ruler"><i /><i /><i /><i /><i /><i /></div><PrototypeRows count={6} /></div><div className="task-timeline-chart"><div className="view-prototype-ruler"><i /><i /><i /><i /><i /><i /></div><PrototypeTimeline /></div><aside className="task-timeline-agenda"><PrototypeLines count={2} /><PrototypeRows count={4} /></aside></div> : null}
    {view === "robot-map" ? <div className="robot-map-prototype"><aside><PrototypeLines count={2} /><PrototypeRows count={5} /></aside><div className="robot-map-prototype-canvas"><span /><span /><span /><span /><i /><i /><i /><i /></div><aside className="robot-map-prototype-inspector"><PrototypeLines count={2} /><PrototypeRows count={4} /></aside></div> : null}
    {view === "kanban" ? <PrototypeColumns count={4}>{Array.from({ length: 4 }, (_, column) => <div className="kanban-prototype-column" key={column}><div className="kanban-prototype-column-heading"><PrototypeLines count={1} /><span /></div>{Array.from({ length: column === 1 ? 3 : 2 }, (_, card) => <article className="kanban-prototype-card" key={card}><PrototypeLines count={2} /><div><span /><span /></div></article>)}</div>)}</PrototypeColumns> : null}
  </PrototypeSurface>;
}
