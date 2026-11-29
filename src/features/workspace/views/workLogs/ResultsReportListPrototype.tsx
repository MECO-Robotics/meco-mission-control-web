import {
  PrototypeLines,
  PrototypeSurface,
} from "@/features/workspace/shared/loading/PrototypePrimitives";

export function ResultsReportListPrototype() {
  return (
    <PrototypeSurface className="worklogs-prototype worklogs-prototype-reports">
      <div className="report-list-prototype">
        {Array.from({ length: 13 }, (_, index) => (
          <article className="report-prototype-entry" key={index}>
            <span className={`report-prototype-mark mark-${index % 3}`} />
            <div>
              <PrototypeLines count={2} />
              <span className="report-prototype-meta" />
            </div>
            <span className="view-prototype-chip" />
          </article>
        ))}
      </div>
    </PrototypeSurface>
  );
}
