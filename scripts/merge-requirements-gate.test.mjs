import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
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

test("pull-request workflows expose neither repository secrets nor write tokens", async () => {
  const ci = await readFile(".github/workflows/ci.yml", "utf8");
  const skills = await readFile(".github/workflows/check-skills.yml", "utf8");
  assert.doesNotMatch(ci, /secrets\.|MECO_PLATFORM_CONTRACT_READ_TOKEN/);
  assert.doesNotMatch(skills, /secrets\.|SKILLS_REPO_(TOKEN|DEPLOY_KEY)/);
  assert.doesNotMatch(ci, /^\s+[a-z-]+:\s*write\s*$/m);
  assert.doesNotMatch(skills, /^\s+[a-z-]+:\s*write\s*$/m);
});

test("all GitHub Actions are pinned and production SSH trust is pre-provisioned", async () => {
  const workflowFiles = [
    ".github/workflows/check-skills.yml",
    ".github/workflows/ci.yml",
    ".github/workflows/deploy-vps.yml",
    ".github/workflows/merge-requirements.yml",
  ];
  for (const workflowFile of workflowFiles) {
    const workflow = await readFile(workflowFile, "utf8");
    const actionReferences = [...workflow.matchAll(/^\s*uses:\s*([^\s#]+)/gm)].map((match) => match[1]);
    for (const actionReference of actionReferences) {
      assert.match(actionReference, /@[0-9a-f]{40}$/, `${workflowFile}: ${actionReference}`);
    }
  }
  const deploy = await readFile(".github/workflows/deploy-vps.yml", "utf8");
  assert.doesNotMatch(deploy, /ssh-keyscan/);
  assert.match(deploy, /VPS_SSH_KNOWN_HOSTS/);
  const mergeGate = await readFile(".github/workflows/merge-requirements.yml", "utf8");
  assert.doesNotMatch(mergeGate, /ghcr|packages:|attestations:/i);
  assert.match(mergeGate, /validate-integration/);
  assert.match(mergeGate, /INTEGRATION_OUTCOME/);
  assert.match(mergeGate, /pullRequest\.head\.sha !== headSha/);
  assert.match(mergeGate, /process\.env\.CI_OUTCOME === 'success'/);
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
