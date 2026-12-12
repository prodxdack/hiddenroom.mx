export async function mount({ root = document } = {}) {
  const lifecycle = new AbortController();
  let mounted = true;
  const signal = lifecycle.signal;
  const query = (selector) => root.querySelector(selector);
  const pageMessage = query("#page-message");
  const publicEventsStatus = query("#public-events-status");
  const publicEventsGrid = query("#public-events-grid");
  const teardown = () => { mounted = false; lifecycle.abort(); };
  if (!new URL(import.meta.url).searchParams.has("hr_spa")) window.HiddenRoomApp?.register(teardown);
  const setMessage = (message, type = "") => {
    if (!mounted || signal.aborted || !pageMessage) return;
    pageMessage.textContent = message;
    pageMessage.className = `ticket-alert hr-card${type ? ` ticket-alert--${type}` : ""}`;
    pageMessage.hidden = false;
  };
  const escapeHTML = (value) => String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
  const formatDate = (value) => {
    if (!value) return "Fecha por confirmar";
    const date = new Date(`${value}T12:00:00`);
    return Number.isNaN(date.getTime())
      ? "Fecha por confirmar"
      : new Intl.DateTimeFormat("es-MX", { day: "2-digit", month: "short", year: "numeric" }).format(date);
  };
  const formatWeekday = (value) => {
    if (!value) return "Fecha por confirmar";
    const date = new Date(`${value}T12:00:00`);
    return Number.isNaN(date.getTime())
      ? "Fecha por confirmar"
      : new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "long" }).format(date);
  };
  const formatTime = (value) => {
    const raw = String(value || "").trim();
    if (!raw) return "Hora por confirmar";
    const match = raw.match(/^(\d{2}):(\d{2})/);
    return match ? `${match[1]}:${match[2]}` : "Hora por confirmar";
  };
  const money = (value) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(Number(value) || 0);
  const inventoryEndpoint = (eventKey) => {
    const config = window.HiddenRoomSupabase || {};
    if (!config.url || !config.anonKey) return null;
    return `${config.url}/functions/v1/ticket-inventory?event_key=${encodeURIComponent(eventKey)}`;
  };
  const loadInventory = async (eventKey) => {
    const endpoint = inventoryEndpoint(eventKey);
    if (!endpoint) return [];
    const config = window.HiddenRoomSupabase;
    const response = await fetch(endpoint, { headers: { apikey: config.anonKey } });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "No se pudo cargar la disponibilidad.");
    return Array.isArray(payload.inventory) ? payload.inventory : [];
  };
  const summarizeInventory = (items, eventStatus = "") => {
    const available = items.reduce((total, item) => total + Math.max(0, Number(item.available) || 0), 0);
    const prices = items.map((item) => Number(item.price)).filter((price) => Number.isFinite(price) && price >= 0);
    return {
      available,
      priceFrom: prices.length ? Math.min(...prices) : null,
      state: available > 0 ? "Disponible" : eventStatus === "active" ? "Agotado" : "Sin tickets publicados",
    };
  };
  const renderEventCard = (event, inventorySummary) => {
    const hasInventory = inventorySummary.available > 0;
    const location = [event.venue, event.city].filter(Boolean).join(" · ");
    const publicName = event.public_name || event.name || event.event_key || "Evento Hidden Room";
    const eventUrl = `../eventos/event.html?event=${encodeURIComponent(event.event_key || "")}`;
    const media = event.flyer_url
      ? `<img src="${escapeHTML(event.flyer_url)}" alt="Flyer de ${escapeHTML(publicName)}" loading="lazy" decoding="async">`
      : `<div class="ticket-event-card__media-placeholder" aria-label="Flyer no registrado"><i class="ph ph-image-square" aria-hidden="true"></i><span>Flyer no registrado</span></div>`;
    const purchase = hasInventory
      ? `<a class="primary-button hr-btn ticket-event-card__buy" href="./buy.html?event=${encodeURIComponent(event.event_key || "")}"><span>Comprar tickets</span><i class="ph ph-arrow-up-right" aria-hidden="true"></i></a>`
      : `<span class="ticket-event-card__buy ticket-event-card__buy--disabled" aria-disabled="true"><span>Compra no disponible</span><i class="ph ph-lock-key" aria-hidden="true"></i></span>`;
    return `
      <article class="ticket-event-card hr-card" data-event-url="${escapeHTML(eventUrl)}" tabindex="0" role="link" aria-label="Ver evento ${escapeHTML(publicName)}">
        <div class="ticket-event-card__media">${media}</div>
        <div class="ticket-event-card__body">
          <div class="ticket-event-card__topline">
            <span class="ticket-event-card__status ${hasInventory ? "is-available" : ""}">${escapeHTML(inventorySummary.state)}</span>
            <span class="ticket-event-card__date">${escapeHTML(formatDate(event.event_date))}</span>
          </div>
          <h3>${escapeHTML(publicName)}</h3>
          <dl class="ticket-event-card__details">
            <div><dt>Fecha</dt><dd>${escapeHTML(formatWeekday(event.event_date))}</dd></div>
            <div><dt>Hora</dt><dd>${escapeHTML(formatTime(event.event_time))}</dd></div>
            <div><dt>Organiza</dt><dd>${escapeHTML(event.organizers || "Organizador no registrado")}</dd></div>
            <div><dt>Venue</dt><dd>${escapeHTML(location || "Sede por confirmar")}</dd></div>
          </dl>
          ${event.notes ? `<p class="ticket-event-card__notes">${escapeHTML(event.notes)}</p>` : ""}
          <div class="ticket-event-card__footer">
            <div>
              <span class="ticket-event-card__price-label">${inventorySummary.priceFrom === null ? "Precio" : "Desde"}</span>
              <strong>${inventorySummary.priceFrom === null ? "Por confirmar" : money(inventorySummary.priceFrom)}</strong>
            </div>
            ${purchase}
          </div>
        </div>
      </article>`;
  };
  publicEventsGrid?.addEventListener("click", (event) => {
    const card = event.target.closest?.("[data-event-url]");
    if (!card || event.target.closest?.("a, button")) return;
    window.location.href = card.dataset.eventUrl;
  }, { signal });
  publicEventsGrid?.addEventListener("keydown", (event) => {
    if (!["Enter", " "].includes(event.key)) return;
    const card = event.target.closest?.("[data-event-url]");
    if (!card || event.target.closest?.("a, button")) return;
    event.preventDefault();
    window.location.href = card.dataset.eventUrl;
  }, { signal });
  const loadPublicEvents = async (supabase) => {
    if (!publicEventsGrid || !publicEventsStatus) return;
    const { data, error } = await supabase
      .from("events")
      .select("event_key,name,public_name,event_date,event_time,organizers,venue,city,status,notes,flyer_url")
      .eq("visibility", "public")
      .neq("status", "cancelled")
      .order("event_date", { ascending: true, nullsFirst: false });
    if (error) throw error;
    const events = data || [];
    if (!events.length) {
      publicEventsStatus.textContent = "Aún no hay eventos públicos publicados.";
      return;
    }
    publicEventsStatus.textContent = "Precios y disponibilidad se calculan con los tickets generados en Admin.";
    const cards = await Promise.all(events.map(async (event) => {
      try {
        return renderEventCard(event, summarizeInventory(await loadInventory(event.event_key), event.status));
      } catch (error) {
        console.warn(`[Tickets] No se pudo consultar inventario de ${event.event_key}:`, error);
        return renderEventCard(event, summarizeInventory([], event.status));
      }
    }));
    publicEventsGrid.innerHTML = cards.join("");
  };

  try {
    const supabase = await window.HiddenRoomSupabase.getClient();
    if (!mounted || signal.aborted) return teardown;
    try {
      await loadPublicEvents(supabase);
    } catch (error) {
      console.error("[Tickets] No fue posible cargar los eventos públicos:", error);
      if (publicEventsStatus) publicEventsStatus.textContent = "No se pudo cargar la agenda en este momento.";
    }
  } catch (error) {
    setMessage(error?.message || "No se pudo cargar la boletera.", "error");
  }

  return teardown;
}

if (!new URL(import.meta.url).searchParams.has("hr_spa")) mount({ root: document.getElementById("hr-spa-content") || document });

