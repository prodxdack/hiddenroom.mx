import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const VERSION = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;
const HASH = /^[a-f0-9]{64}$/;
const MIGRATION = /^\d{14}$/;

function compareVersions(left, right) {
  const parse = (value) => {
    const [withoutBuild] = String(value).split("+", 1);
    const [core, prerelease] = withoutBuild.split("-", 2);
    return { numbers: core.split(".").map(Number), prerelease: prerelease?.split(".") ?? null };
  };
  const a = parse(left);
  const b = parse(right);
  for (let index = 0; index < 3; index += 1) {
    if (a.numbers[index] !== b.numbers[index]) return a.numbers[index] - b.numbers[index];
  }
  if (a.prerelease === null && b.prerelease === null) return 0;
  if (a.prerelease === null) return 1;
  if (b.prerelease === null) return -1;
  const length = Math.max(a.prerelease.length, b.prerelease.length);
  for (let index = 0; index < length; index += 1) {
    const aPart = a.prerelease[index];
    const bPart = b.prerelease[index];
    if (aPart === undefined) return -1;
    if (bPart === undefined) return 1;
    if (aPart === bPart) continue;
    const aNumeric = /^\\d+$/.test(aPart);
    const bNumeric = /^\\d+$/.test(bPart);
    if (aNumeric && bNumeric) return Number(aPart) - Number(bPart);
    if (aNumeric !== bNumeric) return aNumeric ? -1 : 1;
    return aPart < bPart ? -1 : 1;
  }
  return 0;
}

export function buildRolloutPlan(release, inventory, rollout) {
  const errors = [];
  const check = (condition, message) => { if (!condition) errors.push(message); };

  check(release?.schema_version === 1, "release.schema_version must be 1");
  check(VERSION.test(release?.version ?? ""), "release.version must be a semantic version");
  check(typeof release?.channel === "string" && release.channel.length > 0, "release.channel is required");
  check(/^https:\/\//.test(release?.artifact?.url ?? ""), "release.artifact.url must use HTTPS");
  check(HASH.test(release?.artifact?.sha256 ?? ""), "release.artifact.sha256 must be a lowercase SHA-256");
  check(release?.database?.min_migration && MIGRATION.test(release.database.min_migration), "release.database.min_migration must be a 14-digit migration version");
  check(release?.database?.max_migration && MIGRATION.test(release.database.max_migration), "release.database.max_migration must be a 14-digit migration version");
  check(Number(release?.database?.min_migration) <= Number(release?.database?.max_migration), "release migration range is inverted");
  check(Array.isArray(release?.modules) && release.modules.length > 0, "release.modules must contain at least one module");
  check(VERSION.test(rollout?.rollback_version ?? ""), "rollout.rollback_version must be a semantic version");

  const moduleVersions = new Map();
  for (const module of release?.modules ?? []) {
    check(typeof module?.id === "string" && module.id.length > 0, "each module needs an id");
    check(VERSION.test(module?.version ?? ""), `module ${module?.id ?? "(unknown)"} needs a semantic version`);
    if (module?.id) {
      check(!moduleVersions.has(module.id), `duplicate module id: ${module.id}`);
      moduleVersions.set(module.id, module.version);
    }
  }

  const installations = new Map();
  for (const installation of inventory ?? []) {
    check(typeof installation?.id === "string" && installation.id.length > 0, "each installation needs an id");
    check(typeof installation?.project_ref === "string" && installation.project_ref.length > 0, `installation ${installation?.id ?? "(unknown)"} needs project_ref`);
    check(/^https:\/\//.test(installation?.target_url ?? ""), `installation ${installation?.id ?? "(unknown)"} target_url must use HTTPS`);
    check(Array.isArray(installation?.enabled_modules), `installation ${installation?.id ?? "(unknown)"} enabled_modules must be an array`);
    if (installation?.id) {
      check(!installations.has(installation.id), `duplicate installation id: ${installation.id}`);
      installations.set(installation.id, installation);
    }
  }

  check(Array.isArray(inventory), "inventory must be an array");
  check(rollout?.release_version === release?.version, "rollout.release_version must match the release");
  check(typeof rollout?.internal_installation === "string" && rollout.internal_installation.length > 0, "rollout.internal_installation is required");
  check(Array.isArray(rollout?.canary) && rollout.canary.length > 0, "rollout.canary must select at least one installation");
  check(Array.isArray(rollout?.cohorts), "rollout.cohorts must be an array");
  check(rollout?.paused === undefined || typeof rollout.paused === "boolean", "rollout.paused must be a boolean");

  const canaryTargets = Array.isArray(rollout?.canary) ? rollout.canary : [];
  const cohorts = Array.isArray(rollout?.cohorts) ? rollout.cohorts : [];
  const selected = [];
  const addTarget = (id, phase) => {
    const installation = installations.get(id);
    check(Boolean(installation), `unknown installation: ${id}`);
    if (!installation) return;
    check(!selected.some((item) => item.id === id), `installation appears more than once: ${id}`);
    selected.push({ id, phase, installation });
  };
  if (typeof rollout?.internal_installation === "string") addTarget(rollout.internal_installation, "internal");
  for (const id of canaryTargets) addTarget(id, "canary");
  for (const cohort of cohorts) {
    check(typeof cohort?.name === "string" && cohort.name.length > 0, "each cohort needs a name");
    check(Array.isArray(cohort?.installations), `cohort ${cohort?.name ?? "(unknown)"} installations must be an array`);
    for (const id of cohort?.installations ?? []) addTarget(id, cohort.name);
  }

  for (const { id, installation } of selected) {
    check(installation.status === "active", `installation ${id} is not active`);
    check(installation.channel === release.channel, `installation ${id} is not on channel ${release.channel}`);
    check(VERSION.test(installation.current_release ?? ""), `installation ${id} has an invalid current_release`);
    if (VERSION.test(installation.current_release ?? "") && VERSION.test(release?.version ?? "")) {
      check(compareVersions(release.version, installation.current_release) > 0,
        `release ${release.version} must be newer than installation ${id} current release ${installation.current_release}`);
    }
    check(installation.current_release === rollout.rollback_version,
      `installation ${id} does not have rollback version ${rollout.rollback_version} installed`);
    check(MIGRATION.test(installation.current_migration ?? ""), `installation ${id} has an invalid current_migration`);
    if (MIGRATION.test(installation.current_migration ?? "")) {
      const version = Number(installation.current_migration);
      check(version >= Number(release.database.min_migration) && version <= Number(release.database.max_migration),
        `installation ${id} migration is outside the release compatibility range`);
    }
    for (const moduleId of installation.enabled_modules ?? []) {
      check(moduleVersions.has(moduleId), `release ${release.version} does not contain enabled module ${moduleId} for installation ${id}`);
    }
  }

  if (errors.length) throw new Error(`Invalid rollout plan:\n- ${errors.join("\n- ")}`);

  const phases = [
    { name: "internal", installation_ids: [rollout.internal_installation] },
    { name: "canary", installation_ids: [...canaryTargets] },
    ...cohorts.map((cohort) => ({ name: cohort.name, installation_ids: Array.isArray(cohort.installations) ? [...cohort.installations] : [] })),
  ];
  return {
    mode: "plan-only",
    release_version: release.version,
    artifact_sha256: release.artifact.sha256,
    channel: release.channel,
    paused: Boolean(rollout.paused),
    rollback_version: rollout.rollback_version,
    phases: rollout.paused ? [] : phases,
    note: rollout.paused ? "Rollout is paused; no installation is scheduled." : "Plan only. This command does not deploy or change any installation.",
  };
}

async function main() {
  const paths = process.argv.slice(2);
  if (paths.length !== 3) {
    throw new Error("Usage: node tools/module-releases/validate-plan.mjs <release.json> <inventory.json> <rollout.json>");
  }
  const values = await Promise.all(paths.map(async (path) => JSON.parse(await readFile(path, "utf8"))));
  process.stdout.write(`${JSON.stringify(buildRolloutPlan(...values), null, 2)}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}
