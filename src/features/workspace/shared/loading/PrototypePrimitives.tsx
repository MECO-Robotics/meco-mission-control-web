import type { CSSProperties, ReactNode } from "react";

export function PrototypeLines({ count = 3 }: { count?: number }) {
  return (
    <div className="view-prototype-lines">
      {Array.from({ length: count }, (_, index) => (
        <span className={`view-prototype-line line-${index % 3}`} key={index} />
      ))}
    </div>
  );
}

export function PrototypeRows({
  count = 5,
  avatar = false,
}: {
  count?: number;
  avatar?: boolean;
}) {
  return (
    <div className="view-prototype-rows">
      {Array.from({ length: count }, (_, index) => (
        <div
          className={`view-prototype-row${avatar ? " with-avatar" : ""}`}
          key={index}
        >
          {avatar ? <span className="view-prototype-avatar" /> : null}
          <PrototypeLines count={2} />
          <span className="view-prototype-chip" />
        </div>
      ))}
    </div>
  );
}

export function PrototypeSurface({
  children,
  className,
}: {
  children: ReactNode;
  className: string;
}) {
  return (
    <div aria-hidden="true" className={`view-prototype-surface ${className}`}>
      {children}
    </div>
  );
}

export function PrototypeTable({
  cells,
  columns,
}: {
  cells: readonly ("primary" | "line" | "status")[];
  columns: string;
}) {
  return (
    <div
      className="table-shell resource-table-prototype"
      style={{ "--workspace-grid-template": columns } as CSSProperties}
    >
      <div className="ops-table ops-table-header resource-table-prototype-head">
        {cells.map((_, index) => (
          <PrototypeLines count={1} key={index} />
        ))}
      </div>
      {Array.from({ length: 16 }, (_, index) => (
        <div className="ops-table ops-row resource-table-prototype-row" key={index}>
          {cells.map((cell, column) => (
            <div
              className={cell === "primary" ? "table-cell primary-cell" : "table-cell"}
              key={column}
            >
              {cell === "status" ? (
                <span className="view-prototype-chip" />
              ) : (
                <PrototypeLines count={cell === "primary" ? 2 : 1} />
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
