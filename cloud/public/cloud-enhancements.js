import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm';

const supabase = createClient('https://rpcunbkstadgngqrjafp.supabase.co', 'sb_publishable_7v_FIgTjWjJgtT1YHIAYSw_bRBmQjZO');
const custom = { mode: 'files', data: null, favorites: new Set(), favoriteRows: [], path: '/', selectionMode: false, selected: new Set(), selectionItems: new Map(), pressTimer: null, suppressNextClick: false };
const $ = (id) => document.getElementById(id);
const favoriteStyles = document.createElement('link');
favoriteStyles.rel = 'stylesheet';
favoriteStyles.href = '/cloud-favorites.css?v=20261228-apple-design-v1';
document.head.appendChild(favoriteStyles);
function esc(value) {
  const node = document.createElement('span');
  node.textContent = String(value);
  return node.innerHTML;
}
function norm(value) {
  if (!value || value === '/') return '/';
  let result = String(value).replace(/\\/g, '/').replace(/\/+/g, '/');
  if (!result.startsWith('/')) result = '/' + result;
  return result !== '/' && result.endsWith('/') ? result.slice(0, -1) : result;
}
function currentPath() {
  const buttons = Array.from(document.querySelectorAll('#breadcrumb button[data-path]'));
  return norm(buttons.at(-1)?.dataset.path || custom.path || '/');
}
async function token(force = false) {
  if (window.HRCloudLocalSession?.base) return window.HRCloudLocalSession.token(force);
  const result = await supabase.auth.getSession();
  if (!result.data.session?.access_token) throw Error('Sesion requerida.');
  return result.data.session.access_token;
}
async function api(url, options) {
  const send = async (value) => fetch(url, { ...(options || {}), cache: 'no-store', headers: { Authorization: 'Bearer ' + value, ...((options || {}).headers || {}) } });
  let response;
  try {
    response = await send(await token());
    if (response.status === 401 && window.HRCloudLocalSession?.base) {
      response = await send(await token(true));
    }
  } catch (error) {
    throw new Error(window.HRCloudErrors.message(error, window.HRCloudErrors.actionFor(url)));
  }
  if (!response.ok) throw await window.HRCloudErrors.fromResponse(response, window.HRCloudErrors.actionFor(url));
  return response;
}
async function json(url, options) {
  return (await api(url, options)).json();
}
function favoriteKey(path, name) {
  return norm(path) + String.fromCharCode(0) + name;
}
function loadFavoriteRows() {
  return json('/api/favorites').then((data) => {
    custom.favoriteRows = data.files || [];
    custom.favorites = new Set(custom.favoriteRows.map((row) => favoriteKey(row.path, row.name)));
    return data;
  });
}
function setMenu(open) {
  const menu = document.getElementById('cloud-menu');
  const button = document.getElementById('menu-button');
  menu.hidden = !open;
  button.setAttribute('aria-expanded', String(open));
}
function selectionKey(path, name) {
  return norm(path) + String.fromCharCode(0) + String(name || '');
}
function selectionInfo(node) {
  if (!node) return null;
  const source = node.matches('.file-card') ? node : node.querySelector('[data-name]');
  const name = node.dataset.name || source?.dataset.name;
  if (!name) return null;
  const path = norm(node.dataset.path || source?.dataset.path || currentPath());
  const type = node.dataset.type || source?.dataset.type || (node.dataset.action === 'open' ? 'folder' : 'file');
  return { name, path, type, key: selectionKey(path, name) };
}
function decorateSelection() {
  document.querySelectorAll('.file-card[data-name], .list-row').forEach((node) => {
    const info = selectionInfo(node);
    if (!info) return;
    if (node.dataset.selectable !== 'true') node.dataset.selectable = 'true';
    const selected = custom.selected.has(info.key);
    if (node.classList.contains('is-selected') !== selected) node.classList.toggle('is-selected', selected);
    const selectedValue = String(selected);
    if (node.getAttribute('aria-selected') !== selectedValue) node.setAttribute('aria-selected', selectedValue);
    if (node.matches('.file-card') && !node.querySelector('.selection-mark')) {
      node.insertAdjacentHTML('afterbegin', '<span class="selection-mark" aria-hidden="true"><i class="ph ph-check"></i></span>');
    }
  });
}
function ensureSelectionControls() {
  const toolbar = document.querySelector('.toolbar');
  if (!toolbar || document.getElementById('selection-mode-button')) return;
  const button = document.createElement('button');
  button.id = 'selection-mode-button';
  button.className = 'icon-button selection-mode-button';
  button.type = 'button';
  button.setAttribute('aria-pressed', 'false');
  button.title = 'Seleccionar varios';
  button.innerHTML = '<i class="ph ph-check-square-offset" aria-hidden="true"></i><span class="selection-label">Seleccionar varios</span><b class="selection-count" hidden>0</b>';
  toolbar.insertBefore(button, toolbar.querySelector('.views'));
}
function ensureActionControls() {
  const search = document.querySelector('.search');
  if (!search || search.querySelector('.search-actions-trigger')) return;
  const button = document.createElement('button');
  button.className = 'search-actions-trigger';
  button.type = 'button';
  button.setAttribute('aria-label', 'Opciones del archivo');
  button.setAttribute('aria-haspopup', 'menu');
  button.innerHTML = '<i class="ph ph-dots-three-vertical" aria-hidden="true"></i>';
  search.appendChild(button);
}
function ensureCloudNavigation() {
  const sidebar = document.querySelector('.sidebar');
  if (!sidebar || sidebar.querySelector('.cloud-nav')) return;
  const nav = document.createElement('nav');
  nav.className = 'cloud-nav';
  nav.setAttribute('aria-label', 'Navegación de archivos');
  nav.innerHTML = '<button class="cloud-nav-item active" data-cloud-view="files" type="button"><i class="ph ph-folder-simple" aria-hidden="true"></i><span>Mis archivos</span></button><button class="cloud-nav-item" data-cloud-view="favorites" type="button"><i class="ph ph-heart" aria-hidden="true"></i><span>Favoritos</span></button><button class="cloud-nav-item" data-cloud-view="trash" type="button"><i class="ph ph-trash" aria-hidden="true"></i><span>Papelera</span></button>';
  sidebar.appendChild(nav);
}
function syncCloudNavigation() {
  const mode = custom.mode || 'files';
  const sidebarPath = document.getElementById('sidebar-path');
  if (sidebarPath && mode === 'files' && currentPath() === '/') sidebarPath.textContent = 'Mis archivos';
  document.querySelectorAll('.cloud-nav-item').forEach((button) => {
    const active = button.dataset.cloudView === mode;
    button.classList.toggle('active', active);
    button.setAttribute('aria-current', active ? 'page' : 'false');
  });
}
function ensurePreviewNavigation() {
  const header = document.querySelector('#preview-dialog .preview-header');
  if (!header || header.querySelector('.preview-navigation')) return;
  const navigation = document.createElement('div');
  navigation.className = 'preview-navigation';
  navigation.innerHTML = '<button class="preview-nav-button" data-preview-nav="previous" type="button" aria-label="Archivo anterior" title="Archivo anterior"><i class="ph ph-caret-left" aria-hidden="true"></i></button><span class="preview-position" aria-live="polite"></span><button class="preview-nav-button" data-preview-nav="next" type="button" aria-label="Archivo siguiente" title="Archivo siguiente"><i class="ph ph-caret-right" aria-hidden="true"></i></button>';
  header.insertBefore(navigation, header.querySelector('.close-btn'));
}
function visiblePreviewButtons() {
  const surface = document.querySelector('#grid:not([hidden]), #list:not([hidden])') || document.getElementById('grid');
  return surface ? [...surface.querySelectorAll('button[data-action="preview"][data-name]')].filter((button) => !button.closest('[hidden]')) : [];
}
function syncPreviewNavigation() {
  ensurePreviewNavigation();
  const dialog = document.getElementById('preview-dialog');
  const position = dialog?.querySelector('.preview-position');
  const previous = dialog?.querySelector('[data-preview-nav="previous"]');
  const next = dialog?.querySelector('[data-preview-nav="next"]');
  if (!dialog || !position || !previous || !next) return;
  const buttons = visiblePreviewButtons();
  const name = document.getElementById('preview-title')?.textContent?.trim();
  const index = buttons.findIndex((button) => button.dataset.name === name);
  const hasPosition = dialog.open && index >= 0;
  position.textContent = hasPosition ? `${index + 1} de ${buttons.length}` : '';
  previous.disabled = !hasPosition || index <= 0;
  next.disabled = !hasPosition || index >= buttons.length - 1;
}
function movePreview(direction) {
  const buttons = visiblePreviewButtons();
  const name = document.getElementById('preview-title')?.textContent?.trim();
  const index = buttons.findIndex((button) => button.dataset.name === name);
  const target = buttons[index + direction];
  if (target) target.click();
}
function ensureFavoriteButtons() {
  const path = currentPath();
  document.querySelectorAll('.file-card .card-menu, .list-row .row-menu').forEach((menu) => {
    const owner = menu.closest('.file-card, .list-row');
    const source = owner?.matches('.file-card') ? owner : owner?.querySelector('[data-name]');
    const name = owner?.dataset.name || source?.dataset.name;
    if (!name || owner?.dataset.action === 'open' || owner?.dataset.type === 'folder' || owner?.querySelector('[data-type="folder"]')) return;
    let button = menu.querySelector('.favorite-button');
    if (!button) {
      button = document.createElement('button');
      button.className = 'mini favorite-button';
      button.type = 'button';
      button.dataset.cloudAction = 'favorite';
      button.dataset.type = 'file';
      menu.insertBefore(button, menu.firstChild);
    }
    if (button.dataset.path !== path) button.dataset.path = path;
    if (button.dataset.name !== name) button.dataset.name = name;
    const favorite = custom.favorites.has(favoriteKey(path, name));
    if (button.classList.contains('is-favorite') !== favorite) button.classList.toggle('is-favorite', favorite);
    const title = favorite ? 'Quitar de favoritos' : 'Añadir a favoritos';
    if (button.title !== title) button.title = title;
    const icon = favoriteIcon(favorite);
    if (button.innerHTML !== icon) button.innerHTML = icon;
  });
}
function decorateAccessibleControls() {
  const labels = {
    open: 'Abrir carpeta',
    preview: 'Vista previa',
    share: 'Compartir archivo',
    rename: 'Renombrar',
    delete: 'Mover a la papelera',
    favorite: 'Añadir a favoritos',
    download: 'Descargar',
    restore: 'Restaurar',
    purge: 'Eliminar para siempre',
  };
  document.querySelectorAll('.mini, .view, #sort-direction').forEach((button) => {
    if (button.classList.contains('view')) {
      const pressed = String(button.classList.contains('active'));
      if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed);
      return;
    }
    if (button.id === 'sort-direction') return;
    const action = button.dataset.action || button.dataset.cloudAction;
    const label = labels[action];
    const accessibleLabel = button.title || label;
    if (accessibleLabel && button.getAttribute('aria-label') !== accessibleLabel) button.setAttribute('aria-label', accessibleLabel);
    if (label && !button.title) button.title = label;
  });
}
function syncExplorerControls() {
  decorateAccessibleControls();
  const direction = document.getElementById('sort-direction');
  if (direction) {
    const descending = direction.querySelector('.ph-sort-descending');
    direction.setAttribute('aria-label', descending ? 'Orden ascendente' : 'Orden descendente');
    direction.title = direction.getAttribute('aria-label');
  }
}
function updateSelectionControls() {
  ensureSelectionControls();
  const button = document.getElementById('selection-mode-button');
  if (!button) return;
  const count = button.querySelector('.selection-count');
  const label = button.querySelector('.selection-label');
  button.classList.toggle('active', custom.selectionMode);
  button.setAttribute('aria-pressed', String(custom.selectionMode));
  button.title = custom.selectionMode ? 'Cancelar seleccion multiple' : 'Seleccionar varios';
  if (label) label.textContent = custom.selectionMode ? 'Cancelar selección' : 'Seleccionar varios';
  if (count) {
    count.hidden = !custom.selected.size;
    count.textContent = String(custom.selected.size);
  }
  document.getElementById('explorer')?.classList.toggle('selection-active', custom.selectionMode);
}
function setSelectionMode(active) {
  custom.selectionMode = Boolean(active);
  if (!custom.selectionMode) {
    custom.selected.clear();
    custom.selectionItems.clear();
  }
  if (!custom.selectionMode) closeActionMenu();
  updateSelectionControls();
  decorateSelection();
}
function toggleSelected(node) {
  const info = selectionInfo(node);
  if (!info) return;
  custom.selectionMode = true;
  if (custom.selected.has(info.key)) custom.selected.delete(info.key);
  else custom.selected.add(info.key);
  if (custom.selected.has(info.key)) custom.selectionItems.set(info.key, info);
  else custom.selectionItems.delete(info.key);
  updateSelectionControls();
  decorateSelection();
}
const actionMenuState = { element: null, anchor: null, item: null };
const actionMenuItems = [
  { key: 'move', label: 'Mover', icon: 'ph-folder-notch-open' },
  { key: 'copy', label: 'Copiar', icon: 'ph-copy' },
  { key: 'delete', label: 'Eliminar', icon: 'ph-trash', danger: true },
  { key: 'favorite', label: 'Favoritos', icon: 'ph-heart' },
];
function ensureActionMenu() {
  if (actionMenuState.element) return actionMenuState.element;
  const menu = document.createElement('div');
  menu.className = 'cloud-action-menu';
  menu.setAttribute('role', 'menu');
  menu.hidden = true;
  document.body.appendChild(menu);
  actionMenuState.element = menu;
  return menu;
}
function actionItemsForMenu() {
  return actionMenuState.item ? [actionMenuState.item] : [...custom.selectionItems.values()];
}
function renderActionMenu() {
  const menu = ensureActionMenu();
  const items = actionItemsForMenu();
  const hasItems = items.length > 0;
  const onlyFolders = hasItems && items.every((item) => item.type === 'folder');
  const favoriteLabel = items.length === 1 && custom.favorites.has(favoriteKey(items[0].path, items[0].name)) ? 'Quitar de favoritos' : 'Añadir a favoritos';
  menu.innerHTML = actionMenuItems.map((action) => {
    const disabled = !hasItems || (action.key === 'favorite' && onlyFolders);
    const label = action.key === 'favorite' ? favoriteLabel : action.label;
    return '<button class="cloud-action-item' + (action.danger ? ' danger' : '') + '" data-action-menu="' + action.key + '" type="button" role="menuitem"' + (disabled ? ' disabled' : '') + '><i class="ph ' + action.icon + '" aria-hidden="true"></i><span>' + label + '</span></button>';
  }).join('');
  return menu;
}
function positionActionMenu(anchor) {
  const menu = actionMenuState.element;
  if (!menu || !anchor) return;
  const rect = anchor.getBoundingClientRect();
  const gap = 8;
  const width = menu.offsetWidth;
  const height = menu.offsetHeight;
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
  const below = rect.bottom + gap;
  const top = below + height <= window.innerHeight - 8 ? below : Math.max(8, rect.top - height - gap);
  menu.style.left = left + 'px';
  menu.style.top = top + 'px';
}
function openActionMenu(item, anchor) {
  actionMenuState.item = item || null;
  actionMenuState.anchor = anchor || document.querySelector('.search-actions-trigger');
  const menu = renderActionMenu();
  menu.hidden = false;
  menu.classList.toggle('is-contextual', Boolean(item));
  actionMenuState.anchor?.setAttribute('aria-expanded', 'true');
  positionActionMenu(actionMenuState.anchor);
}
function closeActionMenu() {
  if (actionMenuState.element) actionMenuState.element.hidden = true;
  actionMenuState.anchor?.setAttribute('aria-expanded', 'false');
  actionMenuState.anchor = null;
  actionMenuState.item = null;
}
function selectedActionItems() {
  return actionItemsForMenu().filter((item) => item?.name);
}
async function refreshAfterAction() {
  custom.selected.clear();
  custom.selectionItems.clear();
  setSelectionMode(false);
  if (custom.mode === 'files') document.getElementById('refresh-button')?.click();
  else await openCustom(custom.mode);
}
async function runActionMenu(kind) {
  const items = selectedActionItems();
  closeActionMenu();
  if (!items.length) {
    setStatus('Selecciona al menos un elemento.', true);
    return;
  }
  if (kind === 'favorite') {
    const files = items.filter((item) => item.type !== 'folder');
    if (!files.length) return setStatus('Solo los archivos pueden ser favoritos.', true);
    const shouldFavorite = !files.every((item) => custom.favorites.has(favoriteKey(item.path, item.name)));
    for (const item of files) {
      await json('/api/favorites', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: item.path, name: item.name, type: 'file', favorite: shouldFavorite }) });
    }
    await loadFavoriteRows();
    setStatus(shouldFavorite ? 'Añadido a favoritos.' : 'Quitado de favoritos.');
    decorateFiles();
    return;
  }
  if (kind === 'delete') {
    if (!confirm('¿Mover ' + items.length + ' elemento' + (items.length === 1 ? '' : 's') + ' a la papelera?')) return;
    for (const item of items) await api('/api/item?path=' + encodeURIComponent(item.path) + '&type=' + encodeURIComponent(item.type) + '&name=' + encodeURIComponent(item.name), { method: 'DELETE' });
    await refreshAfterAction();
    setStatus('Elemento' + (items.length === 1 ? '' : 's') + ' movido' + (items.length === 1 ? '' : 's') + ' a la papelera.');
    return;
  }
  const destinationPath = prompt(kind === 'move' ? 'Ruta destino para mover:' : 'Ruta destino para copiar:', items[0].path || '/');
  if (destinationPath === null) return;
  for (const item of items) {
    await json('/api/' + kind, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: item.path, name: item.name, type: item.type, destinationPath: norm(destinationPath) }) });
  }
  await refreshAfterAction();
  setStatus(kind === 'move' ? 'Elemento movido.' : 'Elemento copiado.');
}
function iconFor(name) {
  const lower = String(name || '').toLowerCase();
  if (/\.(png|jpe?g|gif|webp|svg|bmp|heic|avif)$/.test(lower)) return '<i class="ph ph-image"></i>';
  if (/\.(mp3|wav|flac|m4a|aac|ogg|mp4|mov|webm|mkv|avi)$/.test(lower)) return '<i class="ph ph-music-note"></i>';
  if (/\.(pdf|docx?|xlsx?|pptx?|txt|md|csv|json)$/.test(lower)) return '<i class="ph ph-file-text"></i>';
  return '<i class="ph ph-file"></i>';
}
function sizeText(value) {
  const size = Number(value || 0);
  if (size < 1024) return size + ' B';
  if (size < 1048576) return (size / 1024).toFixed(1) + ' KB';
  if (size < 1073741824) return (size / 1048576).toFixed(1) + ' MB';
  return (size / 1073741824).toFixed(1) + ' GB';
}
function dateText(value) {
  const date = new Date(value || 0);
  return value && !Number.isNaN(date.getTime()) ? new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(date) : '---';
}
function favoriteIcon(favorite) {
  return '<i class="ph ph-heart" aria-hidden="true"></i>';
}
function setStatus(text, error) {
  const status = document.getElementById('status-message');
  status.textContent = error ? window.HRCloudErrors.message(text) : (text || '');
  status.classList.toggle('error', Boolean(error));
}
function customCard(row, mode) {
  const trash = mode === 'trash';
  const actions = trash
    ? '<button class="mini" data-cloud-action="restore" data-id="' + esc(row.id) + '" type="button" title="Restaurar"><i class="ph ph-arrow-u-up-left"></i></button><button class="mini danger" data-cloud-action="purge" data-id="' + esc(row.id) + '" data-name="' + esc(row.name) + '" type="button" title="Eliminar para siempre"><i class="ph ph-trash"></i></button>'
    : '<button class="mini favorite-button is-favorite" data-cloud-action="favorite" data-path="' + esc(row.path) + '" data-name="' + esc(row.name) + '" type="button" title="Quitar de favoritos">' + favoriteIcon(true) + '</button><button class="mini" data-cloud-action="download" data-path="' + esc(row.path) + '" data-name="' + esc(row.name) + '" type="button" title="Descargar"><i class="ph ph-download-simple"></i></button>';
  return '<article class="file-card custom-file-card" data-action="noop" data-name="' + esc(row.name) + '" data-path="' + esc(row.path || '/') + '" data-type="' + esc(row.type || 'file') + '"><div class="file-card-top"><span class="file-icon">' + iconFor(row.name) + '</span><div class="card-menu">' + actions + '</div></div><p class="file-name">' + esc(row.name) + '</p><div class="file-card-foot"><span>' + sizeText(row.size) + '</span><span>' + dateText(trash ? row.deletedAt : row.modified) + '</span></div></article>';
}
function renderCustom(data, mode) {
  custom.mode = mode;
  custom.data = data;
  const rows = (data.folders || []).concat(data.files || []);
  const search = document.getElementById('search-input');
  const query = search.value.trim().toLocaleLowerCase('es-MX');
  const filtered = rows.filter((row) => !query || String(row.name || '').toLocaleLowerCase('es-MX').includes(query));
  document.getElementById('grid').innerHTML = filtered.map((row) => customCard(row, mode)).join('');
  document.getElementById('grid').hidden = false;
  document.getElementById('list').hidden = true;
  document.getElementById('loading').hidden = true;
  document.getElementById('empty').hidden = Boolean(filtered.length);
  document.getElementById('empty-title').textContent = mode === 'favorites' ? 'Aún no tienes favoritos' : 'La papelera está vacía';
  document.getElementById('empty-copy').textContent = mode === 'favorites' ? 'Pulsa el corazón de un archivo para guardarlo aquí.' : 'Los archivos que muevas a la papelera aparecerán aquí.';
  document.getElementById('item-count').textContent = filtered.length + ' elemento' + (filtered.length === 1 ? '' : 's');
  document.getElementById('sidebar-path').textContent = mode === 'favorites' ? 'Favoritos' : 'Papelera';
  document.getElementById('storage-label').textContent = mode === 'favorites' ? 'Archivos marcados con corazón' : 'Elementos eliminados recientemente';
  document.getElementById('folder-button').hidden = true;
  document.querySelector('.upload-control').hidden = true;
  document.getElementById('drop-hint').hidden = true;
  document.querySelectorAll('#cloud-menu [data-view]').forEach((button) => button.classList.toggle('active', button.dataset.view === mode));
  syncCloudNavigation();
  decorateSelection();
}
async function openCustom(mode) {
  setMenu(false);
  custom.selected.clear();
  setSelectionMode(false);
  try {
    const data = mode === 'favorites' ? await loadFavoriteRows() : await json('/api/trash');
    renderCustom(data, mode);
  } catch (error) {
    setStatus(error.message, true);
  }
}
async function toggleFavorite(button) {
  const path = button.dataset.path || currentPath();
  const name = button.dataset.name;
  const isFavorite = button.classList.contains('is-favorite') || custom.favorites.has(favoriteKey(path, name));
  const nextFavorite = !isFavorite;
  await json('/api/favorites', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path, name, type: 'file', favorite: nextFavorite }),
  });
  if (custom.mode === 'favorites') await openCustom('favorites');
  else {
    if (isFavorite) custom.favorites.delete(favoriteKey(path, name));
    else custom.favorites.add(favoriteKey(path, name));
    button.classList.toggle('is-favorite', nextFavorite);
    button.title = nextFavorite ? 'Quitar de favoritos' : 'Añadir a favoritos';
    button.innerHTML = favoriteIcon(nextFavorite);
    decorateFiles();
  }
  setStatus(isFavorite ? 'Quitado de favoritos.' : 'Anadido a favoritos.');
}
async function download(name, path) {
  const data = await json('/api/download-link?path=' + encodeURIComponent(path) + '&name=' + encodeURIComponent(name) + '&mode=download');
  const response = await fetch(new URL(data.url, location.origin), { headers: { Authorization: 'Bearer ' + await token() } });
  if (!response.ok) throw await window.HRCloudErrors.fromResponse(response, 'descargar el archivo');
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  setStatus('Descarga iniciada.');
}
async function restore(id) {
  await json('/api/trash/restore', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) });
  await openCustom('trash');
  setStatus('Elemento restaurado.');
}
async function purge(id, name) {
  if (!confirm('Eliminar "' + name + '" para siempre?')) return;
  await api('/api/trash/item?id=' + encodeURIComponent(id), { method: 'DELETE' });
  await openCustom('trash');
  setStatus('Elemento eliminado definitivamente.');
}
function decorateFiles() {
  if (custom.mode !== 'files') return;
  ensureFavoriteButtons();
  decorateSelection();
}
function showFiles() {
  if (custom.mode !== 'files') location.reload();
  setMenu(false);
}
document.addEventListener('click', (event) => {
  const actionItem = event.target.closest('[data-action-menu]');
  if (actionItem) {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!actionItem.disabled) runActionMenu(actionItem.dataset.actionMenu).catch((error) => setStatus(error.message, true));
    return;
  }
  const actionTrigger = event.target.closest('.search-actions-trigger');
  if (actionTrigger) {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (actionMenuState.element && !actionMenuState.element.hidden) closeActionMenu();
    else openActionMenu(null, actionTrigger);
    return;
  }
  if (actionMenuState.element && !actionMenuState.element.hidden && !event.target.closest('.cloud-action-menu')) {
    closeActionMenu();
  }
  const selectionButton = event.target.closest('#selection-mode-button');
  if (selectionButton) {
    event.preventDefault();
    event.stopImmediatePropagation();
    setSelectionMode(!custom.selectionMode);
    return;
  }
  const node = event.target.closest('.file-card[data-name], .list-row[data-selectable]');
  const cardSurface = node && !event.target.closest('button, a, input, select, textarea');
  if (custom.suppressNextClick) {
    custom.suppressNextClick = false;
    if (cardSurface) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
  }
  if (cardSurface && (custom.selectionMode || event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    event.stopImmediatePropagation();
    toggleSelected(node);
    return;
  }
  const menu = document.getElementById('cloud-menu');
  if (menu && !menu.hidden && !event.target.closest('#cloud-menu') && !event.target.closest('#menu-button')) {
    setMenu(false);
    return;
  }
  const menuButton = event.target.closest('#menu-button');
  if (menuButton) {
    event.preventDefault();
    event.stopImmediatePropagation();
    setMenu(document.getElementById('cloud-menu').hidden);
    return;
  }
  const view = event.target.closest('#cloud-menu [data-view]');
  if (view) {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (view.dataset.view === 'files') showFiles();
    else openCustom(view.dataset.view);
    return;
  }
  const logout = event.target.closest('#menu-logout');
  if (logout) {
    event.preventDefault();
    event.stopImmediatePropagation();
    supabase.auth.signOut().then(() => location.reload());
    return;
  }
  const action = event.target.closest('[data-cloud-action]');
  if (!action) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const kind = action.dataset.cloudAction;
  const path = action.dataset.path || currentPath();
  const name = action.dataset.name;
  if (kind === 'favorite') toggleFavorite(action).catch((error) => setStatus(error.message, true));
  if (kind === 'download') download(name, path).catch((error) => setStatus(error.message, true));
  if (kind === 'restore') restore(action.dataset.id).catch((error) => setStatus(error.message, true));
  if (kind === 'purge') purge(action.dataset.id, name).catch((error) => setStatus(error.message, true));
}, true);
document.addEventListener('pointerdown', (event) => {
  const node = event.target.closest('.file-card[data-name], .list-row[data-selectable]');
  if (!node || event.target.closest('button, a, input, select, textarea')) return;
  clearTimeout(custom.pressTimer);
  custom.pressTimer = setTimeout(() => {
    custom.suppressNextClick = true;
    toggleSelected(node);
    openActionMenu(selectionInfo(node), node);
    if (navigator.vibrate) navigator.vibrate(20);
  }, 550);
}, true);
document.addEventListener('pointerup', () => clearTimeout(custom.pressTimer), true);
document.addEventListener('pointercancel', () => clearTimeout(custom.pressTimer), true);
document.addEventListener('contextmenu', (event) => {
  if (custom.selectionMode && event.target.closest('.file-card[data-name], .list-row[data-selectable]')) event.preventDefault();
}, true);
document.addEventListener('click', (event) => {
  if (custom.mode === 'files' && event.target.closest('[data-path]')) {
    custom.path = currentPath();
    setTimeout(decorateFiles, 0);
  }
}, true);
document.getElementById('refresh-button').addEventListener('click', (event) => {
  if (custom.mode !== 'files') {
    event.preventDefault();
    event.stopImmediatePropagation();
    openCustom(custom.mode);
  }
}, true);
document.getElementById('search-input').addEventListener('input', (event) => {
  if (custom.mode !== 'files') {
    event.stopImmediatePropagation();
    renderCustom(custom.data, custom.mode);
  }
}, true);
document.addEventListener('click', (event) => {
  const view = event.target.closest('[data-cloud-view]');
  if (view) {
    event.preventDefault();
    document.getElementById('menu-' + view.dataset.cloudView)?.click();
    return;
  }
  const navigation = event.target.closest('[data-preview-nav]');
  if (navigation) {
    event.preventDefault();
    movePreview(navigation.dataset.previewNav === 'previous' ? -1 : 1);
  }
}, true);
loadFavoriteRows().then(() => decorateFiles()).catch((error) => setStatus(error.message, true));
supabase.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_IN') loadFavoriteRows().then(() => decorateFiles()).catch((error) => setStatus(error.message, true));
  if (event === 'SIGNED_OUT') window.HRCloudLocalSession?.revoke?.();
});
const observer = new MutationObserver(() => {
  decorateFiles();
  syncExplorerControls();
});
observer.observe(document.getElementById('grid'), { childList: true, subtree: true });
ensureSelectionControls();
ensureActionControls();
ensureCloudNavigation();
ensurePreviewNavigation();
updateSelectionControls();
decorateSelection();
syncExplorerControls();
document.addEventListener('click', () => requestAnimationFrame(syncExplorerControls), true);
const previewObserver = new MutationObserver(() => requestAnimationFrame(syncPreviewNavigation));
previewObserver.observe(document.getElementById('preview-dialog'), { childList: true, subtree: true, characterData: true, attributes: true });
document.addEventListener('click', () => requestAnimationFrame(() => {
  syncCloudNavigation();
  syncPreviewNavigation();
}), true);
addEventListener('keydown', (event) => {
  const dialog = document.getElementById('preview-dialog');
  if (dialog?.open && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
    event.preventDefault();
    movePreview(event.key === 'ArrowLeft' ? -1 : 1);
  }
  if (event.key === 'Escape') {
    setMenu(false);
    closeActionMenu();
  }
});


// Previews in cards are loaded only as cards approach the viewport. Keep a
// small queue so a folder with many images does not start hundreds of requests.
const thumbnailCache = new Map();
const thumbnailQueue = [];
let thumbnailWorkers = 0;
const thumbnailStyle = document.createElement('style');
thumbnailStyle.textContent = `
.file-card { content-visibility: auto; contain-intrinsic-size: 150px; }
.file-card.has-thumbnail { position: relative; overflow: hidden; }
.file-card .cloud-thumbnail { display: grid; place-items: center; height: 96px; margin: -15px -15px 12px; overflow: hidden; background: #090b10; }
.file-card .cloud-thumbnail img, .file-card .cloud-thumbnail video, .file-card .cloud-thumbnail iframe { display: block; width: 100%; height: 100%; border: 0; object-fit: cover; }
.file-card .cloud-thumbnail pre { width: 100%; max-height: 100%; margin: 0; padding: 8px; overflow: hidden; color: #bfc9d9; font: 10px/1.35 ui-monospace, monospace; white-space: pre-wrap; }
.file-card .cloud-thumbnail-loading { width: 16px; height: 16px; border: 2px solid #fff3; border-top-color: #42c5b4; border-radius: 50%; animation: spin .7s linear infinite; }
@media (max-width: 720px) { .file-card .cloud-thumbnail { height: 82px; margin: -12px -12px 10px; } }
`;
document.head.appendChild(thumbnailStyle);
function thumbnailKind(name) {
  const lower = String(name || '').toLowerCase();
  if (/\.(mp3|wav|flac|m4a|aac|ogg|aif|aiff)$/i.test(lower)) return '';
  if (/\.(png|jpe?g|gif|webp|svg|bmp|heic|avif)$/i.test(lower)) return 'image';
  if (/\.(mp4|mov|webm|mkv|avi)$/i.test(lower)) return 'video';
  if (/\.pdf$/i.test(lower)) return 'pdf';
  if (/\.(txt|md|csv|json|xml|log)$/i.test(lower)) return 'text';
  return '';
}
function queueThumbnail(card) {
  const name = card.dataset.name;
  const kind = thumbnailKind(name);
  if (!kind || card.dataset.thumbnailState) return;
  const box = document.createElement('div');
  box.className = 'cloud-thumbnail';
  box.setAttribute('aria-hidden', 'true');
  box.innerHTML = '<i class="cloud-thumbnail-loading"></i>';
  card.insertBefore(box, card.firstChild);
  card.classList.add('has-thumbnail');
  card.dataset.thumbnailState = 'queued';
  thumbnailQueue.push({ card, box, name, kind, path: currentPath() });
  runThumbnailQueue();
}
function runThumbnailQueue() {
  while (thumbnailWorkers < 4 && thumbnailQueue.length) {
    const job = thumbnailQueue.shift();
    if (!job.card.isConnected) continue;
    thumbnailWorkers += 1;
    loadThumbnail(job).catch(() => {
      job.box.remove();
      job.card.classList.remove('has-thumbnail');
      delete job.card.dataset.thumbnailState;
    }).finally(() => {
      thumbnailWorkers -= 1;
      runThumbnailQueue();
    });
  }
}
async function loadThumbnail({ card, box, name, kind, path }) {
  const key = favoriteKey(path, name);
  let url = thumbnailCache.get(key);
  if (!url) {
    const data = await json('/api/download-link?path=' + encodeURIComponent(path) + '&name=' + encodeURIComponent(name) + '&mode=view');
    url = new URL(data.url, location.origin).href;
    thumbnailCache.set(key, url);
  }
  if (!card.isConnected) return;
  card.dataset.thumbnailState = 'ready';
  if (kind === 'image') {
    const image = document.createElement('img');
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.src = url;
    box.replaceChildren(image);
  } else if (kind === 'video') {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.src = url;
    video.addEventListener('loadedmetadata', () => {
      try { video.currentTime = Math.min(0.1, video.duration || 0.1); } catch {}
    }, { once: true });
    box.replaceChildren(video);
  } else if (kind === 'pdf') {
    const frame = document.createElement('iframe');
    frame.title = 'Vista previa de ' + name;
    frame.loading = 'lazy';
    frame.src = url + '#page=1&view=FitH&toolbar=0';
    box.replaceChildren(frame);
  } else {
    const response = await fetch(url, { headers: { Range: 'bytes=0-2047' } });
    if (!response.ok) throw new Error('No se pudo cargar la vista previa');
    const text = document.createElement('pre');
    text.textContent = (await response.text()).slice(0, 500);
    box.replaceChildren(text);
  }
}
const thumbnailObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    thumbnailObserver.unobserve(entry.target);
    queueThumbnail(entry.target);
  }
}, { rootMargin: '320px 0px' });
function observeThumbnails() {
  if (custom.mode !== 'files') return;
  document.querySelectorAll('#grid .file-card[data-action="preview"][data-name]').forEach((card) => {
    if (!card.dataset.thumbnailState) thumbnailObserver.observe(card);
  });
}
const thumbnailMutationObserver = new MutationObserver(() => requestAnimationFrame(observeThumbnails));
thumbnailMutationObserver.observe(document.getElementById('grid'), { childList: true, subtree: true });
observeThumbnails();

(function workspaceControls(){
 const search=document.getElementById('search-input'),toolbar=document.querySelector('.toolbar');if(!search||!toolbar)return;
 const clear=document.createElement('button');clear.type='button';clear.className='search-clear';clear.setAttribute('aria-label','Limpiar búsqueda');clear.textContent='×';clear.hidden=true;search.parentElement.appendChild(clear);
 const filters=document.createElement('nav');filters.className='file-filters';filters.setAttribute('aria-label','Filtrar archivos');
 filters.innerHTML=['Todo','Carpetas','Imágenes','Videos','Documentos','Audio'].map((n,i)=>'<button type="button" class="file-filter'+(!i?' active':'')+'" data-file-filter="'+['all','folders','images','videos','documents','audio'][i]+'" aria-pressed="'+(!i)+'">'+n+'</button>').join('');
 toolbar.insertAdjacentElement('afterend',filters);let active='all',frame=0;
 const groups={images:/\.(png|jpe?g|gif|webp|svg|bmp|heic|avif)$/i,videos:/\.(mp4|mov|webm|mkv|avi|m4v)$/i,audio:/\.(mp3|wav|flac|m4a|aac|ogg|aif|aiff)$/i,documents:/\.(pdf|docx?|xlsx?|pptx?|txt|md|csv|json|xml|rtf|log|pages|numbers|key)$/i};
 function apply(){const cards=[...document.querySelectorAll('#grid .file-card, #file-body .list-row')];let shown=0;for(const card of cards){const name=card.dataset.name||'',folder=card.dataset.action==='open'||card.dataset.type==='folder'||!!card.querySelector('.file-icon.folder'),match=active==='all'||(active==='folders'?folder:!folder&&!!groups[active]?.test(name));card.hidden=!match;if(match)shown++}const empty=document.getElementById('empty');if(empty&&cards.length&&shown===0){empty.hidden=false;const title=empty.querySelector('strong');if(title)title.textContent='No hay archivos en este filtro'}else if(empty&&cards.length>0)empty.hidden=true}
 function schedule(){cancelAnimationFrame(frame);frame=requestAnimationFrame(apply)}
 filters.addEventListener('click',event=>{const b=event.target.closest('[data-file-filter]');if(!b)return;active=b.dataset.fileFilter;filters.querySelectorAll('button').forEach(x=>{const on=x===b;x.classList.toggle('active',on);x.setAttribute('aria-pressed',String(on))});schedule()});
 search.addEventListener('input',()=>clear.hidden=!search.value);clear.addEventListener('click',()=>{search.value='';search.dispatchEvent(new Event('input',{bubbles:true}));search.focus()});
 search.addEventListener('keydown',event=>{if(event.key==='Escape'&&search.value){search.value='';search.dispatchEvent(new Event('input',{bubbles:true}));clear.hidden=true}});
 for(const id of ['grid','file-body']){const node=document.getElementById(id);if(node)new MutationObserver(schedule).observe(node,{childList:true,subtree:true})}
 document.addEventListener('click',event=>{const row=event.target.closest('#file-body .list-row');if(!row||event.target.closest('button,a,input'))return;row.querySelector('button[data-action="open"],button[data-action="preview"]')?.click()});
})();
