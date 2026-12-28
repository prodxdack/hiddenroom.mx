import test from "node:test";
import assert from "node:assert/strict";
import { hasUnsafePathSegment, isAcademiaPath, normalizeRequestPath } from "./cloud-path.mjs";

test("normalizes cloud paths without changing safe nested locations", () => {
  assert.equal(normalizeRequestPath("folder\\subfolder//file/"), "/folder/subfolder/file");
  assert.equal(normalizeRequestPath("/"), "/");
  assert.equal(hasUnsafePathSegment("/folder/subfolder/file"), false);
});

test("rejects dot segments after slash normalization", () => {
  assert.equal(hasUnsafePathSegment("/folder/../secret"), true);
  assert.equal(hasUnsafePathSegment("folder\\..\\secret"), true);
  assert.equal(hasUnsafePathSegment("/./secret"), true);
  assert.equal(hasUnsafePathSegment("/folder/.."), true);
});

test("all Cloud file handlers reject unsafe paths before creating jobs", async () => {
  for (const handler of ["cloud-list", "cloud-upload", "cloud-folder", "cloud-delete"]) {
    const sourceUrl = new URL(`../${handler}/index.ts`, import.meta.url);
    const source = await (await import("node:fs/promises")).readFile(sourceUrl, "utf8");
    const guardIndex = source.indexOf("hasUnsafePathSegment(requestedPath)");
    const jobIndex = source.indexOf("await createJob(");
    assert.ok(guardIndex >= 0, `${handler} must invoke the shared path guard`);
    assert.ok(jobIndex > guardIndex, `${handler} must reject unsafe paths before job creation`);
    if (handler !== "cloud-delete") {
      assert.ok(source.includes("isAcademiaPath(requestedPath)"), `${handler} must use the shared Academia path matcher`);
    }
  }
});

test("matches the Academia root and descendants without matching similarly named folders", () => {
  assert.equal(isAcademiaPath("/academia"), true);
  assert.equal(isAcademiaPath("/academia/"), true);
  assert.equal(isAcademiaPath("academia\\\\lessons"), true);
  assert.equal(isAcademiaPath("/academia/lesson-1"), true);
  assert.equal(isAcademiaPath("/academia2"), false);
  assert.equal(isAcademiaPath("/other/academia"), false);
});
