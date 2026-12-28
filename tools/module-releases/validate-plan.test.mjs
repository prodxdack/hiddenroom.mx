import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { buildRolloutPlan } from "./validate-plan.mjs";

const release = {
  schema_version: 1,
  version: "1.2.0",
  channel: "stable",
  artifact: { url: "https://releases.example.test/hiddenroom-1.2.0.tar.gz", sha256: "a".repeat(64) },
  modules: [{ id: "store", version: "1.2.0" }],
  database: { min_migration: "20261227190000", max_migration: "20261227201000" },
};
const inventory = [
  { id: "internal", project_ref: "proj-internal", target_url: "https://internal.example.test", current_migration: "20261227190000", current_release: "1.1.0", enabled_modules: ["store"], channel: "stable", status: "active" },
  { id: "shop-a", project_ref: "proj-a", target_url: "https://shop-a.example.test", current_migration: "20261227195000", current_release: "1.1.0", enabled_modules: ["store"], channel: "stable", status: "active" },
  { id: "shop-b", project_ref: "proj-b", target_url: "https://shop-b.example.test", current_migration: "20261227195000", current_release: "1.1.0", enabled_modules: ["store"], channel: "stable", status: "active" },
];
const rollout = { release_version: "1.2.0", internal_installation: "internal", canary: ["shop-a"], cohorts: [{ name: "cohort-1", installations: ["shop-b"] }], rollback_version: "1.1.0", paused: false };

test("plans canary before cohorts without performing deployment", () => {
  const plan = buildRolloutPlan(release, inventory, rollout);
  assert.equal(plan.mode, "plan-only");
  assert.deepEqual(plan.phases, [
    { name: "internal", installation_ids: ["internal"] },
    { name: "canary", installation_ids: ["shop-a"] },
    { name: "cohort-1", installation_ids: ["shop-b"] },
  ]);
});

test("pause produces no scheduled installation phases", () => {
  const plan = buildRolloutPlan(release, inventory, { ...rollout, paused: true });
  assert.equal(plan.paused, true);
  assert.deepEqual(plan.phases, []);
});

test("rejects an internal installation repeated in the customer canary", () => {
  assert.throws(() => buildRolloutPlan(release, inventory, { ...rollout, canary: ["internal"] }), /appears more than once/);
});

test("rejects a target whose migration is outside release compatibility", () => {
  const badInventory = inventory.map((item) => item.id === "shop-a" ? { ...item, current_migration: "20261228000000" } : item);
  assert.throws(() => buildRolloutPlan(release, badInventory, rollout), /outside the release compatibility range/);
});

test("rejects downgrades and releases already installed at a target", () => {
  const olderRelease = { ...release, version: "1.0.0" };
  const olderRollout = { ...rollout, release_version: "1.0.0" };
  assert.throws(() => buildRolloutPlan(olderRelease, inventory, olderRollout), /must be newer than installation internal current release/);

  const sameRelease = { ...release, version: "1.1.0" };
  const sameInventory = inventory.map((item) => ({ ...item, current_release: "1.1.0" }));
  const sameRollout = { ...rollout, release_version: "1.1.0", rollback_version: "1.1.0" };
  assert.throws(() => buildRolloutPlan(sameRelease, sameInventory, sameRollout), /must be newer than installation internal current release/);
});

test("compares semantic prerelease order before stable versions", () => {
  const prerelease = { ...release, version: "1.2.0-beta.2" };
  const prereleaseInventory = inventory.map((item) => ({ ...item, current_release: "1.2.0-beta.10", }));
  const prereleaseRollout = { ...rollout, release_version: "1.2.0-beta.2", rollback_version: "1.2.0-beta.10" };
  assert.throws(() => buildRolloutPlan(prerelease, prereleaseInventory, prereleaseRollout), /must be newer than installation internal current release/);
});

test("rejects a rollback version that is not installed on every selected target", () => {
  const badInventory = inventory.map((item) => item.id === "shop-a" ? { ...item, current_release: "1.0.0" } : item);
  assert.throws(() => buildRolloutPlan(release, badInventory, rollout), /does not have rollback version 1.1.0 installed/);
});

test("rejects duplicate or unknown targets", () => {
  assert.throws(() => buildRolloutPlan(release, inventory, { ...rollout, cohorts: [{ name: "cohort-1", installations: ["internal", "missing"] }] }), /appears more than once|unknown installation/);
});

test("rejects enabled modules missing from the release", () => {
  const badInventory = inventory.map((item) => item.id === "shop-a" ? { ...item, enabled_modules: ["store", "tickets"] } : item);
  assert.throws(() => buildRolloutPlan(release, badInventory, rollout), /does not contain enabled module tickets/);
});

test("CLI starts and reports its required inputs", () => {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL("./validate-plan.mjs", import.meta.url))], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Usage: node tools\/module-releases\/validate-plan\.mjs/);
});

test("CLI validates the checked-in synthetic example bundle", () => {
  const result = spawnSync(process.execPath, [
    "tools/module-releases/validate-plan.mjs",
    "tools/module-releases/examples/release.example.json",
    "tools/module-releases/examples/inventory.example.json",
    "tools/module-releases/examples/rollout.example.json",
  ], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const plan = JSON.parse(result.stdout);
  assert.equal(plan.mode, "plan-only");
  assert.deepEqual(plan.phases, [
    { name: "internal", installation_ids: ["internal-demo"] },
    { name: "canary", installation_ids: ["shop-demo"] },
  ]);
});
