import {
  PrototypeLines,
  PrototypeSurface,
} from "@/features/workspace/shared/loading/PrototypePrimitives";

export function SubsystemsViewPrototype() {
  return (
    <PrototypeSurface className="operations-prototype subsystem-prototype">
      <div className="subsystem-prototype-table">
        <div className="subsystem-prototype-head">
          <PrototypeLines count={1} />
          <PrototypeLines count={1} />
          <PrototypeLines count={1} />
          <PrototypeLines count={1} />
          <PrototypeLines count={1} />
        </div>
        {Array.from({ length: 6 }, (_, index) => (
          <div
            className={`subsystem-prototype-row${index === 2 || index === 5 ? " is-child" : ""}`}
            key={index}
          >
            <PrototypeLines count={2} />
            <PrototypeLines count={1} />
            <PrototypeLines count={1} />
            <PrototypeLines count={1} />
            <PrototypeLines count={1} />
          </div>
        ))}
      </div>
    </PrototypeSurface>
  );
}
