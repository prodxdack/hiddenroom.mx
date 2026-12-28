import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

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
