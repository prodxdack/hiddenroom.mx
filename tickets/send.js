const SUPABASE_URL = "https://rpcunbkstadgngqrjafp.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_7v_FIgTjWjJgtT1YHIAYSw_bRBmQjZO";
const supabase = await window.HiddenRoomSupabase.getClient();

const els = {
  message: document.getElementById("ticket-send-message"),
  panel: document.getElementById("ticket-send-panel"),
  list: document.getElementById("ticket-send-list"),
  count: document.getElementById("ticket-send-count"),
  filter: document.getElementById("ticket-send-filter"),
  refresh: document.getElementById("ticket-send-refresh"),
  recipient: document.getElementById("ticket-recipient-search"),
  recipientEmail: document.getElementById("ticket-recipient-email"),
  recipientMenu: document.getElementById("ticket-recipient-menu"),
  selection: document.getElementById("ticket-send-selection"),
  submit: document.getElementById("ticket-send-submit"),
};

let availableTickets = [];
let recipientLookupTimer = 0;
let recipientController = null;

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
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "No se pudo completar la operación.");
  return result;
}

async function loadAvailableTickets() {
  els.refresh.disabled = true;
  els.list.innerHTML = '<p class="ticket-help">Cargando tickets disponibles…</p>';
  try {
    const payload = await callTransfer({ action: "admin_list_available", limit: 500 });
    availableTickets = Array.isArray(payload.tickets) ? payload.tickets : [];
    renderTickets();
    els.panel.hidden = false;
    els.message.hidden = true;
  } catch (error) {
    els.panel.hidden = true;
    showMessage(error.message || "No se pudieron cargar los tickets disponibles.", "error");
  } finally {
    els.refresh.disabled = false;
  }
}

function renderTickets() {
  const query = String(els.filter.value || "").trim().toLowerCase();
  const filtered = availableTickets.filter((ticket) => [ticket.event_key, ticket.folio, ticket.ticket_name, ticket.ticket_type]
    .some((value) => String(value || "").toLowerCase().includes(query)));
  els.count.textContent = `${filtered.length} ticket${filtered.length === 1 ? "" : "s"} disponible${filtered.length === 1 ? "" : "s"}`;
  if (!filtered.length) {
    els.list.innerHTML = '<p class="ticket-help">No hay tickets disponibles con ese filtro.</p>';
    updateSelection();
    return;
  }
  els.list.innerHTML = filtered.map((ticket) => `
    <label class="ticket-available-card">
      <input type="checkbox" data-ticket-id="${escapeHTML(ticket.id)}">
      <span class="ticket-available-card__body">
        <strong>${escapeHTML(ticket.folio)}</strong>
        <span>${escapeHTML(ticket.event_key || "Evento")} · ${escapeHTML(ticketDisplayName(ticket))}</span>
        <small>${money(ticket.price)} · Sin dueño · Disponible</small>
      </span>
      <i class="ph ph-check-circle" aria-hidden="true"></i>
    </label>
  `).join("");
  updateSelection();
}

function updateSelection() {
  const selected = document.querySelectorAll("[data-ticket-id]:checked").length;
  els.selection.textContent = `${selected} ticket${selected === 1 ? "" : "s"} seleccionado${selected === 1 ? "" : "s"}`;
  els.submit.disabled = selected < 1 || selected > 10 || !String(els.recipient.value || "").trim();
}

function validEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
}

function renderRecipientOptions(matches, canCreate, query) {
  const options = matches.map((match) => `
    <button class="db-user-option" type="button" role="option" data-recipient-value="${escapeHTML(match.email || match.user_id || "")}" data-user-value="${escapeHTML(match.email || match.user_id || "")}" data-user-display="${escapeHTML(match.email || match.user_id || "")}">
      <span>${escapeHTML(match.display_name || match.username || match.email || "Usuario")}</span>
      <small>${escapeHTML([match.email, match.whatsapp, match.user_id].filter(Boolean).join(" · "))}</small>
    </button>
  `).join("");
  const create = canCreate && validEmail(query) ? `
    <button class="db-user-option db-ticket-recipient-create" type="button" role="option" data-recipient-value="${escapeHTML(query)}" data-user-value="${escapeHTML(query)}" data-user-display="${escapeHTML(query)}">
      <span>Crear usuario y enviar invitación</span>
      <small>${escapeHTML(query)}</small>
    </button>
  ` : "";
  return options || create || '<div class="db-user-picker__empty">No se encontró un usuario.</div>';
}

async function lookupRecipients() {
  const query = String(els.recipient.value || "").trim();
  if (els.recipientEmail && els.recipientEmail.value !== query) els.recipientEmail.value = "";
  window.clearTimeout(recipientLookupTimer);
  recipientController?.abort();
  if (query.length < 2) {
    els.recipientMenu.hidden = true;
    els.recipientMenu.replaceChildren();
    updateSelection();
    return;
  }
  recipientLookupTimer = window.setTimeout(async () => {
    recipientController = new AbortController();
    els.recipientMenu.hidden = false;
    els.recipientMenu.innerHTML = '<div class="db-user-picker__empty">Buscando usuarios…</div>';
    try {
      const token = await accessToken();
      const response = await fetch(`${SUPABASE_URL}/functions/v1/transfer-ticket`, {
        method: "POST",
        signal: recipientController.signal,
        headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: "search_recipients", query }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "No se pudo buscar usuarios.");
      if (String(els.recipient.value || "").trim() !== query) return;
      els.recipientMenu.innerHTML = renderRecipientOptions(payload.matches || [], payload.can_create, query);
      els.recipientMenu.hidden = false;
    } catch (error) {
      if (error.name === "AbortError") return;
      els.recipientMenu.innerHTML = '<div class="db-user-picker__empty">No se pudo completar la búsqueda.</div>';
      els.recipientMenu.hidden = false;
    }
  }, 240);
}

async function assignTickets() {
  const ticketIds = [...document.querySelectorAll("[data-ticket-id]:checked")].map((input) => input.dataset.ticketId).filter(Boolean);
  const recipientLookup = String(els.recipient.value || "").trim();
  if (!ticketIds.length || ticketIds.length > 10 || recipientLookup.length < 2) {
    showMessage("Selecciona entre 1 y 10 tickets y un destinatario.", "error");
    return;
  }
  els.submit.disabled = true;
  els.submit.innerHTML = '<i class="ph ph-spinner-gap" aria-hidden="true"></i> Enviando…';
  try {
    const payload = await callTransfer({
      action: "admin_assign",
      ticket_ids: ticketIds,
      recipient_lookup: recipientLookup,
      recipient_email: validEmail(recipientLookup) ? recipientLookup.toLowerCase() : undefined,
    });
    showMessage(payload.recipient_created
      ? `Se asignaron ${payload.ticket_count} ticket${payload.ticket_count === 1 ? "" : "s"}. Creamos la cuenta y enviamos la invitación.`
      : `Se asignaron ${payload.ticket_count} ticket${payload.ticket_count === 1 ? "" : "s"} a ${payload.recipient_email}.`, "success");
    els.recipient.value = "";
    if (els.recipientEmail) els.recipientEmail.value = "";
    els.recipientMenu.hidden = true;
    await loadAvailableTickets();
  } catch (error) {
    showMessage(error.message || "No se pudieron asignar los tickets.", "error");
  } finally {
    els.submit.disabled = false;
    els.submit.innerHTML = '<i class="ph ph-paper-plane-tilt" aria-hidden="true"></i> Enviar seleccionados';
    updateSelection();
  }
}

els.filter.addEventListener("input", renderTickets);
els.refresh.addEventListener("click", loadAvailableTickets);
els.recipient.addEventListener("input", lookupRecipients);
els.recipient.addEventListener("focus", lookupRecipients);
els.list.addEventListener("change", (event) => {
  if (!event.target.matches("[data-ticket-id]")) return;
  const selected = [...document.querySelectorAll("[data-ticket-id]:checked")];
  if (selected.length > 10) event.target.checked = false;
  updateSelection();
});
els.recipientMenu.addEventListener("click", (event) => {
  const option = event.target.closest(".db-user-option[data-recipient-value]");
  if (!option) return;
  els.recipient.value = option.dataset.recipientValue || "";
  if (els.recipientEmail) els.recipientEmail.value = option.dataset.userValue || option.dataset.recipientValue || "";
  els.recipientMenu.hidden = true;
  updateSelection();
});
els.submit.addEventListener("click", assignTickets);
document.addEventListener("click", (event) => {
  if (!event.target.closest(".db-ticket-recipient-picker")) els.recipientMenu.hidden = true;
});

loadAvailableTickets();

