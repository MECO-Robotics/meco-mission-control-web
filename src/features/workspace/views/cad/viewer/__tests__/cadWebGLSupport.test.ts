import { supportsCadWebGL } from "../cadWebGLSupport";

const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");

afterEach(() => {
  if (originalDocument) Object.defineProperty(globalThis, "document", originalDocument);
  else Reflect.deleteProperty(globalThis, "document");
});

function mockCanvas(getContext: jest.Mock) {
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { createElement: () => ({ getContext }) },
  });
}

test("accepts and releases the temporary WebGL 2 context", () => {
  const loseContext = jest.fn();
  const getExtension = jest.fn(() => ({ loseContext }));
  const getContext = jest.fn(() => ({ getExtension }));
  mockCanvas(getContext);

  expect(supportsCadWebGL()).toBe(true);
  expect(getContext).toHaveBeenCalledWith("webgl2", { powerPreference: "default", failIfMajorPerformanceCaveat: false });
  expect(getExtension).toHaveBeenCalledWith("WEBGL_lose_context");
  expect(loseContext).toHaveBeenCalledTimes(1);
});

test("selects the software renderer when a WebGL context is unavailable", () => {
  mockCanvas(jest.fn(() => null));
  expect(supportsCadWebGL()).toBe(false);
});

test("selects the software renderer outside a browser", () => {
  Reflect.deleteProperty(globalThis, "document");
  expect(supportsCadWebGL()).toBe(false);
});
