import {
  PrototypeLines,
  PrototypeSurface,
} from "@/features/workspace/shared/loading/PrototypePrimitives";

export function RisksViewPrototype() {
  return (
    <PrototypeSurface className="resource-prototype risks-prototype">
      <div className="risk-charts-prototype">
        <section>
          <PrototypeLines count={2} />
          <div className="risk-chart-area-prototype">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index}>
                <span />
                <div>
                  <i />
                  <i />
                  <i />
                </div>
                <b />
              </div>
            ))}
          </div>
        </section>
        <section>
          <PrototypeLines count={2} />
          <div className="risk-deadline-prototype">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index}>
                <span />
                <i />
                <i />
              </div>
            ))}
          </div>
        </section>
      </div>
      <div className="risk-queue-prototype">
        <div className="risk-queue-prototype-head">
          <PrototypeLines count={2} />
          <PrototypeLines count={1} />
        </div>
        {Array.from({ length: 12 }, (_, index) => (
          <div className="risk-queue-prototype-row" key={index}>
            <span className={`risk-signal-prototype signal-${index % 3}`} />
            <div>
              <PrototypeLines count={2} />
              <span />
            </div>
            <span className="view-prototype-chip" />
          </div>
        ))}
      </div>
    </PrototypeSurface>
  );
}
