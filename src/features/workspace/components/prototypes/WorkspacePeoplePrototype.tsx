import { PrototypeLines, PrototypeRows, PrototypeSurface } from "./PrototypePrimitives";

export function WorkspaceRosterPrototype() {
  return <PrototypeSurface className="people-prototype roster-prototype">
    <div className="roster-prototype-presence"><PrototypeLines count={2} /><div><span /><span /><span /><span /><span /></div></div>
    <div className="roster-prototype-groups">{[5, 3, 2, 2].map((count, index) => <section key={index}><div className="roster-prototype-heading"><PrototypeLines count={1} /><span /></div><PrototypeRows count={count} avatar /></section>)}</div>
  </PrototypeSurface>;
}

export function WorkspaceTeamsPrototype() {
  return <PrototypeSurface className="people-prototype teams-prototype">{Array.from({ length: 3 }, (_, index) => <article className="team-prototype-card" key={index}>
    <header><span className="team-prototype-icon" /><div><PrototypeLines count={2} /><span /></div><div className="team-prototype-capacity"><span /><PrototypeLines count={1} /></div></header>
    <div className="team-prototype-metrics"><span /><span /><span /></div>
    <div className="team-prototype-members"><PrototypeRows count={3} avatar /></div>
  </article>)}</PrototypeSurface>;
}
