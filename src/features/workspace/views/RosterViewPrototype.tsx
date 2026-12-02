import {
  PrototypeLines,
  PrototypeRows,
  PrototypeSurface,
} from "@/features/workspace/shared/loading/PrototypePrimitives";

export function RosterViewPrototype() {
  return (
    <PrototypeSurface className="people-prototype roster-prototype">
      <div className="roster-prototype-presence">
        <PrototypeLines count={2} />
        <div>
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
      </div>
      <div className="roster-prototype-groups">
        {[5, 3, 2, 2].map((count, index) => (
          <section key={index}>
            <div className="roster-prototype-heading">
              <PrototypeLines count={1} />
              <span />
            </div>
            <PrototypeRows count={count} avatar />
          </section>
        ))}
      </div>
    </PrototypeSurface>
  );
}
