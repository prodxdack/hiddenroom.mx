import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sensitiveHandlers = [
  "../admin-create-user/index.ts",
  "../admin-delete-user/index.ts",
  "../admin-auth-audit/index.ts",
  "../transfer-ticket/index.ts",
  "../create-checkout-session/index.ts",
  "../create-order/index.ts",
  "../create-ticket-order/index.ts",
  "../create-ticket-stripe-session/index.ts",
  "../claim-ticket-orders/index.ts",
  "../cloud-list/index.ts",
  "../cloud-folder/index.ts",
  "../cloud-upload/index.ts",
  "../cloud-delete/index.ts",
];

test("privileged user and ticket responses disable HTTP caching", async () => {
  for (const handler of sensitiveHandlers) {
    const source = await readFile(new URL(handler, import.meta.url), "utf8");
    assert.match(source, /["']Cache-Control["']:\s*["']no-store["']/i, `${handler} must mark sensitive responses no-store`);
  }
});
