import { createCloudSourcePicker } from '../../assets/js/cloud-source-picker.js';
import { createLegalService, openLegalAcceptanceGate } from '../../assets/js/legal-service.js?v=20261031-global-legal-gate-v7';

const supabase = await window.HiddenRoomSupabase.getClient();
const legalService = createLegalService(supabase);
const SUPABASE_URL = 'https://rpcunbkstadgngqrjafp.supabase.co';
const ANALYZE_BEAT_AUDIO_ENDPOINT = `${SUPABASE_URL}/functions/v1/analyze-beat-audio`;
const CLOUD_ORIGIN = 'https://cloud.hiddenroom.mx';
const CLOUD_FUNCTION_BASE = `${SUPABASE_URL}/functions/v1`;
const form = document.getElementById('beat-form');
const errorElement = document.getElementById('form-error');
const statusElement = document.getElementById('form-status');
const reviewButton = document.getElementById('submit-review');
const state = { session: null, user: null, profile: null, product: null, licenses: [], assignments: [], uploadAccess: null };

init().catch((error) => showError(error.message || 'No se pudo cargar el formulario.'));

async function init() {
  const { data } = await supabase.auth.getSession(); state.session = data.session;
  if (!state.session) { sessionStorage.setItem('hr_return_after_login', location.href); window.location.replace('../../portal/'); return; }
  const [{ data: account, error: accountError }, { data: profile, error: profileError }] = await Promise.all([
    supabase.from('users').select('display_name, username, roles').eq('id', state.session.user.id).maybeSingle(),
    supabase.from('producer_profiles').select('id, display_name').eq('user_id', state.session.user.id).maybeSingle(),
  ]);
  if (accountError || profileError) throw new Error((accountError || profileError).message);
  const permissionResult = await supabase.rpc('has_beats_upload_permission');
  let hasBeatUploadPermission = permissionResult.data;
  if (permissionResult.error) {
    const { data: permissionRows, error: permissionLookupError } = await supabase
      .from('user_permissions').select('permission_key').eq('user_id', state.session.user.id);
    if (permissionLookupError) throw new Error(permissionResult.error.message);
    hasBeatUploadPermission = (permissionRows || [])
      .map((row) => String(row.permission_key || '').trim().toLowerCase())
      .includes('beats.upload');
  }
  const roles = String(account?.roles || '').split(',').map((role) => role.trim().toLowerCase());
  const canUpload = roles.includes('admin') || Boolean(hasBeatUploadPermission);
  if (!canUpload) { showAccessDenied(); return; }
  const editingId = new URLSearchParams(location.search).get('id');
  const accessResult = await supabase.rpc('beat_upload_access_config', { p_user_id: state.session.user.id });
  if (!accessResult.error && Array.isArray(accessResult.data) && accessResult.data[0]) {
    state.uploadAccess = accessResult.data[0];
    const remaining = Number(state.uploadAccess.remaining_uploads);
    if (!roles.includes('admin') && !editingId && Number.isInteger(remaining) && remaining <= 0) {
      throw new Error('Alcanzaste el límite de beats de tu plan. Contacta al equipo de Hidden Room para ampliar tu acceso.');
    }
  }
  state.user = account;
  state.profile = profile;
  const [{ data: licenses, error: licenseError }] = await Promise.all([supabase.from('beat_licenses').select('id, name, min_price, max_price, description, format, is_active').eq('is_active', true).order('created_at')]);
  if (licenseError) throw new Error(licenseError.message); state.licenses = licenses || [];
  renderLicenses();
  setupCloudPickers();
  const id = editingId; if (id) await loadProduct(id);
  form.addEventListener('submit', (event) => saveDraft(event, false)); reviewButton.addEventListener('click', () => saveDraft(null, true));
  form.addEventListener('click', handleAutodetectClick);
  form.elements.audio.addEventListener('change', () => { markAutodetectInputs(false); updateAutodetectButtons(); });
  form.elements.stems.addEventListener('change', updateStemsLicenseState);
  form.elements.bpm.addEventListener('input', () => markAutodetectInput(form.elements.bpm, 'bpm', false));
  form.elements.key.addEventListener('input', () => markAutodetectInput(form.elements.key, 'key', false));
  updateAutodetectButtons();
  form.querySelector('[name=name]').addEventListener('input', () => { const slug = form.elements.slug; if (!new URLSearchParams(location.search).get('id') && !slug.dataset.touched) slug.value = slugify(form.elements.name.value); });
  form.elements.slug.addEventListener('input', (event) => { event.target.dataset.touched = 'true'; });
}

function setCloudInputFile(input, file) {
  if (!input || !file) return;
  const transfer = new DataTransfer();
  transfer.items.add(file);
  input.files = transfer.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function setupCloudPickers() {
  ["cover", "audio"].forEach((kind) => {
    const button = form.querySelector(`[data-cloud-source="${kind}"]`);
    const input = form.elements[kind];
    if (!button || !input || button.dataset.cloudPickerReady === "true") return;
    button.dataset.cloudPickerReady = "true";
    createCloudSourcePicker({
      button,
      supabase,
      cloudFunctionBase: CLOUD_FUNCTION_BASE,
      allowFolders: false,
      title: `Seleccionar ${kind === "cover" ? "portada" : "master"} desde Cloud`,
      onSelect: ({ sourceFile, source }) => {
        if (!sourceFile) throw new Error("Beat Store solo permite archivos individuales.");
        setCloudInputFile(input, sourceFile);
        const stateLabel = document.getElementById(`${kind}-state`);
        if (stateLabel) stateLabel.textContent = `Seleccionado desde Cloud: ${source.name}`;
      },
      onError: (error) => showError(error?.message || "No se pudo seleccionar el archivo de Cloud."),
    });
  });
}
async function loadProduct(id) {
  const { data, error } = await supabase.from('store_products').select('id, name, slug, price, description, image_url, beat_genre, beat_bpm, beat_key, beat_bpm_autodetected, beat_key_autodetected, beat_preview_status, beat_original_path, beat_mp3_path, beat_stems_path, beat_cover_path, publication_status, review_comment').eq('id', id).eq('producer_user_id', state.session.user.id).maybeSingle();
  if (error || !data) throw new Error(error?.message || 'Beat no encontrado o no pertenece a tu cuenta.');
  state.product = data; document.getElementById('form-title').textContent = 'Editar beat';
  if (data.publication_status !== 'draft') statusElement.textContent = 'Al guardar cambios, el beat volverá a borrador y deberá pasar revisión nuevamente.';
  for (const [name, value] of Object.entries({ name:data.name, slug:data.slug, price:data.price, description:data.description || '', genre:data.beat_genre || '', bpm:data.beat_bpm || '', key:data.beat_key || '' })) if (form.elements[name]) form.elements[name].value = value;
  form.elements.bpm.dataset.autodetected = data.beat_bpm_autodetected ? 'true' : 'false';
  form.elements.key.dataset.autodetected = data.beat_key_autodetected ? 'true' : 'false';
  syncAutodetectBadges();
  document.getElementById('audio-state').textContent = data.beat_original_path ? `Master guardado: ${data.beat_original_path}` : 'Sin master guardado.';
  document.getElementById('cover-state').textContent = data.beat_cover_path || data.image_url ? 'Portada guardada.' : 'Sin portada guardada.';
  const { data: assignments } = await supabase.from('beat_license_assignments').select('license_id, price, is_enabled').eq('beat_id', id); state.assignments = assignments || []; renderLicenses();
}

function renderLicenses() { document.getElementById('license-list').innerHTML = state.licenses.length ? state.licenses.map((license) => { const assignment = state.assignments.find((candidate) => candidate.license_id === license.id); const isStems = String(license.format || '').trim().toLowerCase() === 'stems'; const stemsAvailable = hasStemsSource(); const disabled = isStems && !stemsAvailable; return `<label class="producer-ready-license${disabled ? ' producer-ready-license--disabled' : ''}" data-license-card="${escapeHtml(license.id)}"><input type="checkbox" data-license="${escapeHtml(license.id)}" ${assignment?.is_enabled && !disabled ? 'checked' : ''} ${disabled ? 'disabled' : ''}><span><strong>${escapeHtml(license.name)}</strong><br><small>${escapeHtml(license.description)}${license.format ? ` · ${escapeHtml(license.format)}` : ''}</small></span><input type="number" data-price="${escapeHtml(license.id)}" min="${Number(license.min_price)}" max="${Number(license.max_price)}" step="0.01" value="${Number(assignment?.price ?? license.min_price)}" aria-label="Precio ${escapeHtml(license.name)}" ${disabled ? 'disabled' : ''}></label>`; }).join('') : '<p>No hay licencias activas configuradas por admin.</p>'; }

function hasStemsSource() { return Boolean(form.elements.stems.files?.[0] || state.product?.beat_stems_path); }
function updateStemsLicenseState() {
  const stemsAvailable = hasStemsSource();
  state.licenses.filter((license) => String(license.format || '').trim().toLowerCase() === 'stems').forEach((license) => {
    const card = document.querySelector(`[data-license-card="${CSS.escape(license.id)}"]`);
    const checkbox = card?.querySelector('[data-license]');
    const price = card?.querySelector('[data-price]');
    if (!card || !checkbox || !price) return;
    card.classList.toggle('producer-ready-license--disabled', !stemsAvailable);
    checkbox.disabled = !stemsAvailable;
    price.disabled = !stemsAvailable;
    if (!stemsAvailable) checkbox.checked = false;
  });
}

async function saveDraft(event, sendReview) {
  event?.preventDefault(); clearError(); const values = Object.fromEntries(new FormData(form).entries()); values.genre = normalizeGenre(values.genre);
  const price = Number(values.price); if (!values.name?.trim() || !values.slug?.trim() || !Number.isFinite(price) || price < 0) return showError('Título, slug y precio son obligatorios.');
  if (!form.elements.cover.files?.[0] && !state.product?.beat_cover_path && !state.product?.image_url) return showError('La portada es obligatoria para subir un beat.');
  const audioFile = form.elements.audio.files?.[0] || null; if (audioFile && !isAudioFile(audioFile)) return showError('El master debe ser un archivo WAV sin comprimir (.wav).');
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(values.slug.trim().toLowerCase())) return showError('El slug sólo puede usar minúsculas, números y guiones.');
  if (sendReview) {
    const accepted = await ensureBeatStoreLegalAcceptance();
    if (!accepted) return;
  }
  const button = event ? form.querySelector('button[type=submit]') : reviewButton; button.disabled = true; statusElement.textContent = 'Guardando borrador...';
  try {
    const producerName = state.profile?.display_name || state.user?.display_name || state.user?.username || null;
    const producer = producerName ? `@${String(producerName).replace(/^@+/, '')}` : null;
    const payload = { category:'beats', name:values.name.trim(), slug:values.slug.trim().toLowerCase(), description:values.description?.trim() || null, price, currency:'MXN', is_digital:true, is_active:false, publication_status:'draft', producer_user_id:state.session.user.id, producer_profile_id:state.profile?.id || null, producer, beat_genre:values.genre?.trim() || null, beat_bpm:values.bpm ? Number(values.bpm) : null, beat_key:values.key?.trim() || null, beat_bpm_autodetected: form.elements.bpm.dataset.autodetected === 'true', beat_key_autodetected: form.elements.key.dataset.autodetected === 'true', beat_preview_status: state.product?.beat_preview_status || 'pending' };
    const query = state.product ? supabase.from('store_products').update(payload).eq('id', state.product.id).eq('producer_user_id', state.session.user.id).select('id').single() : supabase.from('store_products').insert(payload).select('id').single();
    const { data, error } = await query; if (error) throw new Error(error.message); const id = state.product?.id || data.id; state.product = { ...(state.product || {}), id };
    await uploadFiles(id, values.slug.trim().toLowerCase()); await saveAssignments(id);
    if (sendReview) { const { error: reviewError } = await supabase.rpc('submit_beat_for_review', { p_beat_id:id }); if (reviewError) throw new Error(reviewError.message); statusElement.textContent = 'Beat enviado a revisión. El admin validará archivos, licencias y metadata.'; reviewButton.disabled = true; }
    else { statusElement.textContent = 'Borrador guardado. Puedes volver a abrirlo sin perder metadata.'; reviewButton.disabled = false; }
  } catch (error) { showError(error.message || 'No se pudo guardar el borrador.'); button.disabled = false; }
}

async function ensureBeatStoreLegalAcceptance() {
  let requirements;
  try {
    requirements = await legalService.getRequirements({ module: 'beatstore', action: 'publish_beat' });
  } catch (error) {
    // Keep existing Beat Store behavior compatible until the additive legal
    // migration is installed in the target Supabase environment.
    console.warn('[HR] legal requirements unavailable:', error);
    return true;
  }

  const pending = requirements.filter((requirement) =>
    requirement.document_key === 'beatstore-producer-terms'
    && requirement.is_required
    && !requirement.has_accepted,
  );
  if (!pending.length) return true;
  return openLegalAcceptanceGate({
    service: legalService,
    requirements: pending,
    title: 'Aceptación necesaria para enviar a revisión',
    eyebrow: 'Beat Store · Productor',
  });
}

async function handleAutodetectClick(event) {
  const button = event.target.closest('[data-autodetect]');
  if (!button) return;
  const target = button.dataset.autodetect;
  if (target !== 'bpm' && target !== 'key') return;

  const file = form.elements.audio.files?.[0] || null;
  const existingAudioPath = state.product?.beat_original_path || '';
  if (!file && !existingAudioPath) return showError('Selecciona primero el master de audio.');
  if (file && !isAudioFile(file)) return showError('Selecciona un archivo de audio válido para autodetectar.');

  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) return showError('Sesión requerida para autodetectar audio.');

  button.disabled = true;
  button.textContent = 'Detectando...';
  clearError();
  statusElement.textContent = `Autodetectando ${target === 'bpm' ? 'BPM' : 'tonalidad'}...`;
  try {
    const headers = { Authorization: `Bearer ${session.access_token}`, 'x-analyze-target': target };
    if (state.product?.id) headers['x-beat-product-id'] = state.product.id;
    let body = file;
    if (file) {
      headers['Content-Type'] = file.type || 'application/octet-stream';
      headers['x-file-name'] = encodeURIComponent(file.name);
    } else {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify({ audio_path: existingAudioPath });
    }
    const response = await fetch(ANALYZE_BEAT_AUDIO_ENDPOINT, { method: 'POST', headers, body });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'No se pudo autodetectar el audio.');
    if (target === 'bpm' && Number.isFinite(Number(result.bpm))) markAutodetectInput(form.elements.bpm, 'bpm', true, String(Math.round(Number(result.bpm))));
    if (target === 'key' && result.key) markAutodetectInput(form.elements.key, 'key', true, String(result.key));
    statusElement.textContent = target === 'bpm' ? `BPM detectado: ${Math.round(Number(result.bpm))}.` : `Tonalidad detectada: ${result.key}.`;
  } catch (error) {
    showError(error.message || 'No se pudo autodetectar el audio.');
  } finally {
    button.textContent = 'Autodetectar';
    updateAutodetectButtons();
  }
}

function isAudioFile(file) { const type = String(file?.type || '').toLowerCase(); return /\.wav$/i.test(String(file?.name || '')) && (!type || ['audio/wav', 'audio/x-wav', 'audio/wave', 'audio/vnd.wave', 'application/octet-stream'].includes(type)); }
function markAutodetectInputs(value) { markAutodetectInput(form.elements.bpm, 'bpm', value); markAutodetectInput(form.elements.key, 'key', value); }
function markAutodetectInput(input, target, autodetected, value) { if (value !== undefined) input.value = value; input.dataset.autodetected = autodetected ? 'true' : 'false'; syncAutodetectBadges(); }
function syncAutodetectBadges() { ['bpm', 'key'].forEach((target) => { const input = form.elements[target]; const badge = document.querySelector(`[data-ad-badge="${target}"]`); if (badge) badge.hidden = input.dataset.autodetected !== 'true' || !input.value; }); }
function updateAutodetectButtons() { const available = Boolean(form.elements.audio.files?.[0] || state.product?.beat_original_path); form.querySelectorAll('[data-autodetect]').forEach((button) => { if (!button.classList.contains('is-loading')) button.disabled = !available; }); }

async function uploadFiles(productId, slug) {
  const cover = form.elements.cover.files?.[0]; if (cover) { const result = await uploadCloud('/api/beat-store/cover', cover, { 'x-beat-product-id':productId }); if (!result.success) throw new Error(result.error || 'No se pudo guardar la portada.'); }
  const audio = form.elements.audio.files?.[0]; if (audio) { if (!isAudioFile(audio)) throw new Error('El master debe ser un archivo WAV sin comprimir (.wav).'); const result = await uploadCloud('/api/beat-store/upload-audio', audio, { 'x-beat-product-id':productId, 'x-beat-slug':slug, 'x-file-name':encodeURIComponent(audio.name) }); if (!result.success) throw new Error(result.error || 'No se pudo procesar el WAV.'); }
  // TODO(stems): Re-enable this upload only when stems storage, entitlement and protected fulfillment are live.
  const stems = form.elements.stems.files?.[0]; if (stems) throw new Error('Los stems estarán disponibles próximamente.');
}
async function uploadCloud(path, file, extraHeaders) { const token = state.session.access_token; const response = await fetch(`${CLOUD_ORIGIN}${path}`, { method:'POST', headers:{ Authorization:`Bearer ${token}`, ...extraHeaders }, body:file }); const result = await response.json().catch(() => ({})); if (!response.ok) throw new Error(result.error || 'La subida falló.'); return result; }
async function saveAssignments(beatId) { for (const license of state.licenses) { const check = form.querySelector(`[data-license="${CSS.escape(license.id)}"]`); const price = Number(form.querySelector(`[data-price="${CSS.escape(license.id)}"]`)?.value); const existing = state.assignments.find((candidate) => candidate.license_id === license.id); if (check?.checked) { if (String(license.format || '').trim().toLowerCase() === 'stems' && !form.elements.stems.files?.[0] && !state.product?.beat_stems_path) throw new Error(`${license.name}: primero carga los stems protegidos en formato ZIP.`); if (!Number.isFinite(price) || price < Number(license.min_price) || price > Number(license.max_price)) throw new Error(`${license.name}: precio fuera de rango.`); const { error } = await supabase.from('beat_license_assignments').upsert({ beat_id:beatId, license_id:license.id, price, is_enabled:true }, { onConflict:'beat_id,license_id' }); if (error) throw new Error(error.message); } else if (existing) { const { error } = await supabase.from('beat_license_assignments').delete().eq('id', existing.id); if (error) throw new Error(error.message); } } }
function normalizeGenre(value) { return String(value ?? '').trim().toLocaleLowerCase('es-MX').replace(/(^|[\s\/&'’-])(\p{L})/gu, (_, separator, letter) => separator + letter.toLocaleUpperCase('es-MX')); }
function slugify(value) { return String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 140); }
function showError(message) { errorElement.textContent = message; statusElement.textContent = ''; }
function showAccessDenied() {
  form.hidden = true;
  document.querySelector('.new-beat-hero__subtitle').textContent = 'Publicar beats requiere una autorización de productor.';
  const panel = form.closest('.new-beat-panel');
  if (!panel) return;
  const state = document.createElement('div');
  state.className = 'producer-ready-access-state';
  state.innerHTML = `
    <p class="hr-eyebrow">Producer Ready</p>
    <h2>Acceso de productor</h2>
    <p>Tu cuenta todavía no puede subir beats. Solicita acceso para comenzar a preparar borradores, licencias y lanzamientos.</p>
    <div class="producer-ready-actions">
      <a class="primary-button" href="https://wa.me/5215542881737?text=Hola%2C%20quiero%20solicitar%20acceso%20de%20productor%20en%20Hidden%20Room" target="_blank" rel="noopener noreferrer">Solicitar acceso</a>
      <a class="secondary-button" href="my-beats.html">Volver a Mis Beats</a>
    </div>
  `;
  panel.prepend(state);
}
function clearError() { errorElement.textContent = ''; }
function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char])); }
