import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm";
import { enterPaymentStep, returnToDetailsStep } from "../checkout/checkout-ui.js?v=20261214-unified-checkout-v1";

const SUPABASE_URL = "https://rpcunbkstadgngqrjafp.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_7v_FIgTjWjJgtT1YHIAYSw_bRBmQjZO";
const supabase = await (window.HiddenRoomSupabase?.getClient
  ? window.HiddenRoomSupabase.getClient()
  : Promise.resolve(createClient(SUPABASE_URL, SUPABASE_ANON_KEY)));
const eventKey = new URLSearchParams(window.location.search).get("event")?.trim().toUpperCase() || "";
const SERVICE_FEE_RATE = 0.10;
const els = { meta: document.getElementById("ticket-event-meta"), form: document.getElementById("ticket-buy-form"), panel: document.getElementById("ticket-buy-panel"), promoCode: document.getElementById("ticket-promo-code"), promoStatus: document.getElementById("ticket-promo-status"), type: document.getElementById("ticket-type"), quantity: document.getElementById("ticket-quantity"), summary: document.getElementById("ticket-summary"), continue: document.getElementById("continue-payment"), payment: document.getElementById("payment-panel"), paymentTitle: document.getElementById("payment-title"), back: document.getElementById("payment-back"), status: document.getElementById("ticket-status"), paymentStatus: document.getElementById("payment-status"), result: document.getElementById("ticket-result"), toastRegion: document.getElementById("ticket-toast-region") };
let inventory = [];
let eventData = null;
let paymentForm = null;
let currentSession = null;
let paymentProviders = { stripe: false, mercadopago: false };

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
const roundMoney = (value) => Math.round((Number(value) || 0) * 100) / 100;
const serviceFeeRate = () => Number(eventData?.service_fee_rate) > 0 ? Number(eventData.service_fee_rate) : SERVICE_FEE_RATE;
const safeErrorText = (error) => String(error?.message || error || "Error desconocido.")
  .replace(/\b(?:\d[ -]?){12,19}\b/g, "[datos de tarjeta ocultos]")
  .replace(/(token|cvv|security.?code|card.?number)\s*[:=]\s*[^\s,;]+/gi, "$1: [oculto]")
  .slice(0, 500);
function showErrorToast(error, context = "checkout") {
  if (!els.toastRegion) return;
  const message = safeErrorText(error);
  const code = `HR-${context.toUpperCase()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const details = [
    "Hidden Room · reporte de checkout",
    `Código: ${code}`,
    `Evento: ${eventKey || "sin evento"}`,
    `Mensaje: ${message}`,
    `URL: ${window.location.href}`,
    `Fecha: ${new Date().toISOString()}`,
  ].join("\n");
  const toast = document.createElement("article");
  toast.className = "hr-toast hr-toast--error hr-toast--visible ticket-toast";
  toast.setAttribute("role", "alert");
  toast.innerHTML = '<span class="hr-toast__dot" aria-hidden="true"></span><div class="ticket-toast__message"><strong>No se pudo completar la compra</strong><span></span><span class="ticket-toast__code"></span><div class="ticket-toast__actions"><button type="button" data-copy-error>Copiar diagnóstico</button><a target="_blank" rel="noopener noreferrer" data-report-error>Enviar por WhatsApp</a></div></div>';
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
const inventoryKey = (item) => `${item.ticket_type}::${Number(item.price).toFixed(2)}::${normalizePromoCode(item.promo_code)}`;
const selectedInventory = () => inventory.find((item) => inventoryKey(item) === els.type.value);
const selectedProvider = () => document.querySelector('input[name="payment_provider"]:checked')?.value || "stripe";
const normalizePromoCode = (value) => String(value ?? "").trim().toUpperCase().replace(/\s+/g, "");

function applyPaymentProviders(providers = {}) {
  paymentProviders = {
    stripe: providers.stripe === true,
    mercadopago: false,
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
  if (!selected) { els.summary.textContent = "Selecciona un tipo de ticket."; return; }
  els.quantity.max = String(Math.min(10, selected.available));
  if (quantity > selected.available) els.quantity.value = String(selected.available);
  const totals = calculateTotals(selected.price, Number(els.quantity.value) || 0);
  els.summary.innerHTML = `<dl><div><dt>Boletos</dt><dd>${esc(selected.ticket_type)} × ${Number(els.quantity.value) || 0}</dd></div><div><dt>Subtotal</dt><dd>${money(totals.subtotal)}</dd></div><div><dt>Comisión de servicio (10%)</dt><dd>${money(totals.serviceFee)}</dd></div><div class="is-total"><dt>Total a pagar</dt><dd>${money(totals.total)}</dd></div></dl><p>${Number(selected.available)} disponibles · Precio unitario ${money(selected.price)}</p>`;
}

function renderResult(tickets, totals = null) {
  els.result.hidden = false;
  const totalsHTML = totals ? `<dl class="ticket-purchase-summary__receipt"><div><dt>Subtotal</dt><dd>${money(totals.subtotal)}</dd></div><div><dt>Comisión de servicio (10%)</dt><dd>${money(totals.service_fee)}</dd></div><div class="is-total"><dt>Total pagado</dt><dd>${money(totals.total)}</dd></div></dl>` : "";
  els.result.innerHTML = `<p class="hr-eyebrow">Compra confirmada</p><h2 class="hr-title">Tus tickets</h2><p class="hr-subtitle">Guarda esta pantalla y presenta el QR de cada folio en el acceso.</p>${totalsHTML}<div class="ticket-buy-results">${tickets.map((ticket) => `<article class="hr-card hr-panel"><p class="hr-eyebrow">${esc(ticket.ticket_type)}</p><h3 class="hr-title">${esc(ticket.folio)}</h3><div class="ticket-buy-results__qr" id="qr-${esc(ticket.folio).replaceAll(/[^a-zA-Z0-9_-]/g, "_")}"></div><p>${money(ticket.price)}</p></article>`).join("")}</div>`;
  if (window.QRCode) tickets.forEach((ticket) => new window.QRCode(document.getElementById(`qr-${ticket.folio.replaceAll(/[^a-zA-Z0-9_-]/g, "_")}`), { text: ticket.qr_payload, width: 180, height: 180, correctLevel: window.QRCode.CorrectLevel.M }));
}

async function requireSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.user) {
    sessionStorage.setItem("hr_return_after_login", `../tickets/buy.html${window.location.search}`);
    els.panel.hidden = true;
    els.meta.textContent = "Inicia sesión para consultar disponibilidad y continuar con la compra.";
    els.status.classList.add("ticket-status--auth");
    els.status.innerHTML = '<span>Para comprar tickets debes iniciar sesión.</span><a class="hr-btn hr-btn-sm" href="../portal/">Iniciar sesión</a>';
    els.status.dataset.state = "error";
    throw new Error("Inicia sesión para continuar.");
  }
  currentSession = data.session;
  els.status.classList.remove("ticket-status--auth");
  const emailInput = document.getElementById("customer-email");
  if (emailInput && !emailInput.value) emailInput.value = data.session.user.email || "";
}

async function loadInventory() {
  if (!eventKey) throw new Error("Falta seleccionar el evento.");
  const promoCode = normalizePromoCode(els.promoCode?.value);
  const inventoryParams = new URLSearchParams({ event_key: eventKey });
  if (promoCode) inventoryParams.set("promo_code", promoCode);
  const response = await fetch(SUPABASE_URL + "/functions/v1/ticket-inventory?" + inventoryParams.toString(), { headers: { apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + currentSession.access_token } });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "No se pudo cargar la disponibilidad.");
  applyPaymentProviders(payload.providers);
  eventData = { ...(payload.event || {}), service_fee_rate: Number(payload.service_fee_rate) || SERVICE_FEE_RATE };
  inventory = [...(payload.inventory || [])].sort((left, right) => {
    const leftIsTest = String(left.ticket_type || '').toUpperCase() === 'TEST';
    const rightIsTest = String(right.ticket_type || '').toUpperCase() === 'TEST';
    return Number(leftIsTest) - Number(rightIsTest);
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
    const artistLabel = item.promo_artist ? ` · ${item.promo_artist}` : item.promo_code ? " · Promocional" : "";
    return `<option value="${esc(inventoryKey(item))}">${esc(item.ticket_type)}${esc(artistLabel)} · ${money(item.price)} (${item.available} disponibles)</option>`;
  }).join("");
  updateSummary();
}

async function showPayment() {
  const selected = selectedInventory();
  const quantity = Number(els.quantity.value);
  if (!selected || !Number.isInteger(quantity) || quantity < 1 || quantity > Math.min(10, selected.available)) throw new Error("Selecciona una cantidad disponible.");
  const { PaymentForm } = await import("../store/payment-form.js?v=20261212-payment-methods-v3");
  enterPaymentStep({ form: els.form, paymentPanel: els.payment, button: els.continue, titleElement: els.paymentTitle, title: "Pago con Mercado Pago", status: els.paymentStatus, buttonLabel: "Cargando pago…" });
  paymentForm?.unmount();
  const publicKey = window.VITE_MP_PUBLIC_KEY || "";
  const totals = calculateTotals(selected.price, quantity);
  paymentForm = new PaymentForm({ publicKey, amount: totals.total, containerId: "cardPaymentBrick_container", payer: { email: document.getElementById("customer-email").value.trim() }, onReady: () => { els.paymentStatus.textContent = "Formulario listo."; }, onError: (error) => { const message = safeErrorText(error || "Mercado Pago no pudo cargar el formulario."); els.paymentStatus.textContent = message; showErrorToast(message, "brick"); }, onSubmit: submitPayment });
  await paymentForm.mount();
}

async function startStripeCheckout() {
  const selected = selectedInventory();
  const quantity = Number(els.quantity.value);
  if (!selected || !Number.isInteger(quantity) || quantity < 1 || quantity > Math.min(10, selected.available)) throw new Error("Selecciona una cantidad disponible.");
  const { data } = await supabase.auth.getSession();
  currentSession = data.session;
  if (!currentSession?.access_token) throw new Error("Tu sesión expiró. Inicia sesión nuevamente.");
  paymentForm?.unmount();
  paymentForm = null;
  enterPaymentStep({ form: els.form, paymentPanel: els.payment, button: els.continue, titleElement: els.paymentTitle, title: "Pago con Stripe", status: els.paymentStatus });
  const response = await fetch(`${SUPABASE_URL}/functions/v1/create-ticket-stripe-session`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${currentSession.access_token}` },
    body: JSON.stringify({
      event_key: eventKey,
      ticket_type: selected.ticket_type,
      quantity,
      promo_code: normalizePromoCode(els.promoCode?.value),
      customer: {
        name: document.getElementById("customer-name").value.trim(),
        email: document.getElementById("customer-email").value.trim(),
        phone: document.getElementById("customer-phone").value.trim(),
      },
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.url) throw new Error(payload.error || "Stripe no está disponible.");
  els.paymentStatus.textContent = "Redirigiendo a Stripe…";
  window.location.assign(payload.url);
}

async function submitPayment(card) {
  try {
    els.paymentStatus.textContent = "Procesando pago…";
    const selected = selectedInventory();
    const quantity = Number(els.quantity.value);
    const { data } = await supabase.auth.getSession();
    currentSession = data.session;
    if (!currentSession?.access_token) throw new Error("Tu sesión expiró. Inicia sesión nuevamente.");
    const totals = calculateTotals(selected.price, quantity);
    const response = await fetch(`${SUPABASE_URL}/functions/v1/create-ticket-order`, { method: "POST", headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${currentSession.access_token}` }, body: JSON.stringify({ event_key: eventKey, ticket_type: selected.ticket_type, quantity, promo_code: normalizePromoCode(els.promoCode?.value), customer: { name: document.getElementById("customer-name").value.trim(), email: document.getElementById("customer-email").value.trim(), phone: document.getElementById("customer-phone").value.trim() }, card }) });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "No se pudo procesar el pago.");
    if (payload.status === "paid" && payload.tickets?.length) { els.payment.hidden = true; els.panel.hidden = true; renderResult(payload.tickets, { subtotal: payload.subtotal ?? totals.subtotal, service_fee: payload.service_fee ?? totals.serviceFee, total: payload.total ?? totals.total }); setStatus("Pago confirmado."); }
    else els.paymentStatus.textContent = "Pago recibido; Mercado Pago está confirmando la orden. Revisa tu Portal si no recibes tus tickets.";
  } catch (error) {
    const message = safeErrorText(error);
    els.paymentStatus.textContent = message;
    showErrorToast(message, "payment");
    throw error;
  }
}

els.form.addEventListener("submit", async (event) => { event.preventDefault(); try { els.continue.disabled = true; setStatus(""); if (selectedProvider() === "stripe") await startStripeCheckout(); else await showPayment(); } catch (error) { const message = safeErrorText(error); els.payment.hidden = true; els.form.hidden = false; setStatus(message, true); showErrorToast(message, "checkout"); } finally { els.continue.disabled = false; } });
els.back.addEventListener("click", () => { paymentForm?.unmount(); returnToDetailsStep({ form: els.form, paymentPanel: els.payment, button: els.continue, buttonLabel: "Continuar al pago" }); });
els.type.addEventListener("change", updateSummary); els.quantity.addEventListener("input", updateSummary);
let promoReloadTimer = null;
els.promoCode?.addEventListener("input", () => {
  window.clearTimeout(promoReloadTimer);
  promoReloadTimer = window.setTimeout(() => loadInventory().catch((error) => showErrorToast(error, "promo")), 450);
});

requireSession().then(loadInventory).catch((error) => { if (!els.status.innerHTML) { els.panel.hidden = true; setStatus(error instanceof Error ? error.message : "No se pudo cargar el evento.", true); } });

