import {
  PrototypeLines,
  PrototypeRows,
  PrototypeSurface,
} from "@/features/workspace/shared/loading/PrototypePrimitives";

export function TeamsViewPrototype() {
  return (
    <PrototypeSurface className="people-prototype teams-prototype">
      {Array.from({ length: 3 }, (_, index) => (
        <article className="team-prototype-card" key={index}>
          <header>
            <span className="team-prototype-icon" />
            <div>
              <PrototypeLines count={2} />
              <span />
            </div>
            <div className="team-prototype-capacity">
              <span />
              <PrototypeLines count={1} />
            </div>
          </header>
          <div className="team-prototype-metrics">
            <span />
            <span />
            <span />
          </div>
          <div className="team-prototype-members">
            <PrototypeRows count={3} avatar />
          </div>
        </article>
      ))}
    </PrototypeSurface>
  );
}
