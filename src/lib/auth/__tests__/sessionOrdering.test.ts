import { requestDevBypassSignIn, revokeWebSession } from "../session";
import { getSessionCsrfToken } from "../core/sessionStorage";
import { postJson, requestApi } from "../core/request";
jest.mock("../core/request", () => ({ postJson: jest.fn(), requestApi: jest.fn(), isApiErrorLike: jest.fn(), fetchWebSession: jest.fn() }));

it("orders browser cookie mutations and carries the matching CSRF token into logout", async () => {
  let cookie = "old";
  let finish!: () => void;
  jest.mocked(postJson).mockImplementationOnce(() => new Promise((resolve) => { finish = () => { cookie = "signed-in"; resolve({ csrfToken: "matching", user: {} }); }; }));
  jest.mocked(requestApi).mockImplementationOnce(async () => {
    expect(cookie).toBe("signed-in");
    expect(getSessionCsrfToken()).toBe("matching");
    cookie = "";
    return { ok: true } as never;
  });
  const signIn = requestDevBypassSignIn();
  const logout = revokeWebSession();
  await Promise.resolve();
  expect(requestApi).not.toHaveBeenCalled();
  finish();
  await Promise.all([signIn, logout]);
  expect(cookie).toBe("");
});
