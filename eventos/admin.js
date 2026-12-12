import { createCloudSourcePicker } from '../assets/js/cloud-source-picker.js?v=20261018-debian-cloud-picker-v2';

(() => {
  const statusEl = document.getElementById('events-admin-status');
  const panel = document.getElementById('events-admin-panel');
  const list = document.getElementById('events-admin-list');
  const tableHost = document.getElementById('events-admin-table');
  const form = document.getElementById('events-admin-form');

  if (!statusEl || !panel || !list || !tableHost || !form) return;

  const STATUS_OPTIONS = ['draft', 'active', 'closed', 'cancelled'];
  const VISIBILITY_OPTIONS = ['private', 'public'];
  const EDITABLE_FIELDS = ['event_key', 'name', 'public_name', 'event_date', 'event_time', 'venue', 'city', 'organizers', 'status', 'visibility', 'notes'];
  const CLOUD_ORIGIN = 'https://cloud.hiddenroom.mx';
  const FLYER_MAX_BYTES = 10 * 1024 * 1024;
  const FLYER_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
  const FLYER_EXTENSIONS = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', avif: 'image/avif' };
  const flyerPickerRecords = new Set();
  let supabaseClient = null;
  let rows = [];

  const escapeHTML = (value) => String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');

  const escapeAttr = (value) => escapeHTML(value);
  const fieldValue = (value) => value === null || value === undefined ? '' : String(value);
  const displayValue = (value) => fieldValue(value).trim();

  const getClient = async () => {
    if (window.__hiddenRoomSupabaseClient) return window.__hiddenRoomSupabaseClient;
    if (window.__hiddenRoomSupabaseClientPromise) return window.__hiddenRoomSupabaseClientPromise;
    if (typeof getHiddenRoomSupabaseClient === 'function') return getHiddenRoomSupabaseClient();
    throw new Error('No se pudo iniciar la conexión con Supabase.');
  };

  const setStatus = (message, type = '') => {
    statusEl.hidden = false;
    statusEl.textContent = message;
    statusEl.classList.toggle('db-empty--error', type === 'error');
  };

  const dateLabel = (value) => {
    if (!value) return 'Sin fecha';
    const date = new Date(String(value) + 'T12:00:00');
    return Number.isNaN(date.getTime())
      ? 'Sin fecha'
      : new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
  };

  const optionHTML = (options, selected, labels = {}) => options.map((value) => (
    '<option value="' + escapeAttr(value) + '"' + (String(value) === String(selected) ? ' selected' : '') + '>'
      + escapeHTML(labels[value] || value)
      + '</option>'
  )).join('');

  const safeEventSegment = (value) => String(value || 'event')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'event';

  const cloudHeaders = async (contentType = '') => {
    const { data: { session } = {} } = await supabaseClient.auth.getSession();
    if (!session?.access_token) throw new Error('Sesión de Supabase no disponible.');
    return {
      Accept: 'application/json',
      Authorization: `Bearer ${session.access_token}`,
      ...(contentType ? { 'Content-Type': contentType } : {}),
    };
  };

  const cloudRequest = async (pathname, options = {}) => {
    const response = await fetch(`${CLOUD_ORIGIN}${pathname}`, {
      ...options,
      headers: { ...(await cloudHeaders(options.headers?.['Content-Type'] || '')), ...(options.headers || {}) },
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body?.error || `Cloud respondió con ${response.status}.`);
    return body;
  };

  const ensureCloudFolder = async (pathValue) => {
    const segments = String(pathValue || '').replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
    let current = '/';
    for (const segment of segments) {
      await cloudRequest('/api/folders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: current, name: segment }),
      }).catch((error) => {
        if (!/exist|existe|already/i.test(error?.message || '')) throw error;
      });
      current = current === '/' ? `/${segment}` : `${current}/${segment}`;
    }
    return current;
  };

  const fileHash = async (file) => {
    const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  };

  const publicFlyerViewUrl = (shareUrl) => {
    const token = String(shareUrl || '').split('/share/').pop()?.split(/[?#]/)[0];
    if (!token) throw new Error('Cloud no devolvió un enlace público válido.');
    return `${CLOUD_ORIGIN}/api/shared-file?token=${encodeURIComponent(token)}&mode=view`;
  };

  const setFlyerStatus = (node, message, error = false) => {
    if (!node) return;
    node.textContent = message;
    node.classList.toggle('db-empty--error', error);
  };

  const uploadFlyer = async (file, row, statusNode) => {
    const extensionMatch = String(file?.name || '').toLowerCase().match(/\.([a-z0-9]+)$/);
    const flyerMimeType = FLYER_TYPES.has(String(file?.type || '').toLowerCase())
      ? String(file.type).toLowerCase()
      : FLYER_EXTENSIONS[extensionMatch?.[1] || ''];
    if (!file || !flyerMimeType) {
      throw new Error('El flyer debe ser JPG, PNG, WebP o AVIF.');
    }
    if (file.size <= 0 || file.size > FLYER_MAX_BYTES) {
      throw new Error('El flyer debe pesar entre 1 byte y 10 MiB.');
    }
    const eventSegment = safeEventSegment(row.event_key);
    const folderPath = await ensureCloudFolder(`/events/${eventSegment}`);
    const extension = String(file.name || '').toLowerCase().match(/\.(jpe?g|png|webp|avif)$/)?.[1] || 'jpg';
    const fileName = `flyer-${Date.now()}.${extension === 'jpeg' ? 'jpg' : extension}`;
    setFlyerStatus(statusNode, 'Subiendo flyer a Cloud…');
    const upload = await cloudRequest(`/api/upload?path=${encodeURIComponent(folderPath)}`, {
      method: 'POST',
      headers: { 'X-File-Name': encodeURIComponent(fileName), 'Content-Type': flyerMimeType },
      body: file,
    });
    const fileMeta = upload?.file || {};
    const share = await cloudRequest('/api/file-sharing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: folderPath, name: fileMeta.name || fileName, privacy: 'public' }),
    });
    const cloudName = fileMeta.name || fileName;
    const cloudPath = `${folderPath}/${cloudName}`;
    const payload = {
      flyer_url: publicFlyerViewUrl(share.share_url),
      flyer_cloud_path: cloudPath,
      flyer_name: cloudName,
      flyer_mime_type: flyerMimeType,
      flyer_size: Number(fileMeta.size || file.size),
      flyer_sha256: await fileHash(file),
      flyer_uploaded_at: new Date().toISOString(),
    };
    const result = await supabaseClient.from('events').update(payload).eq('id', row.id);
    if (result.error) {
      try {
        await cloudRequest('/api/file-sharing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: folderPath, name: cloudName, privacy: 'private' }) });
      } catch (rollbackError) {
        console.warn('[HR] flyer Cloud rollback:', rollbackError);
      }
      throw result.error;
    }
    setFlyerStatus(statusNode, 'Flyer guardado y publicado desde Cloud.');
    await loadEvents();
  };

  const renderFlyerCell = (row) => '<td class="db-table-cell--editable hr-cell-editable events-admin-flyer-cell">'
    + (row.flyer_url ? '<a class="events-admin-flyer-preview" href="' + escapeAttr(row.flyer_url) + '" target="_blank" rel="noopener noreferrer"><img src="' + escapeAttr(row.flyer_url) + '" alt="Flyer de ' + escapeAttr(row.name || row.event_key) + '" loading="lazy"><span>Ver flyer</span></a>' : '<p class="events-admin-flyer-empty">Sin flyer</p>')
    + '<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" data-events-flyer-input hidden>'
    + '<div class="events-admin-flyer-actions"><button class="db-btn-secondary" type="button" data-events-flyer-upload>Subir flyer</button><button class="db-btn-secondary" type="button" data-events-flyer-cloud>Elegir desde Cloud</button></div>'
    + '<small class="db-field__hint" data-events-flyer-status></small>'
    + '</td>';

  const renderCellInput = (field, value, formId) => {
    const current = fieldValue(value);
    if (field === 'event_date') {
      return '<input class="db-table-input hr-input" form="' + escapeAttr(formId) + '" name="event_date" type="date" value="' + escapeAttr(current) + '">';
    }
    if (field === 'event_time') {
      return '<input class="db-table-input hr-input" form="' + escapeAttr(formId) + '" name="event_time" type="time" value="' + escapeAttr(current.slice(0, 5)) + '">';
    }
    if (field === 'status') {
      return '<select class="db-table-input hr-input" form="' + escapeAttr(formId) + '" name="status">'
        + optionHTML(STATUS_OPTIONS, current || 'active')
        + '</select>';
    }
    if (field === 'visibility') {
      return '<select class="db-table-input hr-input" form="' + escapeAttr(formId) + '" name="visibility">'
        + optionHTML(VISIBILITY_OPTIONS, current || 'private', { private: 'Privado', public: 'Público' })
        + '</select>';
    }
    if (field === 'notes') {
      return '<textarea class="db-table-input hr-input" form="' + escapeAttr(formId) + '" name="notes" rows="2">'
        + escapeHTML(current)
        + '</textarea>';
    }
    return '<input class="db-table-input hr-input" form="' + escapeAttr(formId) + '" name="' + escapeAttr(field) + '" value="' + escapeAttr(current) + '">';
  };

  const rowSearchText = (row) => EDITABLE_FIELDS
    .map((field) => fieldValue(row[field]))
    .join(' ')
    .toLowerCase();

  const renderRows = (items) => {
    if (!items.length) {
      return '<tr class="db-table__empty-row hr-table-empty"><td colspan="13" class="db-empty hr-table-empty">Sin eventos disponibles.</td></tr>';
    }

    return items.map((row, index) => {
      const formId = 'events-admin-row-' + index;
      const original = encodeURIComponent(JSON.stringify(row));
      return '<tr data-events-row data-search-text="' + escapeAttr(rowSearchText(row)) + '">'
        + EDITABLE_FIELDS.map((field) => (
          '<td class="db-table-cell--editable hr-cell-editable">'
            + renderCellInput(field, row[field], formId)
            + '</td>'
        )).join('')
        + renderFlyerCell(row)
        + '<td class="db-table-cell--actions">'
          + '<form class="db-inline-form" id="' + escapeAttr(formId) + '" data-events-row-form>'
          + '<input type="hidden" name="original" value="' + escapeAttr(original) + '">'
          + '<button class="db-btn-secondary" type="submit">Guardar cambios</button>'
          + '</form>'
        + '</td>'
        + '</tr>';
    }).join('');
  };

  const attachFlyerControls = () => {
    tableHost.querySelectorAll('[data-events-row]').forEach((rowElement, index) => {
      const row = rows[index];
      if (!row) return;
      const input = rowElement.querySelector('[data-events-flyer-input]');
      const uploadButton = rowElement.querySelector('[data-events-flyer-upload]');
      const cloudButton = rowElement.querySelector('[data-events-flyer-cloud]');
      const statusNode = rowElement.querySelector('[data-events-flyer-status]');
      const uploadSelected = (file) => {
        if (!file) return;
        uploadButton.disabled = true;
        cloudButton.disabled = true;
        uploadFlyer(file, row, statusNode)
          .catch((error) => {
            console.error('[HR] events flyer upload:', error);
            setFlyerStatus(statusNode, error?.message || 'No se pudo subir el flyer.', true);
          })
          .finally(() => {
            uploadButton.disabled = false;
            cloudButton.disabled = false;
            if (input) input.value = '';
          });
      };
      uploadButton?.addEventListener('click', () => input?.click());
      input?.addEventListener('change', () => uploadSelected(input.files?.[0]));
      const picker = createCloudSourcePicker({
        button: cloudButton,
        supabase: supabaseClient,
        cloudOrigin: CLOUD_ORIGIN,
        allowFolders: false,
        title: `Seleccionar flyer para ${row.name || row.event_key}`,
        onSelect: ({ sourceFile }) => uploadSelected(sourceFile),
        onError: (error) => setFlyerStatus(statusNode, error?.message || 'No se pudo leer Cloud.', true),
      });
      if (picker) flyerPickerRecords.add(picker);
    });
  };

  const renderEditor = () => {
    flyerPickerRecords.forEach((picker) => picker.destroy());
    flyerPickerRecords.clear();
    tableHost.innerHTML = ''
      + '<div class="db-toolbar hr-table-toolbar">'
      + '  <label class="db-field db-field--compact db-field--search">'
      + '    <span>Buscar</span>'
      + '    <input data-events-search type="search" placeholder="Buscar evento, lugar o status...">'
      + '    <small data-events-count class="db-field__hint">' + rows.length + ' filas cargadas</small>'
      + '  </label>'
      + '  <div class="events-admin-save-actions">'
      + '    <small class="events-admin-save-hint">Edita la hora o cualquier campo y después guarda los cambios.</small>'
      + '    <button class="db-btn-secondary" type="button" data-events-save-all>GUARDAR CAMBIOS</button>'
      + '  </div>'
      + '</div>'
      + '<div class="db-table-wrap hr-table-wrap">'
      + '  <table class="db-table hr-table hr-table-editable db-table--editor" aria-label="Editor de eventos">'
      + '    <thead><tr>'
      + EDITABLE_FIELDS.map((field) => '<th scope="col">' + escapeHTML({
        event_key: 'Clave',
        name: 'Nombre',
        event_date: 'Fecha',
        event_time: 'Hora',
        venue: 'Venue',
        city: 'Ciudad',
        organizers: 'Organiza',
        status: 'Status',
        visibility: 'Visibilidad',
        notes: 'Notas',
      }[field] || field) + '</th>').join('')
      + '    <th scope="col">Flyer</th>'
      + '    <th scope="col">Acciones</th></tr></thead>'
      + '    <tbody data-events-body>' + renderRows(rows) + '</tbody>'
      + '  </table>'
      + '</div>';

    tableHost.querySelector('[data-events-search]')?.addEventListener('input', filterRows);
    tableHost.querySelector('[data-events-save-all]')?.addEventListener('click', saveAll);
    tableHost.querySelectorAll('[data-events-row-form]').forEach((rowForm) => {
      rowForm.addEventListener('submit', (event) => {
        event.preventDefault();
        saveOne(rowForm);
      });
      rowForm.addEventListener('change', () => {
        rowForm.closest('[data-events-row]')?.classList.add('events-admin-row--dirty');
      });
      rowForm.addEventListener('input', () => {
        rowForm.closest('[data-events-row]')?.classList.add('events-admin-row--dirty');
      });
    });
    attachFlyerControls();
  };

  const filterRows = (event) => {
    const query = String(event.target.value || '').trim().toLowerCase();
    const rowElements = [...tableHost.querySelectorAll('[data-events-row]')];
    let visible = 0;
    rowElements.forEach((row) => {
      const matches = !query || row.dataset.searchText.includes(query);
      row.hidden = !matches;
      if (matches) visible += 1;
    });
    const count = tableHost.querySelector('[data-events-count]');
    if (count) count.textContent = query ? visible + ' resultado' + (visible === 1 ? '' : 's') : rows.length + ' filas cargadas';
  };

  const parseOriginal = (formElement) => {
    try {
      const raw = new FormData(formElement).get('original');
      return JSON.parse(decodeURIComponent(String(raw || '')));
    } catch (error) {
      console.error('[HR] events editor original parse:', error);
      return null;
    }
  };

  const collectChange = (formElement) => {
    const original = parseOriginal(formElement);
    if (!original) return null;
    const values = Object.fromEntries(new FormData(formElement).entries());
    const payload = {};
    const changes = [];

    EDITABLE_FIELDS.forEach((field) => {
      const before = fieldValue(original[field]);
      const after = fieldValue(values[field]);
      if (before === after) return;
      payload[field] = after;
      changes.push({ field, before, after });
    });

    if (!changes.length) return null;
    return { original, payload, changes };
  };

  const normalizePayload = (payload) => ({
    event_key: displayValue(payload.event_key),
    name: displayValue(payload.name),
    public_name: displayValue(payload.public_name) || null,
    event_date: displayValue(payload.event_date) || null,
    event_time: displayValue(payload.event_time) || null,
    venue: displayValue(payload.venue) || null,
    city: displayValue(payload.city) || null,
    organizers: displayValue(payload.organizers) || null,
    status: STATUS_OPTIONS.includes(payload.status) ? payload.status : 'draft',
    visibility: payload.visibility === 'public' ? 'public' : 'private',
    notes: displayValue(payload.notes) || null,
  });

  const savePayload = async (change) => {
    const payload = normalizePayload({ ...change.original, ...change.payload });
    if (!payload.event_key || !payload.name) {
      setStatus('La clave y el nombre son obligatorios.', 'error');
      return false;
    }

    const result = await supabaseClient
      .from('events')
      .update(payload)
      .eq('id', change.original.id);

    if (result.error) {
      console.error('[HR] events editor update:', result.error);
      setStatus(result.error.message || 'No se pudo actualizar el evento.', 'error');
      return false;
    }
    return true;
  };

  const saveOne = async (formElement) => {
    const change = collectChange(formElement);
    if (!change) {
      setStatus('No hay cambios pendientes.', '');
      return;
    }

    const button = formElement.querySelector('button[type="submit"]');
    if (button) button.disabled = true;
    try {
      if (await savePayload(change)) {
        setStatus('Evento actualizado correctamente.', 'success');
        await loadEvents();
      }
    } catch (error) {
      console.error('[HR] events editor save:', error);
      setStatus(error?.message || 'No se pudo guardar el evento.', 'error');
    } finally {
      if (button) button.disabled = false;
    }
  };

  const saveAll = async () => {
    const pending = [...tableHost.querySelectorAll('[data-events-row-form]')]
      .map(collectChange)
      .filter(Boolean);

    if (!pending.length) {
      setStatus('No hay cambios pendientes.', '');
      return;
    }

    const summary = pending
      .flatMap((item) => item.changes.map((change) => {
        const label = item.original.name || item.original.event_key || 'Evento';
        return label + ': ' + change.field + ' ' + (change.before || '-') + ' → ' + (change.after || '-');
      }))
      .slice(0, 12)
      .join('\n');

    if (!window.confirm(
      'Vas a guardar ' + pending.length + ' fila' + (pending.length === 1 ? '' : 's')
      + ' con ' + pending.reduce((total, item) => total + item.changes.length, 0)
      + ' cambio' + (pending.reduce((total, item) => total + item.changes.length, 0) === 1 ? '' : 's')
      + ':\n\n' + summary + '\n\n¿Confirmas guardar estos cambios?'
    )) return;

    const button = tableHost.querySelector('[data-events-save-all]');
    if (button) button.disabled = true;
    try {
      for (const change of pending) {
        if (!await savePayload(change)) return;
      }
      setStatus('Cambios guardados correctamente.', 'success');
      await loadEvents();
    } catch (error) {
      console.error('[HR] events editor save all:', error);
      setStatus(error?.message || 'No se pudieron guardar todos los cambios.', 'error');
    } finally {
      if (button) button.disabled = false;
    }
  };

  const loadEvents = async () => {
    const result = await supabaseClient
      .from('events')
      .select('id,event_key,name,public_name,event_date,event_time,venue,city,organizers,status,visibility,notes,flyer_url,flyer_cloud_path,flyer_name,flyer_mime_type,flyer_size,flyer_sha256,flyer_uploaded_at')
      .order('event_date', { ascending: false, nullsFirst: false });
    if (result.error) throw result.error;
    rows = result.data || [];
    renderEditor();
  };

  const attachCreateForm = () => {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(form).entries());
      const payload = normalizePayload(values);
      if (!payload.event_key || !payload.name) {
        setStatus('La clave y el nombre son obligatorios.', 'error');
        return;
      }

      const button = form.querySelector('button[type="submit"]');
      if (button) button.disabled = true;
      try {
        const result = await supabaseClient.from('events').insert(payload);
        if (result.error) throw result.error;
        form.reset();
        setStatus('Evento creado correctamente.', 'success');
        await loadEvents();
      } catch (error) {
        console.error('[HR] events admin insert:', error);
        setStatus(error?.message || 'No se pudo crear el evento.', 'error');
      } finally {
        if (button) button.disabled = false;
      }
    });
  };

  (async () => {
    try {
      supabaseClient = await getClient();
      const { data: { user } } = await supabaseClient.auth.getUser();
      if (!user) {
        setStatus('Inicia sesión para acceder al panel de eventos.', 'error');
        return;
      }

      const profile = await supabaseClient
        .from('users')
        .select('roles')
        .eq('id', user.id)
        .maybeSingle();

      if (profile.error) throw profile.error;
      const roles = String(profile.data?.roles || '')
        .split(',')
        .map((role) => role.trim().toLowerCase());

      if (!roles.includes('admin')) {
        setStatus('Este panel es solo para administradores.', 'error');
        return;
      }

      statusEl.hidden = true;
      panel.hidden = false;
      list.hidden = false;
      attachCreateForm();
      await loadEvents();
    } catch (error) {
      console.error('[HR] events admin:', error);
      setStatus('No se pudo cargar el panel de eventos.', 'error');
    }
  })();
})();

