import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("server status uses the authenticated live Cloud endpoint", async () => {
  const source = await readFile(new URL("../server-status/index.ts", import.meta.url), "utf8");
  assert.match(source, /new URL\(['"]\/api\/server-status['"], cloudBaseUrl\)/);
  assert.match(source, /statusUrl\.protocol !== ['"]https:['"]/);
  assert.match(source, /Authorization: authHeader/);
  assert.match(source, /Cache-Control['"]?: ['"]no-store['"]/);
  assert.doesNotMatch(source, /100\.101\.102\.103|3\.8 GB \/ 8 GB/);
});
