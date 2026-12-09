export async function mount({ root = document } = {}) {
  const lifecycle = new AbortController();
  let mounted = true;
  const signal = lifecycle.signal;
  const query = (selector) => root.querySelector(selector);
  const sessionUser = query("#session-user");
  const pageMessage = query("#page-message");
  const actions = query("#ticket-home-actions");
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
  const loadPublicEvents = async (supabase) => {
    if (!publicEventsGrid || !publicEventsStatus) return;
    const { data, error } = await supabase
      .from("events")
      .select("event_key,name,event_date,venue,city,status,notes")
      .eq("visibility", "public")
      .neq("status", "cancelled")
      .order("event_date", { ascending: true, nullsFirst: false });
    if (error) throw error;
    const events = data || [];
    if (!events.length) {
      publicEventsStatus.textContent = "Aún no hay eventos públicos publicados.";
      return;
    }
    publicEventsStatus.textContent = "Selecciona un evento para consultar disponibilidad y comprar tus tickets.";
    publicEventsGrid.innerHTML = events.map((event) => `
      <article class="ticket-home-card ticket-home-card--view hr-card hr-hover-lift">
        <span class="ticket-home-card__number">${escapeHTML(formatDate(event.event_date))}</span>
        <div>
          <p class="tickets-kicker hr-kicker">${escapeHTML([event.venue, event.city].filter(Boolean).join(" · ") || "Sede por confirmar")}</p>
          <h3>${escapeHTML(event.name || event.event_key || "Evento Hidden Room")}</h3>
          ${event.notes ? `<p>${escapeHTML(event.notes)}</p>` : ""}
          <a class="primary-button hr-btn" href="./buy.html?event=${encodeURIComponent(event.event_key || "")}">Comprar tickets</a>
        </div>
        <span class="ticket-home-card__arrow" aria-hidden="true">→</span>
      </article>
    `).join("");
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
    const { data: { user }, error } = await supabase.auth.getUser();
    if (!mounted || signal.aborted) return teardown;
    if (error || !user) {
      return teardown;
    }

    if (sessionUser) sessionUser.textContent = user.email || user.id;
    const { error: profileError } = await supabase.from("users").select("roles").eq("id", user.id).maybeSingle();
    if (profileError) {
      console.error("[Tickets] No fue posible consultar el perfil:", profileError);
      setMessage("No fue posible verificar todos los accesos de tu cuenta.", "error");
    }
    if (mounted && !signal.aborted && actions) actions.hidden = false;
  } catch (error) {
    setMessage(error?.message || "No se pudo cargar la boletera.", "error");
  }

  return teardown;
}

if (!new URL(import.meta.url).searchParams.has("hr_spa")) mount({ root: document.getElementById("hr-spa-content") || document });

