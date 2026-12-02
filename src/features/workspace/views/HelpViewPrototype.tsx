import {
  PrototypeLines,
  PrototypeSurface,
} from "@/features/workspace/shared/loading/PrototypePrimitives";

export function HelpViewPrototype() {
  return (
    <PrototypeSurface className="view-prototype-help">
      <section className="help-prototype-chapters">
        <PrototypeLines count={2} />
        {Array.from({ length: 4 }, (_, index) => (
          <article key={index}>
            <span />
            <div>
              <PrototypeLines count={2} />
              <PrototypeLines count={1} />
            </div>
            <i />
          </article>
        ))}
      </section>
      <div className="help-prototype-docs">
        {Array.from({ length: 3 }, (_, index) => (
          <section key={index}>
            <PrototypeLines count={1} />
            {Array.from({ length: index === 0 ? 4 : 3 }, (_, item) => (
              <div className="help-prototype-topic" key={item}>
                <span />
                <PrototypeLines count={1} />
              </div>
            ))}
          </section>
        ))}
      </div>
    </PrototypeSurface>
  );
}
