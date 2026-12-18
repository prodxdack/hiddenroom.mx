import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm";
import { enterPaymentStep, returnToDetailsStep } from "../checkout/checkout-ui.js?v=20261214-unified-checkout-v1";

const SUPABASE_URL = "https://rpcunbkstadgngqrjafp.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_7v_FIgTjWjJgtT1YHIAYSw_bRBmQjZO";
const supabase = await (window.HiddenRoomSupabase?.getClient
  ? window.HiddenRoomSupabase.getClient()
  : Promise.resolve(createClient(SUPABASE_URL, SUPABASE_ANON_KEY)));
const checkoutState = new URLSearchParams(window.location.search).get("checkout")?.trim().toLowerCase() || "";
const eventKey = new URLSearchParams(window.location.search).get("event")?.trim().toUpperCase() || "";
const SERVICE_FEE_RATE = 0.10;
const els = { meta: document.getElementById("ticket-event-meta"), form: document.getElementById("ticket-buy-form"), panel: document.getElementById("ticket-buy-panel"), promoCode: document.getElementById("ticket-promo-code"), promoStatus: document.getElementById("ticket-promo-status"), type: document.getElementById("ticket-type"), typePicker: document.querySelector("[data-ticket-type-picker]"), typePickerDetails: document.querySelector(".ticket-type-picker__details"), typePickerSelected: document.querySelector("[data-ticket-type-selected]"), typePickerOptions: document.querySelector("[data-ticket-type-options]"), quantity: document.getElementById("ticket-quantity"), summary: document.getElementById("ticket-summary"), continue: document.getElementById("continue-payment"), payment: document.getElementById("payment-panel"), paymentTitle: document.getElementById("payment-title"), back: document.getElementById("payment-back"), status: document.getElementById("ticket-status"), paymentStatus: document.getElementById("payment-status"), result: document.getElementById("ticket-result"), toastRegion: document.getElementById("ticket-toast-region"), redirectModal: document.getElementById("ticket-redirect-modal") };
let inventory = [];
let eventData = null;
let currentSession = null;
let paymentProviders = { stripe: false };
let inventoryRequestId = 0;
let activeInventoryController = null;

class CheckoutError extends Error {
  constructor(message, { category = "technical", code = "checkout_error", status = 0, cause = null } = {}) {
    super(message);
    this.name = "CheckoutError";
    this.category = category;
    this.code = code;
    this.status = status;
    this.cause = cause;
  }
}

const esc = (value) => String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
const money = (value) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(Number(value) || 0);
const eventDate = (value) => {
  if (!value) return "Fecha por confirmar";
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? "Fecha por confirmar" : new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(date);
};
const eventTime = (value) => {
  const match = String(value || '').match(/^(\d{2}):(\d{2})/);
  return match ? `${match[1]}:${match[2]}` : 'Hora por confirmar';
};
const setStatus = (message, error = false) => { els.status.textContent = message; els.status.dataset.state = error ? "error" : ""; };
const isAbortError = (error) => error?.name === "AbortError" || String(error?.message || error).trim().toLowerCase() === "fetch is aborted";
const roundMoney = (value) => Math.round((Number(value) || 0) * 100) / 100;
const serviceFeeRate = () => Number(eventData?.service_fee_rate) > 0 ? Number(eventData.service_fee_rate) : SERVICE_FEE_RATE;
const safeErrorText = (error) => String(error?.message || error || "Error desconocido.")
  .replace(/\b(?:\d[ -]?){12,19}\b/g, "[datos de tarjeta ocultos]")
  .replace(/(token|cvv|security.?code|card.?number)\s*[:=]\s*[^\s,;]+/gi, "$1: [oculto]")
  .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, "[correo oculto]")
  .replace(/\b(?:\+?\d[\s-]?){8,15}\b/g, "[teléfono oculto]")
  .slice(0, 500);

function normalizeCheckoutError(error, fallback = "No se pudo completar la operación.") {
  if (error instanceof CheckoutError) return error;
  if (isAbortError(error)) {
    return new CheckoutError("La solicitud tardó demasiado. Revisa tu conexión e inténtalo de nuevo.", {
      category: "technical",
      code: "request_timeout",
      cause: error,
    });
  }
  return new CheckoutError(safeErrorText(error || fallback), { cause: error });
}

function checkoutErrorFromPayload(payload, status, fallback) {
  const category = ["validation", "operational", "technical"].includes(payload?.category)
    ? payload.category
    : "technical";
  return new CheckoutError(safeErrorText(payload?.error || fallback), {
    category,
    code: String(payload?.code || "checkout_error").slice(0, 80),
    status,
  });
}

function setFieldError(fieldId, message = "") {
  const input = document.getElementById(fieldId);
  const field = input?.closest(".hr-field");
  const visualControl = fieldId === "ticket-type" ? input?.closest(".ticket-type-picker") : input;
  const error = field?.querySelector(`[data-field-error="${fieldId}"]`);
  if (error) {
    error.textContent = message;
    error.hidden = !message;
  }
  if (input) {
    input.setAttribute("aria-invalid", String(Boolean(message)));
    visualControl?.setAttribute("aria-invalid", String(Boolean(message)));
    if (message && error?.id) input.setAttribute("aria-describedby", error.id);
    if (!message) input.removeAttribute("aria-describedby");
  }
}

function clearFieldErrors() {
  document.querySelectorAll("[data-field-error]").forEach((error) => {
    error.textContent = "";
    error.hidden = true;
  });
  document.querySelectorAll("#ticket-buy-form [aria-invalid]").forEach((input) => {
    input.setAttribute("aria-invalid", "false");
    input.removeAttribute("aria-describedby");
  });
}

function showOperationalMessage(error, fallback = "No se pudo completar la operación.") {
  const normalized = normalizeCheckoutError(error, fallback);
  setStatus(normalized.message, true);
  return normalized;
}

function showValidationMessage(error) {
  const normalized = normalizeCheckoutError(error);
  if (normalized.code === "customer_data_invalid") {
    if (!validateCustomerFields()) return normalized;
  } else if (normalized.code === "invalid_ticket_selection") {
    setFieldError("ticket-type", "Vuelve a seleccionar un ticket disponible.");
    els.typePickerDetails?.focus({ preventScroll: false });
  }
  setStatus(normalized.message, true);
  return normalized;
}

function presentCheckoutError(error, context = "checkout") {
  const normalized = normalizeCheckoutError(error);
  if (normalized.category === "technical") return showTechnicalDiagnostic(normalized, context);
  if (normalized.category === "validation") return showValidationMessage(normalized);
  return showOperationalMessage(normalized);
}
async function getCheckoutSession() {
  let timeoutId = null;
  try {
    return await Promise.race([
      supabase.auth.getSession(),
      new Promise((_, reject) => {
        timeoutId = window.setTimeout(() => reject(new Error("La sesión tardó demasiado en responder.")), 4000);
      }),
    ]);
  } catch {
    // La compra pública no depende de Auth: continúa como invitado si Safari/Instagram bloquea storage.
    return { data: { session: null } };
  } finally {
    if (timeoutId) window.clearTimeout(timeoutId);
  }
}
const validCustomerEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
const showRedirectModal = () => {
  if (!els.redirectModal) return;
  els.redirectModal.hidden = false;
  document.body.classList.add("ticket-redirect-open");
};
const hideRedirectModal = () => {
  if (!els.redirectModal) return;
  els.redirectModal.hidden = true;
  document.body.classList.remove("ticket-redirect-open");
};

function validateCustomerFields() {
  clearFieldErrors();
  const fields = [
    ["customer-name", "Escribe tu nombre."],
    ["customer-email", "Escribe un correo válido."],
    ["customer-phone", "Escribe tu teléfono."],
  ];
  for (const [id, message] of fields) {
    const input = document.getElementById(id);
    const value = input?.value.trim() || "";
    const valid = id === "customer-email" ? validCustomerEmail(value) : Boolean(value);
    if (!valid) {
      setFieldError(id, message);
      input?.focus({ preventScroll: false });
      setStatus("Revisa los datos marcados.", true);
      return false;
    }
  }
  return true;
}
function showTechnicalDiagnostic(error, context = "checkout") {
  if (!els.toastRegion) return;
  const normalized = normalizeCheckoutError(error);
  const message = safeErrorText(normalized);
  const code = `HR-${context.toUpperCase()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const details = [
    "Hidden Room · reporte de checkout",
    `Código: ${code}`,
    `Tipo: ${normalized.code}`,
    `Evento: ${eventKey || "sin evento"}`,
    `Mensaje: ${message}`,
    `Ruta: ${window.location.pathname}`,
    `Fecha: ${new Date().toISOString()}`,
  ].join("\n");
  const toast = document.createElement("article");
  toast.className = "hr-toast hr-toast--error hr-toast--visible ticket-toast";
  toast.setAttribute("role", "alert");
  toast.innerHTML = '<span class="hr-toast__dot" aria-hidden="true"></span><div class="ticket-toast__message"><strong data-error-title></strong><span></span><span class="ticket-toast__code"></span><div class="ticket-toast__actions"><button type="button" data-copy-error>Copiar diagnóstico</button><a target="_blank" rel="noopener noreferrer" data-report-error>Enviar por WhatsApp</a></div></div>';
  toast.querySelector("[data-error-title]").textContent = "Incidencia técnica";
  toast.querySelector(".ticket-toast__message span").textContent = message;
  toast.querySelector(".ticket-toast__code").textContent = `Referencia: ${code}`;
  toast.querySelector("[data-copy-error]").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(details);
      toast.querySelector("[data-copy-error]").textContent = "Diagnóstico copiado";
    } catch {
      toast.querySelector("[data-copy-error]").textContent = "No se pudo copiar";
    }
  });
  toast.querySelector("[data-report-error]").href = `https://wa.me/525542881737?text=${encodeURIComponent(details)}`;
  els.toastRegion.replaceChildren(toast);
}
const calculateTotals = (price, quantity) => {
  const subtotal = roundMoney(Number(price) * Number(quantity));
  const serviceFee = roundMoney(subtotal * serviceFeeRate());
  return { subtotal, serviceFee, total: roundMoney(subtotal + serviceFee) };
};
const inventoryKey = (item) => `${item.ticket_name || item.ticket_type}::${item.ticket_type}::${Number(item.price).toFixed(2)}::${normalizePromoCode(item.promo_code)}::${item.promo_enabled ? "promo" : "regular"}::${Number(item.promo_units || 1)}::${Number(item.promo_price ?? item.price).toFixed(2)}`;
const selectedInventory = () => inventory.find((item) => inventoryKey(item) === els.type.value);
const selectedProvider = () => document.querySelector('input[name="payment_provider"]:checked')?.value || "stripe";
const normalizePromoCode = (value) => String(value ?? "").trim().toUpperCase().replace(/\s+/g, "");
const ticketDisplayName = (ticket) => String(ticket?.ticket_name || "Ticket").trim() || "Ticket";

function applyPaymentProviders(providers = {}) {
  paymentProviders = {
    stripe: providers.stripe === true,
  };
  document.querySelectorAll("[data-ticket-provider]").forEach((label) => {
    const provider = label.dataset.ticketProvider;
    const input = label.querySelector("input");
    const enabled = paymentProviders[provider] === true;
    label.hidden = !enabled;
    if (input) input.disabled = !enabled;
  });
  const selected = document.querySelector('input[name="payment_provider"]:checked');
  if (!selected || selected.disabled) {
    const fallback = document.querySelector('input[name="payment_provider"][value="stripe"]');
    if (fallback) fallback.checked = true;
  }
}

function updateSummary() {
  const selected = selectedInventory();
  const quantity = Number(els.quantity.value) || 0;
  if (!selected) { els.summary.textContent = "Selecciona un ticket."; return; }
  els.quantity.max = String(Math.min(10, selected.available));
  if (quantity > selected.available) els.quantity.value = String(selected.available);
  const packageQuantity = Number(els.quantity.value) || 0;
  const physicalQuantity = packageQuantity * Number(selected.promo_units || 1);
  const totals = calculateTotals(selected.price, packageQuantity);
  const packageLabel = selected.promo_enabled
    ? `${Number(selected.promo_units || 1)} boleto${Number(selected.promo_units || 1) === 1 ? "" : "s"} por ${money(selected.price)}`
    : `Precio unitario ${money(selected.price)}`;
  els.summary.innerHTML = `<dl><div><dt>${selected.promo_enabled ? "Paquetes" : "Boletos"}</dt><dd>${esc(ticketDisplayName(selected))} × ${packageQuantity}</dd></div><div><dt>Boletos físicos</dt><dd>${physicalQuantity}</dd></div><div><dt>Subtotal</dt><dd>${money(totals.subtotal)}</dd></div><div><dt>Comisión de servicio (10%)</dt><dd>${money(totals.serviceFee)}</dd></div><div class="is-total"><dt>Total a pagar</dt><dd>${money(totals.total)}</dd></div></dl><p>${Number(selected.available)} ${selected.promo_enabled ? "paquetes" : "boletos"} disponibles · ${packageLabel}</p>`;
  syncTicketTypePickerSelection();
}

function ticketOptionLabel(item) {
  const units = Math.max(1, Number(item.promo_units || 1));
  if (item.promo_enabled) return `${ticketDisplayName(item)} · ${units} boleto${units === 1 ? "" : "s"} por ${money(item.price)}`;
  return `${ticketDisplayName(item)} · ${money(item.price)}`;
}

function renderTicketTypePicker() {
  if (!els.typePickerOptions || !els.typePickerSelected) return;
  const selected = selectedInventory();
  els.typePickerSelected.textContent = selected ? ticketOptionLabel(selected) : "Selecciona un ticket";
  els.typePickerOptions.innerHTML = inventory.map((item) => {
    const selectedOption = selected && inventoryKey(selected) === inventoryKey(item);
    const promo = item.promo_enabled === true;
    const secretPromo = promo && Boolean(normalizePromoCode(item.promo_code));
    const artist = item.promo_artist ? `<small>${esc(item.promo_artist)}</small>` : "";
    const promoBadge = secretPromo ? '<span class="ticket-type-picker__badge ticket-type-picker__badge--secret">PROMO SECRETA</span>' : promo ? '<span class="ticket-type-picker__badge">PROMO</span>' : "";
    return `<button type="button" class="ticket-type-picker__option${promo ? " is-promo" : ""}${secretPromo ? " is-secret-promo" : ""}" role="option" aria-selected="${selectedOption ? "true" : "false"}" data-ticket-option="${esc(inventoryKey(item))}"><span class="ticket-type-picker__option-copy">${promoBadge}<strong>${esc(ticketOptionLabel(item))}</strong>${artist}</span><span class="ticket-type-picker__availability">${Number(item.available)} disponibles</span></button>`;
  }).join("");
}

function syncTicketTypePickerSelection() {
  const selected = selectedInventory();
  if (els.typePickerSelected) els.typePickerSelected.textContent = selected ? ticketOptionLabel(selected) : "Selecciona un ticket";
  els.typePickerOptions?.querySelectorAll("[data-ticket-option]").forEach((option) => {
    option.setAttribute("aria-selected", option.dataset.ticketOption === els.type.value ? "true" : "false");
  });
}

function renderResult(tickets, totals = null) {
  els.result.hidden = false;
  const totalsHTML = totals ? `<dl class="ticket-purchase-summary__receipt"><div><dt>Subtotal</dt><dd>${money(totals.subtotal)}</dd></div><div><dt>Comisión de servicio (10%)</dt><dd>${money(totals.service_fee)}</dd></div><div class="is-total"><dt>Total pagado</dt><dd>${money(totals.total)}</dd></div></dl>` : "";
  els.result.innerHTML = `<p class="hr-eyebrow">Compra confirmada</p><h2 class="hr-title">Tus tickets</h2><p class="hr-subtitle">Guarda esta pantalla y presenta el QR de cada folio en el acceso.</p>${totalsHTML}<div class="ticket-buy-results">${tickets.map((ticket) => `<article class="hr-card hr-panel"><p class="hr-eyebrow">${esc(ticketDisplayName(ticket))}</p><h3 class="hr-title">${esc(ticket.folio)}</h3><div class="ticket-buy-results__qr" id="qr-${esc(ticket.folio).replaceAll(/[^a-zA-Z0-9_-]/g, "_")}"></div><p>${money(ticket.price)}</p></article>`).join("")}</div>`;
  if (window.QRCode) tickets.forEach((ticket) => new window.QRCode(document.getElementById(`qr-${ticket.folio.replaceAll(/[^a-zA-Z0-9_-]/g, "_")}`), { text: ticket.qr_payload, width: 180, height: 180, correctLevel: window.QRCode.CorrectLevel.M }));
}

async function loadOptionalSession() {
  const { data, error } = await supabase.auth.getSession();
  currentSession = error ? null : (data.session || null);
  els.status.classList.remove("ticket-status--auth");
  const emailInput = document.getElementById("customer-email");
  if (emailInput && !emailInput.value) emailInput.value = currentSession?.user?.email || "";
  const accountNote = document.getElementById("ticket-account-note");
  if (accountNote) accountNote.textContent = currentSession?.user?.email
    ? `Compra con ${currentSession.user.email}. Podrás ver tus tickets en tu Portal.`
    : "Puedes comprar sin registrarte. Usa este mismo correo después para solicitar acceso y ver tus tickets.";
}

async function loadInventory() {
  if (!eventKey) throw new CheckoutError("No se encontró el evento seleccionado.", { category: "operational", code: "event_missing" });
  const requestId = ++inventoryRequestId;
  activeInventoryController?.abort();
  const controller = new AbortController();
  let timedOut = false;
  activeInventoryController = controller;
  const timeoutId = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 12000);
  els.continue.disabled = true;
  els.type.disabled = true;
  els.quantity.disabled = true;
  const promoCode = normalizePromoCode(els.promoCode?.value);
  const inventoryParams = new URLSearchParams({ event_key: eventKey });
  if (promoCode) inventoryParams.set("promo_code", promoCode);
  let response;
  try {
    response = await fetch(SUPABASE_URL + "/functions/v1/ticket-inventory?" + inventoryParams.toString(), { headers: { apikey: SUPABASE_ANON_KEY }, signal: controller.signal });
  } catch (error) {
    if (timedOut) throw new CheckoutError("La disponibilidad tardó demasiado. Revisa tu conexión e inténtalo de nuevo.", { category: "technical", code: "inventory_timeout", cause: error });
    throw error;
  } finally {
    window.clearTimeout(timeoutId);
    if (activeInventoryController === controller) activeInventoryController = null;
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw checkoutErrorFromPayload(payload, response.status, "No se pudo cargar la disponibilidad.");
  if (requestId !== inventoryRequestId) return;
  applyPaymentProviders(payload.providers);
  eventData = { ...(payload.event || {}), service_fee_rate: Number(payload.service_fee_rate) || SERVICE_FEE_RATE };
  inventory = [...(payload.inventory || [])].sort((left, right) => {
    const promoOrder = Number(right.promo_enabled === true) - Number(left.promo_enabled === true);
    if (promoOrder) return promoOrder;
    const leftIsTest = String(left.ticket_type || '').toUpperCase() === 'TEST';
    const rightIsTest = String(right.ticket_type || '').toUpperCase() === 'TEST';
    return Number(leftIsTest) - Number(rightIsTest) || Number(left.price) - Number(right.price) || String(left.ticket_type || '').localeCompare(String(right.ticket_type || ''));
  });
  if (els.promoStatus) {
    const hasPromoInventory = payload.promo_unlocked === true;
    els.promoStatus.textContent = promoCode
      ? (hasPromoInventory ? "Código aceptado: hay tickets promocionales disponibles." : "No hay tickets disponibles para ese código.")
      : "";
    els.promoStatus.dataset.state = promoCode && !hasPromoInventory ? "error" : "success";
  }
  const publicName = eventData.public_name || eventData.name || eventKey;
  els.meta.textContent = `${publicName} · ${eventDate(eventData.event_date)} · ${eventTime(eventData.event_time)} · ${eventData.venue || "Sede por confirmar"}${eventData.city ? ` · ${eventData.city}` : ""}`;
  if (!inventory.length) {
    els.type.innerHTML = '<option value="">Sin tickets desbloqueados</option>';
    renderTicketTypePicker();
    els.type.disabled = true;
    els.quantity.disabled = true;
    els.continue.disabled = true;
    els.form.hidden = false;
    els.panel.hidden = false;
    setStatus(promoCode ? "Ese código no tiene tickets disponibles." : "Escribe un código promocional del artista para desbloquear tickets.");
    return;
  }
  els.type.disabled = false;
  els.quantity.disabled = false;
  els.continue.disabled = false;
  els.type.innerHTML = inventory.map((item) => {
    const artistLabel = item.promo_artist ? ` · ${item.promo_artist}` : item.promo_enabled ? " · Promocional" : "";
    const promoLabel = item.promo_enabled ? ` · ${Number(item.promo_units || 1)} boleto${Number(item.promo_units || 1) === 1 ? "" : "s"} por ${money(item.price)}` : ` · ${money(item.price)}`;
    return `<option value="${esc(inventoryKey(item))}">${esc(ticketDisplayName(item))}${esc(artistLabel)}${promoLabel} (${item.available} disponibles)</option>`;
  }).join("");
  renderTicketTypePicker();
  updateSummary();
}

async function startStripeCheckout() {
  const selected = selectedInventory();
  const quantity = Number(els.quantity.value);
  clearFieldErrors();
  if (!selected) {
    setFieldError("ticket-type", "Selecciona un ticket.");
    els.typePickerDetails?.focus({ preventScroll: false });
    setStatus("Selecciona un ticket para continuar.", true);
    return;
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > Math.min(10, selected.available)) {
    setFieldError("ticket-quantity", `Elige una cantidad entre 1 y ${Math.min(10, selected.available)}.`);
    els.quantity.focus({ preventScroll: false });
    setStatus("Revisa la cantidad seleccionada.", true);
    return;
  }
  if (!validateCustomerFields()) return;
  const { data } = await getCheckoutSession();
  currentSession = data.session;
  enterPaymentStep({ form: els.form, paymentPanel: els.payment, button: els.continue, titleElement: els.paymentTitle, title: "Pago con Stripe", status: els.paymentStatus });
  els.paymentStatus.textContent = "Redirigiendo a Stripe…";
  showRedirectModal();
  window.requestAnimationFrame(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 15000);
  let response;
  try {
    response = await fetch(`${SUPABASE_URL}/functions/v1/create-ticket-stripe-session`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY, ...(currentSession?.access_token ? { Authorization: `Bearer ${currentSession.access_token}` } : {}) },
    signal: controller.signal,
    body: JSON.stringify({
      event_key: eventKey,
      ticket_type: selected.ticket_type,
      ticket_name: ticketDisplayName(selected),
      quantity,
      promo_code: normalizePromoCode(els.promoCode?.value),
      promo_enabled: selected.promo_enabled === true,
      promo_units: Number(selected.promo_units || 1),
      promo_price: selected.promo_enabled ? Number(selected.promo_price ?? selected.price) : null,
      customer: {
        name: document.getElementById("customer-name").value.trim(),
        email: document.getElementById("customer-email").value.trim(),
        phone: document.getElementById("customer-phone").value.trim(),
      },
    }),
    });
  } catch (error) {
    if (controller.signal.aborted) throw new CheckoutError("Stripe tardó demasiado en responder. No se realizó ningún cargo; inténtalo de nuevo.", { category: "technical", code: "stripe_timeout", cause: error });
    throw error;
  } finally {
    window.clearTimeout(timeoutId);
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw checkoutErrorFromPayload(payload, response.status, "Stripe no está disponible.");
  if (!payload.url) throw new CheckoutError("Stripe no devolvió una sesión de pago válida.", { category: "technical", code: "stripe_session_missing" });
  els.paymentStatus.textContent = "Redirigiendo a Stripe…";
  window.location.assign(payload.url);
}

els.form.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    els.continue.disabled = true;
    setStatus("");
    await startStripeCheckout();
  } catch (error) {
    const normalized = normalizeCheckoutError(error);
    hideRedirectModal();
    returnToDetailsStep({ form: els.form, paymentPanel: els.payment, button: els.continue, buttonLabel: "Continuar al pago" });
    presentCheckoutError(normalized, "checkout");
  } finally {
    els.continue.disabled = false;
  }
});
els.back.addEventListener("click", () => { hideRedirectModal(); returnToDetailsStep({ form: els.form, paymentPanel: els.payment, button: els.continue, buttonLabel: "Continuar al pago" }); });
els.type.addEventListener("change", () => { setFieldError("ticket-type", ""); updateSummary(); });
els.quantity.addEventListener("input", () => { setFieldError("ticket-quantity", ""); updateSummary(); });
["customer-name", "customer-email", "customer-phone"].forEach((fieldId) => {
  document.getElementById(fieldId)?.addEventListener("input", () => setFieldError(fieldId, ""));
});
els.typePickerOptions?.addEventListener("click", (event) => {
  const option = event.target.closest("[data-ticket-option]");
  if (!option) return;
  els.type.value = option.dataset.ticketOption || "";
  els.type.dispatchEvent(new Event("change", { bubbles: true }));
  if (els.typePickerDetails) els.typePickerDetails.open = false;
});
let promoReloadTimer = null;
els.promoCode?.addEventListener("input", () => {
  window.clearTimeout(promoReloadTimer);
  if (els.promoStatus) {
    els.promoStatus.textContent = "Buscando tickets…";
    els.promoStatus.dataset.state = "loading";
  }
  promoReloadTimer = window.setTimeout(() => loadInventory().catch((error) => {
    if (isAbortError(error)) return;
    const normalized = normalizeCheckoutError(error);
    if (normalized.category === "technical") showTechnicalDiagnostic(normalized, "promo");
    else if (normalized.category === "validation") showValidationMessage(normalized);
    else if (els.promoStatus) {
      els.promoStatus.textContent = normalized.message;
      els.promoStatus.dataset.state = "error";
    }
  }), 450);
});

function showCheckoutReturnMessage() {
  if (checkoutState !== "cancelled") return;
  const message = "El pago no se completó. La sesión de Stripe se cerró o expiró y no se realizó ningún cargo. Puedes intentarlo de nuevo.";
  els.payment.hidden = true;
  els.form.hidden = false;
  setStatus(message, true);
  const cleanUrl = new URL(window.location.href);
  cleanUrl.searchParams.delete("checkout");
  window.history.replaceState({}, "", cleanUrl);
}

showCheckoutReturnMessage();
loadOptionalSession().catch(() => {
  // Authentication is optional for checkout; it must never block inventory loading.
});

async function loadInventoryWithRetry() {
  try {
    await loadInventory();
  } catch (error) {
    if (isAbortError(error)) return;
    const firstError = normalizeCheckoutError(error, "No se pudo cargar el evento.");
    if (firstError.category === "operational") {
      els.panel.hidden = false;
      showOperationalMessage(firstError, "No se pudo cargar el evento.");
      return;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 700));
    try {
      await loadInventory();
    } catch (retryError) {
      if (isAbortError(retryError)) return;
      els.panel.hidden = false;
      const normalized = normalizeCheckoutError(retryError, "No se pudo cargar el evento.");
      presentCheckoutError(normalized, "inventory");
    }
  }
}

loadInventoryWithRetry();


