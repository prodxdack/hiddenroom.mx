const STORAGE_KEY = "hr_legal_guest_claim_tokens";
const SUPABASE_CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm";
const SUPABASE_URL = "https://rpcunbkstadgngqrjafp.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_7v_FIgTjWjJgtT1YHIAYSw_bRBmQjZO";

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[character]));
}

async function getClient() {
  if (window.HiddenRoomSupabase?.getClient) return window.HiddenRoomSupabase.getClient();
  if (window.__hiddenRoomSupabaseClient) return window.__hiddenRoomSupabaseClient;
  if (!window.__hiddenRoomSupabaseClientPromise) {
    window.__hiddenRoomSupabaseClientPromise = import(SUPABASE_CDN).then(({ createClient }) => {
      window.__hiddenRoomSupabaseClient = window.__hiddenRoomSupabaseClient
        || createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
      return window.__hiddenRoomSupabaseClient;
    });
  }
  return window.__hiddenRoomSupabaseClientPromise;
}

function readTokens() {
  try {
    const value = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(value) ? value.filter((item) => /^[0-9a-f]{64}$/i.test(item?.token || "")) : [];
  } catch {
    return [];
  }
}

function writeTokens(tokens) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(tokens.slice(-8)));
  } catch {
    // A blocked sessionStorage must not prevent the legal action from completing.
  }
}

function rememberToken(data) {
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.claim_token) return row;
  const tokens = readTokens().filter((item) => item.token !== row.claim_token);
  tokens.push({
    token: row.claim_token,
    documentId: row.document_id,
    versionId: row.version_id,
    expiresAt: row.expires_at,
  });
  writeTokens(tokens);
  return row;
}

export async function getGuestRequirements({ module = "global", action = "site_access" } = {}) {
  const supabase = await getClient();
  const { data, error } = await supabase.rpc("legal_get_guest_requirements", {
    p_module_key: module,
    p_action_key: action,
  });
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

export async function recordGuestAcceptance({
  documentId,
  versionId,
  module = "global",
  action = "site_access",
  method = "checkbox",
} = {}) {
  const supabase = await getClient();
  const { data, error } = await supabase.rpc("legal_record_guest_acceptance", {
    p_document_id: documentId,
    p_version_id: versionId,
    p_module_key: module,
    p_action_key: action,
    p_method: method,
    p_user_agent: navigator.userAgent,
  });
  if (error) throw error;
  return rememberToken(data);
}

export async function recordGuestAcceptances(requirements, options = {}) {
  const rows = [];
  for (const requirement of requirements || []) {
    rows.push(await recordGuestAcceptance({
      ...options,
      documentId: requirement.document_id,
      versionId: requirement.version_id,
    }));
  }
  return rows;
}

export async function claimStoredGuestAcceptances(supabase = null) {
  const client = supabase || await getClient();
  const tokens = readTokens();
  const remaining = [];
  const claimed = [];

  for (const item of tokens) {
    if (item.expiresAt && new Date(item.expiresAt).getTime() <= Date.now()) continue;
    const { data, error } = await client.rpc("legal_claim_guest_acceptance", {
      p_claim_token: item.token,
    });
    if (error) {
      if (/missing|expired|already claimed|invalid claim token/i.test(error.message || "")) continue;
      remaining.push(item);
      continue;
    }
    claimed.push(Array.isArray(data) ? data[0] : data);
  }

  writeTokens(remaining);
  return claimed;
}

function safeDocumentHref(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    const url = new URL(raw, window.location.origin);
    if (url.protocol === "https:" || (url.protocol === "http:" && url.origin === window.location.origin)) return url.href;
  } catch {
    return "";
  }
  return "";
}

export async function mountGuestAcceptance(root, { module = "global", action = "site_access" } = {}) {
  if (!root) return false;
  try {
    const requirements = (await getGuestRequirements({ module, action })).filter((item) => item.is_required);
    if (!requirements.length) {
      root.hidden = true;
      return false;
    }

    root.hidden = false;
    root.innerHTML = `
      <p class="hero-eyebrow">Aceptación legal</p>
      <h2>¿Ya revisaste estos documentos?</h2>
      <p>La aceptación se registra sin login y quedará pendiente de vincularse a tu cuenta cuando inicies sesión.</p>
      <div class="hr-stack" data-legal-guest-list>
        ${requirements.map((item, index) => {
          const href = safeDocumentHref(item.storage_path);
          return `<label class="hr-legal-guest-item">
            <input type="checkbox" data-legal-guest-input="${escapeHtml(item.document_id)}" data-requirement-index="${index}">
            <span>Acepto ${href ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.name)}</a>` : `<strong>${escapeHtml(item.name)}</strong>`} <small>v${escapeHtml(item.version_label || "vigente")}</small></span>
          </label>`;
        }).join("")}
      </div>
      <p class="hr-legal-guest-status" role="status" aria-live="polite"></p>
      <button class="btn-primary" type="button" data-legal-guest-submit disabled>Aceptar documentos</button>
    `;

    const inputs = [...root.querySelectorAll("[data-legal-guest-input]")];
    const submit = root.querySelector("[data-legal-guest-submit]");
    const status = root.querySelector(".hr-legal-guest-status");
    const sync = () => { submit.disabled = inputs.some((input) => !input.checked); };
    inputs.forEach((input) => input.addEventListener("change", sync));
    submit.addEventListener("click", async () => {
      submit.disabled = true;
      status.textContent = "Registrando aceptación...";
      try {
        await recordGuestAcceptances(requirements, { module, action });
        status.textContent = "Aceptación registrada. Inicia sesión para vincularla a tu cuenta.";
        inputs.forEach((input) => { input.checked = false; input.disabled = true; });
      } catch (error) {
        status.textContent = error.message || "No se pudo registrar la aceptación.";
        sync();
      }
    });
    return true;
  } catch (error) {
    root.hidden = true;
    console.info("[HR] No se pudo cargar la aceptación legal pública:", error?.message || error);
    return false;
  }
}

window.HiddenRoomLegalGuest = {
  getGuestRequirements,
  recordGuestAcceptance,
  recordGuestAcceptances,
  claimStoredGuestAcceptances,
  mountGuestAcceptance,
};

const autoMount = document.querySelector("[data-legal-guest]");
if (autoMount) mountGuestAcceptance(autoMount);
