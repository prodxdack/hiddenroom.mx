import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inspectArtifact } from "./verify-artifact.mjs";

test("matches a release checksum against local artifact bytes", async () => {
  const directory = await mkdtemp(join(tmpdir(), "hiddenroom-release-"));
  const artifactPath = join(directory, "release.tar.gz");
  const bytes = Buffer.from("synthetic release artifact");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  try {
    await writeFile(artifactPath, bytes);
    const result = await inspectArtifact({ version: "1.0.0", artifact: { sha256 } }, artifactPath);
    assert.equal(result.matches, true);
    assert.equal(result.actual_sha256, sha256);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("reports a checksum mismatch without changing the release manifest", async () => {
  const directory = await mkdtemp(join(tmpdir(), "hiddenroom-release-"));
  const artifactPath = join(directory, "release.tar.gz");
  try {
    await writeFile(artifactPath, "different bytes");
    const result = await inspectArtifact({ version: "1.0.0", artifact: { sha256: "a".repeat(64) } }, artifactPath);
    assert.equal(result.matches, false);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
