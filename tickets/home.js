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
  const renderEventSkeletons = (count = 2) => {
    if (!publicEventsGrid) return;
    publicEventsGrid.classList.remove("ticket-home-grid--single");
    publicEventsGrid.setAttribute("aria-busy", "true");
    publicEventsGrid.innerHTML = Array.from({ length: count }, () => `
      <article class="ticket-event-card hr-card ticket-event-card--skeleton" aria-hidden="true">
        <div class="ticket-event-card__media"><div class="hr-skeleton-block ticket-event-card__skeleton-media"></div></div>
        <div class="ticket-event-card__body">
          <div class="hr-skeleton-line hr-skeleton-line--short ticket-event-card__skeleton-date"></div>
          <div class="hr-skeleton-line ticket-event-card__skeleton-title"></div>
          <div class="hr-skeleton-line ticket-event-card__skeleton-location"></div>
          <div class="hr-skeleton-line hr-skeleton-line--medium ticket-event-card__skeleton-context"></div>
          <div class="ticket-event-card__footer">
            <div>
              <div class="hr-skeleton-line hr-skeleton-line--short ticket-event-card__skeleton-price-label"></div>
              <div class="hr-skeleton-line ticket-event-card__skeleton-price"></div>
            </div>
            <div class="ticket-event-card__purchase">
              <div class="hr-skeleton-line hr-skeleton-line--short ticket-event-card__skeleton-status"></div>
              <div class="hr-skeleton-line ticket-event-card__skeleton-button"></div>
            </div>
          </div>
        </div>
      </article>`).join("");
  };
  renderEventSkeletons();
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
      ? `<img data-ticket-flyer src="${escapeHTML(event.flyer_url)}" alt="Flyer de ${escapeHTML(publicName)}" loading="lazy" decoding="async">`
      : `<div class="ticket-event-card__media-placeholder" aria-label="Flyer no registrado"><i class="ph ph-image-square" aria-hidden="true"></i><span>Flyer no registrado</span></div>`;
    const purchase = hasInventory
      ? `<a class="primary-button hr-btn ticket-event-card__buy" href="./buy.html?event=${encodeURIComponent(event.event_key || "")}"><span>Comprar boletos</span><i class="ph ph-arrow-up-right" aria-hidden="true"></i></a>`
      : `<span class="ticket-event-card__buy ticket-event-card__buy--disabled" aria-disabled="true"><span>Compra no disponible</span><i class="ph ph-lock-key" aria-hidden="true"></i></span>`;
    return `
      <article class="ticket-event-card hr-card" data-event-url="${escapeHTML(eventUrl)}" tabindex="0" role="link" aria-label="Ver evento ${escapeHTML(publicName)}">
        <div class="ticket-event-card__media">${media}</div>
        <div class="ticket-event-card__body">
          <time class="ticket-event-card__date" datetime="${escapeHTML(event.event_date || "")}">${escapeHTML(formatWeekday(event.event_date))}</time>
          <h3>${escapeHTML(publicName)}</h3>
          <div class="ticket-event-card__location">
            <i class="ph ph-map-pin" aria-hidden="true"></i>
            <span>${escapeHTML(location || "Sede por confirmar")}</span>
          </div>
          <div class="ticket-event-card__context">
            <span>${escapeHTML(formatTime(event.event_time))}</span>
            ${event.organizers ? `<span>Organiza ${escapeHTML(event.organizers)}</span>` : ""}
          </div>
          ${event.notes ? `<p class="ticket-event-card__notes">${escapeHTML(event.notes)}</p>` : ""}
          <div class="ticket-event-card__footer">
            <div>
              <span class="ticket-event-card__price-label">${inventorySummary.priceFrom === null ? "Precio" : "Desde"}</span>
              <strong>${inventorySummary.priceFrom === null ? "Por confirmar" : money(inventorySummary.priceFrom)}</strong>
            </div>
            <div class="ticket-event-card__purchase">
              <span class="ticket-event-card__status ${hasInventory ? "is-available" : ""}">${escapeHTML(inventorySummary.state)}</span>
              ${purchase}
            </div>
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
    renderEventSkeletons();
    const { data, error } = await supabase
      .from("events")
      .select("event_key,name,public_name,event_date,event_time,organizers,venue,city,status,notes,flyer_url")
      .eq("visibility", "public")
      .neq("status", "cancelled")
      .order("event_date", { ascending: true, nullsFirst: false });
    if (error) throw error;
    const events = data || [];
    if (!events.length) {
      publicEventsGrid.innerHTML = "";
      publicEventsGrid.setAttribute("aria-busy", "false");
      publicEventsStatus.textContent = "Aún no hay eventos publicados.";
      publicEventsStatus.hidden = false;
      return;
    }
    publicEventsStatus.textContent = "";
    publicEventsStatus.hidden = true;
    const cards = await Promise.all(events.map(async (event) => {
      try {
        return renderEventCard(event, summarizeInventory(await loadInventory(event.event_key), event.status));
      } catch (error) {
        console.warn(`[Tickets] No se pudo consultar inventario de ${event.event_key}:`, error);
        return renderEventCard(event, summarizeInventory([], event.status));
      }
    }));
    publicEventsGrid.classList.toggle("ticket-home-grid--single", events.length === 1);
    publicEventsGrid.innerHTML = cards.join("");
    publicEventsGrid.setAttribute("aria-busy", "false");
    publicEventsGrid.querySelectorAll("img[data-ticket-flyer]").forEach((image) => {
      const replaceBrokenFlyer = () => {
        if (!image.isConnected) return;
        const placeholder = document.createElement("div");
        placeholder.className = "ticket-event-card__media-placeholder";
        placeholder.setAttribute("aria-label", "Flyer no disponible");
        placeholder.innerHTML = '<i class="ph ph-image-square" aria-hidden="true"></i><span>Flyer no disponible</span>';
        image.replaceWith(placeholder);
      };
      image.addEventListener("error", replaceBrokenFlyer, { once: true });
      if (image.complete && image.naturalWidth === 0) replaceBrokenFlyer();
    });
  };

  try {
    const supabase = await window.HiddenRoomSupabase.getClient();
    if (!mounted || signal.aborted) return teardown;
    try {
      await loadPublicEvents(supabase);
    } catch (error) {
      console.error("[Tickets] No fue posible cargar los eventos públicos:", error);
      if (publicEventsStatus) {
        publicEventsGrid?.replaceChildren();
        publicEventsGrid?.setAttribute("aria-busy", "false");
        publicEventsStatus.textContent = "No se pudo cargar la agenda en este momento.";
        publicEventsStatus.hidden = false;
      }
    }
  } catch (error) {
    setMessage(error?.message || "No se pudo cargar la boletera.", "error");
  }

  return teardown;
}

if (!new URL(import.meta.url).searchParams.has("hr_spa")) mount({ root: document.getElementById("hr-spa-content") || document });
