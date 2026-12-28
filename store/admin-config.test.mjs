import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("generic Store admin exposes Stripe configuration without reading stored secrets", async () => {
  const html = await readFile(new URL("./admin.html", import.meta.url), "utf8");
  const source = await readFile(new URL("./admin.js", import.meta.url), "utf8");

  assert.match(html, /id="store-stripe-form"/);
  assert.match(html, /src="admin\.js\?v=20261227-store-stripe-config-v1"/);
  assert.match(html, /id="store-stripe-secret-key" type="password"/);
  assert.match(html, /id="store-stripe-webhook-secret" type="password"/);
  assert.match(html, /Los valores secretos nunca se vuelven a mostrar/);
  assert.match(html, /estado de aquí solo refleja Vault, no variables de entorno/);
  assert.match(source, /"Vault: " \+ labels\.map/);
  assert.match(source, /supabase\.rpc\("stripe_config_status"\)/);
  assert.match(source, /supabase\.rpc\("set_stripe_config", values\)/);
  assert.doesNotMatch(source, /supabase\.rpc\("stripe_runtime_config"/);
});

test("Stripe form sends only Vault setter arguments and clears secret fields after success", async () => {
  const source = await readFile(new URL("./admin.js", import.meta.url), "utf8");
  for (const key of [
    "p_publishable_key",
    "p_secret_key",
    "p_webhook_secret",
    "p_site_url",
  ]) assert.ok(source.includes(key), `missing setter argument ${key}`);
  assert.match(source, /store-stripe-secret-key", "store-stripe-webhook-secret/);
  assert.match(source, /finally\s*\{\s*submitButton\.disabled = false;/);
});
