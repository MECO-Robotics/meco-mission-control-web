import {
  PrototypeLines,
  PrototypeRows,
  PrototypeSurface,
} from "@/features/workspace/shared/loading/PrototypePrimitives";

export function CadIntegrationViewPrototype() {
  return (
    <PrototypeSurface className="operations-prototype cad-prototype">
      <aside className="cad-prototype-tree">
        <PrototypeLines count={2} />
        <PrototypeRows count={5} />
      </aside>
      <div className="cad-prototype-workspace">
        <div className="cad-prototype-toolbar">
          <span />
          <span />
          <span />
          <span />
        </div>
        <div className="view-prototype-cad-canvas">
          <svg viewBox="0 0 420 250" aria-hidden="true">
            <path d="M130 58 226 36 302 80 205 104Z M130 58v104l75 45V104 M205 207l97-48V80 M130 162l96-48 76 45" />
            <path d="m178 69 77 40v55l-77-42z M178 69l49-12 53 28-50 24z M255 109l25-24v54l-25 25" />
          </svg>
        </div>
        <div className="cad-prototype-review">
          <span />
          <span />
          <span />
        </div>
      </div>
    </PrototypeSurface>
  );
}
