import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm";

const SUPABASE_URL = "https://rpcunbkstadgngqrjafp.supabase.co";
const SUPABASE_KEY = "sb_publishable_7v_FIgTjWjJgtT1YHIAYSw_bRBmQjZO";
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const state = { path: '/', entries: null, meta: null, view: 'grid', sort: 'name', direction: 'asc' };
const loginView = document.getElementById('login-view');
const appView = document.getElementById('app-view');
const loginForm = document.getElementById('login-form');
const loginMessage = document.getElementById('login-message');
const statusMessage = document.getElementById('status-message');
const fileBody = document.getElementById('file-body');
const grid = document.getElementById('grid');
const list = document.getElementById('list');
const breadcrumb = document.getElementById('breadcrumb');
const mobilePath = document.getElementById('mobile-path');
const fileInput = document.getElementById('file-input');
const uploadButton = document.querySelector('.upload-control');
const folderButton = document.getElementById('folder-button');
const searchInput = document.getElementById('search-input');
const sortSelect = document.getElementById('sort-select');
const sortDirection = document.getElementById('sort-direction');
const resultsCount = document.getElementById('results-count');
const emptyState = document.getElementById('empty');
const loadingState = document.getElementById('loading');

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]));
}
function formatSize(bytes) {
  const size = Number(bytes || 0);
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  if (size < 1024 * 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MB`;
  return `${(size / 1024 / 1024 / 1024).toFixed(1)} GB`;
}
function formatDate(value) {
  if (!value) return '';
  return new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}
function normalizePath(path) {
  if (!path || path === '/') return '/';
  let normalized = String(path).replace(/\\/g, '/').replace(/\/+/g, '/');
  if (!normalized.startsWith('/')) normalized = `/${normalized}`;
  if (normalized !== '/' && normalized.endsWith('/')) normalized = normalized.slice(0, -1);
  return normalized;
}
function childPath(name) { return state.path === '/' ? `/${name}` : `${state.path}/${name}`; }
function parentPath() {
  const current = normalizePath(state.path);
  if (current === '/') return '/';
  const parts = current.split('/').filter(Boolean);
  parts.pop();
  return parts.length ? `/${parts.join('/')}` : '/';
}
function setMessage(message, isError = false) {
  statusMessage.textContent = message || '';
  statusMessage.classList.toggle('error', Boolean(isError));
}
function isIosSafari() {
  const ua = navigator.userAgent || '';
  const isAppleMobile = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return isAppleMobile && /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
}

function setActionsEnabled(canUpload) {
  if (uploadButton) uploadButton.hidden = !canUpload;
  if (folderButton) folderButton.hidden = !canUpload;
}
function applyMeta(meta) {
  if (!meta) return;
  state.meta = meta;
  setActionsEnabled(Boolean(meta.canUpload));
}

async function authHeaders() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Sesión requerida.');
  return { Authorization: `Bearer ${session.access_token}` };
}
async function api(path, options = {}) {
  const headers = { ...(await authHeaders()), ...(options.headers || {}) };
  const response = await fetch(path, { ...options, headers });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.error || `Error ${response.status}`);
  }
  return response;
}
async function apiJson(path, options = {}) { return (await api(path, options)).json(); }

function renderBreadcrumb() {
  const current = normalizePath(state.path);
  const parts = current === '/' ? [] : current.slice(1).split('/');
  const items = [{ label: state.meta?.rootLabel || 'Root', path: '/' }];
  let walk = '';
  for (const part of parts) {
    walk += `/${part}`;
    items.push({ label: part, path: walk });
  }
  breadcrumb.innerHTML = items.map((item) => `<button type="button" data-path="${escapeHtml(item.path)}">${escapeHtml(item.label)}</button>`).join('');
  mobilePath.innerHTML = `<button type="button" data-path="/" aria-label="Volver al inicio"><i class="ph ph-house" aria-hidden="true"></i></button><span aria-hidden="true">/</span><strong>${escapeHtml(items.at(-1)?.label || 'Root')}</strong>`;
}
function rowTemplate(item, type) {
  const isFolder = type === 'folder';
  const writeActions = state.meta?.canUpload ? `
        <button type="button" data-action="rename" data-type="${type}" data-name="${escapeHtml(item.name)}">Renombrar</button>
        <button class="danger" type="button" data-action="delete" data-type="${type}" data-name="${escapeHtml(item.name)}">Eliminar</button>` : '';
  return `
    <tr class="list-row" data-name="${escapeHtml(item.name)}" data-path="${escapeHtml(state.path)}" data-type="${type}">
      <td class="name">${escapeHtml(item.name)}</td>
      <td>${isFolder ? 'Carpeta' : 'Archivo'}</td>
      <td>${isFolder ? '-' : escapeHtml(formatSize(item.size))}</td>
      <td>${escapeHtml(formatDate(item.modified))}</td>
      <td><div class="row-actions">
        ${isFolder ? `<button type="button" data-action="open" data-name="${escapeHtml(item.name)}">Abrir</button>` : `<button type="button" data-action="download" data-name="${escapeHtml(item.name)}">Descargar</button>`}
        ${writeActions}
      </div></td>
    </tr>`;
}
function cardTemplate(item, type) {
  const isFolder = type === 'folder';
  const action = isFolder ? 'Abrir carpeta' : 'Descargar';
  const icon = isFolder ? 'ph-folder' : 'ph-file';
  const kind = isFolder ? 'Carpeta' : formatSize(item.size);
  const writeActions = state.meta?.canUpload ? `
    <button class="mini" type="button" data-action="rename" data-type="${type}" data-name="${escapeHtml(item.name)}" title="Renombrar"><i class="ph ph-pencil-simple" aria-hidden="true"></i></button>
    <button class="mini danger" type="button" data-action="delete" data-type="${type}" data-name="${escapeHtml(item.name)}" title="Eliminar"><i class="ph ph-trash" aria-hidden="true"></i></button>` : '';
  return `<article class="file-card" data-name="${escapeHtml(item.name)}" data-path="${escapeHtml(state.path)}" data-type="${type}">
    <div class="file-card-top"><span class="file-icon ${isFolder ? 'folder' : ''}"><i class="ph ${icon}" aria-hidden="true"></i></span><div class="card-menu">
      ${!isFolder ? `<button class="mini" type="button" data-action="preview" data-name="${escapeHtml(item.name)}" title="Añadir a favoritos"><i class="ph ph-heart" aria-hidden="true"></i></button>` : ''}${writeActions}
    </div></div>
    <p class="file-name" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</p>
    <div class="file-card-foot"><span>${escapeHtml(kind)}</span><span>${escapeHtml(formatDate(item.modified))}</span></div>
    <button class="card-primary" type="button" data-action="${isFolder ? 'open' : 'download'}" data-type="${type}" data-name="${escapeHtml(item.name)}"><i class="ph ${isFolder ? 'ph-arrow-right' : 'ph-download-simple'}" aria-hidden="true"></i>${action}</button>
  </article>`;
}
function compareEntries(a, b) {
  const value = state.sort === 'size'
    ? Number(a.size || 0) - Number(b.size || 0)
    : state.sort === 'modified'
      ? new Date(a.modified || 0).getTime() - new Date(b.modified || 0).getTime()
      : String(a.name || '').localeCompare(String(b.name || ''), 'es-MX', { sensitivity: 'base', numeric: true });
  return state.direction === 'asc' ? value : -value;
}
function visibleEntries(data) {
  const query = searchInput.value.trim().toLocaleLowerCase('es-MX');
  return [...(data.folders || []).map((item) => ({ ...item, type: 'folder' })), ...(data.files || []).map((item) => ({ ...item, type: 'file' }))]
    .filter((item) => !query || String(item.name || '').toLocaleLowerCase('es-MX').includes(query))
    .sort(compareEntries);
}
function renderFiles(data) {
  renderBreadcrumb();
  const entries = visibleEntries(data);
  const total = (data.folders || []).length + (data.files || []).length;
  const query = searchInput.value.trim();
  resultsCount.textContent = query ? `${entries.length} de ${total} elementos` : `${entries.length} ${entries.length === 1 ? 'elemento' : 'elementos'}`;
  document.getElementById('item-count').textContent = `${total} ${total === 1 ? 'elemento' : 'elementos'}`;
  emptyState.hidden = Boolean(entries.length);
  grid.hidden = !entries.length || state.view !== 'grid';
  list.hidden = !entries.length || state.view !== 'list';
  if (!entries.length) {
    const hasQuery = Boolean(query);
    document.getElementById('empty-title').textContent = hasQuery ? 'No encontramos resultados' : 'Esta carpeta está vacía';
    document.getElementById('empty-copy').textContent = hasQuery ? 'Prueba con otro nombre o limpia la búsqueda.' : 'Sube un archivo o crea una carpeta para empezar.';
    grid.innerHTML = '';
    fileBody.innerHTML = '';
    return;
  }
  grid.innerHTML = entries.map((item) => cardTemplate(item, item.type)).join('');
  fileBody.innerHTML = entries.map((item) => rowTemplate(item, item.type)).join('');
  document.querySelectorAll('.view').forEach((button) => {
    const active = button.dataset.view === state.view;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}
async function loadFiles(path = state.path) {
  state.path = normalizePath(path);
  loadingState.hidden = false;
  grid.hidden = true;
  list.hidden = true;
  setMessage('Cargando…');
  try {
    const data = await apiJson(`/api/files?path=${encodeURIComponent(state.path)}`);
    applyMeta(data.meta);
    state.entries = data;
    renderFiles(data);
    setMessage('');
  } finally {
    loadingState.hidden = true;
  }
}
async function createFolder() {
  if (!state.meta?.canUpload) return;
  const name = prompt('Nombre de la carpeta');
  if (!name) return;
  await apiJson('/api/folders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: state.path, name }) });
  await loadFiles();
}
async function uploadOneFile(file, index, total) {
  const prefix = total > 1 ? `${index + 1}/${total}: ` : '';
  setMessage(`Subiendo ${prefix}${file.name}...`);
  await apiJson(`/api/upload?path=${encodeURIComponent(state.path)}`, {
    method: 'POST',
    headers: { 'X-File-Name': encodeURIComponent(file.name), 'Content-Type': file.type || 'application/octet-stream' },
    body: file,
  });
}

async function uploadFiles(fileList) {
  if (!state.meta?.canUpload) return;
  const files = Array.from(fileList || []).filter(Boolean);
  if (!files.length) return;

  fileInput.disabled = true;
  if (uploadButton) uploadButton.classList.add('is-uploading');
  try {
    for (const [index, file] of files.entries()) {
      await uploadOneFile(file, index, files.length);
    }
    setMessage(files.length === 1 ? 'Archivo subido.' : `${files.length} archivos subidos.`);
    await loadFiles();
  } finally {
    fileInput.value = '';
    fileInput.disabled = false;
    if (uploadButton) uploadButton.classList.remove('is-uploading');
  }
}
async function renameItem(type, name) {
  if (!state.meta?.canUpload) return;
  const newName = prompt('Nuevo nombre', name);
  if (!newName || newName === name) return;
  await apiJson('/api/rename', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: state.path, type, name, newName }) });
  await loadFiles();
}
async function deleteItem(type, name) {
  if (!state.meta?.canUpload) return;
  if (!confirm(`Eliminar ${name}?`)) return;
  await apiJson(`/api/item?path=${encodeURIComponent(state.path)}&type=${encodeURIComponent(type)}&name=${encodeURIComponent(name)}`, { method: 'DELETE' });
  await loadFiles();
}
async function downloadFile(name) {
  setMessage(`Preparando ${name}...`);
  const query = `path=${encodeURIComponent(state.path)}&name=${encodeURIComponent(name)}`;
  if (isIosSafari()) {
    const data = await apiJson(`/api/download-link?${query}`);
    window.location.assign(data.url);
    setMessage('');
    return;
  }

  const response = await api(`/api/download?${query}`);
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  setMessage('');
}
async function showAppIfSession() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) {
    loginView.hidden = false;
    appView.hidden = true;
    setActionsEnabled(false);
    return;
  }

  loginView.hidden = true;
  appView.hidden = false;
  try {
    applyMeta(await apiJson('/api/session'));
    await loadFiles(state.meta?.homePath || '/');
  } catch (err) {
    setMessage(err.message || 'No se pudo cargar MysAuth Cloud.', true);
  }
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  loginMessage.textContent = 'Entrando...';
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) { loginMessage.textContent = error.message; return; }
  loginMessage.textContent = '';
  await showAppIfSession();
});
document.getElementById('logout-button').addEventListener('click', async () => { await supabase.auth.signOut(); location.reload(); });
document.getElementById('refresh-button').addEventListener('click', () => loadFiles().catch((err) => setMessage(err.message, true)));
folderButton.addEventListener('click', () => createFolder().catch((err) => setMessage(err.message, true)));
fileInput.addEventListener('change', () => uploadFiles(fileInput.files).catch((err) => setMessage(err.message, true)));
breadcrumb.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-path]');
  if (button) loadFiles(button.dataset.path).catch((err) => setMessage(err.message, true));
});
mobilePath.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-path]');
  if (button) loadFiles(button.dataset.path).catch((err) => setMessage(err.message, true));
});
function handleEntryAction(event) {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const { action, type, name } = button.dataset;
  if (action === 'open') loadFiles(childPath(name)).catch((err) => setMessage(err.message, true));
  if (action === 'download') downloadFile(name).catch((err) => setMessage(err.message, true));
  if (action === 'rename') renameItem(type, name).catch((err) => setMessage(err.message, true));
  if (action === 'delete') deleteItem(type, name).catch((err) => setMessage(err.message, true));
}
fileBody.addEventListener('click', handleEntryAction);
grid.addEventListener('click', handleEntryAction);
searchInput.addEventListener('input', () => { if (state.entries) renderFiles(state.entries); });
sortSelect.addEventListener('change', () => { state.sort = sortSelect.value; if (state.entries) renderFiles(state.entries); });
sortDirection.addEventListener('click', () => {
  state.direction = state.direction === 'asc' ? 'desc' : 'asc';
  sortDirection.setAttribute('aria-label', state.direction === 'asc' ? 'Orden ascendente' : 'Orden descendente');
  sortDirection.innerHTML = `<i class="ph ph-sort-${state.direction === 'asc' ? 'ascending' : 'descending'}" aria-hidden="true"></i>`;
  if (state.entries) renderFiles(state.entries);
});
document.querySelectorAll('.view').forEach((button) => button.addEventListener('click', () => {
  state.view = button.dataset.view === 'list' ? 'list' : 'grid';
  if (state.entries) renderFiles(state.entries);
}));
const dropHint = document.getElementById('drop-hint');
['dragenter', 'dragover'].forEach((eventName) => dropHint.addEventListener(eventName, (event) => {
  event.preventDefault();
  dropHint.classList.add('drag');
}));
['dragleave', 'drop'].forEach((eventName) => dropHint.addEventListener(eventName, (event) => {
  event.preventDefault();
  dropHint.classList.remove('drag');
}));
dropHint.addEventListener('drop', (event) => uploadFiles(event.dataTransfer?.files).catch((err) => setMessage(err.message, true)));
showAppIfSession().catch((err) => { loginView.hidden = false; appView.hidden = true; setActionsEnabled(false); loginMessage.textContent = err.message; });
