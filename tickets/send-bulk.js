const SUPABASE_URL = "https://rpcunbkstadgngqrjafp.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_7v_FIgTjWjJgtT1YHIAYSw_bRBmQjZO";
const supabase = await window.HiddenRoomSupabase.getClient();

const els = {
  message: document.getElementById("ticket-send-message"),
  panel: document.getElementById("ticket-send-panel"),
  batch: document.getElementById("ticket-send-batch"),
  batchSummary: document.getElementById("ticket-send-batch-summary"),
  list: document.getElementById("ticket-send-list"),
  count: document.getElementById("ticket-send-count"),
  refresh: document.getElementById("ticket-send-refresh"),
  recipients: document.getElementById("ticket-recipient-bulk"),
  recipientFeedback: document.getElementById("ticket-send-recipient-feedback"),
  recipientRows: document.getElementById("ticket-send-recipient-rows"),
  summaryRecipients: document.querySelector("[data-summary-recipients]"),
  summaryTickets: document.querySelector("[data-summary-tickets]"),
  summaryRemaining: document.querySelector("[data-summary-remaining]"),
  results: document.getElementById("ticket-send-results"),
  submit: document.getElementById("ticket-send-submit"),
};

let availableTickets = [];
let lots = [];
let selectedLotKey = "";
let recipientQuantities = new Map();
let isSending = false;

function escapeHTML(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function money(value) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(Number(value) || 0);
}

function formatDate(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Sin fecha";
  return new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function ticketDisplayName(ticket) {
  return String(ticket?.ticket_name || "Ticket").trim() || "Ticket";
}

function showMessage(text, type = "") {
  els.message.textContent = text;
  els.message.className = `ticket-alert hr-card${type ? ` ticket-alert--${type}` : ""}`;
  els.message.hidden = false;
}

async function accessToken() {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) throw new Error("Tu sesión expiró. Inicia sesión nuevamente.");
  return data.session.access_token;
}

async function callTransfer(payload) {
  const token = await accessToken();
  const response = await fetch(`${SUPABASE_URL}/functions/v1/transfer-ticket`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "No se pudo completar la operación.");
  return result;
}

function sourceLotKey(ticket) {
  const eventKey = String(ticket?.event_key || "").trim();
  const createdAt = String(ticket?.created_at || "").trim();
  if (createdAt) return `${eventKey}::${createdAt}`;
  return `${eventKey}::legacy::${ticket?.ticket_type || ""}::${ticketDisplayName(ticket)}`;
}

function groupLots(tickets) {
  const grouped = new Map();
  tickets.forEach((ticket) => {
    const key = sourceLotKey(ticket);
    if (!grouped.has(key)) grouped.set(key, {
      key,
      eventKey: String(ticket.event_key || "Evento"),
      createdAt: String(ticket.created_at || ""),
      name: ticketDisplayName(ticket),
      tickets: [],
    });
    grouped.get(key).tickets.push(ticket);
  });
  return [...grouped.values()]
    .map((lot) => ({
      ...lot,
      tickets: [...lot.tickets].sort((left, right) => String(left.folio || "").localeCompare(String(right.folio || ""), undefined, { numeric: true })),
    }))
    .sort((left, right) => String(right.createdAt || right.key).localeCompare(String(left.createdAt || left.key)));
}

function selectedLot() {
  return lots.find((lot) => lot.key === selectedLotKey) || null;
}

function lotLabel(lot) {
  const date = lot.createdAt ? ` · ${formatDate(lot.createdAt)}` : "";
  return `${lot.eventKey} · ${lot.name} · ${lot.tickets.length} disponibles${date}`;
}

function renderLots() {
  const previousKey = selectedLotKey;
  if (!lots.length) {
    selectedLotKey = "";
    els.batch.innerHTML = '<option value="">Sin lotes disponibles</option>';
    return;
  }
  if (!lots.some((lot) => lot.key === selectedLotKey)) selectedLotKey = lots[0].key;
  els.batch.innerHTML = lots.map((lot) => `<option value="${escapeHTML(lot.key)}">${escapeHTML(lotLabel(lot))}</option>`).join("");
  els.batch.value = selectedLotKey;
  if (previousKey !== selectedLotKey) recipientQuantities = new Map();
}

function renderSelectedLot() {
  const lot = selectedLot();
  if (!lot) {
    els.batchSummary.textContent = "Selecciona un lote para ver su inventario.";
    els.count.textContent = "0 tickets disponibles";
    els.list.innerHTML = '<p class="ticket-help">No hay lotes disponibles.</p>';
    updateSummary();
    return;
  }
  els.batchSummary.textContent = `${lot.eventKey} · ${lot.name} · ${lot.tickets.length} tickets disponibles. Los envíos saldrán únicamente de este lote.`;
  els.count.textContent = `${lot.tickets.length} ticket${lot.tickets.length === 1 ? "" : "s"} disponible${lot.tickets.length === 1 ? "" : "s"}`;
  els.list.innerHTML = lot.tickets.map((ticket) => `
    <article class="ticket-available-card ticket-available-card--readonly">
      <span class="ticket-available-card__body">
        <strong>${escapeHTML(ticket.folio)}</strong>
        <span>${escapeHTML(ticketDisplayName(ticket))}</span>
        <small>${money(ticket.price)} · Sin dueño · Disponible</small>
      </span>
      <i class="ph ph-check-circle" aria-hidden="true"></i>
    </article>
  `).join("");
  updateSummary();
}

async function loadAvailableTickets() {
  els.refresh.disabled = true;
  els.batch.disabled = true;
  els.list.innerHTML = '<p class="ticket-help">Cargando lotes disponibles…</p>';
  try {
    const payload = await callTransfer({ action: "admin_list_available", limit: 500 });
    availableTickets = Array.isArray(payload.tickets) ? payload.tickets : [];
    lots = groupLots(availableTickets);
    renderLots();
    renderSelectedLot();
    els.panel.hidden = false;
    els.message.hidden = true;
  } catch (error) {
    els.panel.hidden = true;
    showMessage(error.message || "No se pudieron cargar los lotes disponibles.", "error");
  } finally {
    els.batch.disabled = false;
    els.refresh.disabled = false;
    updateSummary();
  }
}

function validEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
}

function parseRecipients() {
  const tokens = String(els.recipients.value || "").split(/[\s,;]+/).map((value) => value.trim()).filter(Boolean);
  const valid = [];
  const invalid = [];
  const seen = new Set();
  let duplicates = 0;
  tokens.forEach((token) => {
    const email = token.toLowerCase();
    if (!validEmail(email)) {
      invalid.push(token);
      return;
    }
    if (seen.has(email)) {
      duplicates += 1;
      return;
    }
    seen.add(email);
    valid.push(email);
  });
  return { valid, invalid, duplicates };
}

function recipientPlan() {
  const { valid } = parseRecipients();
  const plan = valid.map((email) => ({
    email,
    quantity: Math.min(100, Math.max(1, Number.parseInt(recipientQuantities.get(email) || 1, 10) || 1)),
  }));
  return { plan, total: plan.reduce((sum, recipient) => sum + recipient.quantity, 0) };
}

function renderRecipientRows() {
  const { valid, invalid, duplicates } = parseRecipients();
  if (!valid.length) {
    els.recipientRows.innerHTML = "";
    els.recipientFeedback.textContent = invalid.length
      ? `No hay correos válidos. Revisa: ${invalid.slice(0, 3).join(", ")}${invalid.length > 3 ? "…" : ""}`
      : "Aún no hay destinatarios.";
    updateSummary();
    return;
  }
  els.recipientRows.innerHTML = `
    <div class="ticket-send-recipient-rows__heading"><span>Destinatario</span><span>Tickets</span></div>
    ${valid.map((email) => `
      <label class="ticket-send-recipient-row">
        <span>${escapeHTML(email)}</span>
        <input class="hr-input" type="number" min="1" max="100" value="${escapeHTML(recipientQuantities.get(email) || 1)}" data-recipient-quantity="${escapeHTML(email)}" aria-label="Cantidad para ${escapeHTML(email)}">
      </label>
    `).join("")}
  `;
  const notes = [`${valid.length} correo${valid.length === 1 ? "" : "s"} válido${valid.length === 1 ? "" : "s"}`];
  if (invalid.length) notes.push(`${invalid.length} inválido${invalid.length === 1 ? "" : "s"}`);
  if (duplicates) notes.push(`${duplicates} duplicado${duplicates === 1 ? "" : "s"} ignorado${duplicates === 1 ? "" : "s"}`);
  els.recipientFeedback.textContent = notes.join(" · ");
  updateSummary();
}

function updateSummary() {
  const lot = selectedLot();
  const { plan, total } = recipientPlan();
  const available = lot?.tickets.length || 0;
  const remaining = available - total;
  const { invalid } = parseRecipients();
  els.summaryRecipients.textContent = String(plan.length);
  els.summaryTickets.textContent = String(total);
  els.summaryRemaining.textContent = String(Math.max(remaining, 0));
  if (lot && total > available) {
    els.recipientFeedback.textContent = `Faltan ${total - available} tickets para completar este envío. Reduce cantidades o selecciona otro lote.`;
  } else if (invalid.length) {
    els.recipientFeedback.textContent = `Hay ${invalid.length} correo${invalid.length === 1 ? "" : "s"} inválido${invalid.length === 1 ? "" : "s"}. Corrígelo antes de enviar.`;
  }
  els.submit.disabled = isSending || !lot || !plan.length || invalid.length > 0 || total < 1 || total > available;
}

function setSendingState(value) {
  isSending = value;
  els.recipients.disabled = value;
  els.batch.disabled = value;
  els.refresh.disabled = value;
  els.recipientRows.querySelectorAll("input").forEach((input) => { input.disabled = value; });
  els.submit.innerHTML = value
    ? '<i class="ph ph-spinner-gap" aria-hidden="true"></i> Enviando…'
    : '<i class="ph ph-paper-plane-tilt" aria-hidden="true"></i> Confirmar y enviar';
  updateSummary();
}

function chunks(values, size) {
  const result = [];
  for (let index = 0; index < values.length; index += size) result.push(values.slice(index, index + size));
  return result;
}

function renderResults(results) {
  const succeeded = results.filter((result) => result.ok);
  const failed = results.filter((result) => !result.ok);
  els.results.hidden = false;
  els.results.className = `ticket-send-results${failed.length ? " ticket-send-results--partial" : " ticket-send-results--success"}`;
  els.results.innerHTML = `
    <strong>${succeeded.length} enviados · ${failed.length} con error</strong>
    ${failed.length ? `<span>${failed.map((result) => `${escapeHTML(result.email)}: ${escapeHTML(result.error)}`).join("<br>")}</span>` : "<span>La asignación quedó registrada y cada ticket ya no está disponible en el lote.</span>"}
  `;
}

async function assignTickets() {
  if (isSending) return;
  const lot = selectedLot();
  const { plan, total } = recipientPlan();
  const { invalid } = parseRecipients();
  if (!lot || !plan.length || invalid.length || total > lot.tickets.length) {
    updateSummary();
    return;
  }
  const results = [];
  let cursor = 0;
  setSendingState(true);
  els.results.hidden = true;
  try {
    for (const recipient of plan) {
      const ticketIds = lot.tickets.slice(cursor, cursor + recipient.quantity).map((ticket) => ticket.id);
      cursor += recipient.quantity;
      let assigned = 0;
      let errorMessage = "";
      for (const ticketChunk of chunks(ticketIds, 10)) {
        try {
          await callTransfer({
            action: "admin_assign",
            ticket_ids: ticketChunk,
            recipient_lookup: recipient.email,
            recipient_email: recipient.email,
            source_lot_key: lot.key,
          });
          assigned += ticketChunk.length;
        } catch (error) {
          errorMessage = error.message || "No se pudo asignar el ticket.";
          break;
        }
      }
      results.push({
        email: recipient.email,
        ok: assigned === recipient.quantity,
        assigned,
        error: assigned === recipient.quantity ? "" : `${errorMessage} (${assigned}/${recipient.quantity} asignados)`,
      });
    }
    renderResults(results);
    const succeeded = results.filter((result) => result.ok).length;
    const failed = results.length - succeeded;
    showMessage(
      failed ? `Proceso terminado: ${succeeded} destinatario${succeeded === 1 ? "" : "s"} completo${succeeded === 1 ? "" : "s"} y ${failed} con error.` : `Se completaron ${succeeded} envío${succeeded === 1 ? "" : "s"} sin duplicar tickets.`,
      failed ? "error" : "success"
    );
    await loadAvailableTickets();
  } finally {
    setSendingState(false);
  }
}

els.batch.addEventListener("change", () => {
  selectedLotKey = els.batch.value;
  recipientQuantities = new Map();
  renderSelectedLot();
});
els.refresh.addEventListener("click", loadAvailableTickets);
els.recipients.addEventListener("input", renderRecipientRows);
els.recipientRows.addEventListener("input", (event) => {
  const input = event.target.closest("[data-recipient-quantity]");
  if (!input) return;
  const quantity = Math.min(100, Math.max(1, Number.parseInt(input.value, 10) || 1));
  input.value = String(quantity);
  recipientQuantities.set(input.dataset.recipientQuantity, quantity);
  updateSummary();
});
els.submit.addEventListener("click", assignTickets);

loadAvailableTickets();

