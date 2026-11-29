import { PrototypeLines, PrototypeRows, PrototypeSurface } from "./PrototypePrimitives";

export function WorkspaceHomePrototype() {
  return <PrototypeSurface className="operations-prototype home-prototype">
    <aside className="home-prototype-tasks"><PrototypeLines count={2} /><PrototypeRows count={5} avatar /></aside>
    <div className="home-prototype-dashboard">
      <div className="home-prototype-lead">
        <section className="home-prototype-workload"><PrototypeLines count={2} /><div className="home-workload-prototype">{Array.from({ length: 5 }, (_, index) => <div className="home-workload-prototype-row" key={index}><span /><div><i /><i /><i /></div><b /><em /></div>)}</div></section>
        <section className="home-prototype-status"><PrototypeLines count={2} /><div className="home-prototype-donut" /><PrototypeRows count={3} /></section>
      </div>
      <div className="home-prototype-lower"><section><PrototypeLines count={2} /><div className="home-deadline-prototype">{Array.from({ length: 14 }, (_, index) => <div className="home-deadline-prototype-day" key={index}><span /><i /><b /></div>)}</div></section><section><PrototypeLines count={2} /><div className="home-dependencies-prototype"><span /><div><i /><i /><i /></div><div><i /><i /></div></div></section></div>
    </div>
  </PrototypeSurface>;
}

export function WorkspaceCadPrototype() {
  return <PrototypeSurface className="operations-prototype cad-prototype">
    <aside className="cad-prototype-tree"><PrototypeLines count={2} /><PrototypeRows count={5} /></aside>
    <div className="cad-prototype-workspace"><div className="cad-prototype-toolbar"><span /><span /><span /><span /></div><div className="view-prototype-cad-canvas"><svg viewBox="0 0 420 250" aria-hidden="true"><path d="M130 58 226 36 302 80 205 104Z M130 58v104l75 45V104 M205 207l97-48V80 M130 162l96-48 76 45" /><path d="m178 69 77 40v55l-77-42z M178 69l49-12 53 28-50 24z M255 109l25-24v54l-25 25" /></svg></div><div className="cad-prototype-review"><span /><span /><span /></div></div>
  </PrototypeSurface>;
}

export function WorkspaceSubsystemsPrototype() {
  return <PrototypeSurface className="operations-prototype subsystem-prototype">
    <div className="subsystem-prototype-table"><div className="subsystem-prototype-head"><PrototypeLines count={1} /><PrototypeLines count={1} /><PrototypeLines count={1} /><PrototypeLines count={1} /><PrototypeLines count={1} /></div>
      {Array.from({ length: 6 }, (_, index) => <div className={`subsystem-prototype-row${index === 2 || index === 5 ? " is-child" : ""}`} key={index}><PrototypeLines count={2} /><PrototypeLines count={1} /><PrototypeLines count={1} /><PrototypeLines count={1} /><PrototypeLines count={1} /></div>)}
    </div>
  </PrototypeSurface>;
}
