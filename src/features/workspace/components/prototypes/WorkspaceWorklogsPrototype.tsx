import type { WorklogsViewTab } from "@/lib/workspaceNavigation";
import { PrototypeLines, PrototypeSurface } from "./PrototypePrimitives";

export function WorkspaceWorklogsPrototype({ view }: { view: WorklogsViewTab }) {
  return <PrototypeSurface className={`worklogs-prototype worklogs-prototype-${view}`}>
    {view === "activity" ? <div className="view-prototype-feed">{Array.from({ length: 6 }, (_, index) => <div className="view-prototype-feed-event" key={index}><span className="view-prototype-avatar" /><span className="view-prototype-feed-stem" /><div className="activity-prototype-entry"><PrototypeLines count={2} /><span className="activity-prototype-meta" /></div></div>)}</div> : null}
    {view === "logs" ? <div className="worklog-table-prototype"><div className="worklog-table-prototype-head">{Array.from({ length: 6 }, (_, index) => <PrototypeLines count={1} key={index} />)}</div>{Array.from({ length: 7 }, (_, index) => <div className="worklog-table-prototype-row" key={index}><div><PrototypeLines count={2} /></div><PrototypeLines count={1} /><PrototypeLines count={1} /><PrototypeLines count={1} /><PrototypeLines count={1} /><PrototypeLines count={1} /></div>)}</div> : null}
    {view === "reports" ? <div className="report-list-prototype">{Array.from({ length: 5 }, (_, index) => <article className="report-prototype-entry" key={index}><span className={`report-prototype-mark mark-${index % 3}`} /><div><PrototypeLines count={2} /><span className="report-prototype-meta" /></div><span className="view-prototype-chip" /></article>)}</div> : null}
  </PrototypeSurface>;
}
