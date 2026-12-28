export const DEFAULT_STORE_BRAND_SETTINGS = Object.freeze({
  store_name: "Hidden Room",
  catalog_title: "Selección actual",
  catalog_description: "Compra productos y beats de Hidden Room. Precios en MXN; el precio final siempre se valida de forma segura antes del pago.",
  logo_url: "https://hiddenroom.mx/assets/img/orange_logo.webp",
  accent_color: "#db0100",
  support_url: "https://wa.me/525542881737",
});

export async function loadStoreBrandSettings(client) {
  const { data, error } = await client.from("store_brand_settings")
    .select("store_name,catalog_title,catalog_description,logo_url,accent_color,support_url")
    .eq("id", "default").maybeSingle();
  return error ? { ...DEFAULT_STORE_BRAND_SETTINGS } : { ...DEFAULT_STORE_BRAND_SETTINGS, ...(data ?? {}) };
}

export function applyStoreBrandSettings(settings, doc = document) {
  const config = { ...DEFAULT_STORE_BRAND_SETTINGS, ...(settings ?? {}) };
  const color = /^#[0-9a-f]{6}$/i.test(String(config.accent_color))
    ? String(config.accent_color) : DEFAULT_STORE_BRAND_SETTINGS.accent_color;
  const logo = doc.querySelector("[data-store-brand-logo]");
  const favicon = doc.querySelector('link[rel="icon"]');
  const title = doc.querySelector("[data-store-brand-title]");
  const heading = doc.querySelector("[data-store-catalog-title]");
  const description = doc.querySelector("[data-store-catalog-description]");
  const supportLink = doc.querySelector("[data-store-support-link]");
  const brandNames = doc.querySelectorAll("[data-store-brand-name]");
  const safeLogoUrl = safeHttpsUrl(config.logo_url) || DEFAULT_STORE_BRAND_SETTINGS.logo_url;
  if (logo) {
    logo.src = safeLogoUrl;
    logo.alt = `${cleanText(config.store_name)} logo`;
  }
  if (favicon) {
    favicon.href = safeLogoUrl;
    favicon.removeAttribute("type");
  }
  if (title) {
    const pageTitle = cleanText(title.dataset.storePageTitle) || cleanText(config.catalog_title);
    title.textContent = `${pageTitle} | ${cleanText(config.store_name)}`;
  }
  if (heading) heading.textContent = cleanText(config.catalog_title);
  if (description) description.textContent = cleanText(config.catalog_description);
  brandNames.forEach((node) => { node.textContent = cleanText(config.store_name); });
  if (supportLink) supportLink.href = safeHttpsUrl(config.support_url) || DEFAULT_STORE_BRAND_SETTINGS.support_url;
  doc.body?.style.setProperty("--store-accent", color);
}

function cleanText(value) { return String(value ?? "").trim(); }
function safeHttpsUrl(value) {
  try {
    const url = new URL(String(value ?? ""));
    return url.protocol === "https:" ? url.href : "";
  } catch { return ""; }
}
