import {
  PrototypeLines,
  PrototypeSurface,
} from "@/features/workspace/shared/loading/PrototypePrimitives";

export function WorkLogsActivitySectionPrototype() {
  return (
    <PrototypeSurface className="worklogs-prototype worklogs-prototype-activity">
      <div className="view-prototype-feed">
        {Array.from({ length: 13 }, (_, index) => (
          <div className="view-prototype-feed-event" key={index}>
            <span className="view-prototype-avatar" />
            <span className="view-prototype-feed-stem" />
            <div className="activity-prototype-entry">
              <PrototypeLines count={2} />
              <span className="activity-prototype-meta" />
            </div>
          </div>
        ))}
      </div>
    </PrototypeSurface>
  );
}
