import {
  PrototypeLines,
  PrototypeRows,
  PrototypeSurface,
} from "@/features/workspace/shared/loading/PrototypePrimitives";

export function HomeViewPrototype() {
  return (
    <PrototypeSurface className="home-dashboard-layout home-prototype">
      <aside className="home-your-tasks home-prototype-tasks">
        <PrototypeLines count={2} />
        <PrototypeRows count={5} avatar />
      </aside>
      <div className="home-dashboard-charts">
        <div className="home-dashboard-lead-grid">
          <section className="home-prototype-workload">
            <PrototypeLines count={2} />
            <div className="home-workload-prototype">
              {Array.from({ length: 5 }, (_, index) => (
                <div className="home-workload-prototype-row" key={index}>
                  <span />
                  <div>
                    <i />
                    <i />
                    <i />
                  </div>
                  <b />
                  <em />
                </div>
              ))}
            </div>
          </section>
          <section className="home-prototype-status">
            <PrototypeLines count={2} />
            <div className="home-prototype-donut" />
            <PrototypeRows count={3} />
          </section>
        </div>
        <div className="home-dashboard-secondary-grid">
          <section>
            <PrototypeLines count={2} />
            <div className="home-deadline-prototype">
              {Array.from({ length: 14 }, (_, index) => (
                <div className="home-deadline-prototype-day" key={index}>
                  <span />
                  <i />
                  <b />
                </div>
              ))}
            </div>
          </section>
        </div>
        <section className="home-dependency-tree">
          <PrototypeLines count={2} />
          <div className="home-dependencies-prototype">
            <span />
            <div>
              <i />
              <i />
              <i />
            </div>
            <div>
              <i />
              <i />
            </div>
          </div>
        </section>
      </div>
    </PrototypeSurface>
  );
}
