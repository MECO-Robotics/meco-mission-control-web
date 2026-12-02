import React, { createElement } from "react";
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


test("paints nearer geometry over farther geometry in the software preview", () => {
  const fills: string[] = [];
  const context = {
    setTransform() {}, clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {},
    fillStyle: "", fill() { fills.push(this.fillStyle); },
  };
  const canvas = { getContext: () => context, getBoundingClientRect: () => ({ width: 100, height: 100 }) };
  const effects: React.EffectCallback[] = [];
  const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  const observerDescriptor = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver");
  try {
    Object.defineProperty(globalThis, "window", { configurable: true, value: { devicePixelRatio: 1 } });
    Object.defineProperty(globalThis, "ResizeObserver", { configurable: true, value: class { observe() {} } });
    jest.spyOn(React, "useEffect").mockImplementation((effect) => { effects.push(effect); });
    jest.spyOn(React, "useRef").mockImplementation((initial) => ({ current: initial === null ? canvas : initial }));
    const direction = [Math.cos(0.55) * Math.cos(-Math.PI / 4), Math.cos(0.55) * Math.sin(-Math.PI / 4), Math.sin(0.55)];
    const triangle = (distance: number, color: [number, number, number]) => ({
      name: "triangle", color, index: { array: [0, 1, 2] },
      attributes: { position: { array: [0, 0, 0, 1, 0, 0, 0, 1, 0].map((v, i) => v + direction[i % 3] * distance) } },
    });
    renderToStaticMarkup(createElement(CadPartScene, {
      meshes: [triangle(1, [1, 0, 0]), triangle(-1, [0, 0, 1])],
      selected: null, isolated: false, wireframe: false, reset: 0, webglAvailable: false, onSelect() {},
    }));
    effects.forEach((effect) => effect());
    expect(fills).toEqual([expect.stringMatching(/^rgb\(0,0,\d+\)$/), expect.stringMatching(/^rgb\(\d+,0,0\)$/)]);
  } finally {
    jest.restoreAllMocks();
    if (windowDescriptor) Object.defineProperty(globalThis, "window", windowDescriptor);
    else Reflect.deleteProperty(globalThis, "window");
    if (observerDescriptor) Object.defineProperty(globalThis, "ResizeObserver", observerDescriptor);
    else Reflect.deleteProperty(globalThis, "ResizeObserver");
  }
});
