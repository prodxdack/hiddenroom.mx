import test from "node:test";
import assert from "node:assert/strict";
import { hasUnsafePathSegment, normalizeRequestPath } from "./cloud-path.mjs";

test("normalizes cloud paths without changing safe nested locations", () => {
  assert.equal(normalizeRequestPath("folder\\\\subfolder//file/"), "/folder/subfolder/file");
  assert.equal(normalizeRequestPath("/"), "/");
  assert.equal(hasUnsafePathSegment("/folder/subfolder/file"), false);
});

test("rejects dot segments after slash normalization", () => {
  assert.equal(hasUnsafePathSegment("/folder/../secret"), true);
  assert.equal(hasUnsafePathSegment("folder\\\\..\\\\secret"), true);
  assert.equal(hasUnsafePathSegment("/./secret"), true);
  assert.equal(hasUnsafePathSegment("/folder/.."), true);
});
