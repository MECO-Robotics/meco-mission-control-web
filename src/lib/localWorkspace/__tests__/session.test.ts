import { EMPTY_BOOTSTRAP } from "@/features/workspace/shared/model/bootstrapDefaults";
import { requestApi } from "@/lib/auth/core/request";
import { enterLocalDemo, getLocalWorkspaceMode, leaveLocalWorkspace, resetLocalDemo } from "../session";
import type { BootstrapPayload } from "@/types/bootstrap";

const originalFetch = globalThis.fetch;
const data = new Map<string, string>();
const storage = {
  get length() { return data.size; },
  key: (index: number) => [...data.keys()][index] ?? null,
  getItem: (key: string) => data.get(key) ?? null,
  setItem: jest.fn((key: string, value: string) => { data.set(key, value); }),
  removeItem: (key: string) => { data.delete(key); },
};
const seed: BootstrapPayload = { ...structuredClone(EMPTY_BOOTSTRAP), materials: [{ id: "material", name: "Original", category: "other", onHandQuantity: 2, reorderPoint: 0, location: "", preferredVendorId: null, unit: "each", notes: "" }] };
const write = (name: string) => requestApi("/materials/material", { method: "PATCH", body: JSON.stringify({ name }) });
const read = () => requestApi<BootstrapPayload>("/bootstrap");
beforeEach(() => {
  Object.defineProperty(globalThis, "window", { configurable: true, value: { sessionStorage: storage } });
  data.clear(); storage.setItem.mockReset().mockImplementation((key, value) => { data.set(key, value); });
  leaveLocalWorkspace(); resetLocalDemo();
  globalThis.fetch = jest.fn(async () => new Response(JSON.stringify(seed)));
});
afterEach(() => { leaveLocalWorkspace(); globalThis.fetch = originalFetch; });

it("saves demo edits locally across reopening and never sends mutation or refresh requests", async () => {
  await read();
  const calls = jest.mocked(fetch).mock.calls.length;
  await write("Local edit");
  expect((await read()).materials[0].name).toBe("Local edit");
  leaveLocalWorkspace(); enterLocalDemo();
  expect((await read()).materials[0].name).toBe("Local edit");
  expect(fetch).toHaveBeenCalledTimes(calls);
  expect(jest.mocked(fetch).mock.calls.every(([, options]) => !options?.method || options.method === "GET")).toBe(true);
});

it("isolates tutorial changes, resets its baseline, and restores demo edits on exit", async () => {
  await read(); await write("Demo edit");
  await requestApi("/tutorial/session/start", { method: "POST" });
  expect(getLocalWorkspaceMode()).toBe("tutorial");
  expect((await read()).materials[0].name).toBe("Original");
  await write("Tutorial edit");
  await requestApi("/tutorial/session/reset", { method: "POST", body: JSON.stringify({ mode: "baseline" }) });
  expect((await read()).materials[0].name).toBe("Original");
  await requestApi("/tutorial/session/reset", { method: "POST", body: JSON.stringify({ mode: "session" }) });
  expect((await read()).materials[0].name).toBe("Demo edit");
});

it("does not publish a write if browser storage rejects it", async () => {
  await read();
  storage.setItem.mockImplementationOnce(() => { throw new Error("quota exceeded"); });
  await expect(write("Not saved")).rejects.toThrow("quota exceeded");
  expect((await read()).materials[0].name).toBe("Original");
});
