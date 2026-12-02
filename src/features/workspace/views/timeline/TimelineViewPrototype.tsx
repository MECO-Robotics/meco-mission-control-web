import {
  PrototypeLines,
  PrototypeRows,
  PrototypeSurface,
} from "@/features/workspace/shared/loading/PrototypePrimitives";

const barWidths = ["42%", "55%", "68%", "81%", "50%", "63%"];

export function TimelineViewPrototype() {
  return (
    <PrototypeSurface className="tasks-prototype tasks-prototype-timeline">
      <div className="task-timeline-prototype">
        <div className="task-timeline-labels">
          <div className="task-timeline-ruler">
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
          <PrototypeRows count={6} />
        </div>
        <div className="task-timeline-chart">
          <div className="view-prototype-ruler">
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
          <div className="view-prototype-timeline">
            {Array.from({ length: 6 }, (_, index) => (
              <div className="view-prototype-timeline-row" key={index}>
                <span className="view-prototype-tick" />
                <span
                  className="view-prototype-bar"
                  style={{ width: barWidths[index] }}
                />
              </div>
            ))}
          </div>
        </div>
        <aside className="task-timeline-agenda">
          <PrototypeLines count={2} />
          <PrototypeRows count={4} />
        </aside>
      </div>
    </PrototypeSurface>
  );
}
