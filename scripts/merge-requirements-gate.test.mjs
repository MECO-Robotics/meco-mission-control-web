import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import {
  assertCheckSuiteHead,
  assertRequiredCheckRuns,
  assertTrustedCiIdentity,
  assertTrustedCiWorkflow,
  assertTrustedCiWorkflowSha256,
  trustedCiWorkflowSha256,
  validateBootstrapContract,
  validateExternalRepository,
  validateProductionIntegrationManifest,
} from "./merge-requirements-gate.mjs";

const validContract = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://contracts.meco.ai/platform/bootstrap-v1.schema.json",
  type: "object",
  additionalProperties: false,
  required: ["tasks"],
  properties: { tasks: { type: "array" } },
};

test("bootstrap validation accepts the canonical root security invariants", () => {
  assert.doesNotThrow(() => validateBootstrapContract(validContract));
});

test("bootstrap validation rejects required keys without schemas", () => {
  assert.throws(
    () => validateBootstrapContract({ ...validContract, required: ["members"] }),
    /required key is invalid/,
  );
});

test("production integration manifest pins exact external revisions", () => {
  const manifest = {
    version: 1,
    platform: { branch: "development", revision: "a".repeat(40) },
    mobile: { branch: "development", revision: "b".repeat(40) },
  };
  assert.doesNotThrow(() => validateProductionIntegrationManifest(manifest));
  assert.throws(
    () => validateProductionIntegrationManifest({
      ...manifest,
      platform: { ...manifest.platform, revision: "development" },
    }),
    /full commit SHA/,
  );
  assert.throws(
    () => validateProductionIntegrationManifest({ ...manifest, untrustedRevision: "c".repeat(40) }),
    /Expected values to be strictly deep-equal/,
  );
});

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

test("trusted CI digest accepts the finalized workflow and rejects PR edits", async () => {
  const workflow = await readFile(".github/workflows/ci.yml");
  assert.equal(createHash("sha256").update(workflow).digest("hex"), "4eb23158513b48c7583ebbed30aa2856eb321dfb7f01786bbd8e6ef0fbf53712");
  assert.doesNotThrow(() => assertTrustedCiWorkflow(workflow));
  assert.throws(
    () => assertTrustedCiWorkflow(Buffer.concat([workflow, Buffer.from("# attacker edit\n")])),
    /workflow digest mismatch/,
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

test("trusted integration validation checks independent repositories", async () => {
  const gate = await readFile("scripts/merge-requirements-gate.mjs", "utf8");
  const verifier = await readFile("scripts/verify-bootstrap-contract.mjs", "utf8");

  assert.match(gate, /meco-mission-control-platform/);
  assert.match(gate, /meco-mission-control-mobile/);
  assert.match(gate, /\["ci-validate", "snapshot-validate"\]/);
  assert.doesNotMatch(gate, /default_branch/);
  assert.match(gate, /production-integration\.json/);
  assert.match(gate, /productionIntegration\.platform/);
  assert.match(gate, /productionIntegration\.mobile/);
  assert.match(gate, /productionIntegration\.platform\.branch !== baseRef/);
  assert.doesNotMatch(gate, /let contractRevision = baseRef/);
  assert.doesNotMatch(gate, /getExternalBranchSha/);
  assert.match(gate, /compare\/\$\{release\.revision\}/);
  assert.match(gate, /raw\.githubusercontent\.com/);
  assert.match(verifier, /process\.env\.GITHUB_TOKEN/);
  assert.match(verifier, /contracts\/production-integration\.json/);
  assert.match(verifier, /manifest\.platform\.revision/);
  assert.match(gate, /await assertExternalRevisionInBranch\(contractRepository/);
  assert.match(verifier, /GITHUB_REF_NAME/);
  assert.match(verifier, /pushedRef\?\.startsWith\("staging"\)/);
  assert.match(verifier, /readPublicRepositoryFile/);
  assert.match(verifier, /deepStrictEqual\(contract, platformContract\)/);
});

test("document CSP contains no inline or eval execution allowances", async () => {
  for (const configFile of ["vite.config.ts", "deploy/pm-web.nginx.conf"]) {
    const config = await readFile(configFile, "utf8");
    const documentPolicy = config.match(/default-src 'self';[^"\n]+/)?.[0];
    assert.ok(documentPolicy, `${configFile} must declare its document policy`);
    const scriptSources = documentPolicy.match(/script-src ([^;]+)/)?.[1];
    assert.ok(scriptSources, `${configFile} must declare script-src`);
    assert.doesNotMatch(scriptSources, /'unsafe-inline'|'unsafe-eval'/);
    assert.match(config, /script-src-attr 'none'/);
    assert.match(config, /trusted-types meco-mission-control-web-google goog#html/);
  }
});

test("accepts only the reviewed CI transition digests", () => {
  assert.doesNotThrow(() => assertTrustedCiWorkflowSha256("1c2097ca36254e4330f095e311879e44e1bfa76d17b524edab03a48a66e95024"));
  assert.doesNotThrow(() => assertTrustedCiWorkflowSha256("b976f372bb4b5cfc0e8165c1ed99c6de2c85ecfdea497bfbf0e8c48d714f7af7"));
  assert.doesNotThrow(() => assertTrustedCiWorkflowSha256("2660805581abe2cffbb85d3db98a99fa192b20d23624ffa186da04d9c943c894"));
  assert.doesNotThrow(() => assertTrustedCiWorkflowSha256("5686aa7904ff3e24ff56cb1941572511d19dca8e4286c0a14502b7f0ec762fd5"));
  assert.throws(() => assertTrustedCiWorkflowSha256("5686aa7904ff3e24ff56cb1941572511d19dca8e4286c0a14502b7f0ec762fd6"), /digest mismatch/);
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
