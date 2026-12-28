import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const VERSION = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;
const HASH = /^[a-f0-9]{64}$/;

export async function inspectArtifact(release, artifactPath) {
  const version = release?.version;
  const expected = release?.artifact?.sha256;
  if (!VERSION.test(version ?? "")) throw new Error("release.version must be a semantic version");
  if (!HASH.test(expected ?? "")) throw new Error("release.artifact.sha256 must be a lowercase SHA-256");

  const hash = createHash("sha256");
  for await (const chunk of createReadStream(artifactPath)) hash.update(chunk);
  const actual = hash.digest("hex");
  return { version, artifact_path: artifactPath, expected_sha256: expected, actual_sha256: actual, matches: actual === expected };
}

async function main() {
  const [releasePath, artifactPath, ...extra] = process.argv.slice(2);
  if (!releasePath || !artifactPath || extra.length) {
    throw new Error("Usage: node tools/module-releases/verify-artifact.mjs <release.json> <local-artifact-path>");
  }
  const release = JSON.parse(await readFile(releasePath, "utf8"));
  const result = await inspectArtifact(release, artifactPath);
  if (!result.matches) throw new Error("Artifact SHA-256 does not match release metadata");
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}
