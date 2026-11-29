import type { CSSProperties, ReactNode } from "react";

export function PrototypeLines({ count = 3 }: { count?: number }) {
  return <div className="view-prototype-lines">{Array.from({ length: count }, (_, index) => <span className={`view-prototype-line line-${index % 3}`} key={index} />)}</div>;
}

export function PrototypeRows({ count = 5, avatar = false }: { count?: number; avatar?: boolean }) {
  return <div className="view-prototype-rows">{Array.from({ length: count }, (_, index) => (
      <div className={`view-prototype-row${avatar ? " with-avatar" : ""}`} key={index}>
      {avatar ? <span className="view-prototype-avatar" /> : null}
      <PrototypeLines count={2} />
      <span className="view-prototype-chip" />
    </div>
  ))}</div>;
}

export function PrototypeColumns({ count = 3, children }: { count?: number; children?: ReactNode }) {
  return <div className="view-prototype-columns" style={{ "--prototype-columns": count } as CSSProperties}>{children ?? Array.from({ length: count }, (_, index) => <div className="view-prototype-column" key={index}><PrototypeLines count={2} /><PrototypeRows count={2} /></div>)}</div>;
}

export function PrototypeTimeline() {
  return <div className="view-prototype-timeline">{Array.from({ length: 5 }, (_, index) => <div className="view-prototype-timeline-row" key={index}><span className="view-prototype-tick" /><span className="view-prototype-bar" style={{ "--bar-width": `${42 + (index * 13) % 44}%` } as CSSProperties} /></div>)}</div>;
}

export function PrototypeSurface({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div aria-hidden="true" className={`view-prototype-surface ${className}`.trim()}>{children}</div>;
}
