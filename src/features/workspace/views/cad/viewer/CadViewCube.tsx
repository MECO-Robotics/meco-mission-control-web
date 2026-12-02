import { House } from "lucide-react";
import type { CadViewOrientation, CadViewPreset } from "./CadPartScene";

const faces: Array<{ label: string; preset: CadViewPreset; className: string }> = [
  { label: "Front", preset: "front", className: "front" },
  { label: "Back", preset: "back", className: "back" },
  { label: "Left", preset: "left", className: "left" },
  { label: "Right", preset: "right", className: "right" },
  { label: "Top", preset: "top", className: "top" },
  { label: "Bottom", preset: "bottom", className: "bottom" },
];

export function CadViewCube({ orientation, onView, showFaces = true }: { orientation: CadViewOrientation; onView: (preset: CadViewPreset) => void; showFaces?: boolean }) {
  const yawDelta = orientation.yaw + Math.PI / 4;
  const pitchDelta = orientation.pitch - 0.615;
  return <div className="cad-view-cube" role="group" aria-label="Standard model views">
    <button className="cad-view-cube-home" type="button" title="Home · isometric view" aria-label="Home · isometric view" onClick={() => onView("iso")}><House aria-hidden="true" size={15} /></button>
    {showFaces ? <div className="cad-view-cube-stage">
      <div className="cad-view-cube-model" style={{ transform: `rotateX(-27deg) rotateY(-35deg) rotateZ(${-yawDelta}rad) rotateX(${-pitchDelta}rad)` }}>
        {faces.map(({ label, preset, className }) => <button key={preset} type="button" className={`cad-view-cube-face is-${className}`} aria-label={`${label} view`} title={`${label} view`} onClick={() => onView(preset)}>{label}</button>)}
      </div>
    </div> : null}
  </div>;
}
