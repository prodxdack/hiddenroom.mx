(() => {
  const status = document.getElementById('event-detail-status');
  const root = document.getElementById('event-detail-root');
  if (!status || !root) return;

  const esc = (value) => String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
  const eventKey = new URLSearchParams(window.location.search).get('event')?.trim().toUpperCase() || '';
  const eventName = (event) => event.public_name || event.name || event.event_key || 'Evento Hidden Room';
  const formatDate = (value) => {
    if (!value) return 'Fecha por confirmar';
    const parsed = new Date(`${value}T12:00:00`);
    return Number.isNaN(parsed.getTime()) ? 'Fecha por confirmar' : new Intl.DateTimeFormat('es-MX', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    }).format(parsed);
  };
  const formatTime = (value) => {
    const match = String(value ?? '').match(/^(\d{2}):(\d{2})/);
    return match ? `${match[1]}:${match[2]}` : 'Hora por confirmar';
  };
  const inventoryUrl = (key) => {
    const config = window.HiddenRoomSupabase || {};
    return config.url && config.anonKey
      ? `${config.url}/functions/v1/ticket-inventory?event_key=${encodeURIComponent(key)}`
      : null;
  };
  const hasInventory = async (key) => {
    const endpoint = inventoryUrl(key);
    if (!endpoint) return false;
    const config = window.HiddenRoomSupabase;
    const response = await fetch(endpoint, { headers: { apikey: config.anonKey } });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || 'No se pudo consultar la disponibilidad.');
    return (payload.inventory || []).some((item) => Number(item.available) > 0);
  };
  const client = async () => {
    if (window.__hiddenRoomSupabaseClient) return window.__hiddenRoomSupabaseClient;
    if (window.__hiddenRoomSupabaseClientPromise) return window.__hiddenRoomSupabaseClientPromise;
    if (typeof getHiddenRoomSupabaseClient === 'function') return getHiddenRoomSupabaseClient();
    throw new Error('No se pudo iniciar la conexión.');
  };
  const render = async (event) => {
    const name = eventName(event);
    let available = false;
    try {
      available = await hasInventory(event.event_key);
    } catch (error) {
      console.warn('[HR] event inventory:', error);
    }
    const media = event.flyer_url
      ? `<div class="event-detail__media"><img src="${esc(event.flyer_url)}" alt="Flyer de ${esc(name)}" decoding="async"></div>`
      : '<div class="event-detail__media event-detail__media--empty"><i class="ph ph-image-square" aria-hidden="true"></i><span>Flyer no registrado</span></div>';
    const purchase = available
      ? `<a class="primary-button hr-btn" href="../tickets/buy.html?event=${encodeURIComponent(event.event_key)}"><span>Comprar tickets</span><i class="ph ph-arrow-up-right" aria-hidden="true"></i></a>`
      : '<span class="event-detail__availability"><i class="ph ph-lock-key" aria-hidden="true"></i> Compra no disponible</span>';
    document.title = `${name} | Hidden Room`;
    status.hidden = true;
    root.hidden = false;
    root.innerHTML = `
      <a class="secondary-button hr-btn event-detail__back" href="../tickets/"><i class="ph ph-arrow-left" aria-hidden="true"></i><span>Volver a la boletera</span></a>
      <article class="event-detail hr-card hr-panel">
        ${media}
        <div class="event-detail__content">
          <p class="hr-eyebrow">Hidden Room / Evento</p>
          <h1 class="hr-title-xl">${esc(name)}</h1>
          <dl class="event-detail__meta">
            <div><dt>Fecha</dt><dd>${esc(formatDate(event.event_date))}</dd></div>
            <div><dt>Hora</dt><dd>${esc(formatTime(event.event_time))}</dd></div>
            <div><dt>Organiza</dt><dd>${esc(event.organizers || 'Organizador no registrado')}</dd></div>
            <div><dt>Venue</dt><dd>${esc(event.venue || 'Sede por confirmar')}</dd></div>
            <div><dt>Ciudad</dt><dd>${esc(event.city || 'Ciudad por confirmar')}</dd></div>
          </dl>
          ${event.notes ? `<div class="event-detail__notes"><p class="hr-eyebrow">Sobre el evento</p><p>${esc(event.notes)}</p></div>` : ''}
          <div class="event-detail__actions">${purchase}<a class="secondary-button hr-btn" href="../eventos/">Ver eventos</a></div>
        </div>
      </article>`;
  };

  (async () => {
    if (!eventKey) {
      status.textContent = 'No se indicó un evento.';
      return;
    }
    try {
      const supabase = await client();
      const result = await supabase.from('events')
        .select('event_key,name,public_name,event_date,event_time,organizers,venue,city,status,notes,flyer_url')
        .eq('event_key', eventKey)
        .eq('visibility', 'public')
        .neq('status', 'cancelled')
        .maybeSingle();
      if (result.error) throw result.error;
      if (!result.data) {
        status.textContent = 'Este evento no está disponible públicamente.';
        return;
      }
      await render(result.data);
    } catch (error) {
      console.error('[HR] event detail:', error);
      status.textContent = 'No se pudo cargar el evento en este momento.';
    }
  })();
})();

