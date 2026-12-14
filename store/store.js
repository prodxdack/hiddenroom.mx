import { PaymentForm } from "./payment-form.js?v=20261212-payment-methods-v3";
import { enterPaymentStep, returnToDetailsStep } from "../checkout/checkout-ui.js?v=20261214-unified-checkout-v1";
import { beatCardMarkup } from "./beat_store/beat-card.js?v=20261019-beat-card-component-v2";

export const SUPABASE_URL = "https://rpcunbkstadgngqrjafp.supabase.co";
export const SUPABASE_ANON_KEY = "sb_publishable_7v_FIgTjWjJgtT1YHIAYSw_bRBmQjZO";
export const CART_STORAGE_KEY = "hidden_room_store_cart";
export let MP_PUBLIC_KEY = window.VITE_MP_PUBLIC_KEY || "";
const STORE_SUPABASE_CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm";

const BEAT_STORE_CLOUD_ORIGIN = "https://cloud.hiddenroom.mx";

async function getStoreSupabaseClient() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (window.HiddenRoomSupabase?.getClient) return window.HiddenRoomSupabase.getClient();
    await new Promise((resolve) => window.setTimeout(resolve, 50));
  }
  const { createClient } = await import(STORE_SUPABASE_CDN);
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}

export const supabase = await getStoreSupabaseClient();



let products = [];
let currentSession = null;
const hrStoreLifecycle = new AbortController();
window.HiddenRoomApp?.register(() => hrStoreLifecycle.abort());

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initStore, { once: true, signal: hrStoreLifecycle.signal });
else initStore();
document.addEventListener("click", (event) => {
  const loginLink = event.target.closest("[data-store-login]");
  if (!loginLink) return;
  trackStoreEvent("store_login_required");
  sessionStorage.setItem("hr_return_after_login", `../store/${location.pathname.split("/").pop() || "index.html"}`);
}, { signal: hrStoreLifecycle.signal });

function trackStoreEvent(name, params = {}) {
  if (typeof window.gtag !== "function") return;
  window.gtag("event", name, { ...params, funnel: "store" });
}

async function initStore() {
  updateCartCount();
  const { data } = await supabase.auth.getSession();
  currentSession = data.session;
  void loadMercadoPagoPublicKey().catch(() => {});
  syncAccountNavigation();

  const page = document.body.dataset.page;
  if (page === "catalog") await initializeCatalog();
  if (page === "product") await renderProduct();
  if (page === "cart") await renderCart();
  if (page === "checkout") await initializeCheckout();
  if (page === "success") initializeSuccess();
}

async function loadMercadoPagoPublicKey() {
  const { data, error } = await supabase.rpc("mp_public_key");
  if (!error && typeof data === "string" && data.trim()) MP_PUBLIC_KEY = data.trim();
}

export async function fetchProducts() {
  const { data, error } = await supabase
    .from("store_products")
    .select("id, slug, name, description, category, price, currency, image_url, stock, is_digital, featured, producer, producer_profile_id")
    .eq("is_active", true)
    .order("featured", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) throw new Error(`No se pudo cargar la tienda: ${error.message}`);
  products = data ?? [];
  return products;
}

async function fetchProductsByIds(ids) {
  if (!ids.length) return [];

  const { data, error } = await supabase
    .from("store_products")
    .select("id, slug, name, description, category, price, currency, image_url, stock, is_digital, featured")
    .eq("is_active", true)
    .in("id", ids);

  if (error) throw new Error(`No se pudo validar el carrito: ${error.message}`);
  return data ?? [];
}

function getCart() {
  try {
    const stored = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || "[]");
    if (!Array.isArray(stored)) return [];

    return stored.map(normalizeCartItem).filter((item) => item.id);
  } catch {
    return [];
  }
}

function normalizeCartItem(item) {
  const licenseId = String(item?.license_id ?? "").trim();
  return {
    id: String(item?.id ?? "").trim(),
    quantity: licenseId ? 1 : Math.max(1, Math.min(10, Number.parseInt(item?.quantity, 10) || 1)),
    ...(licenseId ? {
      beat_id: String(item?.beat_id ?? "").trim(),
      license_id: licenseId,
      license_price: Number(item?.license_price) || 0,
      license_name: String(item?.license_name ?? "").trim(),
      license_description: String(item?.license_description ?? "").trim(),
      license_format: String(item?.license_format ?? "").trim(),
      license_terms: String(item?.license_terms ?? "").trim(),
      beat_producer: String(item?.beat_producer ?? "").trim(),
      producer_slug: String(item?.producer_slug ?? "").trim(),
    } : {}),
  };
}

function cartIdentity(item) {
  return `${item?.id ?? ""}::${item?.license_id ?? ""}`;
}

function saveCart(cart) {
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  updateCartCount();
}

function clearCart() {
  localStorage.removeItem(CART_STORAGE_KEY);
  updateCartCount();
}

function addToCart(productId, quantity = 1) {
  const product = products.find((candidate) => candidate.id === productId);
  if (!product || !productCanBePurchased(product)) return;

  const cart = getCart();
  const existing = cart.find((item) => cartIdentity(item) === `${productId}::`);
  const maximum = product.stock === null ? 10 : Math.min(10, product.stock);

  if (existing) existing.quantity = Math.min(maximum, existing.quantity + quantity);
  else cart.push({ id: productId, quantity: Math.min(maximum, Math.max(1, quantity)) });

  saveCart(cart);
  trackStoreEvent("add_to_cart", { item_type: product.category === "beats" ? "beat" : "product" });
  showNotice("Producto agregado al carrito");
}

function setQuantity(productId, quantity, product) {
  const cart = getCart();
  const item = cart.find((candidate) => cartIdentity(candidate) === productId || (!productId.includes("::") && candidate.id === productId));
  if (!item) return;

  if (quantity <= 0) {
    saveCart(cart.filter((candidate) => cartIdentity(candidate) !== productId && (productId.includes("::") || candidate.id !== productId)));
    return;
  }

  const maximum = product.stock === null ? 10 : Math.min(10, product.stock);
  item.quantity = Math.min(maximum, quantity);
  saveCart(cart);
}

function updateCartCount() {
  const count = getCart().reduce((total, item) => total + item.quantity, 0);
  document.querySelectorAll(".cart-count").forEach((element) => {
    element.textContent = String(count);
  });
}

async function validatedCart() {
  const cart = getCart();
  const liveProducts = await fetchProductsByIds(cart.map((item) => item.id));
  products = liveProducts;
  const licenseItems = cart.filter((item) => item.license_id);
  const assignmentsByKey = new Map();
  if (licenseItems.length) {
    const { data: assignments, error } = await supabase
      .from("beat_license_assignments")
      .select("beat_id, license_id, price, is_enabled, beat_licenses(id, name, description, terms, format, stream_limit, unlimited_streams, is_active)")
      .in("beat_id", licenseItems.map((item) => item.beat_id || item.id))
      .in("license_id", licenseItems.map((item) => item.license_id));
    if (error) throw new Error(`No se pudo validar las licencias: ${error.message}`);
    (assignments ?? []).forEach((assignment) => assignmentsByKey.set(`${assignment.beat_id}::${assignment.license_id}`, assignment));
  }
  const validItems = [];

  for (const cartItem of cart) {
    const product = liveProducts.find((candidate) => candidate.id === cartItem.id);
    if (!product || !productCanBePurchased(product)) continue;
    let license = null;
    let assignment = null;
    if (cartItem.license_id) {
      assignment = assignmentsByKey.get(`${cartItem.beat_id || cartItem.id}::${cartItem.license_id}`);
      license = assignment?.beat_licenses;
      if (product.category !== "beats" || !assignment?.is_enabled || !license?.is_active) continue;
    }

    const maximum = product.stock === null ? 10 : Math.min(10, product.stock);
    validItems.push({
      ...product,
      ...cartItem,
      price: cartItem.license_id ? Number(assignment.price) : product.price,
      license_price: cartItem.license_id ? Number(assignment.price) : undefined,
      license_name: license?.name || cartItem.license_name,
      license_description: license?.description || cartItem.license_description,
      license_format: license?.format || cartItem.license_format,
      license_terms: license?.terms || cartItem.license_terms,
      license_snapshot: license ? { name: license.name, description: license.description, terms: license.terms, format: license.format, stream_limit: license.stream_limit, unlimited_streams: license.unlimited_streams, price: Number(assignment.price), currency: product.currency } : undefined,
      quantity: cartItem.license_id ? 1 : Math.min(cartItem.quantity, maximum),
    });
  }

  saveCart(validItems.map(({ id, quantity, beat_id, license_id, license_price, license_name, license_description, license_format, license_terms, beat_producer, producer_slug }) => ({
    id,
    quantity,
    ...(license_id ? { beat_id, license_id, license_price, license_name, license_description, license_format, license_terms, beat_producer, producer_slug } : {}),
  })));
  return validItems;
}

async function initializeCatalog() {
  const grid = document.getElementById("product-grid");

  try {
    await fetchProducts();
    populateCategoryFilter();
    renderCatalog();
  } catch (error) {
    grid.innerHTML = errorState(error.message);
  }

  document.getElementById("product-search")?.addEventListener("input", renderCatalog);
  document.getElementById("category-filter")?.addEventListener("change", renderCatalog);
  grid?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-add-product]");
    if (button) addToCart(button.dataset.addProduct);
  });
}

function populateCategoryFilter() {
  const select = document.getElementById("category-filter");
  if (!select) return;

  const categories = [...new Set(products.map((product) => product.category))].sort();
  select.innerHTML = [
    '<option value="">Todas las categorías</option>',
    ...categories.map((category) => (
      `<option value="${escapeHtml(category)}">${escapeHtml(categoryLabel(category))}</option>`
    )),
  ].join("");
}

function renderCatalog() {
  const grid = document.getElementById("product-grid");
  if (!grid) return;

  const search = document.getElementById("product-search")?.value.trim().toLowerCase() ?? "";
  const category = document.getElementById("category-filter")?.value ?? "";
  const filtered = products.filter((product) => {
    const haystack = `${product.name} ${product.description ?? ""} ${product.category}`.toLowerCase();
    return (!search || haystack.includes(search)) && (!category || product.category === category);
  });

  grid.classList.add("hr-filtering");
  window.requestAnimationFrame(() => grid.classList.remove("hr-filtering"));
  if (!filtered.length) {
    grid.innerHTML = '<div class="empty-state hr-empty-state"><h2>Sin resultados</h2><p>Prueba otra búsqueda o categoría.</p></div>';
    return;
  }

  const beats = filtered.filter((product) => product.category === "beats");
  const otherProducts = filtered.filter((product) => product.category !== "beats");
  grid.innerHTML = [
    beats.length ? `
      <section class="store-catalog-row store-catalog-row--beats" aria-labelledby="store-beats-title">
        <header class="store-catalog-row__header"><h2 id="store-beats-title">Beats</h2><span>${beats.length} disponibles</span></header>
        <div class="store-beat-row">${beats.map(storeBeatCardMarkup).join("")}</div>
      </section>` : "",
    otherProducts.length ? `
      <section class="store-catalog-row store-catalog-row--products" aria-labelledby="store-products-title">
        <header class="store-catalog-row__header"><h2 id="store-products-title">Catálogo</h2><span>${otherProducts.length} productos</span></header>
        <div class="store-product-grid">${otherProducts.map(productCardMarkup).join("")}</div>
      </section>` : "",
  ].join("");
}

function formatStoreDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function storeBeatCardMarkup(product) {
  const imageMarkup = productVisualMarkup(product).replace('class="product-art', 'class="beat-card__cover product-art');
  const meta = [
    product.beat_genre ? `<span><strong>Género</strong> ${escapeHtml(product.beat_genre)}</span>` : "",
    product.beat_bpm ? `<span><strong>BPM</strong> ${escapeHtml(product.beat_bpm)}</span>` : "",
    product.beat_key ? `<span><strong>Tonalidad</strong> ${escapeHtml(product.beat_key)}</span>` : "",
    product.beat_duration_seconds ? `<span><strong>Duración</strong> ${escapeHtml(formatStoreDuration(product.beat_duration_seconds))}</span>` : "",
  ].filter(Boolean).join("");
  const producer = producerLinkMarkup(product.producer || "Productor por confirmar");
  const priceLabel = Number.isFinite(Number(product.price)) ? formatPrice(product.price, product.currency) : "Aún no disponible";
  const productHref = `product.html?slug=${encodeURIComponent(product.slug)}`;
  return beatCardMarkup({
    id: escapeHtml(product.id),
    title: escapeHtml(product.name),
    slug: product.slug || "",
    producerMarkup: producer,
    coverMarkup: imageMarkup,
    metaMarkup: meta ? `<div class="beat-card__music">${meta}</div>` : '<p class="beat-card__music--empty">Beat Store</p>',
    priceLabel: escapeHtml(priceLabel),
    canBuy: productCanBePurchased(product),
    actionMarkup: `<a class="primary-button" href="${productHref}">Ver producto</a>`,
  });
}

function productCardMarkup(product) {
  const soldOut = !productCanBePurchased(product);
  return `
    <article class="product-card">
      ${productVisualMarkup(product)}
      <span class="product-category">${escapeHtml(categoryLabel(product.category))}${product.featured ? " · Featured" : ""}</span>
      <h3>${escapeHtml(product.name)}</h3>
      ${product.description ? `<p class="product-description">${escapeHtml(product.description)}</p>` : ""}
      <p class="product-price">${formatPrice(product.price, product.currency)}</p>
      <div class="product-actions">
        <a class="secondary-button" href="product.html?slug=${encodeURIComponent(product.slug)}">Ver producto</a>
        <button class="primary-button" type="button" data-add-product="${escapeHtml(product.id)}" ${soldOut ? "disabled" : ""}>
          ${soldOut ? "Agotado" : "Agregar"}
        </button>
      </div>
    </article>`;
}

function producerDisplayName(value) {
  const clean = String(value || "").trim().replace(/^@+/, "");
  if (!clean || ["Productor por confirmar", "Productor", "Sin productor", "Tu cuenta"].includes(clean)) return clean || "Productor por confirmar";
  return "@" + clean;
}

function producerSlugFromName(value) {
  return String(value || "")
    .replace(/^@+/, "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function producerLinkMarkup(value, slug = "") {
  const label = producerDisplayName(value);
  const rawName = String(value || "").trim().replace(/^@+/, "").toLowerCase();
  const placeholder = ["", "productor por confirmar", "productor", "sin productor", "tu cuenta"].includes(rawName);
  const producerSlug = String(slug || producerSlugFromName(value)).trim();
  if (placeholder || !producerSlug) return escapeHtml(label);
  return "<a href=\"beat_store/producer.html?producer=" + encodeURIComponent(producerSlug) + "\">" + escapeHtml(label) + "</a>";
}
async function renderProduct() {
  const container = document.getElementById("product-detail");
  const slug = new URLSearchParams(window.location.search).get("slug")?.trim();

  if (!slug) {
    container.innerHTML = errorState("Falta el producto en la URL.");
    return;
  }

  const { data: product, error } = await supabase
    .from("store_products")
    .select("id, slug, name, description, category, price, currency, image_url, stock, is_digital, featured, producer_profile_id")
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();

  if (error || !product) {
    container.innerHTML = errorState("Este producto no existe o ya no está disponible.");
    return;
  }

  if (product.category === "beats") {
    const { data: beatDetails } = await supabase
      .from("store_products")
      .select("beat_cover_path, beat_preview_path, beat_preview_status, beat_genre, beat_bpm, beat_key, producer, publication_status, beat_original_path, beat_mp3_path, beat_stems_path")
      .eq("id", product.id)
      .maybeSingle();
    if (beatDetails) Object.assign(product, beatDetails);
    if (product.producer_profile_id) {
      const { data: producerProfile } = await supabase
        .from("producer_profiles")
        .select("slug, is_active")
        .eq("id", product.producer_profile_id)
        .maybeSingle();
      product.producerSlug = producerProfile?.is_active === false ? "" : producerProfile?.slug || "";
    }
  }

  products = [product];
  const soldOut = !productCanBePurchased(product);
  document.title = `${product.name} | Hidden Room`;
  const beatAssignments = product.category === "beats" ? await fetchDetailBeatLicenses(product.id) : [];
  const beatPreview = product.category === "beats" ? previewUrlForStoreBeat(product.beat_preview_path, product.beat_preview_status) : "";
  const productDescription = String(product.description || "").trim();
  const productDescriptionMarkup = productDescription ? `<p class="product-description">${escapeHtml(productDescription)}</p>` : "";
  const beatPriceLabel = product.category === "beats" ? beatLicenseStartingPriceLabel(beatAssignments, product.currency, product) : "";
  if (product.category === "beats") {
    container.innerHTML = renderBeatProductMarkup(product, beatAssignments, beatPreview, beatPriceLabel, productDescriptionMarkup);
  } else {
  container.innerHTML = `
    ${productVisualMarkup(product)}
    <div>
      <span class="product-category">${escapeHtml(categoryLabel(product.category))}</span>
      <h1>${escapeHtml(product.name)}</h1>
      ${productDescriptionMarkup}
      <p class="product-price">${formatPrice(product.price, product.currency)}</p>
      <p class="stock-note">${stockLabel(product)}</p>
      ${product.category === "beats" ? "" : `<button class="primary-button" id="add-detail-product" type="button" ${soldOut ? "disabled" : ""}>${soldOut ? "Agotado" : "Agregar al carrito"}</button>`}
    </div>`;
  }

  document.getElementById("add-detail-product")
    ?.addEventListener("click", () => addToCart(product.id));
  container.addEventListener("click", (event) => {
    const previewButton = event.target.closest("[data-beat-preview-detail]");
    if (previewButton && beatPreview) {
      if (window.HiddenRoomBeatPlayer?.src === beatPreview && window.HiddenRoomBeatPlayer?.isPlaying) {
        window.dispatchEvent(new CustomEvent("hr:beat-preview-toggle", { detail: { source: "beat-store", action: "pause" } }));
        return;
      }
      window.dispatchEvent(new CustomEvent("hr:beat-preview", {
        detail: {
          source: "beat-store",
          src: beatPreview,
          title: product.name,
          detail: producerDisplayName(product.producer),
          cover: productImageUrl(product.beat_cover_path || product.image_url),
          beatId: product.id,
          slug: product.slug || "",
          producerSlug: product.producerSlug || producerSlugFromName(product.producer),
          genre: product.beat_genre || "",
          bpm: product.beat_bpm || "",
          key: product.beat_key || "",
        },
      }));
      return;
    }
    const button = event.target.closest("[data-beat-license-detail]");
    if (!button) return;
    const assignment = beatAssignments.find((candidate) => candidate.license_id === button.dataset.licenseId);
    if (assignment && beatLicenseIsSelectable(product, assignment)) addBeatLicenseToCart(product, assignment);
  });

  const detailPreviewButtons = [...container.querySelectorAll("[data-beat-preview-detail]")];
  const syncDetailPreviewState = (event) => {
    if (!detailPreviewButtons.length) return;
    const isActive = String(event.detail?.src || "") === beatPreview;
    const isPlaying = isActive && Boolean(event.detail?.isPlaying);
    detailPreviewButtons.forEach((detailPreviewButton) => {
      detailPreviewButton.classList.toggle("is-playing", isPlaying);
      detailPreviewButton.setAttribute("aria-pressed", String(isPlaying));
      detailPreviewButton.setAttribute("aria-label", `${isPlaying ? "Pausar" : "Reproducir"} preview de ${product.name}`);
      const icon = detailPreviewButton.querySelector("[data-beat-preview-icon]");
      const label = detailPreviewButton.querySelector("[data-beat-preview-label]");
      if (icon) icon.innerHTML = isPlaying ? '<i class="ph ph-pause" aria-hidden="true"></i>' : '<i class="ph ph-play" aria-hidden="true"></i>';
      if (label) label.textContent = isPlaying ? "Pausar preview" : "Escuchar preview";
    });
  };
  window.addEventListener("hr:beat-player-state", syncDetailPreviewState, { signal: hrStoreLifecycle.signal });
  syncDetailPreviewState({ detail: window.HiddenRoomBeatPlayer || {} });
}

function renderBeatProductMarkup(product, assignments, previewUrl, priceLabel, productDescriptionMarkup) {
  const producer = producerDisplayName(product.producer);
  const genre = product.beat_genre || "Género por confirmar";
  const bpm = product.beat_bpm || "BPM por confirmar";
  const key = product.beat_key || "Tonalidad por confirmar";
  const previewMarkup = previewUrl
    ? `<div class="beat-detail-preview"><button class="beat-detail-preview__button" type="button" data-beat-preview-detail aria-pressed="false" aria-label="Reproducir preview de ${escapeHtml(product.name)}"><span class="beat-detail-preview__icon" data-beat-preview-icon aria-hidden="true"><i class="ph ph-play" aria-hidden="true"></i></span><span><strong data-beat-preview-label>Escuchar preview</strong><small>Reproducir en el player de Hidden Room</small></span></button></div>`
    : `<p class="stock-note beat-detail-preview-empty">Preview pendiente de procesamiento.</p>`;
  const licensesMarkup = assignments.length
    ? `<div class="beat-detail-license-list">${assignments.map((assignment) => {
      const license = assignment.beat_licenses;
      const selectable = beatLicenseIsSelectable(product, assignment); const unavailableLabel = selectable ? "" : `<span class="beat-detail-license__availability">No disponible: archivo pendiente</span>`; return `<article class="beat-detail-license${selectable ? "" : " beat-detail-license--unavailable"}"><div class="beat-detail-license__main"><div class="beat-detail-license__heading"><h3>${escapeHtml(license?.name || "Licencia")}</h3><strong>${escapeHtml(formatPrice(assignment.price, product.currency))}</strong></div><p class="beat-detail-license__description">${escapeHtml(license?.description || "Licencia para este beat.")}</p><div class="beat-detail-license__meta"><span>${escapeHtml(license?.format || "Formato por confirmar")}</span><span>${escapeHtml(streamLimitLabel(license))}</span></div>${unavailableLabel}${license?.terms ? `<details class="beat-detail-license__terms"><summary>Ver términos</summary><p>${escapeHtml(license.terms)}</p></details>` : ""}</div><button class="primary-button beat-detail-license__button" type="button" data-beat-license-detail="${escapeHtml(product.id)}" data-license-id="${escapeHtml(assignment.license_id)}" ${selectable ? "" : "disabled aria-disabled=\"true\""}>${selectable ? "Seleccionar" : "No disponible"}</button></article>`;
    }).join("")}</div>`
    : `<p class="beat-detail-empty">No hay licencias disponibles para este beat.</p>`;

  return `
    <div class="product-detail__visual">${productVisualMarkup(product)}${previewUrl ? `<button class="product-detail__cover-play" type="button" data-beat-preview-detail aria-pressed="false" aria-label="Reproducir preview de ${escapeHtml(product.name)}"><span data-beat-preview-icon aria-hidden="true"><i class="ph ph-play" aria-hidden="true"></i></span></button>` : ""}</div>
    <div class="product-detail__content">
      <h1>${escapeHtml(product.name)}</h1>
      ${productDescriptionMarkup}
      <p class="product-price product-price--from">${escapeHtml(priceLabel)}</p>
      <div class="beat-detail-meta"><p class="beat-detail-meta__producer">${producerLinkMarkup(producer, product.producerSlug)}</p><p class="beat-detail-meta__stats">${escapeHtml(genre)} · ${escapeHtml(bpm)} BPM · ${escapeHtml(key)}</p></div>
      ${previewMarkup}
      <section class="beat-detail-licenses" aria-labelledby="beat-detail-licenses-title"><header class="beat-detail-licenses__header"><div><p class="eyebrow">Beat Store</p><h2 id="beat-detail-licenses-title">Elige tu licencia</h2></div><p>Selecciona el formato y los derechos que necesitas.</p></header>${licensesMarkup}</section>
    </div>`;
}

async function fetchDetailBeatLicenses(beatId) {
  const { data } = await supabase
    .from("beat_license_assignments")
    .select("beat_id, license_id, price, is_enabled, beat_licenses(id, name, description, terms, format, stream_limit, unlimited_streams, is_active)")
    .eq("beat_id", beatId);
  return (data || []).filter((assignment) => assignment.beat_licenses?.is_active !== false);
}

function beatLicenseIsSelectable(product, assignment) {
  if (!assignment?.is_enabled || !assignment?.beat_licenses?.is_active) return false;
  const format = String(assignment.beat_licenses.format || "").trim().toLowerCase();
  const hasExtension = (value, extension) => String(value || "").trim().toLowerCase().endsWith(extension);
  if (format.includes("wav") && !hasExtension(product.beat_original_path, ".wav")) return false;
  if (format.includes("mp3") && !hasExtension(product.beat_mp3_path, ".mp3")) return false;
  if (format.includes("stem") && !hasExtension(product.beat_stems_path, ".zip")) return false;
  return true;
}

function previewUrlForStoreBeat(value, status) {
  if (!value || status === "error") return "";
  const clean = String(value).replace(/^\/+/, "").replace(/^beats_store\//i, "");
  if (!/^previews\//i.test(clean)) return "";
  return `${BEAT_STORE_CLOUD_ORIGIN}/api/beat-store/stream?file=${encodeURIComponent(clean)}`;
}

function streamLimitLabel(license) {
  if (!license) return "Límite por confirmar";
  if (license.unlimited_streams) return "Streams ilimitados";
  return Number.isFinite(Number(license.stream_limit)) ? `${new Intl.NumberFormat("es-MX").format(Number(license.stream_limit))} streams` : "Límite por confirmar";
}

function beatLicenseStartingPriceLabel(assignments, currency = "MXN", product = null) {
  const prices = assignments
    .filter((assignment) => !product || beatLicenseIsSelectable(product, assignment))
    .map((assignment) => Number(assignment.price))
    .filter((price) => Number.isFinite(price) && price >= 0);
  if (!prices.length) return "Aún no disponible";
  return `Licencias desde ${formatPrice(Math.min(...prices), currency)} ${currency || "MXN"}`;
}

function addBeatLicenseToCart(product, assignment) {
  if (!beatLicenseIsSelectable(product, assignment)) return;
  const license = assignment.beat_licenses;
  const cart = getCart().filter((item) => cartIdentity(item) !== `${product.id}::${assignment.license_id}`);
  cart.push({ id: product.id, beat_id: product.id, license_id: assignment.license_id, license_price: Number(assignment.price), license_name: license?.name || "Licencia", license_description: license?.description || "", license_format: license?.format || "", license_terms: license?.terms || "", beat_producer: producerDisplayName(product.producer), producer_slug: product.producerSlug || producerSlugFromName(product.producer), quantity: 1 });
  saveCart(cart); showNotice("añadido al carrito");
}

async function renderCart() {
  const itemsContainer = document.getElementById("cart-items");
  const summary = document.getElementById("cart-summary");

  try {
    const storedCount = getCart().length;
    const items = await validatedCart();
    if (storedCount > items.length) showNotice("Quitamos del carrito un producto o licencia que ya no esta disponible.");
    if (!items.length) {
      itemsContainer.innerHTML = emptyCartMarkup();
      summary.innerHTML = "";
      return;
    }

    itemsContainer.innerHTML = items.map((item) => `
      <article class="cart-row">
        <div>
          <span class="product-category">${escapeHtml(categoryLabel(item.category))}</span>
          <h2>${escapeHtml(item.name)}</h2>
          ${item.license_id ? `<p class="cart-license-detail"><strong>${escapeHtml(item.license_name || "Licencia")}</strong>${item.beat_producer ? ` · ${producerLinkMarkup(item.beat_producer, item.producer_slug)}` : ""}</p>` : ""}
          <p>${formatPrice(item.price, item.currency)} por unidad</p>
          ${item.license_id ? '<p class="cart-digital-note">Licencia digital · cantidad fija</p>' : `<div class="quantity-control" aria-label="Cantidad de ${escapeHtml(item.name)}">
            <button type="button" data-quantity="${escapeHtml(item.id)}" data-change="-1" aria-label="Reducir cantidad">−</button>
            <span>${item.quantity}</span>
            <button type="button" data-quantity="${escapeHtml(item.id)}" data-change="1" aria-label="Aumentar cantidad">+</button>
          </div>`}
        </div>
        <div class="cart-row-side">
          <strong>${formatPrice(Number(item.price) * item.quantity, item.currency)}</strong><br>
          <button class="remove-button" type="button" data-remove="${escapeHtml(cartIdentity(item))}">Eliminar</button>
        </div>
      </article>`).join("");

    summary.innerHTML = orderSummaryMarkup(items, true);
    summary.insertAdjacentHTML("beforeend", '<p class="summary-next-step">Revisa este resumen y continua al checkout para capturar tus datos y pagar con Stripe.</p>');
    itemsContainer.onclick = async (event) => {
      const quantityButton = event.target.closest("[data-quantity]");
      const removeButton = event.target.closest("[data-remove]");

      if (quantityButton) {
        const item = items.find((candidate) => cartIdentity(candidate) === quantityButton.dataset.quantity || (!quantityButton.dataset.quantity.includes("::") && candidate.id === quantityButton.dataset.quantity));
        setQuantity(quantityButton.dataset.quantity, item.quantity + Number(quantityButton.dataset.change), item);
        await renderCart();
      }
      if (removeButton) {
        const item = items.find((candidate) => cartIdentity(candidate) === removeButton.dataset.remove || (!removeButton.dataset.remove.includes("::") && candidate.id === removeButton.dataset.remove));
        setQuantity(removeButton.dataset.remove, 0, item);
        await renderCart();
      }
    };
  } catch (error) {
    itemsContainer.innerHTML = errorState(error.message);
    summary.innerHTML = "";
  }
}

async function fetchSavedPaymentCards() {
  if (!currentSession?.user) return { customerId: null, cards: [] };
  const { data } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token;
  if (!accessToken) return { customerId: null, cards: [] };

  const response = await fetch(`${SUPABASE_URL}/functions/v1/saved-cards`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      apikey: SUPABASE_ANON_KEY,
    },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.warn("No se pudieron cargar las tarjetas guardadas", result.error || response.status);
    return { customerId: null, cards: [] };
  }
  return {
    customerId: String(result.customer_id || "").trim() || null,
    cards: Array.isArray(result.cards) ? result.cards : [],
  };
}
async function initializeCheckout() {
  const form = document.getElementById("checkout-form");
  const summary = document.getElementById("checkout-summary");
  const errorElement = document.getElementById("checkout-error");
  const button = document.getElementById("checkout-button");
  const paymentPanel = document.getElementById("payment-panel");
  const paymentStatus = document.getElementById("payment-status");
  const paymentBack = document.getElementById("payment-back");
  const providerInput = document.querySelector('input[name="payment_provider"]:checked');
  const viewAs = await Promise.resolve(window.HiddenRoomViewAs?.ready?.());

  let items = [];
  let paymentForm = null;
  let savedPaymentProfile = { customerId: null, cards: [] };
  if (viewAs?.active) {
    button.disabled = true;
    errorElement.textContent = "El checkout esta bloqueado durante Ver como. Vuelve a tu vista para comprar.";
    return;
  }
  trackStoreEvent("begin_checkout");

  const showCheckoutForm = () => {
    paymentForm?.unmount();
    paymentForm = null;
    returnToDetailsStep({ form, paymentPanel, button, focusSelector: '[name="name"]' });
  };

  paymentBack?.addEventListener("click", showCheckoutForm);

  try {
    items = await validatedCart();
  } catch (error) {
    errorElement.textContent = error.message;
  }

  if (currentSession?.user) {
    const nameInput = document.getElementById("customer-name");
    const emailInput = document.getElementById("customer-email");
    const phoneInput = document.getElementById("customer-phone");
    const { data: shopProfileRows, error: shopProfileError } = await supabase.rpc("get_my_shop_checkout_data");
    if (shopProfileError) {
      console.warn("No se pudo cargar el perfil de checkout", shopProfileError);
    }
    const shopProfile = Array.isArray(shopProfileRows) ? shopProfileRows[0] : shopProfileRows;
    nameInput.value = shopProfile?.shop_name ?? "";
    emailInput.value = shopProfile?.shop_email ?? currentSession.user.email ?? "";
    phoneInput.value = shopProfile?.shop_phone ?? "";
    savedPaymentProfile = await fetchSavedPaymentCards();
  }

  summary.innerHTML = items.length ? orderSummaryMarkup(items, false) : emptyCartMarkup();
  const containsBeatLicense = items.some((item) => item.license_id);
  if (containsBeatLicense && !currentSession?.user) {
    button.disabled = true;
    errorElement.textContent = "Inicia sesión para comprar licencias de beats y conservar sus descargas.";
  }
  if (!items.length) {
    button.disabled = true;
    errorElement.textContent ||= "No hay productos disponibles en el carrito.";
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    errorElement.textContent = "";

    try {
      items = await validatedCart();
      if (!items.length) throw new Error("No hay productos en el carrito.");
      if (items.some((item) => item.license_id) && !currentSession?.user) {
        throw new Error("Inicia sesión para comprar licencias de beats y conservar sus descargas.");
      }

      const formData = new FormData(form);
      const customerData = {
        name: String(formData.get("name") || "").trim(),
        email: String(formData.get("email") || "").trim(),
        phone: String(formData.get("phone") || "").trim(),
      };

      if (!customerData.name || !customerData.email || !customerData.phone) {
        throw new Error("Completa nombre, correo y teléfono.");
      }

      const provider = providerInput?.value || "stripe";
      const containsBeatLicense = items.some((item) => item.license_id);
      if (provider !== "stripe") throw new Error("Stripe es el único procesador disponible.");

      // Standard Store products use the same one-page-to-Stripe flow as
      // Tickets. Beat licenses keep their existing protected delivery path
      // until the backend supports Stripe fulfillment for license assets.
      if (!containsBeatLicense) {
        trackStoreEvent("payment_attempt", { provider: "stripe" });
        enterPaymentStep({ form, paymentPanel, button, titleElement: document.getElementById("payment-title"), title: "Pago con Stripe", status: paymentStatus, buttonLabel: "Redirigiendo…" });
        paymentStatus.textContent = "Redirigiendo a Stripe…";
        const stripeUrl = await createStripeCheckout(customerData, items);
        trackStoreEvent("payment_result", { provider: "stripe", result: "redirect" });
        window.location.assign(stripeUrl);
        return;
      }

      trackStoreEvent("payment_attempt", { provider: "legacy-license-flow" });
      enterPaymentStep({ form, paymentPanel, button, titleElement: document.getElementById("payment-title"), title: "Pago seguro de licencia", status: paymentStatus, buttonLabel: "Preparando pago…" });
      paymentStatus.textContent = "Cargando el formulario seguro de licencia…";

      const total = items.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0);
      paymentForm?.unmount();
      paymentForm = new PaymentForm({
        publicKey: MP_PUBLIC_KEY,
        amount: Math.round(total * 100) / 100,
        containerId: "cardPaymentBrick_container",
        payer: {
          email: customerData.email,
          ...(savedPaymentProfile.customerId ? {
            customerId: savedPaymentProfile.customerId,
            cardsIds: savedPaymentProfile.cards.map((card) => card.id),
          } : {}),
        },
        onReady: () => {
          paymentStatus.textContent = "Formulario listo.";
        },
        onError: (error) => {
          console.error("License payment form error", error);
          paymentStatus.textContent = "No se pudo cargar el formulario de licencia.";
        },
        onSubmit: async (cardData) => {
          paymentStatus.textContent = "Procesando pago…";
          try {
            const result = await createMercadoPagoOrder(customerData, items, cardData, Boolean(currentSession?.user));
            if (["approved", "paid", "authorized"].includes(result.status)) {
              trackStoreEvent("payment_result", { provider: "legacy-license-flow", result: "approved" });
              clearCart();
              window.location.assign(`success.html?provider=license&order_id=${encodeURIComponent(result.order_id)}`);
              return;
            }
            paymentStatus.textContent = `El pago respondió: ${result.status || "pendiente"}.`;
            throw new Error("El pago no fue aprobado.");
          } catch (error) {
            const message = error instanceof Error ? error.message : "No se pudo procesar la licencia.";
            trackStoreEvent("payment_result", { provider: "legacy-license-flow", result: "error" });
            paymentStatus.textContent = message;
            throw error;
          }
        },
      });
      await paymentForm.mount();
    } catch (error) {
      errorElement.textContent = error.message || "No se pudo iniciar el pago.";
      showCheckoutForm();
    }
  });
}


export async function createMercadoPagoOrder(customerData, cartItems, cardData, saveCard = false) {
  const viewAs = await Promise.resolve(window.HiddenRoomViewAs?.ready?.());
  if (viewAs?.active) throw new Error("El checkout esta bloqueado durante Ver como.");
  const { data } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token ?? SUPABASE_ANON_KEY;
  const response = await fetch(`${SUPABASE_URL}/functions/v1/create-order`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      apikey: SUPABASE_ANON_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      provider: "mercadopago",
      customer: customerData,
      items: cartItems.map((item) => ({ id: item.id, quantity: item.quantity, beat_id: item.beat_id, license_id: item.license_id })),
      card: cardData,
      save_card: Boolean(saveCard),
    }),
  });

  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "Mercado Pago no esta disponible.");
  return result;
}
export async function createStripeCheckout(customerData, cartItems) {
  const viewAs = await Promise.resolve(window.HiddenRoomViewAs?.ready?.());
  if (viewAs?.active) throw new Error("El checkout esta bloqueado durante Ver como.");
  const { data } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token ?? SUPABASE_ANON_KEY;
  const response = await fetch(`${SUPABASE_URL}/functions/v1/create-checkout-session`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      apikey: SUPABASE_ANON_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      customer: customerData,
      items: cartItems.map((item) => ({ id: item.id, quantity: item.quantity })),
    }),
  });

  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "Stripe Checkout no está disponible.");
  if (!result.url || !String(result.url).startsWith("https://")) {
    throw new Error("La respuesta de checkout no contiene una URL válida.");
  }
  return result.url;
}

function initializeSuccess() {
  clearCart();
  document.getElementById("success-refresh")?.addEventListener("click", refreshSuccessOrderState);
  refreshSuccessOrderState();
  const query = new URLSearchParams(window.location.search);
  const sessionId = query.get("session_id");
  const provider = query.get("provider");
  const detail = document.getElementById("success-detail");
  const accountAction = document.getElementById("success-account-action");

  detail.textContent = sessionId
    ? "Stripe está confirmando tu pago. Recibirás la confirmación por correo."
    : "Recibimos el regreso desde el checkout. Revisa tu correo para confirmar el pago.";

  if (currentSession?.user) {
    accountAction.innerHTML = '<a class="primary-button" href="orders.html">Mis compras</a>';
  } else {
    accountAction.innerHTML = "<p>Revisa tu correo para consultar los detalles de tu compra.</p>";
  }
}

async function refreshSuccessOrderState() {
  const query = new URLSearchParams(window.location.search);
  const orderId = query.get("order_id");
  const sessionId = query.get("session_id");
  const statusElement = document.getElementById("success-status");
  const detail = document.getElementById("success-detail");
  const refresh = document.getElementById("success-refresh");
  if (!statusElement || !detail) return;
  if ((!orderId && !sessionId) || !currentSession?.user) {
    statusElement.textContent = "Procesando pago";
    detail.textContent = "El pago se esta validando. Inicia sesion para consultar el estado y las descargas.";
    return;
  }
  const orderQuery = supabase.from("store_orders").select("status");
  const { data: order, error } = await (orderId
    ? orderQuery.eq("id", orderId).maybeSingle()
    : orderQuery.eq("stripe_session_id", sessionId).maybeSingle());
  if (error || !order) {
    statusElement.textContent = "Procesando pago";
    detail.textContent = "La orden se esta vinculando a tu cuenta. Puedes consultar Mis compras en unos segundos.";
    if (refresh) refresh.hidden = false;
    return;
  }
  const states = {
    paid: ["Pago confirmado", "Tu pago fue confirmado. La descarga aparece en Mis compras."],
    cancelled: ["Pago cancelado", "La orden fue cancelada y no se habilito ninguna descarga."],
    refunded: ["Pago reembolsado", "La orden fue reembolsada."],
    pending: ["Pago pendiente", "Stripe aun esta confirmando la orden."],
  };
  const [label, message] = states[order.status] || ["Procesando pago", "La orden esta siendo validada por el proveedor."];
  statusElement.textContent = label;
  statusElement.classList.toggle("hr-badge-success", order.status === "paid");
  detail.textContent = message;
  if (refresh) refresh.hidden = ["paid", "cancelled", "refunded"].includes(order.status);
}

function syncAccountNavigation() {
  document.querySelectorAll("[data-auth-link]").forEach((link) => {
    link.hidden = !currentSession;
  });

  document.querySelectorAll("[data-hr-account]").forEach((link) => {
    link.textContent = currentSession?.user?.email || "Portal";
    link.href = currentSession ? "/portal/dashboard.html" : "/portal/";
  });
}

function orderSummaryMarkup(items, includeButton) {
  const currency = items[0]?.currency || "MXN";
  const total = items.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0);
  return `
    <h2>Resumen de compra</h2>
    ${items.map((item) => `
      <div class="summary-line">
        ${item.license_id ? `<details class="summary-license-details"><summary>Detalles de la licencia</summary><p>${item.license_snapshot?.format ? `Formato: ${escapeHtml(item.license_snapshot.format)}. ` : ""}${item.license_snapshot?.terms ? escapeHtml(item.license_snapshot.terms) : ""}</p></details>` : ""}
        <span><strong>${escapeHtml(item.name)}</strong>${item.license_id ? `<small class="summary-license">${escapeHtml(item.license_name || "Licencia digital")}${item.beat_producer ? ` · ${producerLinkMarkup(item.beat_producer, item.producer_slug)}` : ""}</small>` : ""} × ${item.quantity}</span>
        <span>${formatPrice(Number(item.price) * item.quantity, item.currency)}</span>
      </div>`).join("")}
    <div class="summary-line summary-total">
      <span>Total</span>
      <span>${formatPrice(total, currency)}</span>
    </div>
    ${includeButton ? '<a class="primary-button" href="checkout.html">Continuar al checkout</a>' : ""}`;
}

function productImageUrl(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (/^(?:https?:|data:|blob:)/i.test(raw)) return raw;
  if (raw.startsWith("/")) return new URL(raw, window.location.origin).href;
  if (/^covers\/[0-9a-f-]{36}\/(?:cover|thumb)\.webp$/i.test(raw)) {
    return new URL(`/api/beat-store/stream?file=${encodeURIComponent(raw)}`, BEAT_STORE_CLOUD_ORIGIN).href;
  }
  return new URL(raw, document.baseURI).href;
}

function productVisualMarkup(product) {
  const imageUrl = productImageUrl(product.beat_cover_path || product.image_url);
  if (imageUrl) {
    return `<div class="product-art product-art--image"><img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(product.name)}" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><span class="product-art__fallback" hidden>${escapeHtml(product.name.slice(0, 3).toUpperCase())}</span></div>`;
  }
  return `<div class="product-art" aria-hidden="true">${escapeHtml(product.name.slice(0, 3).toUpperCase())}</div>`;
}
function productCanBePurchased(product) {
  return product.stock === null || Number(product.stock) > 0;
}

function stockLabel(product) {
  if (product.is_digital || product.stock === null) return "Disponible";
  if (product.stock <= 0) return "Agotado";
  return `${product.stock} disponibles`;
}

function categoryLabel(category) {
  return {
    merch: "Merch",
    beats: "Beats",
    digital: "Digital",
    eventos: "Eventos",
  }[category] || category;
}

function formatPrice(amount, currency = "MXN") {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: currency || "MXN",
  }).format(Number(amount));
}

function emptyCartMarkup() {
  return '<div class="empty-state"><h2>Tu carrito está vacío</h2><p>Explora el catálogo para comenzar.</p><a class="primary-button" href="index.html">Ir a la tienda</a></div>';
}

function errorState(message) {
  return `<div class="empty-state hr-empty-state"><h2>No pudimos cargar esto</h2><p>${escapeHtml(message)}</p><a class="primary-button" href="index.html">Volver a la tienda</a></div>`;
}

function showNotice(message) {
  const notice = document.getElementById("store-notice");
  if (!notice) return;
  notice.className = "notice hr-toast hr-toast--success visible hr-toast--visible";
  notice.innerHTML = '<span class="hr-toast__dot" aria-hidden="true"></span><span class="hr-toast__message"></span>';
  notice.querySelector(".hr-toast__message").textContent = message;
  window.clearTimeout(showNotice.timeout);
  showNotice.timeout = window.setTimeout(() => {
    notice.classList.remove("visible", "hr-toast--visible");
  }, 2200);
}

export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

// Futuras pasarelas:
// TODO: createPayPalCheckout(customerData, cartItems)

