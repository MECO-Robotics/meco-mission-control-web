import {
  PrototypeLines,
  PrototypeSurface,
} from "@/features/workspace/shared/loading/PrototypePrimitives";
import { TASK_QUEUE_BOARD_COLUMNS } from "./taskQueueBoardColumns";

export function TaskQueueViewPrototype() {
  return (
    <PrototypeSurface className="tasks-prototype tasks-prototype-kanban">
      <div className="view-prototype-columns" style={{ gridTemplateColumns: "repeat(" + TASK_QUEUE_BOARD_COLUMNS.length + ", minmax(13.5rem, 1fr))" }}>
        {TASK_QUEUE_BOARD_COLUMNS.map(({ state }, column) => (
          <div className="kanban-prototype-column" key={state}>
            <div className="kanban-prototype-column-heading">
              <PrototypeLines count={1} />
              <span />
            </div>
            {Array.from({ length: column === 1 ? 3 : 2 }, (_, card) => (
              <article className="kanban-prototype-card" key={card}>
                <PrototypeLines count={2} />
                <div>
                  <span />
                  <span />
                </div>
              </article>
            ))}
          </div>
        ))}
      </div>
    </PrototypeSurface>
  );
}
