Warning: truncated output (original token count: 152344)
Total output lines: 14696

/**
 * ================================================================
 *  HIDDEN ROOM / MYSAUTH - Dashboard Controller
 *  portal/dashboard.js
 * ================================================================
 *  Architecture: lightweight SPA router over a static HTML shell.
 *  No framework. No build step. Vanilla ES modules.
 *
 *  Responsibilities:
 *    1. Session bootstrap (Supabase auth)
 *    2. Role-composable sidebar gating  <- cumulative hierarchy
 *    3. Client-side section router (hash-free, state-driven)
 *    4. Per-module render functions (one per section)
 *    5. Notification + toast system
 *    6. Global state object  <- single source of truth
 * ================================================================
 */

import { cloudSourceToFile, createCloudSourcePicker, joinCloudPath, walkCloudSource } from "../assets/js/cloud-source-picker.js?v=20261018-debian-cloud-picker-v2";
import { getHrDisclosureState, renderHrDisclosure } from "../assets/js/hr-disclosure.js?v=20261028-hr-disclosure-v2";
import { createCrmController } from "./crm.js?v=20261112-crm-commercial-hardening-v1";
import { createWorkforceController } from "./workforce.js?v=20261122-global-agent-config-v1";

'use strict';


/* ================================================================
   Section 1  SUPABASE CLIENT
================================================================ */

const SUPABASE_URL = "https://rpcunbkstadgngqrjafp.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_7v_FIgTjWjJgtT1YHIAYSw_bRBmQjZO";
const SUPABASE_CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm";

async function getSupabaseClient() {
  if (window.HiddenRoomSupabase?.getClient) {
    return window.HiddenRoomSupabase.getClient();
  }

  if (window.__hiddenRoomSupabaseClient) {
    return window.__hiddenRoomSupabaseClient;
  }

  if (!window.__hiddenRoomSupabaseClientPromise) {
    window.__hiddenRoomSupabaseClientPromise = import(SUPABASE_CDN).then(({ createClient }) => {
      window.__hiddenRoomSupabaseClient = window.__hiddenRoomSupabaseClient
        || createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
      return window.__hiddenRoomSupabaseClient;
    });
  }

  return window.__hiddenRoomSupabaseClientPromise;
}

const supabase = await getSupabaseClient();

const crmController = createCrmController({
  supabase,
  getUser: () => state.user,
  showToast: (...args) => showToast(...args),
  navigate: (section) => navigate(section),
});

const workforceController = createWorkforceController({
  supabase,
  getUser: () => state.user,
  showToast: (...args) => showToast(...args),
  navigate: (section) => navigate(section),
});

const PROFILE_UPDATE_WHATSAPP = '5210000000000';
const SHARE_LOGIN_WHATSAPP_FALLBACK = '5210000000000';
const MEMBERSHIP_SUPPORT_WHATSAPP = '5215542881737';
const LOCAL_SCORE_SYNC_KEYS = ['dem00nz_best', 'gol_gana_record'];
const NOTIFICATIONS_ENABLED = true;
const ACTIVE_SECTION_STORAGE_KEY = 'hr_dashboard_active_section';
const ADMIN_TABLE_STORAGE_KEY = 'hr_dashboard_admin_table';
const DASHBOARD_PREFS_STORAGE_KEY = 'hr_dashboard_prefs';
const FINANCE_GOAL_DEFAULTS = { income: 0, profit: 0, hours: 0 };
const MEMBERSHIP_CANONICAL = 'MEMBRESÍA';
const MEMBERSHIP_WEEKLY_COST = 500;
const ERP_TYPE_OPTIONS = ['INGRESO', 'EGRESO'];
const ERP_STATUS_OPTIONS = ['sin apartado', 'apartado', 'saldado'];
const SERVICE_OPTIONS = [
  MEMBERSHIP_CANONICAL,
  'GRABACIÓN',
  'PRODUCCIÓN BÁSICA',
  'PRODUCCIÓN PREMIUM',
  'EP 3 CANCIONES',
  'DISTRIBUCIÓN',
  'PERSONALIZADO',
];
const TRANSACTION_CONCEPT_OPTIONS = [
  MEMBERSHIP_CANONICAL,
  'PAGO',
  'ABONO',
  'APARTADO',
  'SALDO',
  'RENTA DE ESTUDIO',
  'PERSONALIZADO',
];
const EVENT_FINANCE_CONCEPT_OPTIONS = ['VENUE APARTADO', 'VENUE LIQUIDACIÓN', 'FLYER', 'OTRO'];
const CLOUD_HIDDENROOM_URL = 'https://cloud.mysauth.com/';
const CLOUD_PUBLIC_HOSTS = new Set(['cloud.mysauth.com', 'cloud.hiddenroom.mx']);
const CLOUD_FUNCTION_BASE = `${SUPABASE_URL}/functions/v1`;
const INSTAGRAM_SCRAPER_URL = 'http://127.0.0.1:4317';
const INSTAGRAM_SCRAPER_STORAGE_KEY = 'hr_instagram_scraper_last_result';
const BEAT_STORE_CLOUD_PATH = '/beats_store';
const BEAT_AUDIO_ACCEPT = '.mp3,.wav,.m4a,.aac,.ogg,.flac,.aif,.aiff,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/x-wav,audio/aac,audio/ogg,audio/flac,audio/aiff';
const BEAT_AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac', 'aif', 'aiff']);
const CLOUD_PREVIEW_AUDIO_EXTENSIONS = new Set([...BEAT_AUDIO_EXTENSIONS, 'oga', 'opus']);

function normalizeCloudPath(path) {
  if (!path || path === '/') return '/';
  let normalized = String(path).replace(/\\/g, '/');
  normalized = normalized.replace(/\/+/g, '/');
  if (!normalized.startsWith('/')) normalized = `/${normalized}`;
  if (normalized !== '/' && normalized.endsWith('/')) normalized = normalized.slice(0, -1);
  return normalized;
}

async function getCloudAuthHeaders() {
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token;
  if (!token) {
    throw new Error('Sesión de Supabase no disponible');
  }
  return {
    Accept: 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function cloudApiFetch(url, options = {}) {
  const authHeaders = await getCloudAuthHeaders();
  const headers = { ...authHeaders, ...(options.headers || {}) };
  return fetch(url, { ...options, headers });
}

async function igFunctionFetch(functionName, payload) {
  const response = await cloudApiFetch(`${CLOUD_FUNCTION_BASE}/${functionName}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await response.json().catch(() => null) || {};
  if (!response.ok || body.ok === false) {
    throw new Error(body.error || `No se pudo completar la solicitud (${response.status})`);
  }
  return body;
}
async function igAnalyzeCommentsStream(payload) {
  const response = await cloudApiFetch(`${CLOUD_FUNCTION_BASE}/ig-analyze-comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, progress_stream: true }),
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || `No se pudo completar el analisis (${response.status})`);
  }
  if (!response.body) throw new Error('El navegador no pudo abrir el stream del analisis.');

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let result = null;

  const consumeLine = (line) => {
    if (!line.trim()) return;
    const event = JSON.parse(line);
    if (event.event === 'error') throw new Error(event.error || 'No se pudo analizar la publicacion.');
    if (event.event === 'complete') result = event.result;
  };

  while (true) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    lines.forEach(consumeLine);
    if (done) break;
  }
  if (buffer.trim()) consumeLine(buffer);
  if (!result?.ok) throw new Error(result?.error || 'El analisis termino sin devolver resultados.');
  return result;
}

async function listCloudFiles(path = state.erpCloud.currentPath) {
  const currentPath = normalizeCloudPath(path);
  const response = await cloudApiFetch(`${CLOUD_HIDDENROOM_URL.replace(/\/$/, '')}/api/files?path=${encodeURIComponent(currentPath)}`, {
    method: 'GET',
  });

  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.error || `No se pudieron obtener los archivos (${response.status})`);
  }

  const body = await response.json().catch(() => null) || {};

  // If a job is pending, return an empty normalized structure and mark pending
  if (body.status === 'pending') {
    return { path: currentPath, folders: [], files: [], pending: true };
  }

  // Support several response shapes: { result: { items: [...] } }, { items: [...] },
  // or already-normalized { path, folders, files }.
  let folders = [];
  let files = [];

  if (Array.isArray(body.folders) || Array.isArray(body.files)) {
    folders = Array.isArray(body.folders) ? body.folders : [];
    files = Array.isArray(body.files) ? body.files : [];
    return { path: body.path || currentPath, folders, files };
  }

  let items = null;
  if (body.result && Array.isArray(body.result.items)) items = body.result.items;
  else if (Array.isArray(body.items)) items = body.items;

  if (Array.isArray(items)) {
    for (const it of items) {
      const type = String(it.type || '').toLowerCase();
      if (type === 'folder' || (it.isDirectory || it.directory)) {
        folders.push(it.name || it.folderName || '');
      } else {
        files.push({
          name: it.name || it.fileName || '',
          type: it.type || it.mimeType || '',
          size: it.size || it.sizeText || '',
          modified: it.modified || it.mtime || '',
          url: it.url || '',
          privacy: it.privacy || 'private',
          share_url: it.share_url || it.shareUrl || null,
        });
      }
    }
    return { path: currentPath, folders, files };
  }

  // Fallback: return an empty normalized structure
  return { path: currentPath, folders: [], files: [] };
}

async function uploadCloudFile(file, targetPath = state.erpCloud.currentPath) {
  return uploadCloudFileToPath(file, targetPath);
}

async function uploadCloudFileToPath(file, targetPath = '/') {
  if (!file) return null;
  if (!Number.isFinite(file.size) || file.size <= 0) {
    throw new Error('El archivo esta vacio. Vuelve a exportarlo o elige otro archivo.');
  }
  const currentPath = normalizeCloudPath(targetPath);
  const response = await cloudApiFetch(`${CLOUD_HIDDENROOM_URL.replace(/\/$/, '')}/api/upload?path=${encodeURIComponent(currentPath)}`, {
    method: 'POST',
    headers: {
      'X-File-Name': encodeURIComponent(file.name),
      'Content-Type': file.type || 'application/octet-stream',
    },
    body: file,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.error || `No se pudo subir el archivo (${response.status})`);
  }

  const payload = await response.json().catch(() => ({}));
  return {
    ...payload,
    targetPath: currentPath,
    fileName: file.name,
    url: cloudUploadResultUrl(payload) || buildCloudFileFallbackUrl(currentPath, file.name),
  };
}

async function updateCloudFileSharing(pathValue, fileName, privacy) {
  const response = await cloudApiFetch(`${CLOUD_HIDDENROOM_URL.replace(/\/$/, '')}/api/file-sharing`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: normalizeCloudPath(pathValue), name: fileName, privacy }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body?.error || `No se pudo actualizar la privacidad (${response.status})`);
  return body;
}

async function createCloudFolder(folderName, basePath = state.erpCloud.currentPath) {
  return createCloudFolderAt(basePath, folderName);
}

async function createCloudFolderAt(basePath, folderName) {
  if (!folderName) return null;
  const response = await cloudApiFetch(`${CLOUD_HIDDENROOM_URL.replace(/\/$/, '')}/api/folders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      path: normalizeCloudPath(basePath),
      name: folderName.trim(),
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => null);
    const message = error?.error || `No se pudo crear la carpeta (${response.status})`;
    if (response.status === 409 || /exist|existe|already/i.test(message)) return { ok: true, existed: true };
    throw new Error(message);
  }

  return response.json();
}

async function ensureCloudFolderPath(path) {
  const normalized = normalizeCloudPath(path);
  if (normalized === '/') return;
  const segments = normalized.slice(1).split('/').filter(Boolean);
  let current = '/';
  for (const segment of segments) {
    await createCloudFolderAt(current, segment);
    current = normalizeCloudPath(current === '/' ? `/${segment}` : `${current}/${segment}`);
  }
}

function cloudUploadResultUrl(payload) {
  return payload?.url
    || payload?.public_url
    || payload?.publicUrl
    || payload?.file_url
    || payload?.fileUrl
    || payload?.result?.url
    || payload?.result?.public_url
    || payload?.result?.publicUrl
    || null;
}

function buildCloudFileFallbackUrl(path, fileName) {
  const safePath = normalizeCloudPath(path);
  const fullPath = safePath === '/' ? `/${fileName}` : `${safePath}/${fileName}`;
  return `${CLOUD_HIDDENROOM_URL.replace(/\/$/, '')}${fullPath.split('/').map(encodeURIComponent).join('/')}`;
}

function buildCloudFolderDownloadUrl(path, folderName) {
  const safePath = normalizeCloudPath(path);
  return CLOUD_HIDDENROOM_URL.replace(/\/$/, '') + '/api/download-folder?path=' + encodeURIComponent(safePath) + '&name=' + encodeURIComponent(String(folderName || '').trim());
}
function buildCloudDownloadUrl(path, fileName) {
  const safePath = normalizeCloudPath(path);
  const safeName = String(fileName || '').trim();
  return `${CLOUD_HIDDENROOM_URL.replace(/\/$/, '')}/api/download?path=${encodeURIComponent(safePath)}&name=${encodeURIComponent(safeName)}`;
}

async function deleteCloudFile(itemType, itemName) {
  const currentPath = normalizeCloudPath(state.erpCloud.currentPath);
  const response = await cloudApiFetch(`${CLOUD_HIDDENROOM_URL.replace(/\/$/, '')}/api/item?path=${encodeURIComponent(currentPath)}&type=${encodeURIComponent(itemType)}&name=${encodeURIComponent(itemName)}`, {
    method: 'DELETE',
  });

  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.error || `No se pudo eliminar el elemento (${response.status})`);
  }

  return response.json();
}

function copyCloudLink(url) {
  return url;
}

const FINANCE_STUDIO_SOURCES = [
  { value: 'IXT', label: 'Ixtapaluca' },
  { value: 'VC', label: 'Venustiano Carranza' },
  { value: '003', label: 'Los $antos' },
];
const SESSION_TYPE_OPTIONS = [
  { value: MEMBERSHIP_CANONICAL, label: MEMBERSHIP_CANONICAL, minutes: 120, cost: MEMBERSHIP_WEEKLY_COST },
  { value: 'GRABACIÓN', label: 'GRABACIÓN', minutes: 60, cost: 650 },
  { value: 'SESIÓN BÁSICA', label: 'SESIÓN BÁSICA', minutes: 90, cost: 1700 },
  { value: 'SESIÓN PREMIUM', label: 'SESIÓN PREMIUM', minutes: 150, cost: 3700 },
  { value: 'EP 3 CANCIONES', label: 'EP 3 CANCIONES', minutes: 0, cost: 9850 },
];


/* ================================================================
   Section 2  GLOBAL STATE
================================================================ */

const state = {
  /** @type {Object|null} Full public.users profile merged with auth user */
  user: null,

  /** @type {Object|null} Authenticated administrator kept separate during view-as */
  actualUser: null,

  /** @type {Object|null} Effective view-as context resolved from Supabase */
  viewAs: null,

  /**
   * @type {string[]}
   * Cumulative expanded roles, e.g. ['client','pr','collaborator']
   * Always derived from expandRoles(state.user.roles).
   */
  roles: [],

  /**
   * @type {string[]}
   * Permission keys from user_permissions table,
   * e.g. ['scrum.view', 'accounting.input']
   */
  permissions: [],

  /** Currently active section key */
  activeSection: 'overview',

  /** Active folder in the client downloads library, or null at the root. */
  clientDownloads: {
    selectedFolder: null,
    browser: null,
  },

  /** Fetched data cache, keyed by section */
  data: {},

  /** Notification items */
  notifications: [],

  /** Disabled after Supabase reports public.notifications is not available */
  notificationsAvailable: NOTIFICATIONS_ENABLED,

  /** Whether the sidebar is open on mobile */
  sidebarOpen: false,

  /** Monotonic render guard for async section transitions */
  renderToken: 0,

  /** Session may be stale when UI role and API/RLS responses disagree */
  sessionStale: false,

  /** Active timer for live infrastructure metrics */
  infrastructureRefreshTimer: null,
  erpCloud: {
    currentPath: '/',
  },
  instagramScraper: {
    comments: readInstagramScraperCache().comments,
    sourceUrl: readInstagramScraperCache().sourceUrl,
    expectedCount: readInstagramScraperCache().expectedCount,
    pagesFetched: readInstagramScraperCache().pagesFetched,
    source: readInstagramScraperCache().source,
    stoppedReason: readInstagramScraperCache().stoppedReason,
    isRunning: false,
    isHydrating: false,
    hasHydrated: false,
    error: '',
  },
};

/**
 * Immutable-ish state update.
 * @param {Partial<typeof state>} patch
 */
function setState(patch) {
  Object.assign(state, patch);
  if (Array.isArray(patch.roles)) {
    window.HiddenRoomNavigation?.setAdminLinksVisible(patch.roles.includes("admin"));
  }
}

function getCloudBreadcrumb(path) {
  const normalized = normalizeCloudPath(path);
  if (normalized === '/') return [{ name: 'Root', path: '/' }];
  const segments = normalized.slice(1).split('/');
  const result = [{ name: 'Root', path: '/' }];
  let current = '';
  for (const segment of segments) {
    current = `${current}/${segment}`;
    result.push({ name: segment, path: current });
  }
  return result;
}

function renderCloudBreadcrumb(path) {
  const items = getCloudBreadcrumb(path);
  return `
    <nav aria-label="Ruta actual" class="hr-stack hr-stack-sm">
      ${items.map((item, index) => `
        <button class="hr-btn" type="button" data-action="cloud-breadcrumb" data-path="${escapeHTML(item.path)}">
          ${escapeHTML(item.name)}
        </button>
        ${index < items.length - 1 ? '<span>/</span>' : ''}
      `).join('')}
    </nav>
  `;
}

function renderPortalResourceCard({
  kind = 'file',
  title = '',
  meta = '',
  count = '',
  action = '',
  tag = 'article',
  attributes = '',
} = {}) {
  const resourceKind = kind === 'folder' ? 'folder' : 'file';
  const element = tag === 'button' ? 'button' : 'article';
  const icon = resourceKind === 'folder' ? 'ph-folder-open' : 'ph-file';
  const buttonType = element === 'button' && !/\btype=/.test(attributes) ? ' type="button"' : '';

  return `
    <${element} class="hr-resource-card hr-resource-card--${resourceKind}"${buttonType}${attributes ? ` ${attributes}` : ''}>
      <span class="hr-resource-card__icon" aria-hidden="true"><i class="ph ${icon}"></i></span>
      <span class="hr-resource-card__body">
        <strong class="hr-resource-card__title">${escapeHTML(title)}</strong>
        ${meta ? `<span class="hr-resource-card__meta">${escapeHTML(meta)}</span>` : ''}
      </span>
      ${count ? `<span class="hr-resource-card__count">${escapeHTML(count)}</span>` : ''}
      ${action ? `<span class="hr-resource-card__actions">${action}</span>` : ''}
      ${resourceKind === 'folder' && !action ? '<i class="ph ph-caret-right hr-resource-card__arrow" aria-hidden="true"></i>' : ''}
    </${element}>
  `;
}

function renderCloudFolderList(node, currentPath) {
  const folders = Array.isArray(node && node.folders) ? node.folders : [];
  if (!folders.length) return `<p>No hay carpetas en esta ubicación.</p>`;

  return folders.map((folder) => renderPortalResourceCard({
    kind: 'folder',
    title: folder,
    meta: 'Carpeta',
    action: `
      <button class="hr-btn" type="button" data-action="cloud-open-folder" data-path="${escapeHTML(currentPath === '/' ? `/${folder}` : `${currentPath}/${folder}`)}">Abrir</button>
      <button class="hr-btn" type="button" data-action="cloud-delete-item" data-item-type="folder" data-item-name="${escapeHTML(folder)}">Eliminar</button>
    `,
  })).join('');
}

function renderCloudFileList(node, currentPath = state.erpCloud.currentPath) {
  const files = Array.isArray(node && node.files) ? node.files : [];
  if (!files.length) return `<p>No hay archivos en esta carpeta.</p>`;

  return files.map((file) => {
    const privacy = file.privacy || 'private';
    const shareControls = `<label class="db-field db-cloud-share-control"><span>Privacidad</span><select data-action="cloud-set-privacy" data-path="${escapeAttr(currentPath)}" data-item-name="${escapeAttr(file.name)}"><option value="private" ${privacy === 'private' ? 'selected' : ''}>Privado</option><option value="public" ${privacy === 'public' ? 'selected' : ''}>Público</option><option value="link" ${privacy === 'link' ? 'selected' : ''}>Cualquiera con el enlace</option></select></label>`;
    const shareActions = file.share_url ? `<div class="db-cloud-share-actions"><a class="hr-btn hr-btn--secondary" href="${escapeAttr(file.share_url)}" target="_blank" rel="noopener noreferrer">Vista previa</a><button class="hr-btn hr-btn--secondary" type="button" data-action="cloud-copy-link" data-url="${escapeAttr(file.share_url)}">Copiar enlace</button></div>` : '';
    return renderPortalResourceCard({
      kind: 'file',
      title: file.name,
      meta: `${file.type} · ${file.size} · ${file.modified}`,
      action: `${shareControls}${shareActions}<button class="hr-btn" type="button" data-action="cloud-delete-item" data-item-type="file" data-item-name="${escapeHTML(file.name)}">Eliminar</button>`,
    });
  }).join('');
}

/* ================================================================
   Section 3  ROLE ENGINE
   -------------------------------------------------------------
   Hierarchy (cumulative, bottom roles inherit all above):
     client = 1
     pr     = 2
     collaborator = 3
     partner = 4
     admin  = 5
================================================================ */

/** Ordered hierarchy - index = level (0-based, lower = less access) */
const ROLE_HIERARCHY = ['client', 'pr', 'collaborator', 'partner', 'admin'];

/**
 * Takes the raw roles string from public.users.roles (e.g. "client,pr" or
 * "collaborator") and returns the full cumulative set of roles the user has.
 *
 * Examples:
 *   expandRoles("admin")       -> ['client','pr','collaborator','partner','admin']
 *   expandRoles("collaborator") -> ['client','pr','collaborator']
 *   expandRoles("client,pr")   -> ['client','pr']   (already cumulative, safe)
 *   expandRoles("client")      -> ['client']
 *
 * @param {string|null|undefined} rawRoles  Value of public.users.roles field
 * @returns {string[]}
 */
function expandRoles(rawRoles) {
  if (!rawRoles) return ['client'];

  // Split in case the field already lists multiple roles
  const parts = rawRoles.split(',').map((r) => r.trim().toLowerCase()).filter(Boolean);

  // Find the highest role in the hierarchy
  let maxLevel = -1;
  for (const part of parts) {
    const level = ROLE_HIERARCHY.indexOf(part);
    if (level > maxLevel) maxLevel = level;
  }

  // Fallback to 'client' if nothing matched
  if (maxLevel < 0) maxLevel = 0;

  // Return all roles up to and including the highest
  return ROLE_HIERARCHY.slice(0, maxLevel + 1);
}

/**
 * Returns true if the user has the given role (cumulative - higher roles
 * automatically include all lower ones).
 * @param {string} role
 */
const hasRole = (role) => state.roles.includes(role);

/**
 * Returns true if the user has at least one of the given roles.
 * @param {string[]} roles
 */
const hasAnyRole = (roles) => roles.some(hasRole);

/**
 * Returns true if the user has all of the given roles.
 * @param {string[]} roles
 */
const hasAllRoles = (roles) => roles.every(hasRole);

/**
 * Returns true if the user has the given permission key.
 * Admins always pass every permission check.
 * @param {string} permission
 */
const hasPermission = (permission) =>
  hasRole('admin') || state.permissions.includes(permission);

/**
 * Returns true if the user has at least one of the given permission keys.
 * Admins always pass.
 * @param {string[]} permissions
 */
const hasAnyPermission = (permissions) =>
  hasRole('admin') || permissions.some((p) => state.permissions.includes(p));

/**
 * Returns true when the active user can mutate SCRUM tasks.
 */
const canEditScrum = (event = null) =>
  hasPermission('scrum.edit') && (hasRole('admin') || Boolean(event?.can_edit_scrum));

const canViewScrum = (event = null) =>
  hasAnyPermission(['scrum.view', 'scrum.edit'])
    && (hasRole('admin') || Boolean(event?.can_view_scrum || event?.can_edit_scrum));

/**
 * Shows sidebar nav groups whose data-role-gate the user satisfies.
 * Works with the cumulative role array in state.roles.
 */
function applyRoleGates() {
  const groups = document.querySelectorAll('[data-role-gate]');
  groups.forEach((group) => {
    const requiredRole = group.dataset.roleGate;
    group.hidden = !hasRole(requiredRole);
  });

  const permissionGroups = document.querySelectorAll('[data-permission-gate]');
  permissionGroups.forEach((group) => {
    const requiredPermission = group.dataset.permissionGate;
    group.hidden = !hasPermission(requiredPermission);
  });

  const permissionAnyGroups = document.querySelectorAll('[data-permission-any-gate]');
  permissionAnyGroups.forEach((group) => {
    const requiredPermissions = String(group.dataset.permissionAnyGate || '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    group.hidden = !hasAnyPermission(requiredPermissions);
  });
}


/* ================================================================
   Section 4  SECTION REGISTRY
   -------------------------------------------------------------
   Maps section key -> { label, roleRequired, render }
   roleRequired uses the cumulative hasRole() check.
   render() is always treated as async - may return a string or
   a Promise<string>. renderSection() awaits it either way.
================================================================ */

async function renderViewAs() {
  if (!hasRole('admin') || state.viewAs?.active) {
    return sectionShell('Administración', 'Ver como', 'title-view-as', `
      <p class="db-empty db-empty--error">Esta herramienta sólo está disponible en la vista propia del administrador.</p>
    `);
  }

  const users = await ensureUsersLoaded();
  const selectedId = window.HiddenRoomViewAs?.getSelection?.()?.userId || '';
  return sectionShell('Administración', 'Ver como', 'title-view-as', `
    <div class="db-card hr-card db-card--view-as">
      <div class="db-card__inner">
        <p class="db-section__summary">Selecciona un usuario para cargar el sitio con su perfil, roles y permisos reales.</p>
        <p class="db-note">La vista se mantiene en esta sesión del navegador. Las acciones de escritura quedan bloqueadas mientras observas otra cuenta.</p>
        <form data-form="view-as" class="db-inline-form">
          ${renderUserPicker('view_as_user_id', 'Usuario', selectedId, {
            valueField: 'id',
            users,
            limit: USER_PICKER_RENDER_LIMIT,
            placeholder: 'Buscar por nombre, usuario o correo',
            emptyLabel: 'No se encontraron usuarios.',
          })}
          <div class="db-form__actions">
            <button class="btn-primary" type="submit">Cargar vista</button>
            <button class="db-btn-secondary" type="button" data-action="view-as-cancel">Cancelar</button>
          </div>
        </form>
      </div>
    </div>
  `);
}

const SECTIONS = {

  /* -- CORE -------------------------------------------- */
  overview: {
    label: 'Inicio',
    roleRequired: null,
    render: renderOverview,
  },
  'account-settings': {
    label: 'Ajustes de Cuenta',
    roleRequired: null,
    render: renderAccountSettings,
  },

  /* -- CLIENT ------------------------------------------ */
  'client-downloads': {
    label: 'Descargas',
    roleRequired: 'client',
    render: renderClientDownloads,
  },
  'client-sessions': {
    label: 'Sesiones',
    roleRequired: 'client',
    render: renderClientSessions,
  },
  'client-transactions': {
    label: 'Transacciones',
    roleRequired: 'client',
    render: renderClientTransactions,
  },
  'client-contracts': {
    label: 'Contratos',
    roleRequired: 'client',
    render: renderClientContracts,
  },
  'client-membership': {
    label: 'Membresía',
    roleRequired: 'client',
    render: renderClientMembership,
  },
  'client-tickets': {
    label: 'Tickets de Evento',
    roleRequired: 'client',
    render: renderClientTickets,
  },
  'client-store': {
    label: 'Tienda Online',
    roleRequired: 'client',
    render: renderClientStore,
  },
  'client-rewards': {
    label: 'Premios',
    roleRequired: 'client',
    render: renderClientRewards,
  },

  /* -- COLLABORATOR ------------------------------------- */
  'collab-docs': {
    label: 'Documentos/Contratos',
    roleRequired: 'collaborator',
    render: renderCollabDocs,
  },
  'collab-finance': {
    label: 'Financiero',
    roleRequired: 'collaborator',
    render: renderCollabFinance,
  },
  'collab-tasks': {
    label: 'SCRUM / Tareas',
    roleRequired: 'collaborator',
    permissionAnyRequired: ['scrum.view', 'scrum.edit'],
    render: renderCollabTasks,
  },
  'collab-log': {
    label: 'Log de Actividad',
    roleRequired: 'collaborator',
    render: renderCollabLog,
  },

  /* -- RRPP (pr role) ----------------------------------- */
  'rrpp-contacts': {
    label: 'Boletos vendidos',
    roleRequired: 'pr',
    render: renderRrppContacts,
  },
  'rrpp-invitations': {
    label: 'Invitaciones',
    roleRequired: 'pr',
    render: renderRrppInvitations,
  },
  'rrpp-campaigns': {
    label: 'Campañas',
    roleRequired: 'pr',
    render: renderRrppCampaigns,
  },
  'rrpp-guestlist': {
    label: 'Lista de invitados',
    roleRequired: 'pr',
    render: renderRrppGuestlist,
  },
  'rrpp-benefits': {
    label: 'Beneficios',
    roleRequired: 'pr',
    render: renderRrppBenefits,
  },
  'rrpp-scrum': {
    label: 'SCRUM / Tareas',
    roleRequired: 'pr',
    permissionAnyRequired: ['scrum.view', 'scrum.edit'],
    render: () => renderCollabTasks('Embajador'),
  },

  /* -- ERP / ADMIN -------------------------------------- */
  'erp-finance': {
    label: 'Finanzas',
    roleRequired: 'admin',
    render: renderErpFinance,
  },
  'erp-ops': {
    label: 'Operaciones',
    roleRequired: 'admin',
    render: renderErpOps,
  },
  crm: {
    label: 'CRM Comercial',
    roleRequired: 'admin',
    render: crmController.render,
  },
  'ai-workforce': {
    label: 'AI Workforce',
    roleRequired: 'admin',
    render: workforceController.render,
  },
  'erp-csv-upload': {
    label: 'Subir CSV',
    permissionAnyRequired: ['erp.finance.input', 'erp.ops.input'],
    render: renderErpCsvUpload,
  },
  'erp-permissions': {
    label: 'Permisos',
    roleRequired: 'admin',
    render: renderErpPermissions,
  },
  'view-as': {
    label: 'Ver como',
    roleRequired: 'admin',
    render: renderViewAs,
  },
  'erp-auth-audit': {
    label: 'Auth / Registros',
    roleRequired: 'admin',
    render: renderErpAuthAudit,
  },
  'erp-infrastructure': {
    label: 'Servidor Mysauth',
    roleRequired: 'admin',
    render: renderErpInfrastructure,
  },
  'erp-cloud': {
    label: 'Cloud Hidden Room',
    roleRequired: 'admin',
    render: renderErpCloud,
  },
  'erp-ig-mention-rank': {
    label: 'Instagram Mention Rank',
    roleRequired: 'admin',
    render: renderErpInstagramMentionRank,
  },
  'erp-ig-benefits-audit': {
    label: 'IG Beneficios',
    roleRequired: 'admin',
    render: renderErpIgBenefitsAudit,
  },
  'erp-instagram-scraper': {
    label: 'Instagram Comments Scraper',
    roleRequired: 'admin',
    render: renderErpInstagramScraper,
  },
  'admin-table-editor': {
    label: 'BB.DD',
    roleRequired: 'admin',
    render: renderAdminTableEditor,
  },
  'admin-events': {
    label: 'Eventos',
    roleRequired: 'admin',
    render: renderAdminEvents,
  },
};

const PORTAL_NAV_GROUPS = [
  {
    key: 'system',
    title: 'Sistema',
    items: [
      { label: 'Inicio', section: 'overview', icon: 'grid' },
    ],
  },
  {
    key: 'client',
    title: 'Cliente',
    role: 'client',
    items: [
      { label: 'Membresía', section: 'client-membership', icon: 'star' },
      { label: 'Descargas', section: 'client-downloads', icon: 'download' },
      { label: 'Transacciones', section: 'client-transactions', icon: 'receipt' },
      { label: 'Premios', section: 'client-rewards', icon: 'gift' },
      { label: 'Sesiones', section: 'client-sessions', icon: 'calendar' },
      { label: 'Contratos', section: 'client-contracts', icon: 'doc' },
      { label: 'Tickets', section: 'client-tickets', icon: 'ticket' },
      { label: 'Tienda', section: 'client-store', icon: 'bag' },
      { label: 'Minijuegos', action: 'minigames', icon: 'grid' },
    ],
  },
  {
    key: 'collaborator',
    title: 'Colaborador',
    role: 'collaborator',
    items: [
      { label: 'Documentos/Contratos', section: 'collab-docs', icon: 'folder' },
      { label: 'Financiero', section: 'collab-finance', icon: 'receipt' },
      { label: 'SCRUM / Tareas', section: 'collab-tasks', icon: 'check', permissionAny: ['scrum.view', 'scrum.edit'] },
      { label: 'Actividad', section: 'collab-log', icon: 'activity' },
      { label: 'Boletera', href: '../tickets/', icon: 'ticket' },
    ],
  },
  {
    key: 'rrpp',
    title: 'Embajador / RRPP',
    role: 'pr',
    items: [
      { label: 'Boletos vendidos', section: 'rrpp-contacts', icon: 'users' },
      { label: 'Invitaciones', section: 'rrpp-invitations', icon: 'mail' },
      { label: 'Campañas', section: 'rrpp-campaigns', icon: 'broadcast' },
      { label: 'Lista de invitados', section: 'rrpp-guestlist', icon: 'list' },
      { label: 'Beneficios', section: 'rrpp-benefits', icon: 'gift' },
      { label: 'SCRUM / Tareas', section: 'rrpp-scrum', icon: 'check', permissionAny: ['scrum.view', 'scrum.edit'] },
    ],
  },
  {
    key: 'media',
    title: 'Media',
    permission: 'media.posts',
    items: [
      { label: 'Publicaciones', href: '../media/admin.html?view=posts', icon: 'doc' },
      { label: 'Crear publicación', href: '../media/admin.html?view=editor', icon: 'activity' },
      { label: 'Borradores', href: '../media/admin.html?view=drafts', icon: 'folder' },
    ],
  },
  {
    key: 'erp',
    title: 'ERP / Operaciones',
    permissionAny: ['erp.finance.input', 'erp.ops.input'],
    items: [
      { label: 'Finanzas', section: 'erp-finance', icon: 'chart' },
      { label: 'Operaciones', section: 'erp-ops', icon: 'settings' },
      { label: 'CRM Comercial', section: 'crm', icon: 'users' },
      { label: 'Subir CSV', section: 'erp-csv-upload', icon: 'doc' },
      { label: 'Permisos', section: 'erp-permissions', icon: 'users' },
      { label: 'Auth / Registros', section: 'erp-auth-audit', icon: 'activity' },
      { label: 'Servidor Mysauth', section: 'erp-infrastructure', icon: 'server' },
      { label: 'Cloud Hidden Room', section: 'erp-cloud', icon: 'cloud' },
      { label: 'Instagram Mention Rank', section: 'erp-ig-mention-rank', icon: 'chart' },
      { label: 'IG Beneficios', section: 'erp-ig-benefits-audit', icon: 'gift' },
      { label: 'Instagram Comments Scraper', section: 'erp-instagram-scraper', icon: 'activity' },
      { label: 'Boletera', href: '../tickets/', icon: 'ticket' },
      { label: 'BB.DD', section: 'admin-table-editor', icon: 'settings' },
    ],
  },
  {
    key: 'administration',
    title: 'Administración',
    role: 'admin',
    items: [
      { label: 'Eventos', section: 'admin-events', icon: 'calendar' },
      { label: 'AI Workforce', section: 'ai-workforce', icon: 'settings' },
      { label: 'Ver como', section: 'view-as', icon: 'users' },
    ],
  },
  {
    key: 'account',
    title: 'Cuenta',
    items: [
      { label: 'Perfil', action: 'profile', icon: 'users' },
      { label: 'Ajustes', section: 'account-settings', icon: 'settings' },
      { label: 'Cerrar sesión', action: 'logout', icon: 'settings', danger: true },
    ],
  },
];

const SCRUM_COLUMNS = [
  { key: 'todo', label: 'Todo' },
  { key: 'in_progress', label: 'En progreso' },
  { key: 'review', label: 'Revision' },
  { key: 'done', label: 'Hecho' },
];

const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const AVAILABLE_ROLES = ['client', 'pr', 'collaborator', 'partner', 'admin'];
const SECTION_LOADING_MIN_MS = 300;
const CLIENT_HOME_PREFS_PREFIX = 'hr_dashboard_client_home_v1_';
const CLIENT_HOME_SECTIONS = [
  {
    section: 'client-membership',
    label: 'Membresía',
    icon: 'star',
    defaultScore: 40,
    noveltyTerms: ['membres', 'ciclo', 'sesion', 'sesión'],
  },
  {
    section: 'client-downloads',
    label: 'Descargas',
    icon: 'download',
    defaultScore: 30,
    noveltyTerms: ['descarg', 'contenido', 'archivo', 'material'],
  },
  {
    section: 'client-transactions',
    label: 'Transacciones',
    icon: 'receipt',
    defaultScore: 20,
    noveltyTerms: ['transacc', 'pago', 'abono', 'saldo'],
  },
  {
    section: 'client-rewards',
    label: 'Premios',
    icon: 'gift',
    defaultScore: 10,
    noveltyTerms: ['premio', 'recompensa', 'punto', 'ranking'],
  },
];
const CLIENT_HOME_SECTION_KEYS = new Set(CLIENT_HOME_SECTIONS.map((item) => item.section));
const SUGGESTED_PERMISSIONS = [
  'Kairen AI',
  'cloud.upload',
  'beats.upload',
  'media.posts',
  'scrum.view',
  'scrum.edit',
  'erp.finance.input',
  'erp.ops.input',
  'rrpp.manage',
  'events.access',
  'tickets.view',
  'tickets.edit',
  'tickets.validate',
];

const EVENT_PERMISSION_FLAGS = [
  ['can_view', 'Ver Evento'],
  ['can_add_finance', 'Capturar Finanzas'],
  ['can_view_scrum', 'SCRUM View'],
  ['can_edit_scrum', 'Editar SCRUM'],
];

const EVENT_MOVEMENT_TYPES = [
  { value: 'income', label: 'Ingreso', sign: 1, legacyType: 'INGRESO' },
  { value: 'expense', label: 'Egreso', sign: -1, legacyType: 'EGRESO' },
  { value: 'investment_in', label: 'Inversión ingresada', sign: 1, legacyType: 'INVERSION INGRESADA' },
  { value: 'investment_return', label: 'Utilidad devuelta', sign: -1, legacyType: 'UTILIDAD DEVUELTA' },
  { value: 'counterparty_transfer', label: 'Entrega a favor', sign: 1, legacyType: 'ENTREGA A FAVOR' },
  { value: 'internal_absorption', label: 'Absorción interna', sign: 1, legacyType: 'ABSORCION INTERNA' },
  { value: 'adjustment', label: 'Ajuste', sign: 1, legacyType: 'AJUSTE' },
];

const EVENT_STATUS_OPTIONS = ['draft', 'active', 'closed', 'cancelled'];

const ADMIN_TABLE_FETCH_SIZE = 200;
const ADMIN_TABLE_INITIAL_ROW_LIMIT = 200;
const ADMIN_TABLE_RENDER_LIMIT = 200;
const USER_PICKER_RENDER_LIMIT = 120;
const ADMIN_TABLE_REMOTE_SEARCH_MIN_CHARS = 2;

const ADMIN_TABLE_SUMMARY_COLUMN_GROUPS = [
  ['type', 'movement_type', 'category', 'entity_type', 'role', 'status', 'release_mode'],
  ['username', 'display_name', 'email', 'user_id', 'from_user_id', 'to_user_id', 'owner_user_id'],
  ['date', 'movement_date', 'session_date', 'created_at', 'fecha_de_sesion', 'fecha_de_saldo', 'delivered_at', 'start_date', 'end_date', 'updated_at'],
  ['amount', 'price', 'cost', 'stock', 'quantity', 'weekly_price', 'saldo', 'participation_percent', 'sessions_per_week', 'membership_cycle_number'],
  ['hour', 'sc_end', 'time'],
];

const TABLE_EDITOR_CONFIG = {
  users: {
    label: 'Usuarios',
    primaryKey: 'id',
    select: 'id, user_id, display_name, email, whatsapp, avatar_url, username, occupations, ig_username, passline_tracking, roles, has_auth, old_id, temp_password',
    lockedFields: ['id', 'user_id', 'roles', 'has_auth', 'old_id', 'temp_password'],
    editableFields: ['user_id', 'display_name', 'email', 'whatsapp', 'avatar_url', 'username', 'occupations', 'ig_username', 'passline_tracking'],
    hiddenColumns: ['id', 'old_id', 'temp_password'],
    summaryFields: ['user_id', 'display_name', 'email', 'whatsapp', 'username', 'ig_username', 'passline_tracking', 'roles', 'has_auth'],
    pdfColumns: ['user_id', 'display_name', 'email', 'whatsapp', 'username', 'occupations', 'ig_username', 'passline_tracking', 'roles', 'has_auth'],
    pdfColumnLabels: {
      user_id: 'User ID',
      display_name: 'Nombre',
      email: 'Email',
      whatsapp: 'WhatsApp',
      username: 'Username',
      occupations: 'Ocupaciones',
      ig_username: 'Instagram',
      passline_tracking: 'Passline tracking',
      roles: 'Roles',
      has_auth: 'Auth',
    },
  },
  transactions: {
    label: 'Transacciones',
    primaryKey: 'id',
    select: 'id, user_id, type, concept, service, date, amount, via, username, id_trans, notes',
    defaultSort: { field: 'date', direction: 'desc' },
    lockedFields: ['id'],
    editableFields: ['user_id', 'type', 'concept', 'service', 'date', 'amount', 'via', 'username', 'id_trans', 'notes'],
    hiddenColumns: ['id'],
  },
  hr_transactions: {
    label: 'hr_transactions',
    primaryKey: 'id',
    select: 'id, event_id, event_key, movement_type, concept, amount, hidden_room_share, from_user_id, to_user_id, owner_user_id, owner_entity_id, payment_method, movement_date, notes, user_id, username, created_by_user_id, type, via, date',
    defaultSort: { field: 'movement_date', direction: 'desc' },
    lockedFields: ['id', 'created_by_user_id'],
    editableFields: ['event_id', 'event_key', 'movement_type', 'concept', 'amount', 'hidden_room_share', 'from_user_id', 'to_user_id', 'owner_user_id', 'owner_entity_id', 'payment_method', 'movement_date', 'notes', 'user_id', 'username', 'type', 'via', 'date'],
    hiddenColumns: ['id'],
  },
  sessions: {
    label: 'Sesiones',
    primaryKey: 'id',
    select: 'id, session_date, concept, user_id, status, type, notes, username, hour, sc_end, cost, promo',
    defaultSort: { field: 'session_date', direction: 'desc' },
    lockedFields: ['id'],
    editableFields: ['session_date', 'concept', 'user_id', 'status', 'type', 'notes', 'username', 'hour', 'sc_end', 'cost', 'promo'],
    hiddenColumns: ['id'],
  },
  scores: {
    label: 'Puntuaciones',
    primaryKey: 'id',
    select: 'id, created_at, game_id, user_id, username, type, amount',
    defaultSort: { field: 'created_at', direction: 'desc' },
    lockedFields: ['id', 'created_at'],
    editableFields: ['game_id', 'user_id', 'username', 'type', 'amount'],
    hiddenColumns: ['id'],
  },
  downloads: {
    label: 'Descargas',
    primaryKey: 'id',
    select: 'id, user_id, name, storage_path, notes, type, release_mode, membership_id, membership_delivery_id, membership_cycle_number',
    lockedFields: ['id'],
    editableFields: ['user_id', 'name', 'storage_path', 'notes', 'type', 'release_mode', 'membership_id', 'membership_delivery_id', 'membership_cycle_number'],
    hiddenColumns: ['id'],
    summaryFields: ['user_id', 'name', 'type', 'release_mode', 'notes'],
    pdfColumns: ['user_id', 'name', 'type', 'release_mode', 'notes'],
    pdfColumnLabels: {
      user_id: 'Usuario',
      name: 'Producto',
      type: 'Formato',
      release_mode: 'Origen',
      notes: 'Notas',
    },
  },
  store_products: {
    label: 'Beats a la venta',
    primaryKey: 'id',
    select: 'id, slug, name, description, category, price, currency, image_url, file_url, producer, stock, is_digital, is_active, featured, stripe_price_id, created_at, updated_at',
    defaultSort: { field: 'created_at', direction: 'desc' },
    lockedFields: ['id', 'created_at', 'updated_at'],
    editableFields: ['slug', 'name', 'description', 'category', 'price', 'currency', 'image_url', 'file_url', 'producer', 'stock', 'is_digital', 'is_active', 'featured', 'stripe_price_id'],
    hiddenColumns: ['id', 'updated_at'],
    rowFilter: (row) => String(row.category ?? '').toLowerCase() === 'beats',
    pdfColumnLabels: {
      category: 'tipo',
      created_at: 'fecha',
      price: 'cantidad',
      producer: 'productor',
    },
  },
  rewards: {
    label: 'Recompensas',
    primaryKey: 'id',
    select: 'id, user_id, concept',
    lockedFields: ['id'],
    editableFields: ['user_id', 'concept'],
    hiddenColumns: ['id'],
  },
  ig_contest: {
    label: 'IG Contest',
    primaryKey: 'id',
    select: 'id, concepto, user_id, ig_username, created_at',
    defaultSort: { field: 'created_at', direction: 'desc' },
    lockedFields: ['id', 'user_id', 'created_at'],
    editableFields: ['concepto', 'ig_username'],
    hiddenColumns: ['id'],
    summaryFields: ['concepto', 'ig_username', 'user_id', 'created_at'],
    pdfColumns: ['concepto', 'ig_username', 'user_id', 'created_at'],
    pdfColumnLabels: {
      concepto: 'Concepto',
      ig_username: 'Instagram',
      user_id: 'User ID',
      created_at: 'Creado',
    },
  },
  membership_dashboard: {
    label: 'Membresia',
    primaryKey: null,
    select: 'user_id, username, semana, fecha_de_sesion, estado, fecha_de_saldo, saldo, notas',
    defaultSort: { field: 'fecha_esperada', direction: 'desc' },
    lockedFields: ['user_id', 'username', 'display_name', 'email', 'semana', 'periodo', 'fecha_esperada', 'week_end', 'fecha_de_sesion', 'sesiones_usadas', 'estado', 'estado_operativo', 'fecha_de_saldo', 'saldo', 'notas', 'material_estimated_delivery', 'material_delivery_delay_weeks', 'material_delivery_delay_label', 'material_delivery_status'],
    editableFields: [],
    hiddenColumns: ['membership_id', 'display_name', 'email'],
    readOnly: true,
    pdfColumnLabels: {
      user_id: 'User ID',
      username: 'Username',
      semana: 'Semana',
      periodo: 'Periodo',
      fecha_esperada: 'Fecha esperada',
      week_end: 'Corte de pago',
      fecha_de_sesion: 'Fecha de sesion',
      sesiones_usadas: 'Sesiones usadas',
      estado: 'Estado',
      estado_operativo: 'Membresia',
      fecha_de_saldo: 'Fecha de saldo',
      saldo: 'Adeudo / crédito',
      notas: 'Notas',
      material_estimated_delivery: 'Entrega programada',
      material_delivery_delay_weeks: 'Atraso entrega',
      material_delivery_delay_label: 'Atraso entrega',
      material_delivery_status: 'Estado entrega',
    },
  },
  memberships: {
    label: 'Membresias',
    primaryKey: 'id',
    select: 'id, user_id, username, status, start_date, end_date, weekly_price, sessions_per_week, notes',
    defaultSort: { field: 'start_date', direction: 'desc' },
    lockedFields: ['id'],
    editableFields: ['user_id', 'username', 'status', 'start_date', 'end_date', 'weekly_price', 'sessions_per_week', 'notes'],
    hiddenColumns: ['id'],
  },
  membership_material_deliveries: {
    label: 'Entregas material',
    primaryKey: 'id',
    select: 'id, membership_id, user_id, cycle_number, delivered_at, notes, created_at',
    defaultSort: { field: 'delivered_at', direction: 'desc' },
    lockedFields: ['id', 'created_at'],
    editableFields: ['membership_id', 'user_id', 'cycle_number', 'delivered_at', 'notes'],
    hiddenColumns: ['id'],
  },
  events: {
    label: 'Eventos',
    primaryKey: 'id',
    select: 'id, event_key, name, event_date, venue, city, status, notes',
    defaultSort: { field: 'event_date', direction: 'desc' },
    lockedFields: ['id'],
    editableFields: ['event_key', 'name', 'event_date', 'venue', 'city', 'status', 'notes'],
    hiddenColumns: ['id'],
    hidden: true,
  },
  event_participations: {
    label: 'Participaciones de evento',
    primaryKey: 'id',
    select: 'id, event_id, user_id, participation_percent, role, notes, created_at',
    defaultSort: { field: 'created_at', direction: 'desc' },
    lockedFields: ['id', 'created_at'],
    editableFields: ['event_id', 'user_id', 'participation_percent', 'role', 'notes'],
    hiddenColumns: ['id'],
    hidden: true,
  },
  participants: {
    label: 'Participantes',
    primaryKey: 'id',
    select: 'id, user_id, role, status, notes, created_at',
    defaultSort: { field: 'created_at', direction: 'desc' },
    lockedFields: ['id', 'created_at'],
    editableFields: ['user_id', 'role', 'status', 'notes'],
    hiddenColumns: ['id'],
  },
  finance_entities: {
    label: 'Entidades financieras',
    primaryKey: 'id',
    select: 'id, entity_key, name, entity_type, status, notes, created_at',
    defaultSort: { field: 'name', direction: 'asc' },
    lockedFields: ['id', 'created_at'],
    editableFields: ['entity_key', 'name', 'entity_type', 'status', 'notes'],
    hiddenColumns: ['id'],
  },
  payment_methods: {
    label: 'Metodos de pago',
    primaryKey: 'id',
    select: 'id, key, name, status, sort_order, created_at',
    defaultSort: { field: 'sort_order', direction: 'asc' },
    lockedFields: ['id', 'created_at'],
    editableFields: ['key', 'name', 'status', 'sort_order'],
    hiddenColumns: ['id'],
    summaryFields: ['key', 'name', 'status', 'sort_order'],
    pdfColumns: ['key', 'name', 'status', 'sort_order'],
    pdfColumnLabels: { key: 'Clave', name: 'Nombre', status: 'Status', sort_order: 'Orden' },
  },
  services: {
    label: 'Servicios',
    primaryKey: 'id',
    select: 'id, key, name, status, sort_order, show_in_finance, show_in_session, session_cost, session_minutes, created_at',
    defaultSort: { field: 'sort_order', direction: 'asc' },
    lockedFields: ['id', 'created_at'],
    editableFields: ['key', 'name', 'status', 'sort_order', 'show_in_finance', 'show_in_session', 'session_cost', 'session_minutes'],
    hiddenColumns: ['id'],
    summaryFields: ['key', 'name', 'status', 'sort_order', 'show_in_finance', 'show_in_session', 'session_cost', 'session_minutes'],
    pdfColumns: ['key', 'name', 'status', 'sort_order', 'show_in_finance', 'show_in_session', 'session_cost', 'session_minutes'],
    pdfColumnLabels: { key: 'Clave', name: 'Nombre', status: 'Status', sort_order: 'Orden', show_in_finance: 'Finanzas', show_in_session: 'Sesion', session_cost: 'Costo sesion', session_minutes: 'Minutos sesion' },
  },
};

async function fetchAllTableEditorRows(tableName, select, defaultSort = null, options = {}) {
  const rows = [];
  const maxRows = Number.isFinite(options.maxRows) ? Math.max(1, Number(options.maxRows)) : Infinity;
  let from = 0;

  while (rows.length < maxRows) {
    const remaining = maxRows - rows.length;
    const pageSize = Math.min(ADMIN_TABLE_FETCH_SIZE, remaining);
    let query = supabase
      .from(tableName)
      .select(select)
      .range(from, from + pageSize - 1);

    if (options.searchQuery && options.config) {
      query = applyAdminTableRemoteSearch(query, tableName, options.config, options.searchQuery);
    }

    if (defaultSort?.field) {
      query = query.order(defaultSort.field, { ascending: defaultSort.direction !== 'desc' });
    }

    const { data, error } = await query;

    if (error) throw error;

    rows.push(...(data ?? []));

    if (!data || data.length < pageSize) break;
    from += pageSize;
  }

  return rows;
}

async function ensureMembershipDashboardUsersLoaded() {
  if (Array.isArray(state.data.membershipDashboardUsers)) {
    return state.data.membershipDashboardUsers;
  }

  const usersResult = await fetchAllTableEditorRows(
    'users',
    'id, user_id, display_name, email, username',
    { field: 'display_name', direction: 'asc' }
  );
  state.data.membershipDashboardUsers = uniqueUsers(usersResult ?? [])
    .filter((user) => String(user.user_id ?? '').trim());
  return state.data.membershipDashboardUsers;
}

function resolveMembershipDashboardUserId(value, users = []) {
  const requestedValue = String(value || '').trim();
  if (!requestedValue) return '';

  const exactUser = users.find((user) => String(user.user_id ?? '') === requestedValue);
  // Reject stale free-text or cross-table filters; this state may only hold a selected user_id.
  return exactUser ? requestedValue : '';
}

async function fetchComputedMembershipDashboardRows(selectedUserId = '') {
  const users = await ensureMembershipDashboardUsersLoaded();
  const userId = resolveMembershipDashboardUserId(selectedUserId, users);
  state.data.membershipDashboardSelectedUserId = userId;
  if (!userId) return [];

  const [membershipsResult, sessionsResult, transactionsResult, materialDeliveriesResult] = await Promise.all([
    supabase
      .from('memberships')
      .select('id, user_id, username, status, start_date, end_date, weekly_price, sessions_per_week, notes')
      .eq('user_id', userId)
      .order('start_date', { ascending: true }),
    supabase
      .from('sessions')
      .select('id, user_id, username, session_date, concept, status, type, notes, hour, sc_end, cost, promo')
      .eq('user_id', userId)
      .order('session_date', { ascending: true }),
    supabase
      .from('transactions')
      .select('id, user_id, type, concept, service, date, amount, via, username, id_trans, notes')
      .eq('user_id', userId)
      .order('date', { ascending: true }),
    fetchMembershipMaterialDeliveries(userId),
  ]);

  const loadError = membershipsResult.error || sessionsResult.error || transactionsResult.error;
  if (loadError) throw loadError;

  const usersByUserId = new Map(users
    .filter((user) => user.user_id)
    .map((user) => [String(user.user_id), user]));

  return buildMembershipRows(
    membershipsResult.data ?? [],
    sessionsResult.data ?? [],
    transactionsResult.data ?? [],
    materialDeliveriesResult ?? []
  ).map((row) => {
    const user = usersByUserId.get(String(row.user_id ?? ''));
    return {
      ...row,
      display_name: user?.display_name ?? row.username ?? null,
      email: user?.email ?? null,
      username: row.username ?? user?.username ?? null,
    };
  });
}

async function fetchMembershipMaterialDeliveries(userId = null) {
  try {
    let query = supabase
      .from('membership_material_deliveries')
      .select('id, membership_id, user_id, cycle_number, delivered_at, notes, created_at')
      .order('delivered_at', { ascending: true });

    if (userId) query = query.eq('user_id', userId);

    const { data, error } = await query;
    if (error) throw error;
    return data ?? [];
  } catch (error) {
    console.info('[HR] membership material deliveries unavailable:', error?.message ?? error);
    return [];
  }
}

function sortTableEditorRows(rows, field, direction = 'asc') {
  const multiplier = direction === 'desc' ? -1 : 1;

  return [...rows].sort((a, b) => {
    const left = normalizeTableSortValue(a?.[field]);
    const right = normalizeTableSortValue(b?.[field]);

    if (left.empty && right.empty) return 0;
    if (left.empty) return 1;
    if (right.empty) return -1;

    if (left.type === 'number' && right.type === 'number') {
      return (left.value - right.value) * multiplier;
    }

    return String(left.value).localeCompare(String(right.value), 'es', {
      numeric: true,
      sensitivity: 'base',
    }) * multiplier;
  });
}

function getTableSort(tableId, fallbackField = '', fallbackDirection = 'asc') {
  const sorts = state.data.tableSorts ?? {};
  return sorts[tableId] ?? { field: fallbackField, direction: fallbackDirection };
}

function isDateSortField(field) {
  return /(^|_)(date|fecha)(_de)?|date$|fecha$|_at$/i.test(String(field ?? ''));
}

function setTableSort(tableId, field) {
  const current = getTableSort(tableId);
  const direction = current.field === field
    ? (current.direction === 'asc' ? 'desc' : 'asc')
    : (isDateSortField(field) ? 'desc' : 'asc');
  state.data.tableSorts = {
    ...(state.data.tableSorts ?? {}),
    [tableId]: { field, direction },
  };
}

function sortRowsByColumn(rows, field, direction = 'asc') {
  if (!field) return rows ?? [];
  return sortTableEditorRows(rows ?? [], field, direction);
}

function readDashboardPrefs() {
  try {
    return JSON.parse(localStorage.getItem(DASHBOARD_PREFS_STORAGE_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function writeDashboardPrefs(patch = {}) {
  try {
    localStorage.setItem(DASHBOARD_PREFS_STORAGE_KEY, JSON.stringify({
      ...readDashboardPrefs(),
      ...patch,
    }));
  } catch {
    // localStorage can fail in private or restricted contexts; memory still works.
  }
}

function isClientOnlyUser() {
  return state.roles.length === 1 && state.roles[0] === 'client';
}

function clientHomeStorageKey() {
  const userKey = String(state.user?.id || state.user?.user_id || 'current').trim();
  return CLIENT_HOME_PREFS_PREFIX + userKey;
}

function readClientHomePrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(clientHomeStorageKey()) || '{}');
    return {
      visits: raw?.visits && typeof raw.visits === 'object' ? raw.visits : {},
      lastVisitedAt: raw?.lastVisitedAt && typeof raw.lastVisitedAt === 'object' ? raw.lastVisitedAt : {},
    };
  } catch {
    return { visits: {}, lastVisitedAt: {} };
  }
}

function writeClientHomePrefs(prefs) {
  try {
    localStorage.setItem(clientHomeStorageKey(), JSON.stringify(prefs));
  } catch {
    // localStorage can fail in private or restricted contexts; keep the current view usable.
  }
}

function recordClientSectionVisit(sectionKey) {
  if (!isClientOnlyUser() || !CLIENT_HOME_SECTION_KEYS.has(sectionKey)) return;
  const prefs = readClientHomePrefs();
  prefs.visits[sectionKey] = Math.max(0, Number(prefs.visits[sectionKey] || 0)) + 1;
  prefs.lastVisitedAt[sectionKey] = Date.now();
  writeClientHomePrefs(prefs);
}

function normalizeClientHomeSignalText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function getClientHomeRanking() {
  const prefs = readClientHomePrefs();
  const notifications = Array.isArray(state.notifications) ? state.notifications : [];

  return CLIENT_HOME_SECTIONS
    .map((item, defaultIndex) => {
      const visits = Math.max(0, Number(prefs.visits[item.section] || 0));
      const hasNews = notifications.some((notification) => {
        if (notification?.read) return false;
        const message = normalizeClientHomeSignalText(notification.message);
        return item.noveltyTerms.some((term) => message.includes(normalizeClientHomeSignalText(term)));
      });

      return {
        ...item,
        defaultIndex,
        visits,
        hasNews,
        score: item.defaultScore + visits * 10 + (hasNews ? 100 : 0),
      };
    })
    .sort((left, right) => right.score - left.score || left.defaultIndex - right.defaultIndex);
}
function persistedDataValue(key, fallback = '') {
  if (state.data[key] !== undefined) return state.data[key];
  const stored = readDashboardPrefs()[key];
  return stored !== undefined ? stored : fallback;
}

function setPersistedDataValue(key, value) {
  state.data[key] = value;
  writeDashboardPrefs({ [key]: value });
  return value;
}

function tableSearchStorageKey(inputOrId) {
  if (!inputOrId) return '';
  if (typeof inputOrId === 'string') return inputOrId;
  return inputOrId.dataset.adminTableName || inputOrId.dataset.tableTarget || '';
}

function tableSearchFor(inputOrId) {
  const key = tableSearchStorageKey(inputOrId);
  if (!key) return '';
  if (state.data.tableSearches?.[key] !== undefined) return state.data.tableSearches[key];
  return readDashboardPrefs().tableSearches?.[key] ?? '';
}

function setTableSearch(inputOrId, query) {
  const key = tableSearchStorageKey(inputOrId);
  if (!key) return;
  state.data.tableSearches = {
    ...(state.data.tableSearches ?? {}),
    [key]: query,
  };
  writeDashboardPrefs({
    tableSearches: {
      ...(readDashboardPrefs().tableSearches ?? {}),
      [key]: query,
    },
  });
}

function adminTableSearchFor(tableName) {
  return state.data.adminTableSearches?.[tableName] ?? tableSearchFor(tableName);
}

function normalizeAdminTableName(tableName) {
  return TABLE_EDITOR_CONFIG[tableName] && !TABLE_EDITOR_CONFIG[tableName].hidden ? tableName : 'users';
}

function readStoredAdminTableName() {
  try {
    return normalizeAdminTableName(localStorage.getItem(ADMIN_TABLE_STORAGE_KEY));
  } catch {
    return 'users';
  }
}

function setAdminTableName(tableName) {
  const normalized = normalizeAdminTableName(tableName);
  state.data.adminTableName = normalized;
  try {
    localStorage.setItem(ADMIN_TABLE_STORAGE_KEY, normalized);
  } catch {
    // Ignore storage failures; in-memory state still updates.
  }
  return normalized;
}

function setAdminTableSearch(tableName, query) {
  state.data.adminTableSearches = {
    ...(state.data.adminTableSearches ?? {}),
    [tableName]: query,
  };
  setTableSearch(tableName, query);
}

function isSessionStaleError(error) {
  const text = [
    error?.message,
    error?.details,
    error?.hint,
    error?.code,
  ].filter(Boolean).join(' ').toLowerCase();

  return /jwt|token|expired|permission denied|row-level security|rls|invalid claim|not authorized|unauthorized/.test(text);
}

function persistAdminTableSearchFromDOM(tableName = state.data.adminTableName || readStoredAdminTableName()) {
  const input = [...document.querySelectorAll('[data-table-search]')]
    .find((item) => item.dataset.adminTableName === tableName);
  if (input) setAdminTableSearch(tableName, input.value.trim());
}

function restorePersistedTableSearches(root = document) {
  root.querySelectorAll('[data-table-search]').forEach((input) => {
    const query = tableSearchFor(input);
    if (!query) return;
    input.value = query;
    filterTableRows(input);
  });
}

function rowMatchesSearch(row, columns, query) {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return true;

  const searchable = columns
    .map((field) => row?.[field])
    .filter((value) => value !== null && value !== undefined)
    .join(' ');

  return normalizeSearchText(searchable).includes(normalizedQuery);
}

function adminTableRemoteSearchColumns(tableName, config) {
  const preferred = [
    'display_name',
    'username',
    'email',
    'user_id',
    'concept',
    'service',
    'notes',
    'name',
    'event_key',
    'storage_path',
    'id_trans',
  ];
  const allowed = new Set([...(config.lockedFields ?? []), ...(config.editableFields ?? [])]);
  return preferred.filter((field) => allowed.has(field));
}

function applyAdminTableRemoteSearch(query, tableName, config, searchQuery) {
  const normalized = normalizeSearchText(searchQuery);
  if (!normalized || normalized.length < ADMIN_TABLE_REMOTE_SEARCH_MIN_CHARS || tableName === 'membership_dashboard') {
    return query;
  }

  const columns = adminTableRemoteSearchColumns(tableName, config);
  if (!columns.length) return query;

  const escaped = String(searchQuery).replace(/[%*]/g, '').trim();
  if (!escaped) return query;

  return query.or(columns.map((field) => `${field}.ilike.%${escaped}%`).join(','));
}

function renderSortableHeader(tableId, field, label, activeSort) {
  const isActive = activeSort?.field === field;
  const nextDirection = isActive && activeSort.direction === 'asc' ? 'desc' : 'asc';
  const glyph = isActive ? (activeSort.direction === 'asc' ? '↑' : '↓') : '↕';

  return `
    <th scope="col">
      <button
        class="db-table-sort"
        type="button"
        data-action="table-sort"
        data-table-id="${escapeAttr(tableId)}"
        data-sort-field="${escapeAttr(field)}"
        aria-label="Ordenar ${escapeAttr(label)} ${nextDirection === 'asc' ? 'ascendente' : 'descendente'}"
      >
        <span>${escapeHTML(label)}</span>
        <span aria-hidden="true">${glyph}</span>
      </button>
    </th>
  `;
}

function normalizeTableSortValue(value) {
  if (value === null || value === undefined || value === '') {
    return { empty: true, type: 'string', value: '' };
  }

  const raw = String(value).trim();
  const numeric = Number(raw);
  if (raw !== '' && Number.isFinite(numeric)) {
    return { empty: false, type: 'number', value: numeric };
  }

  const timestamp = Date.parse(raw);
  if (Number.isFinite(timestamp) && /\d{4}-\d{2}-\d{2}/.test(raw)) {
    return { empty: false, type: 'number', value: timestamp };
  }

  return { empty: false, type: 'string', value: raw };
}

function uniqueUsers(users) {
  const seen = new Set();
  return (users ?? []).filter((user) => {
    const key = String(user?.user_id ?? user?.id ?? '').trim();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function normalizeSearchText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}
function normalizePhoneForMatch(value) {
  return String(value ?? '').replace(/[^0-9+]/g, '').trim();
}

function normalizeOccupationsValue(value) {
  const source = Array.isArray(value) ? value : String(value ?? '').split(',');
  const occupations = source.map((item) => String(item ?? '').trim()).filter(Boolean);
  return occupations.length ? occupations : ['Comunidad'];
}

function displayOccupationsValue(value) {
  return normalizeOccupationsValue(value).join(', ');
}

function normalizePasslineTrackingValue(value) {
  const source = Array.isArray(value) ? value : String(value ?? '').split(',');
  return source.map((item) => String(item ?? '').trim()).filter(Boolean);
}

function displayPasslineTrackingValue(value) {
  return normalizePasslineTrackingValue(value).join(', ');
}

function buildPasslineTrackingIndex(users = []) {
  const index = new Map();
  const ambiguous = new Set();
  users.forEach((user) => {
    if (!user?.user_id) return;
    normalizePasslineTrackingValue(user.passline_tracking).forEach((alias) => {
      const key = normalizeSearchText(alias);
      if (!key) return;
      const existing = index.get(key);
      if (existing && existing !== user.user_id) {
        ambiguous.add(key);
        return;
      }
      index.set(key, user.user_id);
    });
  });
  ambiguous.forEach((key) => index.delete(key));
  return index;
}

function applyPasslineTracking(row, trackingIndex = new Map()) {
  if (row.user_id) return row;
  const key = normalizeSearchText(row.buyer_name);
  const userId = key ? trackingIndex.get(key) : null;
  return userId ? { ...row, user_id: userId } : row;
}

function renderUserMergeDuplicateAlerts(mode = 'email') {
  const labels = { email: 'Email', name: 'Nombre', whatsapp: 'WhatsApp' };
  const groups = new Map();
  (state.data.users ?? []).forEach((user) => {
    const rawKey = mode === 'name'
      ? (user.display_name || user.username || '')
      : mode === 'whatsapp'
        ? user.whatsapp
        : user.email;
    const key = mode === 'whatsapp' ? normalizePhoneForMatch(rawKey) : normalizeSearchText(rawKey);
    if (!key) return;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(user);
  });

  const duplicates = [...groups.values()].filter((items) => items.length > 1).slice(0, 8);
  const rows = duplicates.map((items) => {
    const title = mode === 'whatsapp'
      ? normalizePhoneForMatch(items[0].whatsapp)
      : mode === 'name'
        ? (items[0].display_name || items[0].username || 'Sin nombre')
        : (items[0].email || 'Sin email');
    const detail = items.map((user) => `${user.display_name || user.username || user.email || 'Usuario'} - ${user.user_id ?? '-'} - ${user.email ?? 'sin email'} - ${user.whatsapp ?? 'sin WhatsApp'}`).join(' | ');
    return `<li><strong>${escapeHTML(title)}</strong><br><small>${escapeHTML(detail)}</small></li>`;
  }).join('');

  return `
    <div class="db-field">
      <span>Detectar posibles duplicados por</span>
      <select data-action="merge-duplicate-mode" aria-label="Detectar duplicados por">
        ${optionHTML('email', 'Email', mode)}
        ${optionHTML('name', 'Nombre', mode)}
        ${optionHTML('whatsapp', 'WhatsApp', mode)}
      </select>
      <small class="db-field__hint">Email es la senal mas importante. Nombre y WhatsApp son alertas operativas, no fusion automatica.</small>
    </div>
    <div class="db-empty">
      <strong>Posibles mismas personas por ${escapeHTML(labels[mode] || 'Email')}</strong>
      ${duplicates.length ? `<ul>${rows}</ul>` : '<p>Sin duplicados detectados con este criterio.</p>'}
    </div>
  `;
}

const userLabel = (userId) => {
  const user = (state.data.users ?? []).find((u) => String(u.user_id) === String(userId));
  if (!user) return userId ? 'Usuario seleccionado' : 'Sin asignar';
  return user.display_name || user.username || user.email || 'Usuario sin nombre';
};

const usernameLabel = (user) => user?.username ? `@${user.username}` : '@sin_username';

function currentUserAuditFields() {
  return {
    created_by: state.user?.id ?? null,
    created_by_user_id: state.user?.user_id ?? null,
    created_by_username: state.user?.username ?? state.user?.display_name ?? state.user?.email ?? null,
  };
}

async function ensureCurrentUserOperationalId(authUser, profile = null) {
  if (profile?.user_id) return profile;
  if (!authUser?.id) return profile;

  try {
    const { data: ensuredUserId, error: ensureError } = await supabase.rpc('ensure_my_user_id');
    if (ensureError) {
      console.info('[HR] ensure user_id skipped:', ensureError.message);
      return profile;
    }

    if (!ensuredUserId) return profile;

    const { data: freshProfile, error: freshError } = await supabase
      .from('users')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle();

    if (freshError) {
      console.info('[HR] profile refresh after user_id skipped:', freshError.message);
      return { ...(profile ?? {}), id: authUser.id, user_id: ensuredUserId };
    }

    return freshProfile ?? { ...(profile ?? {}), id: authUser.id, user_id: ensuredUserId };
  } catch (err) {
    console.info('[HR] ensure user_id failed:', err?.message ?? err);
    return profile;
  }
}

async function syncLocalStorageRecords() {
  if (state.viewAs?.active) return;
  if (!state.user?.user_id) {
    const profile = await ensureCurrentUserOperationalId(state.user, state.user);
    if (profile?.user_id) {
      state.user = { ...state.user, ...profile };
    }
  }

  if (!state.user?.user_id) return;

  for (const key of LOCAL_SCORE_SYNC_KEYS) {
    try {
      const raw = localStorage.getItem(key);
      const amount = Number(raw || 0);
      if (!Number.isFinite(amount) || amount <= 0) continue;

      const gameId = key === 'dem00nz_best'
        ? 'flappy-nero'
        : key === 'gol_gana_record'
          ? 'gol-gana'
          : key.replace(/_best$/, '');

      const { data: existing, error: fetchError } = await supabase
        .from('scores')
        .select('id, amount')
        .eq('user_id', state.user.user_id)
        .eq('game_id', gameId)
        .eq('type', 'record')
        .order('amount', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (fetchError) {
        console.info('[HR] local score sync fetch skipped:', fetchError.message);
        continue;
      }

      const remoteAmount = Number(existing?.amount || 0);
      if (remoteAmount >= amount) {
        localStorage.setItem(`${key}_synced`, raw);
        continue;
      }

      const payload = {
        user_id: state.user.user_id,
        game_id: gameId,
        type: 'record',
        amount,
        username: state.user.username ?? state.user.display_name ?? state.user.email ?? null,
      };

      const { error: saveError } = existing?.id
        ? await supabase.from('scores').update({ amount }).eq('id', existing.id)
        : await supabase.from('scores').insert(payload);

      if (saveError) {
        console.info('[HR] local score sync save skipped:', saveError.message);
        continue;
      }

      localStorage.setItem(`${key}_synced`, raw);
    } catch (err) {
      console.info('[HR] local score sync skipped:', err?.message ?? err);
      continue;
    }
  }
}


/* ================================================================
   Section 5  SESSION BOOTSTRAP
   -------------------------------------------------------------
   Auth flow:
     1. supabase.auth.getUser()  -> auth user (auth.users.id)
     2. public.users WHERE id = auth.id  -> full profile
     3. public.users.user_id  -> internal operational ID used in
        transactions / sessions / downloads / contracts / scores
     4. user_permissions WHERE user_id = auth.id  -> permission keys
================================================================ */

/**
 * Loads session from Supabase auth, fetches the public profile and
 * permissions, expands roles cumulatively.
 * @returns {Promise<{user:Object, roles:string[], permissions:string[]}|null>}
 */
async function bootstrapSession() {
  try {
    const { data: { user: authUser } } = await supabase.auth.getUser();

    if (!authUser) return null;

    // Fetch public profile - join key is public.users.id = auth.users.id
    const { data: profile, error: profileError } = await supabase
      .from('users')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle();

    if (profileError) {
      console.error('[HR] bootstrapSession: could not fetch profile', profileError);
    }

    const resolvedProfile = await ensureCurrentUserOperationalId(authUser, profile);

    // Merge auth user as fallback so email/id are always available
    const actualUser = resolvedProfile ? { ...authUser, ...resolvedProfile } : authUser;
    const viewAsContext = await window.HiddenRoomViewAs?.resolveForAdmin?.(
      supabase,
      authUser,
      resolvedProfile,
    );
    const effectiveProfile = viewAsContext?.active ? viewAsContext.profile : resolvedProfile;
    const mergedUser = viewAsContext?.active
      ? { ...viewAsContext.user, ...effectiveProfile }
      : actualUser;

    // Expand roles cumulatively from public.users.roles field
    const roles = expandRoles(mergedUser.roles);

    // Fetch granular permissions from user_permissions
    // user_permissions.user_id references auth.users.id (same as public.users.id)
    const { data: permRows, error: permError } = viewAsContext?.active
      ? { data: (viewAsContext.permissions || []).map((permission_key) => ({ permission_key })), error: null }
      : await supabase
        .from('user_permissions')
        .select('permission_key')
        .eq('user_id', authUser.id);

    if (permError) {
      console.error('[HR] bootstrapSession: could not fetch permissions', permError);
    }

    const permissions = (permRows ?? []).map((r) => r.permission_key);

    return {
      user: mergedUser,
      actualUser,
      viewAs: viewAsContext || null,
      roles,
      permissions,
    };

  } catch (err) {
    console.error('[HR] bootstrapSession: unexpected error', err);
    return null;
  }
}


/* ================================================================
   Section 6  ROUTER
   -------------------------------------------------------------
   navigate() is sync: updates state + sidebar immediately, then
   calls renderSection() which is async and awaits render().
================================================================ */

/**
 * Navigate to a section by key.
 * @param {string} sectionKey
 */
function navigate(sectionKey) {
  const section = SECTIONS[sectionKey];

  if (!section) {
    console.warn(`[HR] Unknown section: ${sectionKey}`);
    return;
  }

  // Permission guard - uses cumulative hasRole()
  if (section.roleRequired && !hasRole(section.roleRequired)) {
    showToast('Acceso no autorizado para este módulo.', 'error');
    return;
  }

  if (section.permissionRequired && !hasPermission(section.permissionRequired)) {
    showToast('No tienes permiso para ver este modulo.', 'error');
    return;
  }

  if (section.permissionAnyRequired && !hasAnyPermission(section.permissionAnyRequired)) {
    showToast('No tienes permiso para ver este modulo.', 'error');
    return;
  }

  if (isClientOnlyUser() && CLIENT_HOME_SECTION_KEYS.has(sectionKey)) {
    recordClientSectionVisit(sectionKey);
  }

  setState({ activeSection: sectionKey });
  refreshClientOnlyBottomNav();
  persistActiveSection(sectionKey);
  updateSidebarActiveState(sectionKey);
  updateTopbarTitle(section.label);
  syncInfrastructureRefresh(sectionKey);

  // Fire-and-forget: renderSection is async but navigate stays sync
  renderSection(sectionKey);
}

function syncInfrastructureRefresh(sectionKey) {
  if (state.infrastructureRefreshTimer && sectionKey !== 'erp-infrastructure') {
    clearInterval(state.infrastructureRefreshTimer);
    setState({ infrastructureRefreshTimer: null });
    return;
  }

  if (sectionKey !== 'erp-infrastructure' || state.infrastructureRefreshTimer) return;

  const timer = setInterval(() => {
    if (state.activeSection !== 'erp-infrastructure') {
      clearInterval(timer);
      if (state.infrastructureRefreshTimer === timer) setState({ infrastructureRefreshTimer: null });
      return;
    }
    if (state.data?.serverStatus) delete state.data.serverStatus;
    renderSection('erp-infrastructure');
  }, 20_000);

  setState({ infrastructureRefreshTimer: timer });
}

function persistActiveSection(sectionKey) {
  const canRestore = hasRole('admin') && !state.viewAs?.active;
  if (canRestore) {
    try {
      localStorage.setItem(ACTIVE_SECTION_STORAGE_KEY, sectionKey);
    } catch (err) {
      console.warn('[HR] active section storage unavailable:', err);
    }

    if (window.location.hash !== `#${sectionKey}`) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#${sectionKey}`);
    }
    return;
  }

  // Client sessions always start at Inicio; do not leave a section route behind.
  if (window.location.hash) {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
  }
}

function initialSectionKey() {
  if (!hasRole('admin') || state.viewAs?.active) return 'overview';

  const hashKey = decodeURIComponent(window.location.hash.replace(/^#/, '')).trim();
  if (SECTIONS[hashKey]) return hashKey;

  try {
    const stored = localStorage.getItem(ACTIVE_SECTION_STORAGE_KEY);
    if (SECTIONS[stored]) return stored;
  } catch (err) {
    console.warn('[HR] active section restore unavailable:', err);
  }

  return 'overview';
}

function attachRoutePersistenceListener() {
  window.addEventListener('hashchange', () => {
    const key = decodeURIComponent(window.location.hash.replace(/^#/, '')).trim();
    if (SECTIONS[key] && key !== state.activeSection) navigate(key);
  });
}

function markSessionStale(reason = '') {
  if (state.sessionStale) return;
  state.sessionStale = true;
  console.warn('[HR] stale session suspected:', reason);
  showToast('Tu sesión parece desactualizada. Actualiza sesión para validar permisos.', 'error', 7000);
}

function renderSessionStaleBanner() {
  if (!state.sessionStale) return '';
  return `
    <div class="db-session-banner" role="alert">
      <div>
        <strong>Sesión desactualizada</strong>
        <span>Tu navegador puede estar usando permisos viejos. Actualiza la sesión para volver a consultar datos protegidos.</span>
      </div>
      <button class="db-btn-secondary" type="button" data-action="refresh-session">Actualizar sesión</button>
    </div>
  `;
}

async function handleRefreshSession() {
  try {
    const { data, error } = await supabase.auth.refreshSession();
    if (error || !data?.session) {
      await supabase.auth.signOut();
      window.location.href = './';
      return;
    }

    const session = await bootstrapSession();
    if (!session) {
      await supabase.auth.signOut();
      window.location.href = './';
      return;
    }

    setState({
      user: session.user,
      actualUser: session.actualUser || session.user,
      viewAs: session.viewAs || null,
      roles: session.roles,
      permissions: session.permissions,
      data: {},
      sessionStale: false,
    });
    showToast('Sesión actualizada.', 'success');
    navigate(state.activeSection);
  } catch (err) {
    console.error('[HR] refresh session:', err);
    await supabase.auth.signOut();
    window.location.href = './';
  }
}

/**
 * Injects the section's HTML into the main content area.
 * Supports both sync and async render functions uniformly.
 * @param {string} sectionKey
 * @returns {Promise<void>}
 */
async function renderSection(sectionKey) {
  const wrap     = document.getElementById('js-section-wrap');
  const skeleton = document.getElementById('js-skeleton');

  if (!wrap) return;

  const section = SECTIONS[sectionKey];
  const renderToken = state.renderToken + 1;
  const loadingStartedAt = performance.now();
  setState({ renderToken });

  wrap.classList.remove('db-section-wrap--visible');
  wrap.innerHTML = renderLoadingBlock(section?.label ?? 'Cargando');
  if (skeleton) skeleton.hidden = true;
  requestAnimationFrame(() => {
    if (state.renderToken === renderToken) {
      wrap.classList.add('db-section-wrap--visible');
    }
  });

  try {
    // Await the render - works whether the function is sync or async
    const html = await section.render();
    const elapsed = performance.now() - loadingStartedAt;
    if (elapsed < SECTION_LOADING_MIN_MS) {
      await new Promise((resolve) => setTimeout(resolve, SECTION_LOADING_MIN_MS - elapsed));
    }
    if (state.renderToken !== renderToken) return;
    wrap.innerHTML = `${renderSessionStaleBanner()}${html}`;
    enhancePasswordToggles(wrap);
    restorePersistedTableSearches(wrap);
  } catch (error) {
    if (state.renderToken !== renderToken) return;
    console.error('[HR] renderSection:', error);
    if (isSessionStaleError(error)) markSessionStale(error.message || 'render error');
    wrap.innerHTML = sectionShell('Sistema', 'No se pudo cargar', 'title-render-error', `
      ${renderSessionStaleBanner()}
      <p class="db-empty db-empty--error">Error al cargar este modulo.</p>
    `);
    enhancePasswordToggles(wrap);
    restorePersistedTableSearches(wrap);
  } finally {
    if (state.renderToken === renderToken && skeleton) skeleton.hidden = true;
  }
  if (sectionKey === 'client-tickets') {
    requestAnimationFrame(() => renderClientTicketQrs(wrap));
  }


  // Trigger reveal after paint
  requestAnimationFrame(() => {
    wrap.classList.add('db-section-wrap--visible');
  });
}


/* ================================================================
   Section 7  TOPBAR HELPERS
================================================================ */

function hydrateTopbar() {
  const nameEl   = document.getElementById('js-user-display-name');
  const avatarEl = document.getElementById('js-user-avatar');

  if (!state.user) return;

  const fullName = state.user.display_name ?? state.user.username ?? state.user.email?.split('@')[0] ?? 'Usuario';
  const shortName = String(fullName).trim().split(/\s+/)[0] || 'Usuario';
  if (nameEl) nameEl.textContent = `Hola, ${shortName}`;
  if (avatarEl) {
    const avatarUrl = String(state.user.avatar_url ?? '').trim();
    const renderFallback = () => {
      const fallback = document.createElement('img');
      fallback.src = '/assets/img/np-negative.webp';
      fallback.alt = '';
      avatarEl.replaceChildren(fallback);
      avatarEl.setAttribute('aria-label', 'Foto de perfil predeterminada');
    };

    avatarEl.textContent = '';
    avatarEl.replaceChildren();

    if (/^https?:\/\//i.test(avatarUrl) && !isBlockedAvatarHost(avatarUrl)) {
      const img = document.createElement('img');
      img.src = avatarUrl;
      img.alt = '';
      img.referrerPolicy = 'no-referrer';
      img.loading = 'lazy';
      img.addEventListener('error', renderFallback, { once: true });
      avatarEl.appendChild(img);
      avatarEl.setAttribute('aria-label', 'Foto de perfil');
    } else {
      renderFallback();
    }
  }
}

function isBlockedAvatarHost(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host.includes('cdninstagram')
      || host.includes('fbcdn')
      || host.startsWith('scontent.');
  } catch {
    return false;
  }
}

/** @param {string} label */
function updateTopbarTitle(label) {
  const el = document.getElementById('js-topbar-section');
  if (el) el.textContent = label;
}


/* ================================================================
   Section 8  SIDEBAR HELPERS
================================================================ */

/** @param {string} activeKey */
function updateSidebarActiveState(activeKey) {
  document.querySelectorAll('.db-sidebar__item').forEach((btn) => {
    const isActive = btn.dataset.section === activeKey;
    btn.classList.toggle('db-sidebar__item--active', isActive);
    btn.setAttribute('aria-current', isActive ? 'page' : 'false');
  });

  document.querySelectorAll('.hr-portal-nav-item[data-section]').forEach((btn) => {
    const isActive = btn.dataset.section === activeKey;
    btn.classList.toggle('is-active', isActive);
    btn.setAttribute('aria-current', isActive ? 'page' : 'false');
  });

  const activeGroup = PORTAL_NAV_GROUPS.find((group) =>
    group.items.some((item) => item.section === activeKey)
  )?.key;
  document.querySelectorAll('.hr-portal-bottom-nav [data-portal-group]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.portalGroup === activeGroup);
  });
  document.querySelectorAll('.hr-portal-bottom-nav [data-section]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.section === activeKey);
  });
}

function canShowPortalGroup(group) {
  if (group.role && !hasRole(group.role)) return false;
  if (group.permission && !hasPermission(group.permission)) return false;
  if (group.permissionAny && !hasAnyPermission(group.permissionAny)) return false;
  return true;
}

function canShowPortalItem(item) {
  if (item.permission && !hasPermission(item.permission)) return false;
  if (item.permissionAny && !hasAnyPermission(item.permissionAny)) return false;
  if (item.section) {
    const section = SECTIONS[item.section];
    if (!section) return false;
    if (section.roleRequired && !hasRole(section.roleRequired)) return false;
    if (section.permissionRequired && !hasPermission(section.permissionRequired)) return false;
    if (section.permissionAnyRequired && !hasAnyPermission(section.permissionAnyRequired)) return false;
  }
  return true;
}

function visiblePortalGroups() {
  return PORTAL_NAV_GROUPS
    .filter(canShowPortalGroup)
    .map((group) => ({
      ...group,
      items: group.items.filter(canShowPortalItem),
    }))
    .filter((group) => group.items.length);
}

function renderPortalNavItem(item, className = 'db-sidebar__item') {
  const icon = `<span class="db-icon db-icon--${escapeHTML(item.icon || 'grid')}" aria-hidden="true"></span>`;
  const text = `<span class="db-sidebar__item-text">${escapeHTML(item.label)}</span>`;
  const active = item.section === state.activeSection;
  const classes = `${className}${item.danger ? ' db-sidebar__item--danger' : ''}${active ? ' is-active' : ''}`;
  const current = active ? ' aria-current="page"' : '';

  if (item.href) {
    return `<a class="${classes}" href="${escapeHTML(item.href)}">${icon}${text}</a>`;
  }

  const data = item.section
    ? `data-section="${escapeHTML(item.section)}"`
    : `data-sidebar-action="${escapeHTML(item.action)}"`;
  return `<button class="${classes}" type="button" ${data}${current}>${icon}${text}</button>`;
}

function renderPortalSidebar() {
  const nav = document.querySelector('#js-sidebar .db-sidebar__nav');
  if (!nav) return;

  nav.innerHTML = visiblePortalGroups().map((group) => `
    <ul class="db-sidebar__group${group.key === 'account' ? ' db-sidebar__group--account' : ''}"
      role="list" data-group="${escapeHTML(group.key)}">
      <li class="db-sidebar__label" aria-hidden="true">${escapeHTML(group.title)}</li>
      ${group.items.map((item) => `<li>${renderPortalNavItem(item)}</li>`).join('')}
    </ul>
  `).join('');
}

function activePortalGroupKey() {
  return PORTAL_NAV_GROUPS.find((group) =>
    group.items.some((item) => item.section === state.activeSection)
  )?.key || '';
}

function renderPortalMoreSheet(openKey = '') {
  const groups = visiblePortalGroups().filter((group) => group.key !== 'system');
  const expandedKey = openKey;
  const currentKey = activePortalGroupKey();

  return groups.map((group) => `
    <details class="hr-portal-drawer__section${group.key === currentKey ? ' is-current' : ''}"
      data-portal-sheet-group="${escapeHTML(group.key)}"${group.key === expandedKey ? ' open' : ''}>
      <summary>
        <span>${escapeHTML(group.title)}</span>
        <span class="hr-portal-drawer__chevron" aria-hidden="true"></span>
      </summary>
      <div class="hr-portal-drawer__list">
        ${group.items.map((item) => renderPortalNavItem(item, 'hr-portal-nav-item')).join('')}
      </div>
    </details>
  `).join('');
}

function renderClientOnlyBottomNav() {
  const iconBySection = {
    'client-membership': 'star',
    'client-downloads': 'download-simple',
    'client-transactions': 'receipt',
    'client-rewards': 'gift',
  };

  const priorityButtons = getClientHomeRanking()
    .slice(0, 3)
    .map((item) => {
      const active = item.section === state.activeSection;
      return '<button type="button" class="' + (active ? 'is-active' : '') + '" data-section="' + escapeAttr(item.section) + '"' + (active ? ' aria-current="page"' : '') + '>'
        + '<span class="hr-icon--nav hr-portal-bottom-nav__icon ph ph-' + escapeAttr(iconBySection[item.section] || 'grid') + '" aria-hidden="true"></span>'
        + escapeHTML(item.label)
        + '</button>';
    })
    .join('');

  return priorityButtons
    + '<button type="button" data-portal-more aria-controls="hr-portal-more" aria-expanded="false">'
    + '<span class="hr-icon--nav hr-portal-bottom-nav__icon ph ph-dots-three-outline" aria-hidden="true"></span>Más</button>';
}

function refreshClientOnlyBottomNav() {
  if (!isClientOnlyUser()) return;
  const nav = document.querySelector('.hr-portal-bottom-nav--client-only');
  if (!nav) return;
  nav.innerHTML = '<button type="button"' + (state.activeSection === 'overview' ? ' class="is-active" aria-current="page"' : '') + ' data-section="overview">'
    + '<span class="hr-icon--nav hr-portal-bottom-nav__icon ph ph-house" aria-hidden="true"></span>Inicio</button>'
    + renderClientOnlyBottomNav();
}

function renderPortalNavigation() {
  renderPortalSidebar();
  releasePortalMoreSheetState();
  document.querySelectorAll('.hr-portal-bottom-nav, .hr-portal-backdrop, .hr-portal-drawer')
    .forEach((node) => node.remove());

  if (isClientOnlyUser()) {
    document.body.insertAdjacentHTML('beforeend',
      '<nav class="hr-portal-bottom-nav hr-portal-bottom-nav--client-only" aria-label="Navegación principal del portal">'
      + '<button type="button"' + (state.activeSection === 'overview' ? ' class="is-active" aria-current="page"' : '') + ' data-section="overview">'
      + '<span class="hr-icon--nav hr-portal-bottom-nav__icon ph ph-house" aria-hidden="true"></span>Inicio</button>'
      + renderClientOnlyBottomNav()
      + '</nav>'
      + '<button class="hr-portal-backdrop" type="button" aria-label="Cerrar menú" hidden></button>'
      + '<aside class="hr-portal-drawer" id="hr-portal-more" aria-label="Menú del portal" aria-hidden="true" hidden>'
      + '<header><div><small>Navegación</small><strong data-portal-sheet-title>Todas las secciones</strong></div>'
      + '<button type="button" data-portal-sheet-close aria-label="Cerrar menú"><i class="ph ph-x" aria-hidden="true"></i></button></header>'
      + '<div class="hr-portal-drawer__content">' + renderPortalMoreSheet() + '</div>'
      + '</aside>');
    return;
  }

  const collaboratorEnabled = visiblePortalGroups().some((group) => group.key === 'collaborator');
  const erpEnabled = visiblePortalGroups().some((group) => group.key === 'erp');
  document.body.insertAdjacentHTML('beforeend',
    '<nav class="hr-portal-bottom-nav" aria-label="Navegación principal del portal">'
    + '<button type="button" data-section="overview"><span class="hr-icon--nav hr-portal-bottom-nav__icon ph ph-house" aria-hidden="true"></span>Inicio</button>'
    + '<button type="button" data-portal-group="client"><span class="hr-icon--nav hr-portal-bottom-nav__icon ph ph-user-circle" aria-hidden="true"></span>Cliente</button>'
    + '<button type="button" data-portal-group="collaborator"' + (collaboratorEnabled ? '' : ' disabled') + '><span class="hr-icon--nav hr-portal-bottom-nav__icon ph ph-users-three" aria-hidden="true"></span>Colaborador</button>'
    + '<button type="button" data-portal-group="erp"' + (erpEnabled ? '' : ' disabled') + '><span class="hr-icon--nav hr-portal-bottom-nav__icon ph ph-chart-bar" aria-hidden="true"></span>ERP</button>'
    + '<button type="button" data-portal-more aria-controls="hr-portal-more" aria-expanded="false"><span class="hr-icon--nav hr-portal-bottom-nav__icon ph ph-dots-three-outline" aria-hidden="true"></span>Más</button>'
    + '</nav>'
    + '<button class="hr-portal-backdrop" type="button" aria-label="Cerrar menú" hidden></button>'
    + '<aside class="hr-portal-drawer" id="hr-portal-more" aria-label="Menú del portal" aria-hidden="true" hidden>'
    + '<header><div><small>Navegación</small><strong data-portal-sheet-title>Todas las secciones</strong></div>'
    + '<button type="button" data-portal-sheet-close aria-label="Cerrar menú"><i class="ph ph-x" aria-hidden="true"></i></button></header>'
    + '<div class="hr-portal-drawer__content">' + renderPortalMoreSheet() + '</div>'
    + '</aside>');
}
function releasePortalMoreSheetState() {
  const sheet = document.getElementById('hr-portal-more');
  const backdrop = document.querySelector('.hr-portal-backdrop');
  const moreButton = document.querySelector('[data-portal-more]');

  if (sheet) {
    sheet.hidden = true;
    sheet.setAttribute('aria-hidden', 'true');
  }
  if (backdrop) backdrop.hidden = true;
  if (moreButton) moreButton.setAttribute('aria-expanded', 'false');
  document.body.classList.remove('hr-portal-menu-open');
  if (!document.body.classList.contains('hr-global-menu-open')) {
    document.body.classList.remove('hr-overlay-open');
  }
}

function togglePortalMoreSheet(forceOpen, filterKey = '') {
  const sheet = document.getElementById('hr-portal-more');
  const backdrop = document.querySelector('.hr-portal-backdrop');
  const moreButton = document.querySelector('[data-portal-more]');
  if (!sheet || !backdrop || !moreButton) return;

  const open = typeof forceOpen === 'boolean' ? forceOpen : sheet.hidden;
  if (open) {
    sheet.querySelector('.hr-portal-drawer__content').innerHTML = renderPortalMoreSheet(filterKey);
    sheet.querySelector('[data-portal-sheet-title]').textContent = 'Todas las secciones';
  }

  sheet.hidden = !open;
  sheet.setAttribute('aria-hidden', String(!open));
  backdrop.hidden = !open;
  moreButton.setAttribute('aria-expanded', String(open && !filterKey));
  if (!open) {
    releasePortalMoreSheetState();
    return;
  }
  document.body.classList.add('hr-portal-menu-open');
  document.body.classList.toggle('hr-overlay-open', open || document.body.classList.contains('hr-global-menu-open'));
  if (open) {
    sheet.querySelector('[data-portal-sheet-close]')?.focus({ preventScroll: true });
    requestAnimationFrame(() => {
      if (!filterKey) sheet.scrollTo({ top: sheet.scrollHeight, behavior: 'smooth' });
    });
  }
}

function closePortalMoreSheet() {
  togglePortalMoreSheet(false);
}

let portalMobileListenersAttached = false;

function attachPortalMobileListeners() {
  if (portalMobileListenersAttached) return;
  portalMobileListenersAttached = true;

  document.addEventListener('click', (event) => {
    const clickedElement = event.target instanceof Element ? event.target : null;
    const bottomNav = clickedElement?.closest('.hr-portal-bottom-nav');
    if (!bottomNav) return;

    const sectionButton = clickedElement.closest('[data-section]');
    if (sectionButton) {
      navigate(sectionButton.dataset.section);
      closePortalMoreSheet();
      return;
    }

    const groupButton = clickedElement.closest('[data-portal-group]');
    if (groupButton && !groupButton.disabled) {
      togglePortalMoreSheet(true, groupButton.dataset.portalGroup);
      return;
    }

    if (clickedElement.closest('[data-portal-more]')) togglePortalMoreSheet();
  });

  document.querySelector('.hr-portal-backdrop')?.addEventListener('click', closePortalMoreSheet);
  document.querySelector('[data-portal-sheet-close]')?.addEventListener('click', closePortalMoreSheet);
  document.getElementById('hr-portal-more')?.addEventListener('click', (event) => {
    const sectionItem = event.target.closest('[data-section]');
    if (sectionItem) navigate(sectionItem.dataset.section);

    const actionItem = event.target.closest('[data-sidebar-action]');
    if (actionItem) handleNavigationAction(actionItem.dataset.sidebarAction);

    if (event.target.closest('a, button')) closePortalMoreSheet();
  });
  document.getElementById('hr-portal-more')?.addEventListener('toggle', (event) => {
    const opened = event.target.closest('details[open]');
    if (!opened) return;
    document.querySelectorAll('#hr-portal-more details[open]').forEach((group) => {
      if (group !== opened) group.removeAttribute('open');
    });
  }, true);

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && document.body.classList.contains('hr-portal-menu-open')) {
      closePortalMoreSheet();
    }
  });
}

function attachSidebarListeners() {
  document.querySelectorAll('.db-sidebar__item[data-section]').forEach((btn) => {
    btn.addEventListener('click', () => {
      navigate(btn.dataset.section);
      closeUnifiedNavigation();
    });
  });

  document.querySelectorAll('.db-sidebar__item[data-sidebar-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      handleNavigationAction(btn.dataset.sidebarAction);
      closeUnifiedNavigation();
    });
  });
}

function toggleUnifiedNavigation({ menuOnly = false } = {}) {
  const toggle = document.getElementById('js-user-menu-toggle');
  const menu = document.…102344 tokens truncated…);
    if (!Number.isFinite(amount)) {
      showToast('Monto invalido.', 'error');
      return;
    }
    payload.amount = amount;
  }

  if ('hidden_room_share' in payload) {
    const hiddenRoomShare = Number(payload.hidden_room_share);
    if (!Number.isFinite(hiddenRoomShare)) {
      showToast('M.A.I. invalido.', 'error');
      return;
    }
    payload.hidden_room_share = hiddenRoomShare;
    payload['M.A.I.'] = hiddenRoomShare;
  }

  if ('movement_type' in payload) {
    payload.type = movementTypeConfig(payload.movement_type).legacyType;
  }
  if ('payment_method' in payload) {
    payload.payment_method = payload.payment_method?.trim() || null;
    payload.via = payload.payment_method;
  }
  if ('movement_date' in payload) {
    payload.movement_date = payload.movement_date ? formatDateOnly(payload.movement_date) : null;
    payload.date = payload.movement_date;
  }
  ['concept', 'from_user_id', 'to_user_id', 'owner_entity_id', 'notes'].forEach((field) => {
    if (field in payload) payload[field] = payload[field]?.trim() || null;
  });

  const ok = await saveAdminTableRow('hr_transactions', config, original, payload, { confirmUserId: false });
  if (ok) {
    state.data.financeEvents = null;
    state.data.collabFinanceEvents = null;
    showToast('Movimiento actualizado.', 'success');
    navigate(state.activeSection);
  }
}
function operationReceiptFormTypeForTable(tableName) {
  const formTypes = {
    transactions: 'transaction-create',
    sessions: 'session-create',
    downloads: 'download-create',
    contracts: 'contract-create',
  };
  return formTypes[tableName] ?? '';
}

function operationReceiptValuesFromRow(tableName, row = {}) {
  if (tableName === 'transactions') {
    return {
      user_id: row.user_id,
      username: row.username,
      date: row.date,
      type: row.type,
      concept: row.concept,
      amount: row.amount,
      via: row.via,
      id_trans: row.id_trans,
      notes: row.notes,
    };
  }

  if (tableName === 'sessions') {
    return {
      user_id: row.user_id,
      username: row.username,
      session_date: row.session_date,
      type: row.type,
      status: row.status,
      concept: row.concept,
      hour: row.hour,
      sc_end: row.sc_end,
      cost: row.cost,
      promo: row.promo,
      notes: row.notes,
    };
  }

  if (tableName === 'downloads') {
    return {
      user_id: row.user_id,
      name: row.name,
      storage_path: row.storage_path,
      release_mode: row.release_mode,
      membership_id: row.membership_id,
      membership_cycle_number: row.membership_cycle_number,
      notes: row.notes,
    };
  }

  if (tableName === 'contracts') {
    return {
      user_id: row.user_id,
      contract: row.contract,
      notes: row.notes,
    };
  }

  return {};
}

function buildOperationReceiptForm(formType, values = {}) {
  const form = document.createElement('form');
  form.dataset.form = formType;

  Object.entries(values).forEach(([name, value]) => {
    if (value === undefined || value === null) return;
    const input = document.createElement('input');
    input.name = name;
    input.value = String(value);
    form.appendChild(input);
  });

  return form;
}

function parseAdminTableRowOriginal(encodedRow) {
  try {
    return JSON.parse(decodeURIComponent(encodedRow));
  } catch (err) {
    console.error('[HR] admin row receipt parse:', err);
    showToast('No se pudo leer la operacion seleccionada.', 'error');
    return null;
  }
}

async function handleAdminOperationReceiptShare(tableName, encodedRow) {
  if (!adminTableRowSupportsReceipt(tableName)) return;

  const row = parseAdminTableRowOriginal(encodedRow);
  if (!row) return;

  const formType = operationReceiptFormTypeForTable(tableName);
  const values = operationReceiptValuesFromRow(tableName, row);
  const form = buildOperationReceiptForm(formType, values);
  await handleOperationReceipt(form, { sharePreferred: true });
}

function operationReceiptTitle(formType) {
  const labels = {
    'transaction-create': 'Comprobante de transaccion',
    'session-create': 'Comprobante de sesion',
    'download-create': 'Comprobante de descarga',
    'contract-create': 'Comprobante de contrato',
  };
  return labels[formType] ?? 'Comprobante de operacion';
}

function operationNotificationMessage(formType, values = {}) {
  if (formType === 'download-create' && values.release_mode === 'membership_delivery') {
    return `Se preparó una descarga para tu membresía. Aparecerá en Descargas cuando se entregue el material del Mes ${values.membership_cycle_number ?? '-'}.`;
  }

  const labels = {
    'transaction-create': 'Se registró una transacción en tu cuenta.',
    'session-create': 'Se registró una sesión en tu cuenta.',
    'download-create': 'Se agregó una descarga a tu cuenta.',
    'contract-create': 'Se agregó un contrato a tu cuenta.',
  };
  const base = labels[formType] ?? 'Se registró una operación en tu cuenta.';
  const amount = values.amount ? ` Monto: ${money(values.amount)}.` : '';
  const date = values.date || values.session_date
    ? ` Fecha: ${formatDisplayDateOnly(values.date || values.session_date)}.`
    : '';
  return `${base}${amount}${date}`;
}

function operationReceiptRows(form) {
  const values = formValues(form);
  const user = (state.data.users ?? []).find((item) => String(item.user_id) === String(values.user_id));
  const sessionConfig = sessionTypeConfig(values.type);
  const rows = [
    ['Cliente', userLabel(values.user_id)],
    ['Username', values.username || user?.username || '-'],
    ['User ID', values.user_id || '-'],
  ];

  if (form.dataset.form === 'transaction-create') {
    rows.push(
      ['Fecha', values.date ? formatDisplayDateOnly(values.date) : formatDisplayDateOnly(new Date().toISOString())],
      ['Tipo', values.type || '-'],
      ['Concepto', values.concept || '-'],
      ['Monto', money(values.amount || 0)],
      ['Via', values.via || '-'],
      ['ID transaccion', values.id_trans || '-']
    );
  }

  if (form.dataset.form === 'session-create') {
    const status = values.status || 'sin apartado';
    rows.push(
      ['Fecha', values.session_date ? formatDisplayDateOnly(values.session_date) : '-'],
      ['Servicio', sessionConfig?.label || values.type || '-'],
      ['Status', status],
      ['Concepto', values.concept || '-'],
      ['Hora de inicio', values.hour || '-'],
      ['Hora de final', values.sc_end || '-'],
      ['Costo', money(values.cost || sessionConfig?.cost || 0)],
      ['Promo', values.promo || '-']
    );
  }

  if (form.dataset.form === 'download-create') {
    rows.push(
      ['Nombre', values.name || '-'],
      ['Ruta storage', values.storage_path || '-'],
      ['Liberación', values.release_mode === 'membership_delivery' ? 'Entregable de membresía' : 'Inmediata']
    );
    if (values.release_mode === 'membership_delivery') {
      rows.push(
        ['Membresía', values.membership_id || '-'],
        ['Ciclo', values.membership_cycle_number || '-']
      );
    }
  }

  if (form.dataset.form === 'contract-create') {
    rows.push(['Contrato', values.contract || '-']);
  }

  if (values.notes) rows.push(['Notas', values.notes]);
  rows.push(['Terminos y condiciones', 'Al agendar aceptas que leiste los terminos y condiciones del servicio adquirido, disponibles en hiddenroom.mx/docs']);
  return rows;
}

function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function shareReceiptBlob(blob, fileName, title) {
  if (!navigator.share || typeof File === 'undefined') return false;

  const file = new File([blob], fileName, { type: 'application/pdf' });
  if (navigator.canShare && !navigator.canShare({ files: [file] })) return false;

  await navigator.share({
    title: `Hidden Room - ${title}`,
    text: `Comprobante ${title}`,
    files: [file],
  });
  return true;
}

async function handleOperationReceipt(form, options = {}) {
  try {
    await ensurePdfLibraries();
    const { jsPDF } = window.jspdf;
    const title = operationReceiptTitle(form.dataset.form);
    const generatedAt = new Date().toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    const rows = operationReceiptRows(form);

    doc.setFontSize(16);
    doc.text(`Hidden Room - ${title}`, 40, 48);
    doc.setFontSize(10);
    doc.text(`Generado: ${generatedAt}`, 40, 66);
    doc.autoTable({
      head: [['Campo', 'Detalle']],
      body: rows,
      startY: 88,
      styles: { fontSize: 9, cellPadding: 6, overflow: 'linebreak' },
      headStyles: { fillColor: [32, 32, 32] },
      columnStyles: { 0: { cellWidth: 150 } },
      margin: { left: 40, right: 40 },
    });

    const fileName = `hidden-room-${title.toLowerCase().replace(/[^a-z0-9]+/gi, '-')}-${new Date().toISOString().slice(0, 10)}.pdf`;
    const blob = doc.output('blob');

    if (options.sharePreferred) {
      try {
        const shared = await shareReceiptBlob(blob, fileName, title);
        if (shared) {
          if (!options.silent) showToast('Comprobante listo para compartir.', 'success');
          return;
        }
      } catch (shareError) {
        if (shareError?.name === 'AbortError') {
          if (!options.silent) showToast('Compartir comprobante cancelado.', 'info');
          return;
        }
        console.info('[HR] receipt share fallback:', shareError?.message ?? shareError);
      }
    }

    downloadBlob(blob, fileName);
    if (!options.silent) showToast('Comprobante PDF descargado.', 'success');
  } catch (err) {
    console.error('[HR] operation receipt:', err);
    showToast('No se pudo generar el comprobante PDF.', 'error');
  }
}

async function handleAdminUserCreate(values) {
  if (!requireAdminMutation()) return false;

  const email = String(values.email ?? '').trim().toLowerCase();
  const whatsapp = String(values.whatsapp ?? '').replace(/\D/g, '');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showToast('Email invalido.', 'error');
    return false;
  }

  try {
    const { data, error } = await supabase.functions.invoke('admin-create-user', {
      body: {
        email: email || null,
        profile: {
          display_name: values.display_name ?? null,
          username: values.username ?? null,
          user_id: String(values.user_id ?? '').trim() || null,
          whatsapp: whatsapp || null,
          roles: values.roles ?? 'client',
        },
      },
    });

    if (error) {
      console.error('[HR] admin-create-user function:', error);
      const detail = await getFunctionErrorMessage(error);
      showToast(detail || 'No se pudo crear el usuario.', 'error');
      return false;
    }

    showAdminCreatedUserResult(values, data);
    showToast('Usuario creado en Auth/public.users.', 'success');
    state.data.users = null;
    return true;
  } catch (err) {
    console.error('[HR] admin-create-user invoke:', err);
    showToast('Error al contactar la función de creación de usuario.', 'error');
    return false;
  }
}

async function getFunctionErrorMessage(error) {
  const fallback = error?.message || '';
  const response = error?.context;
  if (!response || typeof response.clone !== 'function') return fallback;

  try {
    const payload = await response.clone().json();
    return payload?.error || payload?.message || fallback;
  } catch {
    return fallback;
  }
}
function showAdminCreatedUserResult(values, result) {
  const holder = document.querySelector('[data-admin-create-user-result]');
  const tempPassword = result?.temp_password;
  if (!holder || !tempPassword) return;

  const email = result?.user?.email ?? values.email ?? '';
  const emailLabel = result?.synthetic_email ? 'Email interno de acceso' : 'Email';
  const userId = result?.user?.user_id ?? values.user_id ?? '';
  holder.hidden = false;
  holder.innerHTML = `
    <strong>Usuario creado.</strong>
    <span style="display:block;margin-top:6px;">${emailLabel}: ${escapeHTML(email)}</span>
    <span style="display:block;margin-top:6px;">User ID: ${escapeHTML(userId || '-')}</span>
    <span style="display:block;margin-top:6px;">Contraseña temporal: <code>${escapeHTML(tempPassword)}</code></span>
    <button class="db-btn-secondary" type="button" data-action="copy-temp-password" data-temp-password="${escapeAttr(tempPassword)}">Copiar contraseña temporal</button>
  `;
}

async function handleShareLogin(encodedRow) {
  if (!requireAdminMutation()) return;

  let user;
  try {
    user = JSON.parse(decodeURIComponent(encodedRow));
  } catch (err) {
    console.error('[HR] share login parse:', err);
    showToast('No se pudo preparar el mensaje.', 'error');
    return;
  }

  if (!user.email || !user.temp_password) {
    showToast('El usuario no tiene email o contraseña temporal visible.', 'error');
    return;
  }

  const message = [
    'Hola, estos son tus datos de acceso a Hidden Room / Mysauth:',
    `Correo: ${user.email}`,
    `Contraseña temporal: ${user.temp_password}`,
    'Al iniciar sesión se te pedirá actualizarla.',
  ].join('\n');

  try {
    await navigator.clipboard?.writeText(message);
  } catch (err) {
    console.info('[HR] clipboard unavailable:', err);
  }

  const phone = user.whatsapp || SHARE_LOGIN_WHATSAPP_FALLBACK;
  window.open(buildWhatsAppLink(phone, message), '_blank', 'noopener,noreferrer');
  showToast('Mensaje de login preparado.', 'success');
}

async function handleAccountUpdate(form) {
  const values = formValues(form);
  const email = values.email?.trim();
  const password = values.password;
  const passwordConfirm = values.password_confirm;
  const rawIgUsername = values.ig_username ?? '';
  const igUsername = cleanInstagramUsername(rawIgUsername);
  const currentIgUsername = cleanInstagramUsername(state.user?.ig_username);
  const emailChanged = email !== (state.user?.email ?? '');
  const igChanged = igUsername !== currentIgUsername;

  if (!email) {
    showToast('Ingresa un email valido.', 'error');
    return;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showToast('El formato del email no es valido.', 'error');
    return;
  }

  if (rawIgUsername.trim() && igUsername.length < 2) {
    showToast('Escribe un usuario de Instagram valido.', 'error');
    return;
  }

  if (currentIgUsername && !rawIgUsername.trim()) {
    showToast('El usuario de Instagram no puede quedar vacio.', 'error');
    return;
  }

  if (password || passwordConfirm) {
    if (password !== passwordConfirm) {
      showToast('Las contraseñas no coinciden.', 'error');
      return;
    }

    if (password.length < 8) {
      showToast('La contraseña debe tener al menos 8 caracteres.', 'error');
      return;
    }
  }

  let authUser = null;
  let confirmedImmediately = true;

  if (emailChanged || password) {
    const authPayload = {};
    if (emailChanged) authPayload.email = email;
    if (password) authPayload.password = password;

    const { data, error } = await supabase.auth.updateUser(authPayload);

    if (error) {
      console.error('[HR] account update:', error);
      showToast(error.message || 'No se pudo actualizar la cuenta.', 'error');
      return;
    }

    authUser = data?.user ?? null;
    // NOTE: public.users.email is intentionally NOT updated here.
    // A database trigger syncs auth.users.email → public.users.email automatically.
    confirmedImmediately = !emailChanged || authUser?.email === email;
  }

  if (igChanged) {
    const { error: profileError } = await supabase
      .from('users')
      .update({ ig_username: igUsername })
      .eq('id', state.user.id);

    if (profileError) {
      console.error('[HR] account instagram update:', profileError);
      showToast(profileError.message || 'No se pudo actualizar tu Instagram.', 'error');
      return;
    }
  }

  const nextUser = {
    ...state.user,
    ...(authUser ?? {}),
    email: confirmedImmediately ? email : (state.user.email ?? email),
    ig_username: igChanged ? igUsername : state.user?.ig_username,
  };

  setState({ user: nextUser });
  hydrateTopbar();
  showToast(
    confirmedImmediately
      ? 'Cuenta actualizada correctamente.'
      : 'Revisa tu correo para confirmar el cambio de email. El cambio se aplicará al confirmar.',
    confirmedImmediately ? 'success' : 'info'
  );
  navigate('account-settings');
}

function requireAdminMutation() {
  if (hasRole('admin')) return true;
  showToast('Acceso no autorizado.', 'error');
  return false;
}

async function handleRoleChange(userUuid, role) {
  if (!requireAdminMutation()) return;
  if (!AVAILABLE_ROLES.includes(role)) {
    showToast('Rol invalido.', 'error');
    return;
  }

  const { error } = await supabase.rpc('admin_update_public_user_sensitive', {
    p_target_user_id: userUuid,
    p_changes: { roles: role },
  });

  if (error) {
    console.error('[HR] role update:', error);
    showToast('No se pudo actualizar el rol.', 'error');
    return;
  }

  showToast('Rol actualizado.', 'success');
  navigate('erp-permissions');
}

async function handlePermissionAdd(form) {
  if (!requireAdminMutation()) return;

  const values = formValues(form);
  const userUuid = values.user_uuid;
  const permissionKey = values.permission_key;

  if (!userUuid || !SUGGESTED_PERMISSIONS.includes(permissionKey)) {
    showToast('Permiso invalido.', 'error');
    return;
  }

  const { data: existing, error: checkError } = await supabase
    .from('user_permissions')
    .select('id')
    .eq('user_id', userUuid)
    .eq('permission_key', permissionKey)
    .limit(1);

  if (checkError) {
    console.error('[HR] permission duplicate check:', checkError);
    showToast('No se pudo validar el permiso.', 'error');
    return;
  }

  if ((existing ?? []).length > 0) {
    showToast('Ese permiso ya existe.', 'info');
    return;
  }

  const result = await insertRow(
    'user_permissions',
    { user_id: userUuid, permission_key: permissionKey },
    'Permiso agregado.'
  );

  if (result.ok) navigate('erp-permissions');
}

async function handlePermissionRemove(permissionId) {
  if (!requireAdminMutation()) return;
  if (!permissionId) return;

  const { error } = await supabase
    .from('user_permissions')
    .delete()
    .eq('id', permissionId);

  if (error) {
    console.error('[HR] permission remove:', error);
    showToast('No se pudo quitar el permiso.', 'error');
    return;
  }

  showToast('Permiso removido.', 'success');
  navigate('erp-permissions');
}

function renderEventPermissionsEditor(user) {
  const events = state.data.permissionEvents ?? [];
  const userHasAdminDefaults = expandRoles(user?.roles).includes('admin');
  const assigned = new Map(
    (state.data.eventUserPermissions ?? [])
      .filter((permission) => String(permission.user_id) === String(user.user_id))
      .map((permission) => [String(permission.event_id), permission])
  );

  const rows = events.length
    ? events.map((event) => {
      const permission = assigned.get(String(event.id)) ?? {};
      const searchText = normalizeSearchText([
        event.name,
        event.event_key,
        event.status,
        event.event_date,
      ].filter(Boolean).join(' '));

      return `
        <tr data-search-row data-search-text="${escapeAttr(searchText)}">
          <td class="db-event-permissions__event">
            <strong>${escapeHTML(event.name ?? event.event_key ?? 'Evento')}</strong>
            <small>${escapeHTML(event.event_key ?? '')} ${event.event_date ? `· ${formatDisplayDateOnly(event.event_date)}` : ''}</small>
          </td>
          ${EVENT_PERMISSION_FLAGS.map(([flag, label]) => `
            <td>
              <label class="db-checkbox-label">
                <input type="checkbox" name="${escapeAttr(`${event.id}:${flag}`)}" ${userHasAdminDefaults || permission[flag] ? 'checked' : ''} />
                <span>${escapeHTML(label)}</span>
              </label>
            </td>
          `).join('')}
        </tr>
      `;
    }).join('')
    : '<tr class="db-table__empty-row hr-table-empty"><td colspan="5" class="db-empty hr-table-empty">Sin eventos disponibles.</td></tr>';
  const eventPermissionSearch = tableSearchFor('js-event-permissions-body');

  return `
    <section class="db-event-permissions">
      <h3>Permisos por Evento</h3>
      <label class="db-field">
        <span>Buscar eventos</span>
        <input data-table-search data-table-target="js-event-permissions-body" data-table-count="js-event-permissions-count" placeholder="Buscar evento" value="${escapeAttr(eventPermissionSearch)}" />
        <small id="js-event-permissions-count" class="db-field__hint">${events.length} eventos visibles</small>
      </label>
      <div class="db-table-wrap hr-table-wrap db-event-permissions__table-wrap">
        <table class="db-table hr-table hr-table-editable db-event-permissions__table" aria-label="Permisos por evento">
          <thead>
            <tr>
              <th scope="col">Evento</th>
              ${EVENT_PERMISSION_FLAGS.map(([, label]) => `<th scope="col">${escapeHTML(label)}</th>`).join('')}
            </tr>
          </thead>
          <tbody id="js-event-permissions-body">${rows}</tbody>
        </table>
      </div>
    </section>
  `;
}

async function handleEventPermissionsSave(user, form) {
  if (!requireAdminMutation()) return false;
  if (!user?.user_id) {
    showToast('El usuario no tiene User ID operativo.', 'error');
    return false;
  }

  const events = state.data.permissionEvents ?? [];
  const existing = new Map(
    (state.data.eventUserPermissions ?? [])
      .filter((permission) => String(permission.user_id) === String(user.user_id))
      .map((permission) => [String(permission.event_id), permission])
  );

  for (const event of events) {
    const flags = Object.fromEntries(
      EVENT_PERMISSION_FLAGS.map(([flag]) => [
        flag,
        Boolean(form.querySelector(`input[name="${CSS.escape(`${event.id}:${flag}`)}"]`)?.checked),
      ])
    );
    const hasAny = Object.values(flags).some(Boolean);
    const current = existing.get(String(event.id));

    if (hasAny) {
      const { error } = await supabase
        .from('event_user_permissions')
        .upsert({
          event_id: event.id,
          user_id: user.user_id,
          ...flags,
        }, { onConflict: 'event_id,user_id' });

      if (error) {
        console.error('[HR] event permission upsert:', error);
        showToast('No se pudieron guardar permisos por evento.', 'error');
        return false;
      }
    } else if (current?.id) {
      const { error } = await supabase
        .from('event_user_permissions')
        .delete()
        .eq('id', current.id);

      if (error) {
        console.error('[HR] event permission delete:', error);
        showToast('No se pudieron quitar permisos por evento.', 'error');
        return false;
      }
    }
  }

  return true;
}

/**
 * Opens an inline modal to edit a user's profile + email as an admin.
 * Email changes are routed through the "admin-update-user" Edge Function.
 * @param {string} userUuid  auth.users.id / public.users.id
 */
function showAdminUserEditModal(userUuid) {
  const users = state.data.permissionUsers ?? state.data.users ?? [];
  const user = users.find((u) => String(u.id) === String(userUuid));
  if (!user) { showToast('Usuario no encontrado.', 'error'); return; }

  // Remove any previous modal
  document.getElementById('js-admin-user-edit-modal')?.remove();

  const overlay = document.createElement('div');
  overlay.id = 'js-admin-user-edit-modal';
  overlay.className = 'db-modal';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'js-admin-user-edit-title');
  overlay.innerHTML = `
    <div class="db-modal__dialog db-modal__dialog--wide">
      <h2 class="db-modal__title" id="js-admin-user-edit-title">Editar usuario</h2>
      <form id="js-admin-user-edit-form" class="db-form db-modal__body">
        <input type="hidden" name="user_uuid" value="${escapeAttr(userUuid)}" />
        <label class="db-field"><span>Display name</span>
          <input name="display_name" value="${escapeAttr(user.display_name ?? '')}" />
        </label>
        <label class="db-field"><span>Username</span>
          <input name="username" value="${escapeAttr(user.username ?? '')}" />
        </label>
        <label class="db-field"><span>WhatsApp</span>
          <input name="whatsapp" value="${escapeAttr(user.whatsapp ?? '')}" />
        </label>
        <label class="db-field"><span>Avatar URL</span>
          <input name="avatar_url" value="${escapeAttr(user.avatar_url ?? '')}" />
        </label>
        <label class="db-field"><span>Email (Auth)</span>
          <input type="email" name="email" value="${escapeAttr(user.email ?? '')}" required />
          <small class="db-field__hint">Cambiar el email requiere confirmación del usuario. Se enruta via Edge Function.</small>
        </label>
        ${renderEventPermissionsEditor(user)}
        <div class="db-modal__actions">
          <button class="btn-primary" type="submit">Guardar</button>
          <button class="db-btn-secondary" type="button" id="js-admin-user-edit-cancel">Cancelar</button>
        </div>
        <div id="js-admin-user-edit-status" class="db-modal__status"></div>
      </form>
    </div>
  `;

  document.body.appendChild(overlay);

  overlay.querySelector('#js-admin-user-edit-cancel').addEventListener('click', () => overlay.remove());

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.remove();
  });

  overlay.querySelector('#js-admin-user-edit-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const newEmail      = (fd.get('email') ?? '').trim();
    const display_name  = (fd.get('display_name') ?? '').trim() || null;
    const username      = (fd.get('username') ?? '').trim() || null;
    const whatsapp      = (fd.get('whatsapp') ?? '').trim() || null;
    const avatar_url    = (fd.get('avatar_url') ?? '').trim() || null;

    const statusEl = overlay.querySelector('#js-admin-user-edit-status');
    const submitBtn = overlay.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    if (statusEl) statusEl.textContent = 'Guardando...';

    const profileOk = await handleAdminUserUpdate(
      user,
      newEmail,
      { display_name, username, whatsapp, avatar_url }
    );
    const eventPermissionsOk = profileOk
      ? await handleEventPermissionsSave(user, e.target)
      : false;

    submitBtn.disabled = false;
    if (profileOk && eventPermissionsOk) {
      overlay.remove();
      navigate('erp-permissions');
    } else {
      if (statusEl) statusEl.textContent = 'No se pudo guardar. Verifica los datos e intenta de nuevo.';
    }
  });
}

/**
 * Admin update of a user's profile fields + email.
 * Email is routed through the Edge Function "admin-update-user" which uses the
 * service-role key server-side to update auth.users.email.
 * The DB trigger then syncs auth.users.email → public.users.email automatically.
 * All other profile fields are updated directly in public.users.
 *
 * @param {Object} selectedUser   Row from public.users (must have .id = auth UUID)
 * @param {string} newEmail
 * @param {Object} profileFields  Other editable public.users fields to save alongside
 */
async function handleAdminUserUpdate(selectedUser, newEmail, profileFields) {
  if (!requireAdminMutation()) return false;

  if (!newEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
    showToast('Email de administrador no valido.', 'error');
    return false;
  }

  const emailChanged = newEmail !== (selectedUser.email ?? '');

  // Route the email change (and profile fields) through the Edge Function.
  // The Edge Function uses the service-role key, so we never expose it here.
  if (emailChanged) {
    try {
      const { error: fnError } = await supabase.functions.invoke('admin-update-user', {
        body: {
          id: selectedUser.id,   // public.users.id = auth.users.id (UUID)
          email: newEmail,
          profile: {
            display_name:  profileFields.display_name  ?? selectedUser.display_name  ?? null,
            username:      profileFields.username      ?? selectedUser.username      ?? null,
            whatsapp:      profileFields.whatsapp      ?? selectedUser.whatsapp      ?? null,
            avatar_url:    profileFields.avatar_url    ?? selectedUser.avatar_url    ?? null,
          },
        },
      });

      if (fnError) {
        console.error('[HR] admin-update-user function:', fnError);
        showToast(fnError.message || 'No se pudo actualizar el email del usuario.', 'error');
        return false;
      }

      showToast('Usuario actualizado. El email se sincronizará tras confirmación.', 'success');
      return true;

    } catch (err) {
      console.error('[HR] admin-update-user invoke error:', err);
      showToast('Error al contactar la función de actualización.', 'error');
      return false;
    }
  }

  // Email not changed — update only the profile fields directly in public.users.
  const { error: profileError } = await supabase
    .from('users')
    .update(profileFields)
    .eq('id', selectedUser.id);

  if (profileError) {
    console.error('[HR] admin profile update:', profileError);
    showToast('No se pudo actualizar el perfil.', 'error');
    return false;
  }

  showToast('Perfil del usuario actualizado.', 'success');
  return true;
}

async function handleAdminTableUpdate(form) {
  if (!requireAdminMutation()) return;

  const values = formValues(form);
  const tableName = values.table_name;
  persistAdminTableSearchFromDOM(tableName);
  const config = TABLE_EDITOR_CONFIG[tableName];

  if (!config) {
    showToast('Tabla no permitida.', 'error');
    return;
  }
  if (config.readOnly) {
    showToast('Esta vista es solo lectura.', 'info');
    return;
  }

  let original;
  try {
    original = JSON.parse(decodeURIComponent(values.original));
  } catch (err) {
    console.error('[HR] table editor original parse:', err);
    showToast('No se pudo leer la fila original.', 'error');
    return;
  }

  const payload = {};
  config.editableFields.forEach((field) => {
    if (field in values) payload[field] = values[field];
  });

  const ok = await saveAdminTableRow(tableName, config, original, payload, { confirmUserId: true });
  if (ok) {
    if (tableName === 'payment_methods') state.data.paymentMethods = null;
    if (tableName === 'services') state.data.services = null;
    showToast('Fila actualizada.', 'success');
    navigate(form.dataset.staySection || 'admin-table-editor');
  }
}

async function saveAdminTableRow(tableName, config, original, payload, options = {}) {
  if (tableName === 'payment_methods' || tableName === 'services') {
    if ('key' in payload) payload.key = String(payload.key ?? '').trim().toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
    if ('name' in payload) payload.name = String(payload.name ?? '').trim();
    if ('status' in payload) payload.status = String(payload.status || 'active').toLowerCase();
    if ('sort_order' in payload) payload.sort_order = Number(payload.sort_order || 100);
    if (tableName === 'services') {
      if ('show_in_finance' in payload) payload.show_in_finance = parseBooleanField(payload.show_in_finance);
      if ('show_in_session' in payload) payload.show_in_session = parseBooleanField(payload.show_in_session);
      if ('session_cost' in payload) payload.session_cost = payload.session_cost === '' || payload.session_cost == null ? null : Number(payload.session_cost);
      if ('session_minutes' in payload) payload.session_minutes = payload.session_minutes === '' || payload.session_minutes == null ? null : Number(payload.session_minutes);
    }
  }

  if (tableName === 'users' && 'occupations' in payload) {
    payload.occupations = normalizeOccupationsValue(payload.occupations);
  }
  if (tableName === 'users' && 'passline_tracking' in payload) {
    payload.passline_tracking = normalizePasslineTrackingValue(payload.passline_tracking);
  }

  if (tableName === 'users' && 'user_id' in payload && String(payload.user_id ?? '') !== String(original.user_id ?? '') && options.confirmUserId !== false) {
    const confirmed = window.confirm(
      `Advertencia: vas a cambiar el User ID operativo de este usuario.\n\nAnterior: ${original.user_id ?? '-'}\nNuevo: ${payload.user_id || '-'}\n\nEste campo conecta historial, sesiones, transacciones y membresias. Confirma solo si sabes que este cambio es intencional.`
    );

    if (!confirmed) return false;
  }

  const sensitiveUserChanges = {};
  if (tableName === 'users') {
    ['roles', 'temp_password', 'has_auth', 'passline_tracking', 'user_id'].forEach((field) => {
      if (field in payload) {
        sensitiveUserChanges[field] = payload[field];
        delete payload[field];
      }
    });
  }

  // public.users.email must be updated through auth.users via the Edge Function.
  // The DB trigger then syncs auth.users.email → public.users.email automatically.
  if (tableName === 'users' && 'email' in payload) {
    const newEmail = payload.email ?? '';
    delete payload.email; // never write email directly to public.users

    if (!newEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
      showToast('El email no tiene un formato válido.', 'error');
      return false;
    }

    try {
      const { error: fnError } = await supabase.functions.invoke('admin-update-user', {
        body: {
          id: original.id,   // public.users.id = auth.users.id (UUID) — NOT user_id
          email: newEmail,
          profile: {
            display_name: payload.display_name ?? original.display_name ?? null,
            username:     payload.username     ?? original.username     ?? null,
            whatsapp:     payload.whatsapp     ?? original.whatsapp     ?? null,
            avatar_url:   payload.avatar_url   ?? original.avatar_url   ?? null,
          },
        },
      });

      if (fnError) {
        console.error('[HR] table editor admin-update-user:', fnError);
        showToast(fnError.message || 'No se pudo actualizar el email. Revisa la Edge Function.', 'error');
        return false;
      }
    } catch (err) {
      console.error('[HR] table editor admin-update-user invoke:', err);
      showToast('Error al contactar la función de actualización de email.', 'error');
      return false;
    }

    // If there are no other fields left to update, we're done.
    if (Object.keys(payload).length === 0 && Object.keys(sensitiveUserChanges).length === 0) {
      return true;
    }
  }

  if (Object.keys(sensitiveUserChanges).length > 0) {
    const { error: sensitiveError } = await supabase.rpc('admin_update_public_user_sensitive', {
      p_target_user_id: original.id,
      p_changes: sensitiveUserChanges,
    });
    if (sensitiveError) {
      console.error('[HR] sensitive users update:', sensitiveError);
      showToast('No se pudo actualizar el campo protegido del usuario.', 'error');
      return false;
    }
  }

  // Update remaining non-email profile fields directly in public.users.
  if (Object.keys(payload).length === 0) {
    return true;
  }

  let query = supabase.from(tableName).update(payload);

  if (config.primaryKey) {
    query = query.eq(config.primaryKey, original[config.primaryKey]);
  } else {
    config.matchFields.forEach((field) => {
      query = query.eq(field, original[field]);
    });
  }

  const { error } = await query;

  if (error) {
    console.error('[HR] table editor update:', error);
    showToast('No se pudo actualizar la fila. Revisa RLS/permisos.', 'error');
    return false;
  }

  return true;
}

function adminRowLabel(row) {
  return row.display_name || row.username || row.email || row.concept || row.name || row.user_id || row.id || 'Fila';
}

function adminFieldLabel(config, field) {
  return config.pdfColumnLabels?.[field] ?? field;
}

function collectAdminTableFormChange(form, config) {
  const values = formValues(form);
  let original;
  try {
    original = JSON.parse(decodeURIComponent(values.original));
  } catch (err) {
    console.error('[HR] table editor original parse:', err);
    return null;
  }

  const payload = {};
  const changes = [];
  config.editableFields.forEach((field) => {
    if (!(field in values)) return;
    const beforeValue = original[field] ?? '';
    const afterValue = values[field] ?? '';
    if (String(beforeValue) === String(afterValue)) return;
    payload[field] = afterValue;
    changes.push({ field, beforeValue, afterValue });
  });

  if (!changes.length) return null;
  return { original, payload, changes };
}

async function handleAdminTableSaveAll() {
  if (!requireAdminMutation()) return;

  const tableName = state.activeSection === 'admin-events'
    ? 'events'
    : state.data.adminTableName || setAdminTableName(readStoredAdminTableName());
  persistAdminTableSearchFromDOM(tableName);
  if (tableName === 'membership_dashboard') {
    await handleMembershipDashboardSaveAll();
    return;
  }

  const config = TABLE_EDITOR_CONFIG[tableName];

  if (!config) {
    showToast('Tabla no permitida.', 'error');
    return;
  }
  if (config.readOnly) {
    showToast('Esta vista es solo lectura.', 'info');
    return;
  }

  const forms = [...document.querySelectorAll('form[data-form="admin-table-update"]')];
  const pending = forms
    .map((form) => collectAdminTableFormChange(form, config))
    .filter(Boolean);

  if (!pending.length) {
    showToast('No hay cambios pendientes.', 'info');
    return;
  }

  const summary = pending.flatMap((item, index) => {
    const label = adminRowLabel(item.original);
    return item.changes.map((change) => {
      const beforeText = String(change.beforeValue || '-');
      const afterText = String(change.afterValue || '-');
      return `${index + 1}. ${label} - ${adminFieldLabel(config, change.field)}: ${beforeText} -> ${afterText}`;
    });
  });
  const extraCount = Math.max(0, summary.length - 18);
  const preview = summary.slice(0, 18).join('\n');
  const confirmed = window.confirm(
    `Vas a guardar ${pending.length} fila${pending.length === 1 ? '' : 's'} con ${summary.length} cambio${summary.length === 1 ? '' : 's'}:\n\n${preview}${extraCount ? `\n... y ${extraCount} cambio${extraCount === 1 ? '' : 's'} más.` : ''}\n\n¿Confirmas guardar estos cambios?`
  );

  if (!confirmed) return;

  for (const item of pending) {
    const ok = await saveAdminTableRow(tableName, config, item.original, { ...item.payload }, { confirmUserId: false });
    if (!ok) return;
  }

  showToast('Cambios guardados.', 'success');
  navigate('admin-table-editor');
}

function collectMembershipDeliveryFormChange(form) {
  const values = formValues(form);
  const beforeDeliveredAt = values.delivered_at_original ?? '';
  const afterDeliveredAt = values.delivered_at ?? '';
  const changes = [];

  if (String(beforeDeliveredAt) !== String(afterDeliveredAt)) {
    changes.push({
      field: 'Fecha de entrega',
      beforeValue: beforeDeliveredAt ? formatDisplayDateOnly(beforeDeliveredAt) : '-',
      afterValue: afterDeliveredAt ? formatDisplayDateOnly(afterDeliveredAt) : '-',
    });
  }

  if (!changes.length) return null;

  return {
    type: 'delivery',
    values,
    changes,
    label: `Ciclo ${values.cycle_number || '-'}`,
  };
}

function collectMembershipSessionNotesFormChange(form) {
  const values = formValues(form);
  const beforeNotes = values.notes_original ?? '';
  const afterNotes = values.notes ?? '';
  const changes = [];

  if (String(beforeNotes) !== String(afterNotes)) {
    changes.push({
      field: 'Notas de sesión',
      beforeValue: beforeNotes || '-',
      afterValue: afterNotes || '-',
    });
  }

  if (!changes.length) return null;

  return {
    type: 'session-notes',
    values,
    changes,
    label: `Sesión ${values.session_id || '-'}`,
  };
}

async function handleMembershipDashboardSaveAll() {
  if (!requireAdminMutation()) return;
  persistAdminTableSearchFromDOM('membership_dashboard');

  const deliveryForms = [...document.querySelectorAll('form[data-form="membership-delivery"][data-stay-section="admin-table-editor"]')];
  const sessionNotesForms = [...document.querySelectorAll('form[data-form="membership-session-notes"][data-stay-section="admin-table-editor"]')];
  const pending = [
    ...deliveryForms.map(collectMembershipDeliveryFormChange),
    ...sessionNotesForms.map(collectMembershipSessionNotesFormChange),
  ]
    .filter(Boolean);

  if (!pending.length) {
    showToast('No hay cambios pendientes.', 'info');
    return;
  }

  const invalid = pending.find((item) => item.type === 'delivery' && !item.values.delivered_at);
  if (invalid) {
    showToast('Fecha de entrega es obligatoria para guardar cambios de entrega.', 'error');
    return;
  }

  const summary = pending.flatMap((item, index) => item.changes.map((change) => (
    `${index + 1}. ${item.label} - ${change.field}: ${change.beforeValue} -> ${change.afterValue}`
  )));
  const extraCount = Math.max(0, summary.length - 18);
  const preview = summary.slice(0, 18).join('\n');
  const confirmed = window.confirm(
    `Vas a guardar ${pending.length} fila${pending.length === 1 ? '' : 's'} con ${summary.length} cambio${summary.length === 1 ? '' : 's'}:\n\n${preview}${extraCount ? `\n... y ${extraCount} cambio${extraCount === 1 ? '' : 's'} más.` : ''}\n\n¿Confirmas guardar estos cambios?`
  );

  if (!confirmed) return;

  for (const item of pending) {
    const ok = item.type === 'session-notes'
      ? await saveMembershipSessionNotesValues(item.values)
      : await saveMembershipDeliveryValues(item.values);
    if (!ok) return;
  }

  showToast('Cambios guardados.', 'success');
  navigate('admin-table-editor');
}

async function handleAdminTableDelete(tableName, encodedRow) {
  if (!requireAdminMutation()) return;
  persistAdminTableSearchFromDOM(tableName);

  const config = TABLE_EDITOR_CONFIG[tableName];
  if (!config) {
    showToast('Tabla no permitida.', 'error');
    return;
  }
  if (config.readOnly) {
    showToast('Esta vista es solo lectura.', 'info');
    return;
  }

  let original;
  try {
    original = JSON.parse(decodeURIComponent(encodedRow));
  } catch (err) {
    console.error('[HR] table editor delete parse:', err);
    showToast('No se pudo leer la fila a eliminar.', 'error');
    return;
  }

  const label = config.label || tableName;
  const prefersConcept = tableName === 'transactions' || tableName === 'hr_transactions' || tableName === 'sessions';
  const readable = prefersConcept
    ? (original.concept || original.name || original.id || original.user_id || 'esta fila')
    : (original.display_name || original.username || original.concept || original.name || original.id || original.user_id || 'esta fila');
  const confirmed = tableName === 'downloads'
    ? window.confirm(
      `Vas a quitar la descarga ${readable} del usuario ${original.user_id || 'sin user_id'}.\n\nSolo se borra la asignacion en BB.DD.; el usuario y el archivo en Cloud se conservan.\n\nConfirmas?`
    )
    : window.confirm(
      `Advertencia: vas a eliminar permanentemente ${readable} de ${label}.\n\nEsta accion no se puede deshacer. Confirmas la eliminacion?`
    );

  if (!confirmed) return;

  if (tableName === 'users') {
    await handleAdminUserDelete(original);
    return;
  }

  let query = supabase.from(tableName).delete({ count: 'exact' });
  if (config.primaryKey) {
    query = query.eq(config.primaryKey, original[config.primaryKey]);
  } else if (original.id) {
    query = query.eq('id', original.id);
  } else {
    (config.matchFields ?? []).forEach((field) => {
      query = query.eq(field, original[field]);
    });
  }

  const { error, count } = await query;
  if (error) {
    console.error('[HR] table editor delete:', error);
    showToast('No se pudo eliminar la fila. Revisa RLS/permisos.', 'error');
    return;
  }

  if (count === 0) {
    console.warn('[HR] table editor delete affected 0 rows:', { tableName, original });
    showToast('No se eliminó ninguna fila. Revisa policies DELETE/RLS.', 'error');
    return;
  }

  if (tableName === 'payment_methods') state.data.paymentMethods = null;
  if (tableName === 'services') state.data.services = null;
  showToast(tableName === 'downloads' ? 'Descarga desasignada. Usuario y archivo Cloud conservados.' : 'Fila eliminada.', 'success');
  navigate(state.activeSection === 'admin-events' ? 'admin-events' : 'admin-table-editor');
}

async function handleAdminUserDelete(user) {
  try {
    const { data, error } = await supabase.functions.invoke('admin-delete-user', {
      body: {
        user_id: user.id ?? null,
      },
    });

    if (error) {
      console.error('[HR] admin-delete-user function:', error);
      showToast(error.message || 'No se pudo eliminar el usuario.', 'error');
      return;
    }

    if (data?.error || data?.success === false) {
      console.error('[HR] admin-delete-user:', data.error);
      showToast(data.error, 'error');
      return;
    }

    showToast('Usuario eliminado de Auth y BB.DD.', 'success');
    state.data.users = null;
    navigate('admin-table-editor');
  } catch (err) {
    console.error('[HR] admin-delete-user invoke:', err);
    showToast('Error al contactar la función de eliminación.', 'error');
  }
}

function loadScriptOnce(src, globalCheck) {
  if (globalCheck()) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      existing.addEventListener('load', resolve, { once: true });
      existing.addEventListener('error', reject, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

async function ensurePdfLibraries() {
  await loadScriptOnce(
    'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js',
    () => Boolean(window.jspdf?.jsPDF)
  );
  await loadScriptOnce(
    'https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.4/dist/jspdf.plugin.autotable.min.js',
    () => Boolean(window.jspdf?.jsPDF?.API?.autoTable)
  );
}

async function handleAdminPdfExport(tableLabel = 'Tabla administrativa') {
  if (!requireAdminMutation()) return;

  const table = document.querySelector('.db-table--editor');
  if (!table) {
    showToast('No hay tabla visible para exportar.', 'error');
    return;
  }

  const tableName = state.data.adminTableName || setAdminTableName(readStoredAdminTableName());
  const config = TABLE_EDITOR_CONFIG[tableName] || {};
  const configuredColumns = [...(config.lockedFields ?? []), ...(config.editableFields ?? [])]
    .filter((field, index, arr) => arr.indexOf(field) === index);
  const visibleColumns = configuredColumns.filter((field) => !(config.hiddenColumns ?? []).includes(field));
  const visibleHeaders = [...table.querySelectorAll('thead th')]
    .map((th) => th.textContent.trim())
    .filter((text) => text && text.toLowerCase() !== 'acciones');

  const visibleRows = [...table.querySelectorAll('tbody tr')]
    .filter((tr) => !tr.hidden && !tr.classList.contains('db-table__empty-row'))
    .map((tr) => [...tr.children]
      .slice(0, visibleHeaders.length)
      .map((td) => {
        const input = td.querySelector('input, textarea, select');
        return input ? input.value : td.textContent.trim();
      }));

  const pdfColumns = config.pdfColumns?.length
    ? config.pdfColumns.filter((field) => visibleColumns.includes(field))
    : visibleColumns;
  const columnIndexes = pdfColumns.map((field) => visibleColumns.indexOf(field));
  const headers = pdfColumns.map((field) => config.pdfColumnLabels?.[field] ?? field);
  const rows = visibleRows.map((row) => columnIndexes.map((index) => row[index] ?? '-'));

  if (!rows.length) {
    showToast('No hay filas visibles para exportar.', 'info');
    return;
  }

  try {
    await ensurePdfLibraries();
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    const generatedAt = new Date().toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });

    doc.setFontSize(16);
    doc.text('Hidden Room - Exportacion BB.DD.', 40, 40);
    doc.setFontSize(10);
    doc.text(`Generado: ${generatedAt}`, 40, 58);
    doc.text(`Tabla: ${tableLabel}`, 40, 74);

    doc.autoTable({
      head: [headers],
      body: rows,
      startY: 92,
      styles: { fontSize: 8, cellPadding: 4, overflow: 'linebreak', valign: 'top' },
      headStyles: { fillColor: [32, 32, 32] },
      margin: { left: 40, right: 40 },
    });

    const fileName = `hidden-room-${String(tableLabel).toLowerCase().replace(/[^a-z0-9]+/gi, '-')}-${new Date().toISOString().slice(0, 10)}.pdf`;
    doc.save(fileName);
    showToast('PDF generado.', 'success');
  } catch (err) {
    console.error('[HR] PDF export:', err);
    showToast('No se pudo generar el PDF.', 'error');
  }
}

async function handleFinancePdfExport() {
  const isCollabFinance = state.activeSection === 'collab-finance';
  if (!isCollabFinance && !requireAdminMutation()) return;
  if (isCollabFinance && !hasRole('admin') && !hasPermission('events.access')) {
    showToast('No tienes permiso para exportar finanzas de eventos.', 'error');
    return;
  }

  const rows = isCollabFinance ? (state.data.collabFinanceRows ?? []) : (state.data.erpFinanceRows ?? []);
  const filters = isCollabFinance
    ? (state.data.collabFinanceFilters ?? { ...getEventFinanceFilters(), scope: 'events', eventId: persistedDataValue('collabFinanceEventId', '') })
    : (state.data.erpFinanceFilters ?? getFinanceFilters());
  const events = isCollabFinance ? (state.data.collabFinanceEvents ?? []) : (state.data.financeEvents ?? []);
  const selectedEvent = isCollabFinance
    ? state.data.collabFinanceSelectedEvent
    : events.find((event) => String(event.id ?? event.event_id ?? event.event_key) === String(filters.eventId));
  const scopeLabel = filters.scope === 'events'
    ? (selectedEvent ? eventLabel(selectedEvent) : (filters.eventId || 'Todos los eventos'))
    : FINANCE_STUDIO_SOURCES.find((item) => item.value === filters.studio)?.label ?? filters.studio;

  if (!rows.length) {
    showToast('No hay datos financieros para exportar.', 'info');
    return;
  }

  try {
    await ensurePdfLibraries();
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    const generatedAt = new Date().toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
    const isEventFinance = filters.scope === 'events';
    const amountGetter = isEventFinance ? eventFinanceAmount : transactionAmount;
    const { ingresos, egresos, balance, hasExplicitIncomeExpense } = financeTotals(rows, amountGetter, {
      balanceFromAmountWhenNoIncomeExpense: isEventFinance,
    });
    const showIncomeExpenseAsNE = isEventFinance && !hasExplicitIncomeExpense;

    doc.setFontSize(16);
    doc.text('Hidden Room - Finanzas', 40, 40);
    doc.setFontSize(10);
    doc.text(`Generado: ${generatedAt}`, 40, 58);
    doc.text(`Origen: ${filters.scope === 'events' ? 'Eventos' : 'Estudio'} / ${scopeLabel}`, 40, 74);
    doc.text(`Periodo: ${financePeriodLabel(filters)} - Tipo: ${filters.type}`, 40, 90);
    doc.text(`Ingresos cobrados: ${showIncomeExpenseAsNE ? 'NE' : money(ingresos)}   Egresos pagados: ${showIncomeExpenseAsNE ? 'NE' : money(egresos)}   Flujo neto: ${money(balance)}`, 40, 106);

    doc.autoTable({
      head: [isEventFinance
        ? ['Concepto', 'Tipo', 'Monto', 'M.A.I.', 'FROM', 'TO', 'Corresponde a', 'Fecha', 'Metodo', 'Creado por', 'Notas']
        : ['Concepto', 'Tipo', 'Monto', 'Fecha', 'Status', 'Cliente']],
      body: rows.map((tx) => isEventFinance
        ? [
          tx.concept ?? '-',
          movementTypeLabel(tx.movement_type) || tx.type || '-',
          money(Number(tx.amount ?? 0)),
          money(Number(tx.hidden_room_share ?? eventFinanceAmount(tx) ?? 0)),
          participantName(tx.from_user_id),
          participantName(tx.to_user_id),
          financeEntityName(tx.owner_entity_id, tx.owner_user_id),
          formatDisplayDateOnly(tx.movement_date ?? tx.date),
          tx.payment_method ?? tx.via ?? '-',
          tx.created_by_user_id ?? '-',
          tx.notes ?? '-',
        ]
        : [
          tx.concept ?? '-',
          tx.type ?? '-',
          money(Number(tx.amount ?? 0)),
          formatDisplayDateOnly(tx.date),
          tx.status ?? '-',
          tx.username ?? tx.user_id ?? '-',
        ]),
      startY: 124,
      styles: { fontSize: 8, cellPadding: 4, overflow: 'linebreak' },
      headStyles: { fillColor: [32, 32, 32] },
      margin: { left: 40, right: 40 },
    });

    const fileName = `hidden-room-finanzas-${new Date().toISOString().slice(0, 10)}.pdf`;
    doc.save(fileName);
    showToast('PDF financiero generado.', 'success');
  } catch (err) {
    console.error('[HR] finance PDF export:', err);
    showToast('No se pudo exportar Finanzas a PDF.', 'error');
  }
}

function filterTableRows(input) {
  const targetId = input.dataset.tableTarget;
  const tbody = document.getElementById(targetId);
  if (!tbody) return;

  const tableName = input.dataset.adminTableName;
  const query = input.value.trim();
  if (tableName) setAdminTableSearch(tableName, query);
  else setTableSearch(input, query);

  const normalizedQuery = normalizeSearchText(query);
  let visibleCount = 0;
  tbody.querySelectorAll('[data-search-row]').forEach((row) => {
    const searchable = normalizeSearchText(row.dataset.searchText || row.textContent);
    const visible = normalizedQuery ? searchable.includes(normalizedQuery) : true;
    row.hidden = !visible;
    if (visible) visibleCount += 1;
  });

  const count = document.getElementById(input.dataset.tableCount);
  if (count) {
    count.textContent = query
      ? `${visibleCount} resultado${visibleCount === 1 ? '' : 's'}`
      : `${visibleCount} filas visibles`;
  }
}

function applyAuthAuditFilter(filter = 'all') {
  document.querySelectorAll('[data-auth-audit-groups]').forEach((block) => {
    const groups = String(block.dataset.authAuditGroups ?? '').split(/\s+/).filter(Boolean);
    block.hidden = filter !== 'all' && !groups.includes(filter);
  });
}


/* ================================================================
   Section 13  UTILITY FUNCTIONS
================================================================ */

/** Prevent XSS when injecting user-supplied strings into innerHTML */
function escapeHTML(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g,  '&amp;')
    .replace(/</g,  '&lt;')
    .replace(/>/g,  '&gt;')
    .replace(/"/g,  '&quot;')
    .replace(/'/g,  '&#039;');
}

function escapeAttr(value) {
  return escapeHTML(String(value ?? ''));
}

function enhancePasswordToggles(root = document) {
  root.querySelectorAll('input[type="password"]:not([data-password-toggle-ready]), input[type="text"][data-password-visible="true"]:not([data-password-toggle-ready])').forEach((input) => {
    input.dataset.passwordToggleReady = 'true';
    const wrapper = document.createElement('div');
    wrapper.className = 'db-password-field';
    input.parentNode.insertBefore(wrapper, input);
    wrapper.appendChild(input);

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'db-password-toggle';
    button.dataset.action = 'toggle-password';
    button.setAttribute('aria-label', 'Ver contraseña');
    button.innerHTML = '<span class="password-eye" aria-hidden="true"></span>';
    wrapper.appendChild(button);
  });
}

/** Human-readable relative time */
function relativeTime(ts) {
  const diff = Date.now() - ts;
  if (diff < 60_000)    return 'ahora';
  if (diff < 3600_000)  return `${Math.floor(diff / 60_000)} min`;
  if (diff < 86400_000) return `${Math.floor(diff / 3600_000)} h`;
  return `${Math.floor(diff / 86400_000)} d`;
}

function syncUserAutofillFields(picker, user) {
  const form = picker?.closest('form');
  if (!form) return;

  const userIdInput = form.querySelector('[data-user-autofill="user_id"]');
  const usernameInput = form.querySelector('[data-user-autofill="username"]');

  if (userIdInput) userIdInput.value = user?.user_id ?? '';
  if (usernameInput) usernameInput.value = user?.username ?? '';
}

function filterUserPicker(search, { clearSelection = false } = {}) {
  const picker = search.closest('.db-user-picker');
  const menu = picker?.querySelector('.db-user-picker__menu');
  const hidden = picker?.querySelector('input[type="hidden"]');
  const query = normalizeSearchText(search.value);

  if (clearSelection && hidden) hidden.value = '';
  if (clearSelection) syncUserAutofillFields(picker, null);
  if (clearSelection) updateDownloadMembershipOptions(picker?.closest('form'), '');
  if (!menu) return;

  const valueField = picker?.dataset.userValueField || 'user_id';
  const requiredField = picker?.dataset.userRequiredField || '';
  const limit = Number(picker?.dataset.userPickerLimit || USER_PICKER_RENDER_LIMIT);
  const pickerUsers = picker?.dataset.membershipUserPicker === 'true'
    ? state.data.membershipDashboardUsers
    : state.data.users;
  const users = uniqueUsers(pickerUsers)
    .filter((user) => !requiredField || String(user?.[requiredField] ?? '').trim());
  const matchedUsers = (query
    ? users.filter((user) => userPickerSearchText(user).includes(query))
    : users)
    .slice(0, Number.isFinite(limit) ? limit : USER_PICKER_RENDER_LIMIT);

  menu.querySelectorAll('.db-user-option, [data-user-picker-clipped]').forEach((item) => item.remove());
  menu.insertAdjacentHTML('afterbegin', renderUserPickerOptions(matchedUsers, { valueField }));

  const empty = menu.querySelector('[data-user-picker-empty]');
  if (empty) empty.hidden = matchedUsers.length > 0;
  menu.hidden = false;
}


/* ================================================================
   Section 14  EVENT DELEGATION - MAIN AREA
================================================================ */

function attachMainDelegation() {
  const main = document.getElementById('js-main');

  main?.addEventListener('click', (e) => {
    if (workforceController.handleClick(e)) return;
    if (crmController.handleClick(e)) return;
    const action = e.target.closest('[data-action]')?.dataset.action;
    const trendSeries = e.target.closest('[data-finance-trend-series]');
    if (trendSeries) {
      const chartWrap = trendSeries.closest('[data-finance-trend]');
      const selectedIndex = trendSeries.dataset.financeTrendSeries;
      const nextIndex = chartWrap?.dataset.financeTrendActive === selectedIndex ? '' : selectedIndex;
      if (chartWrap) {
        chartWrap.dataset.financeTrendActive = nextIndex;
        chartWrap.querySelectorAll('[data-finance-trend-line]').forEach((line) => {
          line.classList.toggle('is-muted', nextIndex !== '' && line.dataset.financeTrendLine !== nextIndex);
        });
        chartWrap.querySelectorAll('[data-finance-trend-series]').forEach((button) => {
          const isActive = nextIndex !== '' && button.dataset.financeTrendSeries === nextIndex;
          button.classList.toggle('is-active', isActive);
          button.classList.toggle('is-muted', nextIndex !== '' && !isActive);
          button.setAttribute('aria-pressed', String(isActive));
        });
      }
      return;
    }
    const cloudFolderDownload = e.target.closest("[data-cloud-folder-download]");
    if (cloudFolderDownload) {
      e.preventDefault();
      downloadCloudFolderFromPortal(cloudFolderDownload);
      return;
    }

    if (action === 'client-download-preview') {
      const previewButton = e.target.closest('[data-preview-reference]');
      if (previewButton) playCloudPreviewFromPortal(previewButton);
      return;
    }

    const directCloudDownload = e.target.closest('[data-direct-cloud-download="true"]');
    if (directCloudDownload) {
      e.preventDefault();
      downloadCloudFileFromPortal(directCloudDownload);
      return;
    }

    const beatSaleCloudButton = e.target.closest("[data-beat-sale-cloud]");
    if (beatSaleCloudButton) {
      const form = beatSaleCloudButton.closest("form");
      const existing = [...beatSaleCloudPickerRecords].find((record) => record.form === form);
      const picker = getBeatSaleCloudPicker(form);
      if (!existing) picker?.open();
      return;
    }

    const downloadCloudButton = e.target.closest("[data-download-cloud]");
    if (downloadCloudButton) {
      const form = downloadCloudButton.closest("form");
      const existing = [...downloadCloudPickerRecords].find((record) => record.form === form);
      const picker = getDownloadCloudPicker(form);
      if (!existing) picker?.open();
      return;
    }

    if (action === 'download-select-file') {
      e.target.closest('form')?.querySelector('[data-download-file]')?.click();
      return;
    }

    if (action === 'download-select-folder') {
      e.target.closest('form')?.querySelector('[data-download-folder]')?.click();
      return;
    }

    const passwordToggle = e.target.closest('[data-action="toggle-password"]');
    if (passwordToggle) {
      const input = passwordToggle.closest('.db-password-field')?.querySelector('input');
      if (input) {
        const visible = input.type === 'text';
        input.type = visible ? 'password' : 'text';
        input.dataset.passwordVisible = visible ? 'false' : 'true';
        passwordToggle.innerHTML = '<span class="password-eye" aria-hidden="true"></span>';
        passwordToggle.setAttribute('aria-label', visible ? 'Ver contraseña' : 'Ocultar contraseña');
      }
      return;
    }

    const clientHomeAction = e.target.closest('.db-client-home-card[data-section]');
    if (clientHomeAction) {
      navigate(clientHomeAction.dataset.section);
      return;
    }

    const qa = e.target.closest('.db-quick-action[data-section], .db-profile-action[data-section]');
    if (qa) {
      navigate(qa.dataset.section);
    }

    const userOption = e.target.closest('.db-user-option[data-user-value]');
    if (userOption) {
      const picker = userOption.closest('.db-user-picker');
      const hidden = picker?.querySelector('input[type="hidden"]');
      const search = picker?.querySelector('[data-user-search]');
      const pickerUsers = picker?.dataset.membershipUserPicker === 'true'
        ? state.data.membershipDashboardUsers
        : state.data.users;
      const user = (pickerUsers ?? []).find((u) => String(u.user_id) === String(userOption.dataset.userId));
      if (hidden) hidden.value = userOption.dataset.userValue ?? '';
      if (search) search.value = userOption.dataset.userDisplay || userLabel(userOption.dataset.userId);
      syncUserAutofillFields(picker, user);
      updateDownloadMembershipOptions(picker?.closest('form'), user?.user_id ?? '');
      picker?.querySelector('.db-user-picker__menu')?.setAttribute('hidden', '');
      picker?.querySelectorAll('.db-user-option').forEach((option) => {
        option.hidden = false;
        option.style.display = '';
      });
      if (user) search?.setAttribute('aria-label', usernameLabel(user));
      if (picker?.dataset.membershipUserPicker === 'true') {
        setAdminTableSearch('membership_dashboard', hidden?.value || '');
        navigate('admin-table-editor');
        return;
      }
    }

    const taskCard = e.target.closest('.db-task-card[data-task-id]');

    if (action === 'view-as-cancel') {
      window.HiddenRoomViewAs?.cancelSelector?.();
      return;
    }

    if (taskCard && action === 'task-edit') {
      const task = (state.data.tasks ?? []).find((item) => String(item.id) === String(taskCard.dataset.taskId));
      const holder = document.querySelector('.db-admin-grid .db-card__inner');
      if (task && holder) holder.innerHTML = renderTaskForm(task);
    }

    if (action === 'task-cancel') {
      navigate(state.activeSection || 'collab-tasks');
    }

    if (taskCard && action === 'task-delete') {
      handleTaskDelete(taskCard.dataset.taskId);
    }

    if (action === 'permission-remove') {
      const btn = e.target.closest('[data-permission-id]');
      handlePermissionRemove(btn?.dataset.permissionId);
    }

    if (action === 'admin-user-edit') {
      const btn = e.target.closest('[data-user-uuid]');
      const userUuid = btn?.dataset.userUuid;
      if (userUuid) showAdminUserEditModal(userUuid);
    }

    if (action === 'share-login') {
      const btn = e.target.closest('[data-user-row]');
      if (btn?.dataset.userRow) handleShareLogin(btn.dataset.userRow);
    }

    if (action === 'copy-temp-password') {
      const btn = e.target.closest('[data-temp-password]');
      if (btn?.dataset.tempPassword) {
        navigator.clipboard?.writeText(btn.dataset.tempPassword)
          .then(() => showToast('Contraseña temporal copiada.', 'success'))
          .catch(() => showToast('No se pudo copiar automáticamente.', 'error'));
      }
    }

    if (action === 'copy-cloud-hiddenroom-url') {
      const btn = e.target.closest('[data-url]');
      const url = btn?.dataset.url;
      if (url) {
        navigator.clipboard?.writeText(url)
          .then(() => showToast('URL copiada a portapapeles.', 'success'))
          .catch(() => showToast('No se pudo copiar automáticamente.', 'error'));
      }
    }

    if (action === 'client-downloads-open-folder') {
      const folderKey = e.target.closest('[data-folder-key]')?.dataset.folderKey;
      if (folderKey) {
        setState({ clientDownloads: { selectedFolder: folderKey, browser: null } });
        renderSection(state.activeSection);
      }
      return;
    }

    if (action === 'client-downloads-back') {
      setState({ clientDownloads: { selectedFolder: null, browser: null } });
      renderSection(state.activeSection);
      return;
    }

    if (action === 'client-download-folder-open') {
      const button = e.target.closest('[data-download-reference]');
      const reference = button?.dataset.downloadReference || '';
      const request = cloudDownloadRequestFromHref(reference);
      if (!request) {
        showToast('La carpeta no tiene una ruta Cloud válida.', 'error');
        return;
      }
      const folderKey = state.clientDownloads?.selectedFolder;
      setState({
        clientDownloads: {
          selectedFolder: folderKey,
          browser: {
            name: button.dataset.downloadName || request.name,
            rootPath: joinCloudPath(request.path, request.name),
            path: joinCloudPath(request.path, request.name),
          },
        },
      });
      renderSection(state.activeSection);
      return;
    }

    if (action === 'client-download-folder-back') {
      const browser = state.clientDownloads?.browser;
      if (!browser) return;
      const atRoot = normalizeCloudPath(browser.path) === normalizeCloudPath(browser.rootPath);
      if (atRoot) {
        setState({ clientDownloads: { selectedFolder: state.clientDownloads?.selectedFolder || null, browser: null } });
      } else {
        const parentPath = parentCloudPath(browser.path);
        setState({
          clientDownloads: {
            selectedFolder: state.clientDownloads?.selectedFolder || null,
            browser: {
              ...browser,
              path: parentPath,
              name: parentPath.split('/').filter(Boolean).pop() || browser.name,
            },
          },
        });
      }
      renderSection(state.activeSection);
      return;
    }
    if (action === 'cloud-upload-file') {
      document.getElementById('js-cloud-file-input')?.click();
      return;
    }

    if (action === 'cloud-create-folder') {
      const name = window.prompt('Nombre de la nueva carpeta');
      if (name) {
        createCloudFolder(name)
          .then(() => renderSection(state.activeSection))
          .catch((err) => showToast(err.message || 'No se pudo crear la carpeta.', 'error'));
      }
      return;
    }

    if (action === 'cloud-open-folder' || action === 'cloud-breadcrumb') {
      const btn = e.target.closest('[data-path]');
      const path = btn?.dataset.path;
      if (path) {
        setState({ erpCloud: { currentPath: normalizeCloudPath(path) } });
        renderSection(state.activeSection);
      }
      return;
    }

    if (action === 'cloud-delete-item') {
      const btn = e.target.closest('[data-item-type][data-item-name]');
      if (btn) {
        deleteCloudFile(btn.dataset.itemType, btn.dataset.itemName)
          .then(() => renderSection(state.activeSection))
          .catch((err) => showToast(err.message || 'No se pudo eliminar.', 'error'));
      }
      return;
    }

    if (action === 'cloud-copy-link') {
      const btn = e.target.closest('[data-url]');
      const url = btn?.dataset.url;
      if (url) {
        navigator.clipboard?.writeText(url)
          .then(() => showToast('Enlace copiado.', 'success'))
          .catch(() => showToast('No se pudo copiar automáticamente.', 'error'));
      }
      return;
    }

    if (action === 'ig-analyze-media') {
      const btn = e.target.closest('[data-media-id]');
      handleIgAnalyzeMedia(btn?.dataset.mediaId);
      return;
    }

    if (action === 'ig-export-csv') {
      const btn = e.target.closest('[data-ranking]');
      exportIgRankingCsv(btn?.dataset.ranking || 'total');
      return;
    }

    if (action === 'ig-export-pdf') {
      exportIgAnalysisPdf();
      return;
    }

    if (action === 'ig-export-comments-markdown') {
      exportIgCommentsMarkdown();
      return;
    }


    if (action === 'instagram-scraper-rank-pdf') {
      exportInstagramScraperRankPdf();
      return;
    }

    if (action === 'instagram-scraper-rank-md') {
      exportInstagramScraperRankMarkdown();
      return;
    }

    if (action === 'instagram-scraper-reset-analysis') {
      resetInstagramScraperAnalysis();
      return;
    }
    if (action === 'instagram-scraper-pdf') {
      downloadInstagramScraperPdf();
      return;
    }

    if (action === 'instagram-scraper-md') {
      downloadInstagramScraperMarkdown();
      return;
    }

    if (action === 'instagram-scraper-load-last') {
      loadInstagramScraperLastResult();
      return;
    }

    if (action === 'ig-reset-analysis') {
      const igState = getIgMentionState();
      igState.analysis = null;
      igState.selectedMedia = null;
      igState.isAnalyzing = false;
      igState.error = '';
      renderSection('erp-ig-mention-rank');
      return;
    }

    if (action === 'refresh-session') {
      handleRefreshSession();
    }

    if (action === 'table-sort') {
      const btn = e.target.closest('[data-table-id][data-sort-field]');
      if (btn) {
        persistAdminTableSearchFromDOM();
        setTableSort(btn.dataset.tableId, btn.dataset.sortField);
        navigate(state.activeSection);
      }
    }

    if (action === 'export-admin-pdf') {
      handleAdminPdfExport(e.target.closest('[data-table-label]')?.dataset.tableLabel);
    }

    if (action === 'admin-table-save-all') {
      handleAdminTableSaveAll();
    }

    if (action === 'export-finance-pdf') {
      handleFinancePdfExport();
    }

    if (action === 'passline-preview') {
      handlePasslinePreview();
      return;
    }

    if (action === 'passline-import') {
      handlePasslineImport();
      return;
    }

    if (action === 'event-movement-edit') {
      const btn = e.target.closest('[data-event-movement]');
      if (btn?.dataset.eventMovement) handleEventMovementEdit(btn.dataset.eventMovement);
    }

    if (action === 'membership-cancel-row' || action === 'membership-finish-row') {
      const btn = e.target.closest('[data-row-original]');
      if (btn) handleMembershipRowStatusAction(action === 'membership-cancel-row' ? 'cancel' : 'finish', btn.dataset.rowOriginal);
      return;
    }

    if (action === 'admin-table-delete') {
      const btn = e.target.closest('[data-table-name][data-row-original]');
      if (btn) handleAdminTableDelete(btn.dataset.tableName, btn.dataset.rowOriginal);
    }

    if (action === 'admin-operation-receipt-share') {
      const btn = e.target.closest('[data-table-name][data-row-original]');
      if (btn) handleAdminOperationReceiptShare(btn.dataset.tableName, btn.dataset.rowOriginal);
      return;
    }

    if (action === 'operation-receipt') {
      const form = e.target.closest('form[data-form]');
      if (form) handleOperationReceipt(form);
    }
  });

  main?.addEventListener('change', (e) => {
    if (workforceController.handleChange(e)) return;
    if (crmController.handleChange(e)) return;
    const cloudFileInput = e.target.closest('#js-cloud-file-input');
    if (cloudFileInput && cloudFileInput.files?.length) {
      const file = cloudFileInput.files[0];
      uploadCloudFile(file)
        .then(() => renderSection(state.activeSection))
        .catch((err) => showToast(err.message || 'No se pudo subir el archivo.', 'error'))
        .finally(() => { if (cloudFileInput) cloudFileInput.value = ''; });
      return;
    }

    const cloudPrivacySelect = e.target.closest('select[data-action="cloud-set-privacy"]');
    if (cloudPrivacySelect) {
      cloudPrivacySelect.disabled = true;
      updateCloudFileSharing(cloudPrivacySelect.dataset.path, cloudPrivacySelect.dataset.itemName, cloudPrivacySelect.value)
        .then(() => renderSection(state.activeSection))
        .catch((err) => showToast(err.message || 'No se pudo actualizar la privacidad.', 'error'))
        .finally(() => { cloudPrivacySelect.disabled = false; });
      return;
    }
    const beatSaleInput = e.target.closest('input[name="beat_file"]');
    if (beatSaleInput) {
      const form = beatSaleInput.closest("form");
      form.__hrCloudSource = null;
      form.__hrCloudFile = null;
      const label = form.querySelector("[data-beat-sale-source]");
      if (label) label.textContent = "Selecciona un archivo de audio.";
    }

    const downloadFolderInput = e.target.closest('[data-download-folder]');
    if (downloadFolderInput) {
      const form = downloadFolderInput.closest('form');
      const files = [...(downloadFolderInput.files ?? [])];
      form.__hrCloudSource = null;
      form.__hrCloudFile = null;
      form.__hrDownloadFiles = files;
      form.__hrDownloadFolderName = selectedDownloadFolderName(files);
      const fileInput = form.querySelector('[data-download-file]');
      if (fileInput) fileInput.value = '';
      const label = form.querySelector('[data-download-source]');
      if (label) {
        label.textContent = files.length
          ? `Carpeta seleccionada: ${form.__hrDownloadFolderName || 'sin nombre'} (${files.length} archivos).`
          : 'Selecciona un archivo o carpeta para subir a Cloud.';
      }
      updateDownloadMembershipFields(form);
      return;
    }

    const downloadFileInput = e.target.closest("[data-download-file]");
    if (downloadFileInput) {
      const form = downloadFileInput.closest("form");
      form.__hrCloudSource = null;
      form.__hrCloudFile = null;
      form.__hrDownloadFiles = [];
      form.__hrDownloadFolderName = '';
      const folderInput = form.querySelector('[data-download-folder]');
      if (folderInput) folderInput.value = '';
      const label = form.querySelector("[data-download-source]");
      if (label) label.textContent = downloadFileInput.files?.[0]?.name
        ? `Archivo seleccionado: ${downloadFileInput.files[0].name}`
        : "Selecciona un archivo o carpeta para subir a Cloud.";
      updateDownloadMembershipFields(form);
    }

    const statusSelect = e.target.closest('select[data-action="task-status"]');
    const taskCard = statusSelect?.closest('.db-task-card[data-task-id]');
    if (statusSelect && taskCard) {
      handleTaskStatus(taskCard.dataset.taskId, statusSelect.value);
    }

    const roleSelect = e.target.closest('select[data-action="role-change"]');
    if (roleSelect) {
      handleRoleChange(roleSelect.dataset.userUuid, roleSelect.value);
    }

    const tableSelect = e.target.closest('select[data-action="table-editor-table"]');
    if (tableSelect) {
      persistAdminTableSearchFromDOM();
      setAdminTableName(tableSelect.value);
      navigate('admin-table-editor');
      return;
    }

    const tableColumnToggle = e.target.closest('input[data-action="admin-table-toggle-columns"][data-table-name]');
    if (tableColumnToggle) {
      setPersistedDataValue(`adminTableShowAll:${tableColumnToggle.dataset.tableName}`, tableColumnToggle.checked ? '1' : '0');
      navigate('admin-table-editor');
      return;
    }

    const membershipTableSearch = e.target.closest('input[data-table-search][data-admin-table-name="membership_dashboard"]');
    if (membershipTableSearch) {
      setAdminTableSearch('membership_dashboard', membershipTableSearch.value.trim());
      navigate('admin-table-editor');
      return;
    }

    const scrumEvent = e.target.closest('select[data-action="scrum-event-change"]');
    if (scrumEvent) {
      setPersistedDataValue('scrumEventId', scrumEvent.value);
      state.data.scrumEventId = scrumEvent.value;
      navigate(state.activeSection || 'collab-tasks');
      return;
    }

    const financeFilter = e.target.closest('select[data-action="finance-filter"]');
    if (financeFilter) {
      setPersistedDataValue(financeFilter.dataset.filterKey, financeFilter.value);
      if (financeFilter.dataset.filterKey === 'financeScope') {
        if (financeFilter.value === 'studio' && !persistedDataValue('financeStudio', '')) {
          setPersistedDataValue('financeStudio', 'IXT');
        }
      }
      navigate(state.activeSection);
      return;
    }

    const financeMovementView = e.target.closest('select[data-action="finance-movement-view"]');
    if (financeMovementView) {
      setPersistedDataValue('financeMovementView', financeMovementView.value);
      navigate(state.activeSection);
      return;
    }

    const collabFinanceEvent = e.target.closest('select[data-action="collab-finance-event"]');
    if (collabFinanceEvent) {
      setPersistedDataValue('collabFinanceEventId', collabFinanceEvent.value);
      navigate('collab-finance');
      return;
    }

    const mergeDuplicateMode = e.target.closest('select[data-action="merge-duplicate-mode"]');
    if (mergeDuplicateMode) {
      setPersistedDataValue('mergeDuplicateMode', mergeDuplicateMode.value);
      navigate('erp-ops');
      return;
    }

    const opsForm = e.target.closest('select[data-action="erp-ops-form"]');
    if (opsForm) {
      setPersistedDataValue('erpOpsForm', opsForm.value);
      navigate('erp-ops');
      return;
    }

    const authAuditFilter = e.target.closest('select[data-action="auth-audit-filter"]');
    if (authAuditFilter) {
      setPersistedDataValue('authAuditFilter', authAuditFilter.value);
      applyAuthAuditFilter(authAuditFilter.value);
      return;
    }

    const sessionField = e.target.closest('[data-session-type], [data-session-start]');
    if (sessionField) {
      updateSessionDerivedFields(sessionField.closest('form'));
      return;
    }

    const transactionField = e.target.closest('[data-transaction-service], [data-transaction-concept]');
    if (transactionField) {
      updateTransactionConceptFields(transactionField.closest('form'));
      return;
    }

    const downloadReleaseMode = e.target.closest('[data-download-release-mode], [data-download-source-type]');
    if (downloadReleaseMode) {
      updateDownloadMembershipFields(downloadReleaseMode.closest('form'));
      return;
    }
  });

  main?.addEventListener('input', (e) => {
    const tableSearch = e.target.closest('[data-table-search]');
    if (tableSearch) {
      const tableName = tableSearch.dataset.adminTableName;
      if (tableName && state.activeSection === 'admin-table-editor') {
        setAdminTableSearch(tableName, tableSearch.value.trim());
        window.clearTimeout(filterTableRows.remoteTimer);
        filterTableRows.remoteTimer = window.setTimeout(() => navigate('admin-table-editor'), 280);
      } else {
        filterTableRows(tableSearch);
      }
      return;
    }

    const sessionField = e.target.closest('[data-session-type], [data-session-start]');
    if (sessionField) {
      updateSessionDerivedFields(sessionField.closest('form'));
      return;
    }

    const transactionField = e.target.closest('[data-transaction-service], [data-transaction-concept]');
    if (transactionField) {
      updateTransactionConceptFields(transactionField.closest('form'));
      return;
    }

    const search = e.target.closest('[data-user-search]');
    if (!search) return;
    const picker = search.closest('.db-user-picker');
    if (picker?.dataset.membershipUserPicker === 'true') {
      setAdminTableSearch('membership_dashboard', '');
      filterUserPicker(search, { clearSelection: true });
      return;
    }
    filterUserPicker(search, { clearSelection: true });
  });

  main?.addEventListener('focusin', (e) => {
    const search = e.target.closest?.('[data-user-search]');
    if (!search) return;

    const picker = search.closest('.db-user-picker');
    const menu = picker?.querySelector('.db-user-picker__menu');
    if (menu) filterUserPicker(search);
  });

  main?.addEventListener('focusout', (e) => {
    const picker = e.target.closest?.('.db-user-picker');
    if (!picker) return;

    setTimeout(() => {
      if (!picker.contains(document.activeElement)) {
        picker.querySelector('.db-user-picker__menu')?.setAttribute('hidden', '');
      }
    }, 80);
  });

  main?.addEventListener('submit', (e) => {
    const workforceForm = e.target.closest('form[data-workforce-form]');
    if (workforceForm) {
      e.preventDefault();
      if (state.viewAs?.active) {
        showToast('La vista como usuario es de solo lectura.', 'error');
        return;
      }
      workforceController.handleSubmit(workforceForm);
      return;
    }
    const form = e.target.closest('form[data-form]');
    const crmForm = e.target.closest('form[data-crm-form]');
    if (crmForm) {
      e.preventDefault();
      if (state.viewAs?.active) {
        showToast('La vista como usuario es de solo lectura.', 'error');
        return;
      }
      crmController.handleSubmit(crmForm);
      return;
    }
    if (!form) return;

    e.preventDefault();
    form.dataset.operationAction = e.submitter?.dataset.operationAction || 'create';

    if (form.dataset.form === 'view-as') {
      handleViewAsSubmit(form);
      return;
    }

    if (form.dataset.form === 'finance-goals') {
      handleFinanceGoalsSave(form);
      return;
    }

    if (state.viewAs?.active) {
      showToast('La vista como usuario es de solo lectura.', 'error');
      return;
    }

    if (form.dataset.form === 'task-create') handleTaskCreate(form);
    if (form.dataset.form === 'task-update') handleTaskUpdate(form);
    if (form.dataset.form === 'account-update') handleAccountUpdate(form);
    if (form.dataset.form === 'permission-add') handlePermissionAdd(form);
    if (form.dataset.form === 'admin-table-update') handleAdminTableUpdate(form);
    if (form.dataset.form === 'event-finance-table-update') handleEventFinanceTableUpdate(form);
    if (form.dataset.form === 'user-merge') handleErpForm(form);
    if (form.dataset.form === 'membership-cancel') handleErpForm(form);
    if (form.dataset.form === 'membership-delivery') handleErpForm(form);
    if (form.dataset.form === 'membership-session-notes') handleErpForm(form);
    if (form.dataset.form === 'ig-list-media') handleIgListMedia(form);
    if (form.dataset.form === 'erp-ig-benefits-search') handleErpIgBenefitsSearch(form);
    if (form.dataset.form === 'instagram-scrape') handleInstagramScraper(form);
    if (form.dataset.form?.endsWith('-create') && !form.dataset.form.startsWith('task-')) {
      handleErpForm(form);
    }
  });
}

function handleFinanceGoalsSave(form) {
  const filters = state.data.erpFinanceFilters ?? getFinanceFilters();
  const values = formValues(form);
  const goalsByStudio = persistedDataValue('financeGoalsByStudio', {});
  const nextGoals = {
    income: Math.max(0, Number(values.income || 0)),
    profit: Math.max(0, Number(values.profit || 0)),
    hours: Math.max(0, Number(values.hours || 0)),
  };
  const next = {
    ...(goalsByStudio && typeof goalsByStudio === 'object' ? goalsByStudio : {}),
    [filters.studio]: nextGoals,
  };
  setPersistedDataValue('financeGoalsByStudio', next);
  showToast('Metas guardadas en este navegador.', 'success');
  navigate('erp-finance');
}


/* ================================================================
   Section 15a  ONBOARDING GATE
   -------------------------------------------------------------
   Non-bypassable modal shown when the logged-in user has:
     a) An email ending in @hiddenroom.local (must be replaced)
     b) A non-empty public.users.temp_password (must be changed)
   Both conditions can be true simultaneously; the modal handles both.
   temp_password is NEVER displayed, logged, or sent anywhere
   other than the check above.
================================================================ */

/**
 * Blocks the dashboard with a full-screen overlay until the user
 * completes all required onboarding steps.
 *
 * @param {boolean} needsEmail    - Must replace @hiddenroom.local email
 * @param {boolean} needsPassword - Must replace temporary password
 * @returns {Promise<void>}       - Resolves only after success + reload
 */
function showOnboardingModal(needsEmail, needsPassword) {
  return new Promise((resolve) => {
    // Remove any previous instance
    document.getElementById('js-onboarding-gate')?.remove();

    const overlay = document.createElement('div');
    overlay.id = 'js-onboarding-gate';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'onboarding-title');
    overlay.style.cssText = [
      'position:fixed',
      'inset:0',
      'background:rgba(0,0,0,.88)',
      'z-index:var(--hr-z-overlay,10001)',
      'display:flex',
      'align-items:center',
      'justify-content:center',
      'padding:16px',
    ].join(';');

    // Build the inner sections conditionally
    const emailSection = needsEmail ? `
      <section id="js-ob-email-section">
        <h3 style="margin:0 0 8px;font-size:1rem;">Actualiza tu correo electrónico</h3>
        <p style="margin:0 0 12px;font-size:.875rem;color:var(--db-muted,#aaa)">
          Tu cuenta usa un correo temporal. Debes ingresar un correo real para continuar.
        </p>
        <label class="db-field">
          <span>Nuevo correo electrónico</span>
          <input id="js-ob-email" type="email" autocomplete="email" placeholder="Nombre@ejemplo.com" required />
        </label>
        <div id="js-ob-email-error" style="color:#f87171;font-size:.8rem;min-height:18px;margin-top:4px;"></div>
      </section>
    ` : '';

    const passwordSection = needsPassword ? `
      <section id="js-ob-password-section" style="${needsEmail ? 'margin-top:20px;padding-top:20px;border-top:1px solid var(--db-border,#333);' : ''}">
        <h3 style="margin:0 0 8px;font-size:1rem;">Establece una nueva contraseña</h3>
        <p style="margin:0 0 12px;font-size:.875rem;color:var(--db-muted,#aaa)">
          Tu cuenta tiene una contraseña temporal. Debes crear una nueva contraseña para continuar.
        </p>
        <label class="db-field">
          <span>Nueva contraseña</span>
          <input id="js-ob-password" type="password" autocomplete="new-password" placeholder="Nueva contraseña" required />
        </label>
        <label class="db-field" style="margin-top:10px;">
          <span>Confirmar contraseña</span>
          <input id="js-ob-password-confirm" type="password" autocomplete="new-password" placeholder="Confirmar contraseña" required />
        </label>
        <div id="js-ob-password-error" style="color:#f87171;font-size:.8rem;min-height:18px;margin-top:4px;"></div>
      </section>
    ` : '';

    overlay.innerHTML = `
      <div style="background:var(--db-bg,#111);border:1px solid var(--db-border,#333);border-radius:10px;padding:28px 24px;max-width:460px;width:100%;max-height:90vh;overflow-y:auto;">
        <h2 id="onboarding-title" style="margin:0 0 6px;font-size:1.2rem;">Configuración inicial requerida</h2>
        <p style="margin:0 0 20px;font-size:.875rem;color:var(--db-muted,#aaa)">
          Debes completar los siguientes pasos antes de acceder al panel.
        </p>
        ${emailSection}
        ${passwordSection}
        <div id="js-ob-status" style="min-height:18px;font-size:.85rem;margin-top:12px;"></div>
        <div style="display:flex;gap:10px;margin-top:18px;flex-wrap:wrap;">
          <button id="js-ob-submit" class="btn-primary" type="button">Guardar y continuar</button>
          <button id="js-ob-logout" class="db-btn-secondary" type="button">Cerrar sesión</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    enhancePasswordToggles(overlay);

    // Prevent any click on the backdrop from closing it
    overlay.addEventListener('click', (e) => { e.stopPropagation(); });

    // Logout button
    overlay.querySelector('#js-ob-logout').addEventListener('click', () => {
      supabase.auth.signOut().finally(() => { window.location.href = './'; });
    });

    // Submit button
    overlay.querySelector('#js-ob-submit').addEventListener('click', async () => {
      const statusEl  = overlay.querySelector('#js-ob-status');
      const submitBtn = overlay.querySelector('#js-ob-submit');

      // Clear previous errors
      if (overlay.querySelector('#js-ob-email-error'))    overlay.querySelector('#js-ob-email-error').textContent    = '';
      if (overlay.querySelector('#js-ob-password-error')) overlay.querySelector('#js-ob-password-error').textContent = '';
      if (statusEl) statusEl.textContent = '';

      // ── Validate email ───────────────────────────────────────────
      let newEmail = null;
      if (needsEmail) {
        newEmail = (overlay.querySelector('#js-ob-email')?.value ?? '').trim();
        const emailErrorEl = overlay.querySelector('#js-ob-email-error');
        if (!newEmail) {
          if (emailErrorEl) emailErrorEl.textContent = 'El correo no puede estar vacío.';
          return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
          if (emailErrorEl) emailErrorEl.textContent = 'El formato del correo no es válido.';
          return;
        }
        if (newEmail.toLowerCase().endsWith('@hiddenroom.local')) {
          if (emailErrorEl) emailErrorEl.textContent = 'Ingresa un correo real, no @hiddenroom.local.';
          return;
        }
      }

      // ── Validate password ────────────────────────────────────────
      let newPassword = null;
      if (needsPassword) {
        newPassword         = overlay.querySelector('#js-ob-password')?.value ?? '';
        const confirmPass   = overlay.querySelector('#js-ob-password-confirm')?.value ?? '';
        const passErrorEl   = overlay.querySelector('#js-ob-password-error');
        // Retrieve the stored temp_password only for comparison — never display it.
        const tempPass      = state.user?.temp_password ?? '';

        if (!newPassword) {
          if (passErrorEl) passErrorEl.textContent = 'La contraseña no puede estar vacía.';
          return;
        }
        if (newPassword.length < 8) {
          if (passErrorEl) passErrorEl.textContent = 'La contraseña debe tener al menos 8 caracteres.';
          return;
        }
        if (tempPass && newPassword === tempPass) {
          if (passErrorEl) passErrorEl.textContent = 'La nueva contraseña no puede ser igual a la contraseña temporal.';
          return;
        }
        if (newPassword !== confirmPass) {
          if (passErrorEl) passErrorEl.textContent = 'Las contraseñas no coinciden.';
          return;
        }
      }

      // ── Apply updates ────────────────────────────────────────────
      submitBtn.disabled = true;
      if (statusEl) statusEl.textContent = 'Guardando...';

      try {
        // Build single auth.updateUser payload
        const authPayload = {};
        if (needsEmail)    authPayload.email    = newEmail;
        if (needsPassword) authPayload.password = newPassword;

        const { error: authError } = await supabase.auth.updateUser(authPayload);
        if (authError) throw authError;

        // If password changed, clear temp_password in public.users
        if (needsPassword) {
          const { error: clearTempError } = await supabase.rpc('clear_my_temp_password');

          if (clearTempError) {
            // Non-fatal: log quietly, don't expose to user
            console.warn('[HR] onboarding: could not clear temp_password', clearTempError);
          }
        }

        // NOTE: public.users.email intentionally NOT updated here;
        // the DB trigger syncs it from auth.users.email automatically.

        if (statusEl) {
          statusEl.style.color = '#4ade80';
          statusEl.textContent = needsEmail
            ? 'Configuración guardada. Si Supabase requiere confirmación, revisa tu bandeja de entrada. Recargando...'
            : 'Configuración guardada. Recargando...';
        }

        setTimeout(() => { window.location.reload(); }, 2200);
        resolve();

      } catch (err) {
        console.error('[HR] onboarding gate update:', err);
        submitBtn.disabled = false;
        if (statusEl) {
          statusEl.style.color = '#f87171';
          statusEl.textContent = err.message || 'No se pudo guardar. Intenta de nuevo.';
        }
      }
    });
  });
}


/* ================================================================
   Section 15  INIT
================================================================ */

async function init() {
  const session = await bootstrapSession();

  if (!session) {
    window.location.href = './';
    return;
  }

  setState({
    user:        session.user,
    actualUser:  session.actualUser || session.user,
    viewAs:      session.viewAs || null,
    roles:       session.roles,
    permissions: session.permissions,
  });
  window.HiddenRoomViewAs?.refreshNavigation?.(state.viewAs);
  window.HiddenRoomViewAs?.refreshBanner?.(state.viewAs);

  renderPortalNavigation();
  hydrateTopbar();
  applyRoleGates();
  syncLocalStorageRecords();

  attachSidebarListeners();
  attachPortalMobileListeners();
  attachUserMenuListeners();
  attachMainDelegation();
  attachRoutePersistenceListener();

  await loadAndRenderNotifications();

  // ── Onboarding gate ──────────────────────────────────────────────
  // Check if the user needs to complete mandatory onboarding steps
  // before they can access the dashboard.
  const needsEmailReplacement = (state.user?.email ?? '').toLowerCase().endsWith('@hiddenroom.local');
  // NOTE: temp_password is only read once here for the gate check, never displayed or logged.
  const hasTempPassword = Boolean(state.user?.temp_password);

  if (needsEmailReplacement || hasTempPassword) {
    await showOnboardingModal(needsEmailReplacement, hasTempPassword);
    // showOnboardingModal only resolves after both required steps are done.
    return; // init() re-runs after reload inside the modal on success.
  }
  // ── End onboarding gate ──────────────────────────────────────────

  navigate(initialSectionKey());
}

window.addEventListener('hiddenroom:ig-username-updated', (event) => {
  const igUsername = event.detail?.ig_username;
  if (!igUsername || !state.user) return;
  state.user = { ...state.user, ig_username: igUsername };
  hydrateTopbar();
});
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}


/* ================================================================
   Section 16  PUBLIC API
================================================================ */
export {
  navigate,
  showToast,
  state,
  expandRoles,
  hasRole,
  hasAnyRole,
  hasAllRoles,
  hasPermission,
  hasAnyPermission,
};

