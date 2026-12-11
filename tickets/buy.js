import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm";
import { PaymentForm } from "../store/payment-form.js";

const SUPABASE_URL = "https://rpcunbkstadgngqrjafp.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_7v_FIgTjWjJgtT1YHIAYSw_bRBmQjZO";
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const eventKey = new URLSearchParams(window.location.search).get("event")?.trim().toUpperCase() || "";
const els = { meta: document.getElementById("ticket-event-meta"), form: document.getElementById("ticket-buy-form"), panel: document.getElementById("ticket-buy-panel"), type: document.getElementById("ticket-type"), quantity: document.getElementById("ticket-quantity"), summary: document.getElementById("ticket-summary"), continue: document.getElementById("continue-payment"), payment: document.getElementById("payment-panel"), back: document.getElementById("payment-back"), status: document.getElementById("ticket-status"), paymentStatus: document.getElementById("payment-status"), result: document.getElementById("ticket-result") };
let inventory = [];
let eventData = null;
let paymentForm = null;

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
const selectedInventory = () => inventory.find((item) => `${item.ticket_type}::${Number(item.price).toFixed(2)}` === els.type.value);

function updateSummary() {
  const selected = selectedInventory();
  const quantity = Number(els.quantity.value) || 0;
  if (!selected) { els.summary.textContent = "Selecciona un tipo de ticket."; return; }
  els.quantity.max = String(Math.min(10, selected.available));
  if (quantity > selected.available) els.quantity.value = String(selected.available);
  els.summary.textContent = `${selected.ticket_type} · ${money(selected.price)} c/u · ${selected.available} disponibles · Total: ${money(selected.price * (Number(els.quantity.value) || 0))}`;
}

function renderResult(tickets) {
  els.result.hidden = false;
  els.result.innerHTML = `<p class="hr-eyebrow">Compra confirmada</p><h2 class="hr-title">Tus tickets</h2><p class="hr-subtitle">Guarda esta pantalla y presenta el QR de cada folio en el acceso.</p><div class="ticket-buy-results">${tickets.map((ticket) => `<article class="hr-card hr-panel"><p class="hr-eyebrow">${esc(ticket.ticket_type)}</p><h3 class="hr-title">${esc(ticket.folio)}</h3><div class="ticket-buy-results__qr" id="qr-${esc(ticket.folio).replaceAll(/[^a-zA-Z0-9_-]/g, "_")}"></div><p>${money(ticket.price)}</p></article>`).join("")}</div>`;
  if (window.QRCode) tickets.forEach((ticket) => new window.QRCode(document.getElementById(`qr-${ticket.folio.replaceAll(/[^a-zA-Z0-9_-]/g, "_")}`), { text: ticket.qr_payload, width: 180, height: 180, correctLevel: window.QRCode.CorrectLevel.M }));
}

async function loadInventory() {
  if (!eventKey) throw new Error("Falta seleccionar el evento.");
  const response = await fetch(`${SUPABASE_URL}/functions/v1/ticket-inventory?event_key=${encodeURIComponent(eventKey)}`, { headers: { apikey: SUPABASE_ANON_KEY } });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "No se pudo cargar la disponibilidad.");
  eventData = payload.event;
  inventory = payload.inventory || [];
  const publicName = eventData.public_name || eventData.name || eventKey;
  els.meta.textContent = `${publicName} · ${eventDate(eventData.event_date)} · ${eventTime(eventData.event_time)} · ${eventData.venue || "Sede por confirmar"}${eventData.city ? ` · ${eventData.city}` : ""}`;
  if (!inventory.length) { els.type.innerHTML = '<option value="">Agotado</option>'; els.form.hidden = true; els.panel.hidden = true; setStatus("Este evento no tiene tickets disponibles en este momento."); return; }
  els.type.innerHTML = inventory.map((item) => `<option value="${esc(`${item.ticket_type}::${Number(item.price).toFixed(2)}`)}">${esc(item.ticket_type)} · ${money(item.price)} (${item.available} disponibles)</option>`).join("");
  updateSummary();
}

async function showPayment() {
  const selected = selectedInventory();
  const quantity = Number(els.quantity.value);
  if (!selected || !Number.isInteger(quantity) || quantity < 1 || quantity > Math.min(10, selected.available)) throw new Error("Selecciona una cantidad disponible.");
  els.form.hidden = true; els.payment.hidden = false; els.paymentStatus.textContent = "Cargando formulario seguro…";
  paymentForm?.unmount();
  const publicKey = window.VITE_MP_PUBLIC_KEY || "";
  paymentForm = new PaymentForm({ publicKey, amount: selected.price * quantity, containerId: "cardPaymentBrick_container", payer: { email: document.getElementById("customer-email").value.trim() }, onReady: () => { els.paymentStatus.textContent = "Formulario listo."; }, onError: () => { els.paymentStatus.textContent = "Mercado Pago no pudo cargar el formulario."; }, onSubmit: submitPayment });
  await paymentForm.mount();
}

async function submitPayment(card) {
  els.paymentStatus.textContent = "Procesando pago…";
  const selected = selectedInventory();
  const quantity = Number(els.quantity.value);
  const response = await fetch(`${SUPABASE_URL}/functions/v1/create-ticket-order`, { method: "POST", headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` }, body: JSON.stringify({ event_key: eventKey, ticket_type: selected.ticket_type, quantity, customer: { name: document.getElementById("customer-name").value.trim(), email: document.getElementById("customer-email").value.trim(), phone: document.getElementById("customer-phone").value.trim() }, card }) });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "No se pudo procesar el pago.");
  if (payload.status === "paid" && payload.tickets?.length) { els.payment.hidden = true; els.panel.hidden = true; renderResult(payload.tickets); setStatus("Pago confirmado."); }
  else els.paymentStatus.textContent = "Pago recibido; Mercado Pago está confirmando la orden. Revisa tu correo o contacta a Hidden Room si no recibes tus tickets.";
}

els.form.addEventListener("submit", async (event) => { event.preventDefault(); try { els.continue.disabled = true; setStatus(""); await showPayment(); } catch (error) { setStatus(error instanceof Error ? error.message : "No se pudo continuar.", true); } finally { els.continue.disabled = false; } });
els.back.addEventListener("click", () => { paymentForm?.unmount(); els.payment.hidden = true; els.form.hidden = false; });
els.type.addEventListener("change", updateSummary); els.quantity.addEventListener("input", updateSummary);

loadInventory().catch((error) => { els.panel.hidden = true; setStatus(error instanceof Error ? error.message : "No se pudo cargar el evento.", true); });


