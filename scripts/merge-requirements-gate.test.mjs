import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assertCheckSuiteHead,
  assertRequiredCheckRuns,
  assertTrustedCiIdentity,
  validateExternalRepository,
} from "./merge-requirements-gate.mjs";

test("required check validation rejects missing and unsuccessful jobs", () => {
  assert.throws(
    () => assertRequiredCheckRuns([], ["ci-validate"]),
    /Missing required checks/,
  );
  assert.throws(
    () => assertRequiredCheckRuns([
      { name: "ci-validate", status: "completed", conclusion: "failure" },
    ], ["ci-validate"]),
    /not successful/,
  );
  assert.throws(
    () => assertRequiredCheckRuns([
      {
        id: 1,
        name: "ci-validate",
        status: "completed",
        conclusion: "success",
        started_at: "2026-08-10T10:00:00Z",
      },
      {
        id: 2,
        name: "ci-validate",
        status: "completed",
        conclusion: "failure",
        started_at: "2026-08-10T11:00:00Z",
      },
    ], ["ci-validate"]),
    /not successful/,
  );
});

test("trusted CI identity and revision checks reject unrelated or stale runs", () => {
  assert.doesNotThrow(() => assertTrustedCiIdentity("pull_request", ".github/workflows/ci.yml"));
  assert.throws(
    () => assertTrustedCiIdentity("push", ".github/workflows/ci.yml"),
    /only pull-request runs/,
  );
  assert.throws(
    () => assertTrustedCiIdentity("pull_request", ".github/workflows/other.yml"),
    /only pull-request runs/,
  );
  assert.doesNotThrow(() => assertCheckSuiteHead("a".repeat(40), "a".repeat(40)));
  assert.throws(
    () => assertCheckSuiteHead("a".repeat(40), "b".repeat(40)),
    /not PR head/,
  );
});

test("promotion uses the latest push CI for the pinned branch and SHA", async (t) => {
  const revision = "a".repeat(40);
  let conclusion = "failure";
  let snapshotConclusion = "success";
  const run = { run_attempt: 2, id: 8, head_branch: "development", head_sha: revision, event: "push", status: "completed" };
  t.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(input);
    if (url.pathname.includes("/compare/")) return Response.json({ status: "ahead" });
    if (url.pathname.endsWith("/workflows/ci.yml/runs")) {
      assert.equal(url.searchParams.get("branch"), "development");
      assert.equal(url.searchParams.get("head_sha"), revision);
      assert.equal(url.searchParams.get("event"), "push");
      assert.equal(url.searchParams.get("per_page"), "1");
      return Response.json({ workflow_runs: [{ ...run, conclusion }, { ...run, id: 7, conclusion: "success" }] });
    }
    if (url.pathname.endsWith("/runs/8/attempts/2/jobs")) {
      return Response.json({ jobs: [{ name: "snapshot-validate", status: "completed", conclusion: snapshotConclusion }] });
    }
    assert.ok(url.pathname.endsWith("/runs/8/attempts/1/jobs"));
    return Response.json({ jobs: ["ci-validate", "snapshot-validate"].map(name => ({ name, status: "completed", conclusion: "success" })) });
  });
  const check = () => validateExternalRepository("owner/repo", { branch: "development", revision }, "test");
  await assert.rejects(check, /Latest branch CI/);
  conclusion = null;
  await assert.rejects(check, /Latest branch CI/);
  conclusion = "success";
  await check();
  snapshotConclusion = "failure";
  await assert.rejects(check, /not successful/);
});
