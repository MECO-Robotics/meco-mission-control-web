import { localTodayDate, formatLocalDate, workspaceNow, workspaceUtcDay } from "@/lib/dateUtils";
import { buildEmptyWorkLogPayload } from "@/lib/appUtils/reportPayloadBuilders";
import { isDateOverdue } from "@/features/workspace/views/attention/attentionViewHelpers";
import { timerDraft, timerKey } from "@/lib/workTimer";
import { createBootstrap } from "@/lib/appUtilsTestFixtures";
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

it("keeps linked tasks and parts after deleting a mechanism and reopening the offline demo", async () => {
  const robot = createBootstrap();
  const [mechanism] = robot.mechanisms;
  const [part] = robot.partInstances;
  const [task] = robot.tasks;
  task.mechanismIds = [mechanism.id];
  task.partInstanceIds = [part.id];
  robot.testResults.push({
    id: "bench", title: "Bench check", status: "pass", projectId: task.projectId,
    targetRefs: [{ kind: "part-instance", id: part.id }],
  });
  jest.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify(robot)));
  await read();
  const calls = jest.mocked(fetch).mock.calls.length;
  for (const path of [`/part-instances/${part.id}`, `/part-definitions/${part.partDefinitionId}`, `/subsystems/${mechanism.subsystemId}`]) {
    await expect(requestApi(path, { method: "DELETE" })).rejects.toThrow(/evidence/);
  }
  await requestApi(`/mechanisms/${mechanism.id}`, { method: "DELETE" });
  expect((await read()).mechanisms.some(row => row.id === mechanism.id)).toBe(false);
  leaveLocalWorkspace(); enterLocalDemo();
  const reopened = await read();
  expect(reopened.mechanisms).not.toContainEqual(expect.objectContaining({ id: mechanism.id }));
  expect(reopened.tasks.find(row => row.id === task.id)).toMatchObject({
    mechanismIds: [], partInstanceIds: [part.id], subsystemIds: task.subsystemIds,
  });
  expect(reopened.partInstances.find(row => row.id === part.id)).toMatchObject({
    intendedMechanismId: null, location: { kind: "installed", subsystemId: mechanism.subsystemId, mechanismId: null },
  });
  expect(fetch).toHaveBeenCalledTimes(calls);
  expect(jest.mocked(fetch).mock.calls.every(([, options]) => !options?.method || options.method === "GET")).toBe(true);
});

it("isolates tutorial changes, resets its baseline, and restores demo edits on exit", async () => {
  const stale = { ...seed, materials: [] };
  data.set("meco.local-demo.v1", JSON.stringify({ schemaVersion: 5, baseline: stale, snapshot: stale }));
  data.set(timerKey("demo"), "old task");
  data.set(timerKey("signed-in"), "independent");
  expect((await read()).materials[0].name).toBe("Original");
  expect(data.has(timerKey("demo"))).toBe(false);
  expect(data.get(timerKey("signed-in"))).toBe("independent");
  expect(localTodayDate()).toBe("2026-04-08");
  expect(workspaceUtcDay()).toBe("2026-04-08");
  expect([workspaceNow().getHours(), workspaceNow().getMinutes()]).toEqual([19, 30]);
  expect(isDateOverdue("2026-04-07")).toBe(true);
  expect(isDateOverdue("2026-04-08")).toBe(false);
  await write("Demo edit");
  await requestApi("/tutorial/session/start", { method: "POST" });
  expect(getLocalWorkspaceMode()).toBe("tutorial");
  expect((await read()).materials[0].name).toBe("Original");
  expect(buildEmptyWorkLogPayload(seed).date).toBe("2026-04-08");
  await write("Tutorial edit");
  await requestApi("/tutorial/session/reset", { method: "POST", body: JSON.stringify({ mode: "baseline" }) });
  expect((await read()).materials[0].name).toBe("Original");
  await requestApi("/tutorial/session/reset", { method: "POST", body: JSON.stringify({ mode: "session" }) });
  expect((await read()).materials[0].name).toBe("Demo edit");
  const timer = { taskId: "task", started: new Date(2026, 10, 14).getTime(), minutes: 30, submissionId: "log" };
  expect(timerDraft(timer)).toMatchObject({ date: "2026-04-08", hours: 0.5 });
  leaveLocalWorkspace();
  expect(timerDraft(timer).date).toBe("2026-11-14");
  expect(localTodayDate()).toBe(formatLocalDate(new Date()));
});

it("does not publish a write if browser storage rejects it", async () => {
  await read();
  storage.setItem.mockImplementationOnce(() => { throw new Error("quota exceeded"); });
  await expect(write("Not saved")).rejects.toThrow("quota exceeded");
  expect((await read()).materials[0].name).toBe("Original");
});
