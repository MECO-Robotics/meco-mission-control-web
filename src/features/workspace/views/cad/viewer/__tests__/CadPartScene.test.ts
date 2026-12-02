import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import CadPartScene from "../CadPartScene";

jest.mock("@react-three/fiber", () => ({ Canvas: "canvas" }));
jest.mock("@react-three/drei", () => ({ Bounds: "div", OrbitControls: "div" }));
jest.mock("three", () => ({
  Box3: class { expandByPoint() {} getCenter(target: unknown) { return target; } getSize(target: unknown) { return target; } },
  Color: class {},
  Vector3: class { fromArray() { return this; } normalize() { return this; } multiplyScalar() { return this; } add() { return this; } length() { return 0; } },
}));

test("renders the software preview when WebGL is unavailable", () => {
  const markup = renderToStaticMarkup(createElement(CadPartScene, {
    meshes: [],
    selected: null,
    isolated: false,
    wireframe: false,
    reset: 0,
    webglAvailable: false,
    onSelect: () => {},
  }));

  expect(markup).toContain('aria-label="Software-rendered 3D CAD preview"');
  expect(markup).toContain("<canvas");
});
