import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { applyStoreBrandSettings, DEFAULT_STORE_BRAND_SETTINGS } from "./brand-config.js";

const routes = ["index.html", "product.html", "cart.html", "checkout.html", "success.html", "orders.html"];

test("each generic Store route exposes the shared brand title marker", async () => {
  for (const route of routes) {
    const html = await readFile(new URL(`./${route}`, import.meta.url), "utf8");
    assert.match(html, /data-store-brand-title/, `${route} should expose a dynamic document title`);
  }
});

test("orders route loads through the shared Store runtime", async () => {
  const html = await readFile(new URL("./orders.html", import.meta.url), "utf8");
  const orders = await readFile(new URL("./orders.js", import.meta.url), "utf8");
  assert.match(html, /orders\.js/);
  assert.match(orders, /from ["']\.\/store\.js\?/);
});

test("branding support and catalog markers stay on the routes that display them", async () => {
  const catalog = await readFile(new URL("./index.html", import.meta.url), "utf8");
  const cart = await readFile(new URL("./cart.html", import.meta.url), "utf8");
  const checkout = await readFile(new URL("./checkout.html", import.meta.url), "utf8");
  assert.match(catalog, /data-store-brand-logo/);
  assert.match(catalog, /data-store-catalog-title/);
  assert.match(catalog, /data-store-catalog-description/);
  assert.match(cart, /data-store-support-link/);
  assert.match(checkout, /data-store-support-link/);
});

test("configured HTTPS logo is used for the favicon and unsafe URLs fall back", () => {
  const favicon = {
    href: "",
    removed: [],
    removeAttribute(name) { this.removed.push(name); },
  };
  const doc = {
    querySelector(selector) { return selector === 'link[rel="icon"]' ? favicon : null; },
    querySelectorAll() { return []; },
    body: { style: { setProperty() {} } },
  };

  applyStoreBrandSettings({ logo_url: "https://shop.example.test/brand.png" }, doc);
  assert.equal(favicon.href, "https://shop.example.test/brand.png");
  assert.deepEqual(favicon.removed, ["type"]);

  applyStoreBrandSettings({ logo_url: "javascript:alert(1)" }, doc);
  assert.equal(favicon.href, DEFAULT_STORE_BRAND_SETTINGS.logo_url);
});

test("each generic Store route exposes a favicon for shared brand configuration", async () => {
  for (const route of routes) {
    const html = await readFile(new URL(`./${route}`, import.meta.url), "utf8");
    assert.match(html, /<link[^>]+rel=["']icon["']/i, `${route} should expose a favicon link`);
  }
});
