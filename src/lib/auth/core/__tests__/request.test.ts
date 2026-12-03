import { requestApi, fetchWebSession } from "../request";
import { clearWebSessionState, getSessionCsrfToken, setSessionCsrfToken } from "../sessionStorage";

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; clearWebSessionState(); });

it("ignores an old request's 401 after a new session starts", async () => {
  let finish!: (response: Response) => void;
  globalThis.fetch = jest.fn(() => new Promise<Response>((resolve) => { finish = resolve; }));
  setSessionCsrfToken("old");
  const expire = jest.fn();
  const request = requestApi("/tasks", {}, expire);
  clearWebSessionState();
  setSessionCsrfToken("new");
  finish(new Response('{"message":"expired"}', { status: 401 }));
  await expect(request).rejects.toMatchObject({ statusCode: 401 });
  expect(getSessionCsrfToken()).toBe("new");
  expect(expire).not.toHaveBeenCalled();
});

it("rejects a successful session response without a user", async () => {
  globalThis.fetch = jest.fn(async () => new Response('{"user":null}'));
  await expect(fetchWebSession()).rejects.toMatchObject({ statusCode: 401 });
});
