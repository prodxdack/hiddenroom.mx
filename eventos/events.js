(() => {
  const grid = document.getElementById('events-grid');
  const status = document.getElementById('events-status');
  if (!grid || !status) return;
  const esc = (value) => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;');
  const date = (value) => {
    if (!value) return 'Fecha por confirmar';
    const dateValue = new Date(String(value) + 'T12:00:00');
    return Number.isNaN(dateValue.getTime()) ? 'Fecha por confirmar' : new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }).format(dateValue);
  };
  const time = (value) => {
    const match = String(value ?? '').match(/^(\d{2}):(\d{2})/);
    return match ? `${match[1]}:${match[2]}` : 'Hora por confirmar';
  };
  const client = async () => {
    if (window.__hiddenRoomSupabaseClient) return window.__hiddenRoomSupabaseClient;
    if (window.__hiddenRoomSupabaseClientPromise) return window.__hiddenRoomSupabaseClientPromise;
    if (typeof getHiddenRoomSupabaseClient === 'function') return getHiddenRoomSupabaseClient();
    throw Error('No se pudo iniciar la conexión.');
  };
  const render = (events) => {
    if (!events.length) {
      status.textContent = 'Aún no hay eventos públicos publicados.';
      grid.innerHTML = '<article class="hr-card hr-panel hr-stack"><p class="hr-eyebrow">Hidden Room Events</p><h3 class="hr-title">Próximamente.</h3><p class="hr-subtitle">La próxima fecha aparecerá aquí cuando esté publicada.</p></article>';
      return;
    }
    status.textContent = '';
    grid.innerHTML = events.map((event) => {
      const publicName = event.public_name || event.name || event.event_key || 'Evento Hidden Room';
      const flyer = event.flyer_url ? '<div class="event-archive-card__media"><img src="' + esc(event.flyer_url) + '" alt="Flyer de ' + esc(publicName) + '" loading="lazy" decoding="async"></div>' : '';
      return '<article class="event-archive-card hr-card hr-panel hr-stack">'
        + flyer
        + '<div class="hr-cluster"><p class="event-archive-card__date">' + esc(date(event.event_date)) + '</p></div>'
        + '<h3 class="hr-title">' + esc(publicName) + '</h3>'
        + '<p class="hr-subtitle">' + esc([event.venue, event.city].filter(Boolean).join(' · ') || 'Sede por confirmar') + '</p>'
        + '<dl class="event-archive-card__details"><div><dt>Hora</dt><dd>' + esc(time(event.event_time)) + '</dd></div><div><dt>Organiza</dt><dd>' + esc(event.organizers || 'Organizador no registrado') + '</dd></div></dl>'
        + (event.notes ? '<p>' + esc(event.notes) + '</p>' : '')
        + '<p class="event-archive-card__note"><i class="ph ph-book-open" aria-hidden="true"></i> Archivo editorial Hidden Room</p>'
        + '<div class="event-archive-card__actions"><a class="primary-button hr-btn" href="./event.html?event=' + encodeURIComponent(event.event_key || '') + '"><span>Ver evento</span><i class="ph ph-arrow-up-right" aria-hidden="true"></i></a></div>'
        + '</article>';
    }).join('');
  };
  (async () => {
    try {
      const supabase = await client();
      const result = await supabase.from('events').select('id,event_key,name,public_name,event_date,event_time,organizers,venue,city,status,notes,flyer_url').eq('visibility', 'public').neq('status', 'cancelled').order('event_date', { ascending: true, nullsFirst: false });
      if (result.error) throw result.error;
      render(result.data || []);
    } catch (error) {
      console.error('[HR] events board:', error);
      status.textContent = 'No se pudo cargar la agenda en este momento.';
      grid.innerHTML = '<article class="hr-card hr-panel"><p class="hr-subtitle">Intenta recargar la página en unos minutos.</p></article>';
    }
  })();
})();

