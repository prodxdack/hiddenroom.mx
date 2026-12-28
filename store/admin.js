import { supabase } from "./store.js?v=20261019-producer-links-toast-v1";
import { fillProductForm, getEditingProductId, getProductFormPayload, productAdminMarkup, resetProductForm } from "./admin-components.js?v=20261019-producer-links-v1";
import { DEFAULT_STORE_BRAND_SETTINGS } from "./brand-config.js?v=20261227-store-brand-config-v1";

const shell = document.getElementById("admin-shell");
const denied = document.getElementById("admin-denied");
const deniedMessage = document.getElementById("admin-denied-message");
const form = document.getElementById("product-form");
const list = document.getElementById("admin-products");
const statusElement = document.getElementById("admin-status");
const errorElement = document.getElementById("admin-form-error");
const cancelButton = document.getElementById("cancel-edit");
const brandForm = document.getElementById("store-brand-form");
const brandStatus = document.getElementById("store-brand-status");
const stripeForm = document.getElementById("store-stripe-form");
const stripeStatus = document.getElementById("store-stripe-status");
let adminProducts = [];

initializeAdmin();

async function initializeAdmin() {
  const viewAs = await Promise.resolve(window.HiddenRoomViewAs?.ready?.());
  if (viewAs?.active) {
    deniedMessage.textContent = "La administracion de Store esta bloqueada durante Ver como. Vuelve a tu vista para administrarla.";
    return;
  }

  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    sessionStorage.setItem("hr_return_after_login", "../store/admin.html");
    window.location.replace("../portal/");
    return;
  }

  const { data: profile, error } = await supabase
    .from("users")
    .select("roles")
    .eq("id", session.user.id)
    .maybeSingle();

  const isAdmin = String(profile?.roles ?? "")
    .split(",")
    .map((role) => role.trim().toLowerCase())
    .includes("admin");

  if (error || !isAdmin) {
    deniedMessage.textContent = error ? "No se pudo validar el acceso: " + error.message : "Esta seccion requiere rol admin.";
    return;
  }

  denied.hidden = true;
  shell.hidden = false;
  await loadBrandSettings();
  await loadStripeSettings();
  await loadProducts();
}

async function loadProducts() {
  const { data, error } = await supabase
    .from("store_products")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    statusElement.textContent = "No se pudieron cargar productos: " + error.message;
    return;
  }

  adminProducts = data ?? [];
  statusElement.textContent = adminProducts.length + " producto" + (adminProducts.length === 1 ? "" : "s") + ".";
  list.innerHTML = adminProducts.map(productAdminMarkup).join("");
}

brandForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  brandStatus.textContent = "Guardando configuración…";
  const payload = {
    store_name: document.getElementById("store-brand-name").value.trim(),
    catalog_title: document.getElementById("store-brand-title").value.trim(),
    catalog_description: document.getElementById("store-brand-description").value.trim(),
    logo_url: document.getElementById("store-brand-logo").value.trim(),
    accent_color: document.getElementById("store-brand-accent").value,
    support_url: document.getElementById("store-brand-support").value.trim(),
  };
  const { error } = await supabase.from("store_brand_settings").update(payload).eq("id", "default");
  brandStatus.textContent = error ? "No se guardó: " + error.message : "Marca guardada. Recarga la tienda para verla.";
});

stripeForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submitButton = stripeForm.querySelector('button[type="submit"]');
  const values = {
    p_publishable_key: document.getElementById("store-stripe-publishable-key").value.trim() || null,
    p_secret_key: document.getElementById("store-stripe-secret-key").value.trim() || null,
    p_webhook_secret: document.getElementById("store-stripe-webhook-secret").value.trim() || null,
    p_site_url: document.getElementById("store-stripe-site-url").value.trim() || null,
  };
  if (!Object.values(values).some(Boolean)) {
    stripeStatus.textContent = "Escribe al menos un valor para guardar.";
    return;
  }

  submitButton.disabled = true;
  stripeStatus.textContent = "Guardando claves en Vault…";
  try {
    const { data, error } = await supabase.rpc("set_stripe_config", values);
    if (error) {
      stripeStatus.textContent = "No se guardó: " + error.message;
      return;
    }
    for (const id of ["store-stripe-publishable-key", "store-stripe-secret-key", "store-stripe-webhook-secret"]) {
      document.getElementById(id).value = "";
    }
    renderStripeStatus(data);
  } catch {
    stripeStatus.textContent = "No se pudo conectar con Supabase. Intenta guardar de nuevo.";
  } finally {
    submitButton.disabled = false;
  }
});

async function loadStripeSettings() {
  const { data, error } = await supabase.rpc("stripe_config_status");
  if (error) {
    stripeStatus.textContent = "No se pudo leer el estado. Verifica que esté instalada la configuración segura de Stripe.";
    return;
  }
  renderStripeStatus(data);
}

function renderStripeStatus(data) {
  if (!data || typeof data !== "object") {
    stripeStatus.textContent = "Stripe no devolvió el estado de configuración.";
    return;
  }
  const labels = [
    ["publishable_key_configured", "clave publicable"],
    ["secret_key_configured", "clave secreta"],
    ["webhook_secret_configured", "secreto del webhook"],
    ["site_url_configured", "URL de la tienda"],
  ];
  stripeStatus.textContent = "Configuración: " + labels.map(([key, label]) =>
    `${label} ${data[key] ? "lista" : "pendiente"}`
  ).join(" · ") + ".";
});

async function loadBrandSettings() {
  if (!brandForm) return;
  const { data, error } = await supabase.from("store_brand_settings")
    .select("store_name,catalog_title,catalog_description,logo_url,accent_color,support_url")
    .eq("id", "default").maybeSingle();
  if (error) {
    brandStatus.textContent = "No se pudo cargar. Falta instalar la migración de marca de Store.";
    return;
  }
  const settings = { ...DEFAULT_STORE_BRAND_SETTINGS, ...(data ?? {}) };
  document.getElementById("store-brand-name").value = settings.store_name;
  document.getElementById("store-brand-title").value = settings.catalog_title;
  document.getElementById("store-brand-description").value = settings.catalog_description;
  document.getElementById("store-brand-logo").value = settings.logo_url;
  document.getElementById("store-brand-accent").value = settings.accent_color;
  document.getElementById("store-brand-support").value = settings.support_url;
  brandStatus.textContent = "Configura los datos públicos de la tienda. Stripe se configura abajo en el panel de pagos.";
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  errorElement.textContent = "";

  const id = getEditingProductId();
  const payload = getProductFormPayload();
  const query = id
    ? supabase.from("store_products").update(payload).eq("id", id)
    : supabase.from("store_products").insert(payload);
  const { error } = await query;

  if (error) {
    errorElement.textContent = error.message;
    return;
  }

  resetProductForm({ form, cancelButton, errorElement });
  await loadProducts();
});

list.addEventListener("click", async (event) => {
  const editButton = event.target.closest("[data-edit-product]");
  const toggleButton = event.target.closest("[data-toggle-product]");
  const featuredButton = event.target.closest("[data-feature-product]");
  const deleteButton = event.target.closest("[data-delete-product]");

  if (editButton) {
    editProduct(editButton.dataset.editProduct);
    return;
  }
  if (toggleButton) {
    await updateProduct(toggleButton.dataset.toggleProduct, {
      is_active: toggleButton.dataset.active !== "true",
    });
    return;
  }
  if (featuredButton) {
    await updateProduct(featuredButton.dataset.featureProduct, {
      featured: featuredButton.dataset.featured !== "true",
    });
    return;
  }
  if (deleteButton && window.confirm("Eliminar este producto? Dejara de existir para clientes, pero no se borra ningun archivo externo.")) {
    const { error } = await supabase.from("store_products").delete().eq("id", deleteButton.dataset.deleteProduct);
    if (error) statusElement.textContent = error.message;
    else await loadProducts();
  }
});

cancelButton.addEventListener("click", () => resetProductForm({ form, cancelButton, errorElement }));

async function updateProduct(id, patch) {
  const { error } = await supabase.from("store_products").update(patch).eq("id", id);
  if (error) statusElement.textContent = error.message;
  else await loadProducts();
}

function editProduct(id) {
  const product = adminProducts.find((candidate) => candidate.id === id);
  if (!product) return;
  fillProductForm(product, { cancelButton, form });
}
