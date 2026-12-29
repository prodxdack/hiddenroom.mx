#!/usr/bin/env node
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const fsp = require('fs/promises');
const http = require('http');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { URL } = require('url');
const { createLocalApiProxy } = require('./local-api-proxy');
const sharp = require('sharp');

const APP_DIR = __dirname;
loadEnv(path.join(APP_DIR, '.env'));
sharp.cache(false);
sharp.concurrency(Number(process.env.SHARP_CONCURRENCY || 1));

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const CLOUD_LOCAL_API_INTERNAL_URL = String(process.env.CLOUD_LOCAL_API_INTERNAL_URL || "").replace(/\/+$/, "");
const CLOUD_ROOT = process.env.CLOUD_HIDDENROOM_ROOT || process.env.CLOUD_ROOT;
const CLOUD_HIDDENROOM_URL = process.env.CLOUD_HIDDENROOM_URL || 'https://cloud.hiddenroom.mx';
const MYSAUTH_LOGO_URL = 'https://hiddenroom.mx/assets/img/mysauth-logo.webp';
const CLOUD_STATE_FILE = '.mysauth-cloud-state.json';
const CLOUD_TRASH_DIR = '.trash';
const CLOUD_TRASH_MANIFEST = '.manifest.json';
const CLOUD_SHARE_PRIVACIES = new Set(['public','link']);
const CLOUD_SHARE_TOKEN_BYTES = 24;
const PORT = Number(process.env.CLOUD_PORT || process.env.PORT || 3001);
const BIND_HOST = process.env.CLOUD_BIND_HOST || '0.0.0.0';
const MAX_UPLOAD_BYTES = Number(process.env.CLOUD_MAX_UPLOAD_BYTES || 100 * 1024 * 1024);
const FFMPEG_PATH = process.env.FFMPEG_PATH || resolveFfmpegStaticPath() || 'ffmpeg';
const BEAT_PREVIEW_MAX_UPLOAD_BYTES = Number(process.env.BEAT_PREVIEW_MAX_UPLOAD_BYTES || MAX_UPLOAD_BYTES);
const BEAT_MASTER_MP3_BITRATE = process.env.BEAT_MASTER_MP3_BITRATE || '192k';
const BEAT_PREVIEW_MP3_BITRATE = process.env.BEAT_PREVIEW_MP3_BITRATE || '160k';
const BEAT_STEMS_MAX_UPLOAD_BYTES = Number(process.env.BEAT_STEMS_MAX_UPLOAD_BYTES || 500 * 1024 * 1024);
const BEAT_COVER_MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
const BEAT_COVER_MAX_DIMENSION = 8000;
const BEAT_COVER_MAIN_SIZE = 1200;
const BEAT_COVER_THUMB_SIZE = 300;
const PRODUCER_AVATAR_MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
const PRODUCER_AVATAR_MAX_DIMENSION = 8000;
const PRODUCER_AVATAR_SIZE = 640;
const SERVER_STATUS_INTERVAL_MS = Number(process.env.SERVER_STATUS_INTERVAL_MS || 20_000);
const SERVER_STATUS_HISTORY_LIMIT = Number(process.env.SERVER_STATUS_HISTORY_LIMIT || 50);
const SERVER_STATUS_TABLE = process.env.SERVER_STATUS_TABLE || 'server_status_history';
const SERVER_STATUS_DISK_PATH = process.env.SERVER_STATUS_DISK_PATH || CLOUD_ROOT || '/';
const CLOUD_UPLOAD_PERMISSION = 'cloud.upload';
const BEAT_UPLOAD_PERMISSION = 'beats.upload';
const DOWNLOAD_TOKEN_TTL_MS = Number(process.env.CLOUD_DOWNLOAD_TOKEN_TTL_MS || 2 * 60 * 1000);
const BEAT_PERMISSION_KEYS = ['beat.store', 'beats.store', 'store.beats', 'store.beat', 'beat_store', 'beats', 'Beat Store', 'module.beats', 'module.beat-store'];
const BEAT_STORE_DIR = 'beats_store';
const BEAT_AUDIO_EXTENSIONS = new Set(['.mp3', '.wav', '.m4a', '.ogg', '.flac', '.aac', '.aif', '.aiff']);
const BEAT_UPLOAD_AUDIO_EXTENSIONS = new Set(['.wav']);
const BEAT_PREVIEW_AUDIO_EXTENSIONS = new Set(['.mp3']);
const BEAT_IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const BEAT_MIME_TYPES = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.flac': 'audio/flac',
  '.aac': 'audio/aac',
  '.aif': 'audio/aiff',
  '.aiff': 'audio/aiff',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};
const PUBLIC_CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Range, Content-Type, X-Beat-Product-Id, X-Beat-Slug, X-Beat-Crop, X-Producer-Profile-Id, X-Producer-Avatar-Crop, X-File-Name',
  'Access-Control-Expose-Headers': 'Accept-Ranges, Content-Length, Content-Range, Content-Disposition',
};
const API_CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-File-Name',
};
let lastCpuSnapshot = null;
let latestServerStatus = null;
let serverStatusHistory = [];
let serverStatusPersisting = false;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

// Only these formats may be served inline to the browser. Downloads keep the
// historical octet-stream/attachment contract, while previews use the real
// MIME type so native browser players can request byte ranges.
const CLOUD_PREVIEW_MIME_TYPES = {
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.gif': 'image/gif',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.aac': 'audio/aac',
  '.aif': 'audio/aiff',
  '.aiff': 'audio/aiff',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.oga': 'audio/ogg',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.wav': 'audio/wav',
  '.avi': 'video/x-msvideo',
  '.m4v': 'video/mp4',
  '.mkv': 'video/x-matroska',
  '.mov': 'video/quicktime',
  '.mp4': 'video/mp4',
  '.ogv': 'video/ogg',
  '.webm': 'video/webm',
  '.pdf': 'application/pdf',
  '.csv': 'text/csv; charset=utf-8',
  '.log': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.text': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};


if (!SUPABASE_URL || !SERVICE_ROLE_KEY || !CLOUD_ROOT) {
  console.error('Missing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, or CLOUD_HIDDENROOM_ROOT/CLOUD_ROOT');
  process.exit(1);
}

function resolveFfmpegStaticPath() {
  try { return require('ffmpeg-static'); } catch { return ''; }
}
function loadEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  const raw = fs.readFileSync(filePath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (!process.env[key]) process.env[key] = value;
  }
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
  res.end(body);
}
function sendJson(res, status, body) { send(res, status, JSON.stringify(body), { ...API_CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' }); }
function sendPublicJson(res, status, body) { send(res, status, JSON.stringify(body), { ...PUBLIC_CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' }); }
function fail(res, status, message) { sendJson(res, status, { success: false, error: message }); }
function failPublic(res, status, message) { sendPublicJson(res, status, { success: false, error: message }); }

function base64UrlEncode(value) {
  return Buffer.from(value).toString('base64url');
}

function base64UrlDecode(value) {
  return Buffer.from(String(value || ''), 'base64url').toString('utf8');
}

function signDownloadPayload(payload) {
  const body = base64UrlEncode(JSON.stringify(payload));
  const signature = crypto.createHmac('sha256', SERVICE_ROLE_KEY).update(body).digest('base64url');
  return `${body}.${signature}`;
}

function verifyDownloadToken(token) {
  const [body, signature] = String(token || '').split('.');
  if (!body || !signature) throw new Error('Enlace de descarga invalido.');
  const expected = crypto.createHmac('sha256', SERVICE_ROLE_KEY).update(body).digest('base64url');
  const expectedBuffer = Buffer.from(expected);
  const signatureBuffer = Buffer.from(signature);
  if (expectedBuffer.length !== signatureBuffer.length || !crypto.timingSafeEqual(expectedBuffer, signatureBuffer)) throw new Error('Enlace de descarga invalido.');
  let payload;
  try { payload = JSON.parse(base64UrlDecode(body)); } catch { throw new Error('Enlace de descarga invalido.'); }
  if (!payload.exp || Date.now() > Number(payload.exp)) throw new Error('El enlace de descarga expiro.');
  return payload;
}

function streamFile(req, res, filePath, stats, headers = {}) {
  const range = req.headers.range;
  const baseHeaders = {
    'Accept-Ranges': 'bytes',
    ...headers,
  };

  function pipeReadStream(options = {}) {
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(filePath, options);
    stream.on('error', (err) => {
      console.error('File stream failed:', err.message || err);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ success: false, error: 'No se pudo leer el archivo.' }));
        return;
      }
      res.destroy(err);
    });
    return stream.pipe(res);
  }

  if (range) {
    const match = String(range).match(/^bytes=(\d*)-(\d*)$/);
    if (!match) {
      res.writeHead(416, { ...baseHeaders, 'Content-Range': `bytes */${stats.size}` });
      return res.end();
    }
    let start = match[1] ? Number(match[1]) : 0;
    let end = match[2] ? Number(match[2]) : stats.size - 1;
    if (!match[1] && match[2]) {
      const suffix = Number(match[2]);
      start = Math.max(stats.size - suffix, 0);
      end = stats.size - 1;
    }
    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= stats.size) {
      res.writeHead(416, { ...baseHeaders, 'Content-Range': `bytes */${stats.size}` });
      return res.end();
    }
    end = Math.min(end, stats.size - 1);
    res.writeHead(206, { ...baseHeaders, 'Content-Length': end - start + 1, 'Content-Range': `bytes ${start}-${end}/${stats.size}` });
    return pipeReadStream({ start, end });
  }

  res.writeHead(200, { ...baseHeaders, 'Content-Length': stats.size });
  return pipeReadStream();
}

function cloudPreviewMimeType(name) {
  return CLOUD_PREVIEW_MIME_TYPES[path.extname(String(name || '')).toLowerCase()] || null;
}
async function detectCloudPreviewMimeType(name, filePath) {
  const named = cloudPreviewMimeType(name);
  if (named) return named;
  let handle;
  try {
    handle = await fsp.open(filePath, 'r');
    const header = Buffer.alloc(32);
    await handle.read(header, 0, header.length, 0);
    if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) return 'image/jpeg';
    if (header.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
    if (header.toString('ascii', 0, 4) === 'GIF8') return 'image/gif';
    if (header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
    if (header[0] === 0x42 && header[1] === 0x4d) return 'image/bmp';
    if ((header[0] === 0x49 && header[1] === 0x49 && header[2] === 0x2a && header[3] === 0x00) || (header[0] === 0x4d && header[1] === 0x4d && header[2] === 0x00 && header[3] === 0x2a)) return 'image/tiff';
    if (header.toString('ascii', 4, 8) === 'ftyp') {
      const brand = header.toString('ascii', 8, 12).toLowerCase();
      if (brand === 'avif' || brand === 'avis') return 'image/avif';
      if (brand === 'heic' || brand === 'heix' || brand === 'hevc' || brand === 'hevx') return 'image/heic';
    }
  } catch {
    return null;
  } finally {
    await handle?.close().catch(() => {});
  }
  return null;
}


function normalizeCloudPath(input) {
  if (!input || input === '/') return '/';
  let normalized = String(input).replace(/\\/g, '/').replace(/\/+/g, '/');
  if (normalized.startsWith('/../') || normalized === '/..') throw new Error('Ruta no permitida.');
  if (!normalized.startsWith('/')) normalized = `/${normalized}`;
  if (normalized !== '/' && normalized.endsWith('/')) normalized = normalized.slice(0, -1);
  if (normalized.split('/').some((part) => part === '..')) throw new Error('Ruta no permitida.');
  return normalized;
}

function safeChildName(raw) {
  const name = String(raw || '').trim();
  if (!name || name === '.' || name === '..' || name.includes('/') || name.includes('\\') || /[\u0000-\u001f\u007f]/.test(name)) throw new Error('Nombre no permitido.');
  return name;
}

function parseRoles(rawRoles) {
  return String(rawRoles || '').split(',').map((role) => role.trim().toLowerCase()).filter(Boolean);
}

function isAdminRole(roles) {
  return roles.includes('admin');
}

function getBearerToken(req) {
  const auth = req.headers.authorization || '';
  const match = auth.match(/^Bearer\s+(.+)$/i);
  return match ? match[1] : null;
}

function supabaseHeaders() {
  return { Authorization: `Bearer ${SERVICE_ROLE_KEY}`, apikey: SERVICE_ROLE_KEY, Accept: 'application/json' };
}

async function supabaseFetch(pathname, options = {}) {
  const url = new URL(pathname, SUPABASE_URL);
  const res = await fetch(url, options);
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(body?.msg || body?.message || body?.error_description || body?.error || `Supabase ${res.status}`);
  return body;
}

function cloudDownloadReference(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  let parsed;
  try { parsed = new URL(raw, CLOUD_HIDDENROOM_URL); } catch { return null; }
  if (!['/api/download', '/api/download-link', '/api/download-folder'].includes(parsed.pathname)) return null;
  const requestedPath = parsed.searchParams.get('path');
  const name = parsed.searchParams.get('name');
  if (!requestedPath || !name) return null;
  return {
    path: normalizeCloudPath(requestedPath),
    name: safeChildName(name),
    type: parsed.pathname === '/api/download-folder' ? 'folder' : 'file',
  };
}

async function findAuthorizedLegacyDownload(user, requestedName) {
  const operationalUserId = String(user.profile?.user_id || '').trim();
  if (!operationalUserId) return null;
  const name = safeChildName(requestedName);
  const encodedUserId = encodeURIComponent(operationalUserId);
  const downloads = await supabaseFetch(`/rest/v1/downloads?select=storage_path,type,release_mode,membership_id,membership_delivery_id,membership_cycle_number&user_id=eq.${encodedUserId}&limit=1000`, {
    headers: supabaseHeaders(),
  });
  const membershipDownloads = (Array.isArray(downloads) ? downloads : []).filter((row) => row?.release_mode === 'membership_delivery');
  let releasedDeliveryIds = new Set();
  let releasedMembershipCycles = new Set();
  if (membershipDownloads.length) {
    const deliveries = await supabaseFetch(`/rest/v1/membership_material_deliveries?select=id,membership_id,cycle_number,delivered_at&user_id=eq.${encodedUserId}&limit=1000`, {
      headers: supabaseHeaders(),
    });
    releasedDeliveryIds = new Set((Array.isArray(deliveries) ? deliveries : [])
      .filter((row) => row?.delivered_at)
      .map((row) => String(row.id))
      .filter(Boolean));
    releasedMembershipCycles = new Set((Array.isArray(deliveries) ? deliveries : [])
      .filter((row) => row?.delivered_at && row?.cycle_number !== null && row?.cycle_number !== undefined)
      .map((row) => `${row.membership_id || ''}\u0000${row.cycle_number}`));
  }
  for (const download of Array.isArray(downloads) ? downloads : []) {
    if (download.release_mode === 'membership_delivery') {
      const released = (download.membership_delivery_id && releasedDeliveryIds.has(String(download.membership_delivery_id)))
        || releasedMembershipCycles.has(`${download.membership_id || ''}\u0000${download.membership_cycle_number}`);
      if (!released) continue;
    }
    let reference;
    try { reference = cloudDownloadReference(download.storage_path); } catch { reference = null; }
    if (!reference || reference.type !== 'file' || reference.name !== name) continue;
    if (!/^\/users\/[^/]+\/downloads$/i.test(reference.path)) continue;
    return reference;
  }
  return null;
}

function slugifyUsername(value, fallback) {
  const normalized = String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/[-._]{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return normalized || fallback;
}

function permissionsInclude(permissions, keys) {
  const normalized = new Set(permissions.map((permission) => String(permission).toLowerCase()));
  return keys.some((key) => normalized.has(String(key).toLowerCase()));
}

async function fetchPermissions(userId) {
  const rows = await supabaseFetch(`/rest/v1/user_permissions?select=permission_key&user_id=eq.${encodeURIComponent(userId)}`, {
    headers: supabaseHeaders(),
  }).catch((err) => {
    console.error('Permissions lookup failed:', err.message || err);
    return [];
  });
  return Array.isArray(rows) ? rows.map((row) => row.permission_key).filter(Boolean) : [];
}

async function hasBeatStoreDownload(userId) {
  const downloads = await supabaseFetch(`/rest/v1/store_downloads?select=product_id&user_id=eq.${encodeURIComponent(userId)}&available=eq.true&limit=50`, {
    headers: supabaseHeaders(),
  }).catch(() => []);
  const productIds = [...new Set((Array.isArray(downloads) ? downloads : []).map((row) => row.product_id).filter(Boolean))];
  if (!productIds.length) return false;
  const ids = productIds.map((id) => String(id).replace(/[^a-zA-Z0-9_-]/g, '')).filter(Boolean).join(',');
  const products = await supabaseFetch(`/rest/v1/store_products?select=id&id=in.(${ids})&category=eq.beats&limit=1`, {
    headers: supabaseHeaders(),
  }).catch(() => []);
  return Array.isArray(products) && products.length > 0;
}

async function requireCloudUser(req) {
  const token = getBearerToken(req);
  if (!token) { const err = new Error('Sesión requerida.'); err.status = 401; throw err; }
  if (!token.includes('.')) {
    if (!CLOUD_LOCAL_API_INTERNAL_URL) { const err = new Error('La sesión local de Cloud no está habilitada.'); err.status = 401; throw err; }
    let response;
    try {
      response = await fetch(CLOUD_LOCAL_API_INTERNAL_URL + '/auth/validate', {
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
        signal: AbortSignal.timeout(5000),
      });
    } catch { const err = new Error('El servicio local de sesiones Cloud no está disponible.'); err.status = 503; throw err; }
    const body = await response.json().catch(() => null);
    const identity = body?.identity;
    if (!response.ok || !identity?.authSubject || !identity?.businessUserId || !identity?.rootSlug) {
      const err = new Error(body?.error || 'Sesión local de Cloud inválida.'); err.status = response.status === 403 ? 403 : 401; throw err;
    }
    const roles = Array.isArray(identity.roles) ? identity.roles : [];
    const permissions = Array.isArray(identity.permissions) ? identity.permissions : [];
    const isAdmin = isAdminRole(roles);
    const user = {
      id: identity.authSubject,
      profile: { id: identity.authSubject, user_id: String(identity.businessUserId), username: String(identity.rootSlug), display_name: String(identity.rootSlug), email: null, roles: roles.join(',') },
      roles, permissions, isAdmin, localSession: true, localToken: token,
      isAcademiaAdmin: permissionsInclude(permissions, ['academia.admin']),
      isApprovedProducer: false,
      hasBeatStore: isAdmin || permissionsInclude(permissions, BEAT_PERMISSION_KEYS),
      canUpload: isAdmin || permissionsInclude(permissions, [CLOUD_UPLOAD_PERMISSION]),
      canUploadBeats: isAdmin || permissionsInclude(permissions, [BEAT_UPLOAD_PERMISSION]),
    };
    if (!isAdmin) await ensureUserCloudFolder(user);
    return user;
  }
  const userData = await supabaseFetch('/auth/v1/user', {
    headers: { Authorization: `Bearer ${token}`, apikey: SERVICE_ROLE_KEY, Accept: 'application/json' },
  });
  const userId = userData?.id;
  if (!userId) { const err = new Error('Sesión inválida.'); err.status = 401; throw err; }

  const encodedUserId = encodeURIComponent(userId);
  const profiles = await supabaseFetch(`/rest/v1/users?select=id,user_id,username,display_name,email,roles&or=(id.eq.${encodedUserId},user_id.eq.${encodedUserId})&limit=1`, {
    headers: supabaseHeaders(),
  });
  const profile = Array.isArray(profiles) ? profiles[0] : null;
  if (!profile) { const err = new Error('Perfil no encontrado.'); err.status = 403; throw err; }

  const roles = parseRoles(profile.roles);
  const permissions = await fetchPermissions(userId);
  const isAdmin = isAdminRole(roles);
  const isAcademiaAdmin = permissionsInclude(permissions, ['academia.admin']);
  const producerProfiles = await supabaseFetch(`/rest/v1/producer_profiles?select=id,approval_status,is_active&user_id=eq.${encodedUserId}&limit=1`, { headers: supabaseHeaders() }).catch(() => []);
  const producerProfile = Array.isArray(producerProfiles) ? producerProfiles[0] : null;
  const isApprovedProducer = Boolean(producerProfile?.is_active && producerProfile?.approval_status === 'approved');
  const hasBeatStore = isAdmin || permissionsInclude(permissions, BEAT_PERMISSION_KEYS) || await hasBeatStoreDownload(userId);
  const user = {
    id: userId,
    profile,
    roles,
    permissions,
    isAdmin,
    isAcademiaAdmin,
    isApprovedProducer,
    canUpload: isAdmin || permissionsInclude(permissions, [CLOUD_UPLOAD_PERMISSION]),
    canUploadBeats: isAdmin || permissionsInclude(permissions, [BEAT_UPLOAD_PERMISSION]),
    hasBeatStore,
  };

  if (!isAdmin) await ensureUserCloudFolder(user);
  return user;
}

function getUserCloudRoot(user) {
  const operationalUserId = String(user.profile?.user_id || "").trim();
  if (!operationalUserId) {
    const err = new Error("El perfil no tiene user_id operativo; no se puede crear una ruta Cloud.");
    err.status = 409;
    throw err;
  }
  const label = user.profile?.username || user.profile?.display_name || user.profile?.email || operationalUserId;
  const slug = slugifyUsername(label, 'user');
  return path.join(path.resolve(CLOUD_ROOT), 'users', `${operationalUserId}__${slug}`);
}

async function ensureUserCloudFolder(user) {
  const userRoot = getUserCloudRoot(user);
  const folders = ['uploads', 'downloads', 'private'];
  if (user.hasBeatStore) folders.push('beats');
  await fsp.mkdir(userRoot, { recursive: true });
  await Promise.all(folders.map((folder) => fsp.mkdir(path.join(userRoot, folder), { recursive: true })));
  return userRoot;
}

function getCloudBaseRoot(user) {
  return user.isAdmin ? path.resolve(CLOUD_ROOT) : getUserCloudRoot(user);
}

function cloudStatePath(baseRoot) {
  const resolvedRoot = path.resolve(baseRoot);
  const statePath = path.resolve(resolvedRoot, CLOUD_STATE_FILE);
  assertInsideRoot(resolvedRoot, statePath);
  return statePath;
}

async function readCloudState(baseRoot) {
  try {
    const raw = await fsp.readFile(cloudStatePath(baseRoot), 'utf8');
    const parsed = JSON.parse(raw);
    return { favorites: Array.isArray(parsed?.favorites) ? parsed.favorites : [], shares: Array.isArray(parsed?.shares) ? parsed.shares : [] };
  } catch (err) {
    if (err?.code === 'ENOENT' || err instanceof SyntaxError) return { favorites: [], shares: [] };
    throw err;
  }
}

async function writeCloudState(baseRoot, state) {
  const favorites = Array.isArray(state?.favorites) ? state.favorites : [];
  const shares = Array.isArray(state?.shares) ? state.shares : [];
  await writeAtomicCloudFile(cloudStatePath(baseRoot), JSON.stringify({ version: 1, favorites, shares }, null, 2));
}

function favoriteKey(requestedPath, name) {
  return normalizeCloudPath(requestedPath) + '\u0000' + safeChildName(name);
}

function cloudShareKey(p,n){return favoriteKey(p,n)}
function normalizeCloudSharePrivacy(v){v=String(v||'').trim().toLowerCase();if(v==='private')return v;if(!CLOUD_SHARE_PRIVACIES.has(v))throw Error('Privacidad no permitida.');return v}
function cloudShareUrl(t){return String(CLOUD_HIDDENROOM_URL).replace(/\/$/,'')+'/share/'+encodeURIComponent(t)}
function validCloudShareEntry(e){try{return Boolean(e&&new RegExp('^[a-f0-9]{'+(CLOUD_SHARE_TOKEN_BYTES*2)+'}$','i').test(String(e.token||''))&&CLOUD_SHARE_PRIVACIES.has(String(e.privacy||''))&&cloudShareKey(e.path,e.name)&&(!e.kind||['file','folder'].includes(e.kind)))}catch{return false}}
function relocateCloudShare(entry, oldItemPath, newItemPath, isFolder) {
  try {
    const entryPath = normalizeCloudPath(entry.path), entryName = safeChildName(entry.name);
    const entryFullPath = cloudShareKey(entryPath, entryName).replace('\u0000', '/');
    if (entryFullPath === oldItemPath) {
      const split = newItemPath.lastIndexOf('/');
      return { ...entry, path: split <= 0 ? '/' : newItemPath.slice(0, split), name: newItemPath.slice(split + 1) };
    }
    if (isFolder && entryFullPath.startsWith(oldItemPath + '/')) {
      const movedPath = newItemPath + entryFullPath.slice(oldItemPath.length), split = movedPath.lastIndexOf('/');
      return { ...entry, path: split <= 0 ? '/' : movedPath.slice(0, split), name: movedPath.slice(split + 1) };
    }
  } catch {}
  return entry;
}
function requireShareAdmin(u){if(!u.isAdmin){const e=Error('Solo admin puede compartir archivos.');e.status=403;throw e}}
async function setCloudFileSharing(user,req,res){
  requireShareAdmin(user);
  const body=await readJson(req),parent=normalizeCloudPath(body.path),name=safeChildName(body.name),kind=String(body.type||'file').toLowerCase(),privacy=normalizeCloudSharePrivacy(body.privacy),root=path.resolve(CLOUD_ROOT);
  if(!['file','folder'].includes(kind))throw Error('Tipo de elemento no permitido.');
  const {child}=await resolveSafeChild(root,parent,name,{mustExist:true}),stats=await fsp.stat(child);
  if(kind==='file'&&!stats.isFile())throw Error('El elemento no es un archivo.');
  if(kind==='folder'&&!stats.isDirectory())throw Error('El elemento no es una carpeta.');
  const state=await readCloudState(root),key=cloudShareKey(parent,name),shares=(state.shares||[]).filter(validCloudShareEntry).filter(entry=>{try{return cloudShareKey(entry.path,entry.name)!==key}catch{return false}});
  let share=null;
  if(privacy!=='private'){share={token:crypto.randomBytes(CLOUD_SHARE_TOKEN_BYTES).toString('hex'),path:parent,name,kind,privacy,createdAt:new Date().toISOString()};shares.push(share)}
  await writeCloudState(root,{favorites:state.favorites,shares});
  sendJson(res,200,{success:true,privacy,share_url:share?cloudShareUrl(share.token):null});
}
async function resolveCloudShareEntry(raw){
  const token=String(raw||'').trim();
  if(!new RegExp('^[a-f0-9]{'+(CLOUD_SHARE_TOKEN_BYTES*2)+'}$','i').test(token)){const error=Error('Enlace compartido no válido.');error.status=404;throw error}
  const root=path.resolve(CLOUD_ROOT),state=await readCloudState(root),share=(state.shares||[]).find(entry=>validCloudShareEntry(entry)&&entry.token.toLowerCase()===token.toLowerCase());
  if(!share){const error=Error('Enlace compartido no encontrado.');error.status=404;throw error}
  const {name,child}=await resolveSafeChild(root,share.path,share.name,{mustExist:true}),stats=await fsp.stat(child);
  return{root,share,name,child,stats};
}
async function resolveSharedFolder(raw,relativePath='/'){
  const entry=await resolveCloudShareEntry(raw);
  if((entry.share.kind||'file')!=='folder'||!entry.stats.isDirectory()){const error=Error('El enlace no apunta a una carpeta.');error.status=404;throw error}
  const base=await fsp.realpath(entry.child),relative=normalizeCloudPath(relativePath||'/'),candidate=path.resolve(base,'.'+relative);
  assertInsideRoot(base,candidate);
  const child=await fsp.realpath(candidate);assertInsideRoot(base,child);
  const stats=await fsp.stat(child);if(!stats.isDirectory()){const error=Error('La carpeta compartida no está disponible.');error.status=404;throw error}
  return{...entry,folderRoot:base,child,stats,relativePath:relative};
}
async function resolveSharedFile(raw,relativePath=null,requestedName=null){
  const entry=await resolveCloudShareEntry(raw);
  if((entry.share.kind||'file')==='folder'){
    if(requestedName===null||requestedName===undefined){const error=Error('Selecciona un archivo dentro de la carpeta compartida.');error.status=404;throw error}
    const folder=await resolveSharedFolder(raw,relativePath||'/'),name=safeChildName(requestedName),candidate=path.resolve(folder.child,name);
    assertInsideRoot(folder.folderRoot,candidate);
    const child=await fsp.realpath(candidate);assertInsideRoot(folder.folderRoot,child);
    const stats=await fsp.stat(child);if(!stats.isFile()){const error=Error('El archivo compartido no está disponible.');error.status=404;throw error}
    return{...folder,name,child,stats};
  }
  if(!entry.stats.isFile()){const error=Error('El archivo compartido no está disponible.');error.status=404;throw error}
  return entry;
}
async function streamSharedFile(req,res,url){
  const {name,child,stats}=await resolveSharedFile(url.searchParams.get('token'),url.searchParams.get('path'),url.searchParams.get('name')),mode=url.searchParams.get('mode')==='view'?'view':'download',type=mode==='view'?await detectCloudPreviewMimeType(name,child):null,inline=mode==='view'&&Boolean(type),encoded=encodeURIComponent(name).replace(/['()]/g,escape).replace(/\\*/g,'%2A'),safe=name.replace(/["\\r\\n]/g,'_');
  return streamFile(req,res,child,stats,{...PUBLIC_CORS_HEADERS,'Content-Type':type||'application/octet-stream','Content-Disposition':(inline?'inline':'attachment')+'; filename="'+safe+'"; filename*=UTF-8\\'\\''+encoded,'Cache-Control':'no-cache, max-age=0, must-revalidate','X-Content-Type-Options':'nosniff'});
}
function escapeHtml(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function sharedPageHeaders(share){const robots=share.privacy==='public'?'index,follow':'noindex,nofollow';return{robots,csp:"default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https://hiddenroom.mx data:; media-src 'self'; frame-src 'self'; base-uri 'none'; form-action 'none'"}}
function sharedPageShell({title,robots,content,script='',actions=''}){return'<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="'+robots+'"><meta name="theme-color" content="#f5f6f8"><link rel="stylesheet" href="/cloud-preview-component.css?v=20261228-preview-component-v2"><title>'+escapeHtml(title)+' — MysAuth Cloud</title><style>*{box-sizing:border-box}body{margin:0;padding:28px;background:#f5f6f8;color:#17191d;font:16px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;display:grid;place-items:center;min-height:100vh}.card{width:min(760px,100%);padding:28px;border:1px solid #e6e8eb;border-radius:24px;background:#fff;box-shadow:0 18px 60px #1a243010}.share-header{display:flex;align-items:center;gap:12px;margin-bottom:22px}.share-logo{display:block;width:min(190px,52vw);height:auto;max-height:52px;object-fit:contain;object-position:left center;filter:brightness(0)}.share-product{color:#858a92;font-size:.76rem;letter-spacing:.16em;text-transform:uppercase}h1{margin:0 0 20px;font-size:clamp(1.35rem,4vw,2rem);line-height:1.2;overflow-wrap:anywhere}.preview{display:grid;place-items:center;min-height:200px;padding:22px;background:#f3f5f6;border:1px solid #eceef0;border-radius:18px}.preview img,.preview video,.preview iframe{max-width:100%;width:100%;border:0;border-radius:12px}.preview img{max-height:70vh;object-fit:contain}.preview iframe{min-height:60vh;background:#fff}.preview .empty{color:#7d838b}.audio-preview{width:100%;min-width:0}.folder-list{display:grid;width:100%;gap:8px}.folder-entry{display:flex;align-items:center;justify-content:space-between;gap:12px;min-width:0;padding:13px 15px;border:1px solid #e4e8e9;border-radius:12px;background:#fff;color:#20272b;text-decoration:none}.folder-entry:hover{border-color:#9ac8be;background:#f7fbfa}.folder-entry-main{display:flex;align-items:center;gap:10px;min-width:0}.folder-entry-name{overflow-wrap:anywhere}.folder-entry-meta{flex:none;color:#78817f;font-size:.8rem}.folder-entry-icon{color:#197b6d;font-size:1.2rem}.folder-back{display:inline-flex;margin:0 0 14px;color:#197b6d;text-decoration:none;font-weight:650}.actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:18px}.actions a{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 20px;border-radius:12px;background:#197b6d;color:#fff;text-decoration:none;font-weight:650}.actions a.secondary{background:#eef3f1;color:#17675d}@media(max-width:560px){body{padding:16px;overflow-x:hidden}.card{padding:20px;border-radius:20px}.preview{min-height:160px;padding:16px}.folder-entry{padding:12px}.folder-entry-meta{font-size:.72rem}}</style></head><body><main class="card"><header class="share-header"><img class="share-logo" src="'+MYSAUTH_LOGO_URL+'" alt="MysAuth"><span class="share-product">Cloud</span></header>'+content+actions+'</main>'+script+'</body></html>'}
function sharedHtmlResponse(res,html,share){const {robots,csp}=sharedPageHeaders(share);return send(res,200,html,{...PUBLIC_CORS_HEADERS,'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache, max-age=0, must-revalidate','Content-Security-Policy':csp})}
async function renderSharedFilePage(req,res,{share,name,stats,token,url}){
  const folderShare=(share.kind||'file')==='folder',relativePath=url.searchParams.get('path')||'/',view='/api/shared-file?token='+encodeURIComponent(token)+(folderShare?'&path='+encodeURIComponent(relativePath)+'&name='+encodeURIComponent(name):'')+'&mode=view',download='/api/shared-file?token='+encodeURIComponent(token)+(folderShare?'&path='+encodeURIComponent(relativePath)+'&name='+encodeURIComponent(name):'')+'&mode=download',type=await detectCloudPreviewMimeType(name,(await resolveSharedFile(token,folderShare?relativePath:null,folderShare?name:null)).child)||'';
  let preview='<p class="empty">No hay vista previa para este formato.</p>',script='';
  if(type.startsWith('image/'))preview='<img src="'+view+'" alt="'+escapeHtml(name)+'">';
  else if(type.startsWith('audio/')){preview='<div class="cloud-audio-preview"><div class="cloud-audio-waveform" aria-label="Forma de onda del audio"><button class="cloud-audio-toggle" type="button" aria-label="Reproducir audio">▶</button><span class="cloud-audio-waveform-status" role="status">Generando forma de onda…</span></div><audio id="cloud-share-audio" class="cloud-audio-media" data-size="'+stats.size+'" data-wav="'+(type==='audio/wav'||/\\.wav$/i.test(name)?'true':'false')+'" playsinline preload="metadata" src="'+view+'"></audio></div>';script='<script type="module" src="/cloud-audio-player.js?v=20261228-preview-component-v2"></script>'}
  else if(type.startsWith('video/'))preview='<video controls playsinline preload="metadata" src="'+view+'"></video>';
  else if(type==='application/pdf'||type.startsWith('text/')||type==='application/json'||type==='application/xml')preview='<iframe title="Vista previa" src="'+view+'"></iframe>';
  const back=folderShare?'<a class="folder-back" href="/share/'+encodeURIComponent(token)+'?path='+encodeURIComponent(relativePath)+'">← Volver a la carpeta</a>':'',content=back+'<h1>'+escapeHtml(name)+'</h1><section class="preview">'+preview+'</section>',actions='<nav class="actions" aria-label="Acciones del archivo"><a href="'+download+'">Descargar</a><a class="secondary" href="'+view+'" target="_blank" rel="noopener">Abrir archivo</a></nav>';
  return sharedHtmlResponse(res,sharedPageShell({title:name,robots:sharedPageHeaders(share).robots,content,script,actions}),share)
}
async function renderSharedFolderPage(res,entry,token,relativePath){
  const folder=await resolveSharedFolder(token,relativePath),entries=await fsp.readdir(folder.child,{withFileTypes:true}),rows=[];
  for(const item of entries){if(item.name.startsWith('.'))continue;const candidate=path.resolve(folder.child,item.name);try{assertInsideRoot(folder.folderRoot,candidate);const real=await fsp.realpath(candidate);assertInsideRoot(folder.folderRoot,real);const stats=await fsp.stat(real);if(!stats.isFile()&&!stats.isDirectory())continue;const next=normalizeCloudPath((folder.relativePath==='/'?'':folder.relativePath)+'/'+item.name),isFolder=stats.isDirectory(),href=isFolder?'/share/'+encodeURIComponent(token)+'?path='+encodeURIComponent(next):'/share/'+encodeURIComponent(token)+'?path='+encodeURIComponent(folder.relativePath)+'&file='+encodeURIComponent(item.name),icon=isFolder?'▰':'◦',meta=isFolder?'Carpeta':formatBytes(stats.size);rows.push({name:item.name,isFolder,href,icon,meta})}catch{}}
  rows.sort((a,b)=>a.isFolder===b.isFolder?a.name.localeCompare(b.name,'es',{sensitivity:'base'}):a.isFolder?-1:1);
  const parent=folder.relativePath==='/'?null:folder.relativePath.slice(0,folder.relativePath.lastIndexOf('/'))||'/',back=parent?'<a class="folder-back" href="/share/'+encodeURIComponent(token)+'?path='+encodeURIComponent(parent)+'">← Carpeta anterior</a>':'',folderName=folder.relativePath==='/'?entry.name:entry.name+folder.relativePath;
  const listing=rows.length?'<div class="folder-list">'+rows.map(row=>'<a class="folder-entry" href="'+row.href+'"><span class="folder-entry-main"><span class="folder-entry-icon" aria-hidden="true">'+row.icon+'</span><strong class="folder-entry-name">'+escapeHtml(row.name)+'</strong></span><span class="folder-entry-meta">'+row.meta+'</span></a>').join('')+'</div>':'<p class="empty">Esta carpeta está vacía.</p>';
  const content=back+'<h1>'+escapeHtml(folderName)+'</h1><section class="preview">'+listing+'</section>';
  return sharedHtmlResponse(res,sharedPageShell({title:folderName,robots:sharedPageHeaders(entry.share).robots,content}),entry.share)
}
async function renderSharedPreviewPage(req,res,url){
  const token=url.pathname.split('/').filter(Boolean).pop(),entry=await resolveCloudShareEntry(token);
  if((entry.share.kind||'file')==='folder'){
    const file=url.searchParams.get('file');
    if(file!==null){const resolved=await resolveSharedFile(token,url.searchParams.get('path')||'/',file);return renderSharedFilePage(req,res,{share:entry.share,name:resolved.name,stats:resolved.stats,token,url})}
    return renderSharedFolderPage(res,entry,token,url.searchParams.get('path')||'/')
  }
  return renderSharedFilePage(req,res,{share:entry.share,name:entry.name,stats:entry.stats,token,url})
}

