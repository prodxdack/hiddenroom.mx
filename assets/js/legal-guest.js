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

function displayLegalDocumentName(item) {
  const key = String(item?.document_key || '').trim().toLowerCase();
  const type = String(item?.document_type || '').trim().toLowerCase();
  const name = String(item?.name || '').trim().toLowerCase();
  if (key.includes('beatstore') || key.includes('producer')) return item?.name || 'Documento';
  if (key === 'hiddenroom-privacy' || type === 'privacy' || name.includes('privacidad')) return 'Política de Privacidad';
  if (key === 'hiddenroom-terms' || key === 'terminos-hidden-room' || type === 'terms' || name.includes('términos y condiciones')) return 'TyC';
  return item?.name || 'Documento';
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

export async function getPendingAuthenticatedRequirements(supabase = null) {
  const client = supabase || await getClient();
  const { data, error } = await client.rpc("legal_get_pending_requirements");
  if (error) throw error;
  return Array.isArray(data) ? data.filter((item) => item.is_required !== false) : [];
}

export async function recordAuthenticatedAcceptance({
  documentId,
  versionId,
  module = "global",
  action = "site_access",
  method = "checkbox",
} = {}, supabase = null) {
  const client = supabase || await getClient();
  const { data, error } = await client.rpc("legal_record_authenticated_acceptance", {
    p_document_id: documentId,
    p_version_id: versionId,
    p_module_key: module,
    p_action_key: action,
    p_method: method,
    p_user_agent: navigator.userAgent,
  });
  if (error) throw error;
  return Array.isArray(data) ? data[0] : data;
}

function ensureGlobalLegalModalStyles() {
  if (document.getElementById("hr-legal-modal-styles")) return;
  const style = document.createElement("style");
  style.id = "hr-legal-modal-styles";
  style.textContent = `
    .hr-legal-modal { position: fixed; inset: 0; z-index: 2147483000; display: grid; place-items: center; padding: 20px; background: rgba(4, 5, 8, .86); backdrop-filter: blur(10px); }
    .hr-legal-modal__dialog { width: min(720px, 100%); max-height: min(88dvh, 760px); overflow: auto; padding: clamp(22px, 4vw, 40px); border: 1px solid rgba(255, 255, 255, .18); border-radius: 24px; background: #111217; color: #f6f7f9; box-shadow: 0 30px 100px rgba(0, 0, 0, .55); }
    .hr-legal-modal__eyebrow { margin: 0 0 10px; color: #ff8a3d; font-size: .72rem; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; }
    .hr-legal-modal__title { margin: 0; font-size: clamp(1.45rem, 3vw, 2.2rem); line-height: 1.08; }
    .hr-legal-modal__copy { color: rgba(246, 247, 249, .72); line-height: 1.55; }
    .hr-legal-modal__list { display: grid; gap: 10px; margin: 24px 0; }
    .hr-legal-modal__item { display: flex; align-items: flex-start; gap: 12px; padding: 14px; border: 1px solid rgba(255, 255, 255, .12); border-radius: 14px; background: rgba(255, 255, 255, .045); cursor: pointer; }
    .hr-legal-modal__item input { flex: 0 0 auto; margin-top: 4px; accent-color: #ff8a3d; }
    .hr-legal-modal__item a { color: #ffad74; }
    .hr-legal-modal__item small { display: block; margin-top: 4px; color: rgba(246, 247, 249, .52); }
    .hr-legal-modal__actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
    .hr-legal-modal__submit, .hr-legal-modal__logout { min-height: 44px; padding: 10px 16px; border-radius: 999px; cursor: pointer; }
    .hr-legal-modal__submit { border: 0; background: #ff8a3d; color: #130b05; font-weight: 700; }
    .hr-legal-modal__submit:disabled { cursor: not-allowed; opacity: .45; }
    .hr-legal-modal__logout { border: 1px solid rgba(255, 255, 255, .18); background: transparent; color: #f6f7f9; }
    .hr-legal-modal__status { min-height: 1.5em; color: #ffb98d; }
    .hr-legal-modal { padding: clamp(12px, 4vw, 32px); background: rgba(3, 4, 6, .82); backdrop-filter: blur(18px) saturate(1.1); }
    .hr-legal-modal__dialog { width: min(720px, 100%); max-height: min(90dvh, 780px); overflow: hidden; border: 1px solid rgba(230, 0, 18, .34); border-radius: 22px; background: linear-gradient(145deg, #141417, #09090b); box-shadow: 0 30px 110px rgba(0, 0, 0, .62), 0 0 0 1px rgba(230, 0, 18, .08); }
    .hr-legal-modal__dialog::before { content: ""; display: block; height: 3px; background: linear-gradient(90deg, #e60012, #c000a8 62%, transparent); }
    .hr-legal-modal__header { padding: clamp(22px, 4vw, 36px) clamp(22px, 5vw, 44px) 0; }
    .hr-legal-modal__topline { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 12px; }
    .hr-legal-modal__eyebrow { margin: 0; color: #e60012; font: 700 .7rem/1 var(--hr-font-mono, monospace); letter-spacing: .16em; text-transform: uppercase; }
    .hr-legal-modal__count { color: rgba(246, 247, 249, .55); font: 500 .68rem/1 var(--hr-font-mono, monospace); letter-spacing: .08em; text-transform: uppercase; }
    .hr-legal-modal__title { max-width: 18ch; margin: 0; color: #f6f7f9; font: 700 clamp(1.75rem, 5vw, 3rem)/.98 var(--hr-font-display, sans-serif); letter-spacing: -.045em; }
    .hr-legal-modal__content { min-height: 0; overflow: auto; padding: 22px clamp(22px, 5vw, 44px) 0; scrollbar-color: #e60012 transparent; }
    .hr-legal-modal__list { display: grid; gap: 10px; margin: 0; }
    .hr-legal-modal__item { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: start; gap: 13px; padding: 15px 16px; border: 1px solid rgba(255, 255, 255, .13); border-radius: 14px; background: rgba(255, 255, 255, .045); cursor: pointer; transition: border-color .18s ease, background .18s ease, transform .18s ease; }
    .hr-legal-modal__item:hover, .hr-legal-modal__item:has(input:checked) { border-color: rgba(230, 0, 18, .72); background: rgba(230, 0, 18, .08); transform: translateY(-1px); }
    .hr-legal-modal__item input { width: 21px; height: 21px; margin: 1px 0 0; accent-color: #e60012; }
    .hr-legal-modal__item span { min-width: 0; color: #f6f7f9; line-height: 1.35; }
    .hr-legal-modal__item a, .hr-legal-guest-item a { color: #e60012; text-underline-offset: 3px; }
    .hr-legal-modal__item a:hover, .hr-legal-guest-item a:hover { color: #c000a8; }
    .hr-legal-modal__item small { display: block; margin-top: 6px; color: rgba(246, 247, 249, .52); font: 500 .68rem/1.3 var(--hr-font-mono, monospace); letter-spacing: .05em; text-transform: uppercase; }
    .hr-legal-modal__footer { padding: 18px clamp(22px, 5vw, 44px) max(22px, env(safe-area-inset-bottom)); background: linear-gradient(180deg, rgba(20, 20, 23, 0), #141417 26%); }
    .hr-legal-modal__actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
    .hr-legal-modal__submit, .hr-legal-modal__logout { min-height: 46px; padding: 11px 18px; border-radius: 10px; cursor: pointer; font: 700 .78rem/1 var(--hr-font-mono, monospace); letter-spacing: .06em; text-transform: uppercase; }
    .hr-legal-modal__submit { border: 1px solid #e60012; background: #e60012; color: #fff; }
    .hr-legal-modal__submit:disabled { cursor: not-allowed; opacity: .4; }
    .hr-legal-modal__logout { border: 1px solid rgba(255, 255, 255, .18); background: transparent; color: #f6f7f9; }
    .hr-legal-modal__status { min-height: 1.5em; margin: 0 0 10px; color: #ffb98d; font-size: .82rem; line-height: 1.4; }
    .hr-legal-modal__membership-card { display: grid; gap: 16px; margin: 0; padding: 18px; border: 1px solid rgba(230, 0, 18, .42); border-radius: 16px; background: linear-gradient(145deg, rgba(230, 0, 18, .12), rgba(192, 0, 168, .08)); }
    .hr-legal-modal__membership-label { margin: 0; color: #e60012; font: 700 .7rem/1 var(--hr-font-mono, monospace); letter-spacing: .16em; text-transform: uppercase; }
    .hr-legal-modal__membership-status { margin: -6px 0 0; color: rgba(246, 247, 249, .62); font: 600 .7rem/1.2 var(--hr-font-mono, monospace); letter-spacing: .08em; text-transform: uppercase; }
    .hr-legal-modal__membership-copy { margin: 0; color: rgba(246, 247, 249, .78); line-height: 1.5; }
    .hr-legal-modal__membership-legal { margin: 0; color: rgba(246, 247, 249, .58); font-size: .82rem; line-height: 1.45; }
    .hr-legal-modal__membership-legal a { color: #d000b8; text-underline-offset: 3px; }
    .hr-legal-modal__membership-legal a:hover { color: #ff3150; }
    .hr-legal-modal__membership-consent { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: start; gap: 12px; padding-top: 2px; color: #f6f7f9; line-height: 1.4; cursor: pointer; }
    .hr-legal-modal__membership-consent input { width: 21px; height: 21px; margin: 1px 0 0; accent-color: #e60012; }
    .hr-legal-modal__other-title { margin: 24px 0 10px; color: rgba(246, 247, 249, .55); font: 700 .68rem/1 var(--hr-font-mono, monospace); letter-spacing: .12em; text-transform: uppercase; }
    .hr-legal-modal__status:empty { display: none; }
    .hr-legal-modal--membership { align-items: center; padding: 24px; }
    .hr-legal-modal--membership .hr-legal-modal__dialog { width: min(516px, calc(100vw - 48px)); max-height: min(88dvh, 760px); overflow: auto; border-color: rgba(255, 255, 255, .2); border-radius: 21px; background: linear-gradient(145deg, #15171b, #101114); }
    .hr-legal-modal--membership .hr-legal-modal__dialog::before { display: none; }
    .hr-legal-modal--membership .hr-legal-modal__header { padding: 32px 26px 0; }
    .hr-legal-modal--membership .hr-legal-modal__title { max-width: 12ch; font-size: clamp(2.05rem, 8vw, 3.25rem); line-height: .94; letter-spacing: -.055em; }
    .hr-legal-modal--membership .hr-legal-modal__content { overflow: visible; padding: 20px 26px 26px; }
    .hr-legal-modal--membership .hr-legal-modal__membership-intro { display: grid; gap: 18px; }
    .hr-legal-modal--membership .hr-legal-modal__membership-lead { margin: 0; color: rgba(246, 247, 249, .7); font-size: .98rem; line-height: 1.45; }
    .hr-legal-modal--membership .hr-legal-modal__membership-card { gap: 8px; padding: 20px; border-color: rgba(0, 220, 104, .58); background: linear-gradient(145deg, rgba(0, 92, 54, .34), rgba(6, 33, 27, .68)); }
    .hr-legal-modal--membership .hr-legal-modal__membership-label { color: #e60012; }
    .hr-legal-modal--membership .hr-legal-modal__membership-name { margin: 0; color: #f6f7f9; font-size: clamp(1.35rem, 5vw, 1.85rem); font-weight: 700; line-height: 1.08; }
    .hr-legal-modal--membership .hr-legal-modal__membership-status { margin: 2px 0 0; color: #20e875; font-size: .78rem; }
    .hr-legal-modal--membership .hr-legal-modal__membership-copy { color: rgba(246, 247, 249, .72); }
    .hr-legal-modal--membership .hr-legal-modal__membership-legal { display: none; }
    .hr-legal-modal--membership .hr-legal-modal__membership-consent { display: grid; gap: 11px; padding: 18px 18px 16px; border: 1px solid rgba(230, 0, 18, .52); border-bottom: 0; border-radius: 15px 15px 0 0; background: rgba(67, 0, 13, .22); }
    .hr-legal-modal--membership .hr-legal-modal__membership-consent::before { content: "Antes de continuar"; grid-column: 1 / -1; color: #e60012; font: 700 .7rem/1 var(--hr-font-mono, monospace); letter-spacing: .16em; text-transform: uppercase; }
    .hr-legal-modal--membership .hr-legal-modal__membership-consent span { color: rgba(246, 247, 249, .78); font-size: .9rem; }
    .hr-legal-modal--membership .hr-legal-modal__membership-consent a { color: #e60012; font-weight: 700; text-underline-offset: 3px; }
    .hr-legal-modal--membership .hr-legal-modal__membership-consent input { margin-top: 1px; }
    .hr-legal-modal--membership .hr-legal-modal__membership-action { display: block; width: 100%; padding: 0 18px 18px; border: 1px solid rgba(230, 0, 18, .52); border-top: 0; border-radius: 0 0 15px 15px; background: rgba(67, 0, 13, .22); }
    .hr-legal-modal--membership .hr-legal-modal__submit { width: 100%; min-height: 48px; border-radius: 11px; font-size: .8rem; }
    .hr-legal-modal--membership .hr-legal-modal__submit:disabled { opacity: 1; background: #e60012; color: #fff; }
    .hr-legal-modal--membership .hr-legal-modal__footer { display: none; }
    .hr-legal-modal--membership .hr-legal-modal__other-title { margin-top: 2px; }
    @media (max-width: 560px) { .hr-legal-modal--membership { align-items: center; padding: 20px 0; } .hr-legal-modal--membership .hr-legal-modal__dialog { width: calc(100vw - 48px); max-height: 90dvh; border-radius: 20px; } .hr-legal-modal--membership .hr-legal-modal__header { padding: 30px 24px 0; } .hr-legal-modal--membership .hr-legal-modal__content { padding: 18px 24px 24px; } }
    @media (max-width: 560px) { .hr-legal-modal { align-items: end; padding: 0; } .hr-legal-modal__dialog { width: 100%; max-height: min(92dvh, 780px); border-radius: 24px 24px 0 0; } .hr-legal-modal__header { padding-top: 24px; } .hr-legal-modal__title { max-width: 15ch; } .hr-legal-modal__content { padding-top: 18px; } .hr-legal-modal__actions { display: grid; grid-template-columns: 1fr; } .hr-legal-modal__submit, .hr-legal-modal__logout { width: 100%; } }
    @media (max-width: 560px) { .hr-legal-modal { align-items: end; padding: 0; } .hr-legal-modal__dialog { max-height: 94dvh; border-radius: 22px 22px 0 0; } }
  `;
  document.head.appendChild(style);
}

function closeGlobalLegalModal() {
  const root = document.getElementById("hr-global-legal-modal");
  if (root) root.remove();
  if (document.body?.dataset.hrLegalPreviousOverflow !== undefined) {
    document.body.style.overflow = document.body.dataset.hrLegalPreviousOverflow;
    delete document.body.dataset.hrLegalPreviousOverflow;
  }
}

export function clearAuthenticatedLegalModal() {
  closeGlobalLegalModal();
}

function renderGlobalLegalModal(client, requirements) {
  closeGlobalLegalModal();
  if (!requirements.length) return false;
  ensureGlobalLegalModalStyles();

  const membershipRequirement = requirements.find((item) => (
    String(item?.document_key || "").trim().toLowerCase() === "hiddenroom-membership-terms"
    || String(item?.module_key || "").trim().toLowerCase() === "membership"
  ));
  const otherRequirements = membershipRequirement
    ? requirements.filter((item) => item !== membershipRequirement)
    : requirements;
  const membershipHref = membershipRequirement ? safeDocumentHref(membershipRequirement.storage_path) : "";
  const membershipName = membershipRequirement?.membership_name || "Membresía Hidden Room";
  const otherDocuments = otherRequirements.map((item, index) => {
    const href = safeDocumentHref(item.storage_path);
    const label = href
      ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(displayLegalDocumentName(item))}</a>`
      : `<strong>${escapeHtml(displayLegalDocumentName(item))}</strong>`;
    const inputIndex = membershipRequirement ? index + 1 : index;
    return `<label class="hr-legal-modal__item">
      <input type="checkbox" data-hr-legal-input="${inputIndex}">
      <span>Acepto ${label}<small>${escapeHtml(item.document_type || "Documento")} · versión ${escapeHtml(item.version_label || "vigente")}</small></span>
    </label>`;
  }).join("");
  const membershipMarkup = membershipRequirement ? `
    <div class="hr-legal-modal__membership-intro">
      <p class="hr-legal-modal__membership-lead">Tu membresía ya está activa. Para continuar usando sus beneficios, revisa y acepta sus condiciones.</p>
      <div class="hr-legal-modal__membership-card">
        <p class="hr-legal-modal__membership-label">Membresía activa</p>
        <p class="hr-legal-modal__membership-name">${escapeHtml(membershipName)}</p>
        <p class="hr-legal-modal__membership-status">ACTIVA · $500 MXN / SEMANA</p>
      </div>
      <p class="hr-legal-modal__membership-copy">Tu aceptación digital quedará vinculada al contrato vigente que hayas aceptado previamente, en caso de que exista y resulte aplicable.</p>
    </div>
  ` : "";
  const membershipAcceptanceMarkup = membershipRequirement ? `
    <div class="hr-legal-modal__membership-action-wrap">
      <label class="hr-legal-modal__membership-consent">
        <input type="checkbox" data-hr-legal-input="0">
        <span>Acepto los <a href="${escapeHtml(membershipHref || "#")}" target="_blank" rel="noopener noreferrer">términos de la membresía de estudio</a>.</span>
      </label>
      <div class="hr-legal-modal__membership-action"><p class="hr-legal-modal__status" role="status" aria-live="polite"></p><button class="hr-legal-modal__submit" type="button" disabled>Aceptar y continuar</button></div>
    </div>
  ` : "";
  const otherMarkup = otherRequirements.length ? `
    ${membershipRequirement ? '<p class="hr-legal-modal__other-title">También pendiente</p>' : ""}
    <div class="hr-legal-modal__list">${otherDocuments}</div>
  ` : "";

  const root = document.createElement("div");
  root.id = "hr-global-legal-modal";
  root.className = `hr-legal-modal${membershipRequirement ? " hr-legal-modal--membership" : ""}`;
  root.setAttribute("role", "presentation");
  root.innerHTML = `
    <section class="hr-legal-modal__dialog" role="dialog" aria-modal="true" aria-labelledby="hr-legal-modal-title">
      <header class="hr-legal-modal__header">
        ${membershipRequirement ? "" : `<div class="hr-legal-modal__topline"><p class="hr-legal-modal__eyebrow">Acceso condicionado</p><span class="hr-legal-modal__count">${requirements.length} pendiente${requirements.length === 1 ? "" : "s"}</span></div>`}
        <h1 class="hr-legal-modal__title" id="hr-legal-modal-title">${membershipRequirement ? "CONFIRMA TU MEMBRESÍA" : "TyC y Política de Privacidad"}</h1>
      </header>
      <div class="hr-legal-modal__content">${membershipMarkup}${otherMarkup}${membershipAcceptanceMarkup}</div>
      ${membershipRequirement ? "" : `<footer class="hr-legal-modal__footer"><p class="hr-legal-modal__status" role="status" aria-live="polite"></p><div class="hr-legal-modal__actions">
        <button class="hr-legal-modal__submit" type="button" disabled>Aceptar y continuar</button>
        <button class="hr-legal-modal__logout" type="button">Cerrar sesión</button>
      </div></footer>`}
    </section>
  `;
  document.body.appendChild(root);
  document.body.dataset.hrLegalPreviousOverflow = document.body.style.overflow || "";
  document.body.style.overflow = "hidden";

  const inputs = [...root.querySelectorAll("[data-hr-legal-input]")];
  const submit = root.querySelector(".hr-legal-modal__submit");
  const logout = root.querySelector(".hr-legal-modal__logout");
  const status = root.querySelector(".hr-legal-modal__status");
  const sync = () => { submit.disabled = inputs.some((input) => !input.checked); };
  inputs.forEach((input) => input.addEventListener("change", sync));
  submit.addEventListener("click", async () => {
    submit.disabled = true;
    inputs.forEach((input) => { input.disabled = true; });
    status.textContent = "Registrando aceptación...";
    try {
      for (const item of requirements) {
        await recordAuthenticatedAcceptance({
          documentId: item.document_id,
          versionId: item.version_id,
          module: item.module_key,
          action: item.action_key,
        }, client);
      }
      const pending = await getPendingAuthenticatedRequirements(client);
      if (pending.length) {
        renderGlobalLegalModal(client, pending);
      } else {
        closeGlobalLegalModal();
      }
    } catch (error) {
      status.textContent = error?.message || "No se pudo registrar la aceptación.";
      inputs.forEach((input) => { input.disabled = false; });
      sync();
    }
  });
  logout?.addEventListener("click", async () => {
    closeGlobalLegalModal();
    await client.auth.signOut();
  });
  inputs[0]?.focus({ preventScroll: true });
  return true;
}

export async function mountAuthenticatedLegalModal(supabase = null) {
  const client = supabase || await getClient();
  try {
    const pending = await getPendingAuthenticatedRequirements(client);
    return renderGlobalLegalModal(client, pending);
  } catch (error) {
    console.info("[HR] No se pudo comprobar la aceptación legal pendiente:", error?.message || error);
    return false;
  }
}

function guestRequirementsAlreadyCovered(requirements) {
  const tokens = readTokens();
  return requirements.every((item) => tokens.some((token) => {
    const isLive = !token.expiresAt || new Date(token.expiresAt).getTime() > Date.now();
    return isLive && token.documentId === item.document_id && token.versionId === item.version_id;
  }));
}

function renderGuestGlobalLegalModal(requirements) {
  closeGlobalLegalModal();
  if (!requirements.length || guestRequirementsAlreadyCovered(requirements)) return false;
  ensureGlobalLegalModalStyles();
  document.querySelectorAll("[data-legal-guest]").forEach((root) => { root.hidden = true; });

  const root = document.createElement("div");
  root.id = "hr-global-legal-modal";
  root.className = "hr-legal-modal";
  root.setAttribute("role", "presentation");
  root.innerHTML = `
    <section class="hr-legal-modal__dialog" role="dialog" aria-modal="true" aria-labelledby="hr-legal-guest-modal-title">
      <header class="hr-legal-modal__header">
        <div class="hr-legal-modal__topline"><p class="hr-legal-modal__eyebrow">Aceptación requerida</p><span class="hr-legal-modal__count">${requirements.length} documento${requirements.length === 1 ? "" : "s"}</span></div>
        <h1 class="hr-legal-modal__title" id="hr-legal-guest-modal-title">TyC y Política de Privacidad</h1>
      </header>
      <div class="hr-legal-modal__content"><div class="hr-legal-modal__list">
        ${requirements.map((item, index) => {
          const href = safeDocumentHref(item.storage_path);
          const label = href
            ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(displayLegalDocumentName(item))}</a>`
            : `<strong>${escapeHtml(displayLegalDocumentName(item))}</strong>`;
          return `<label class="hr-legal-modal__item">
            <input type="checkbox" data-hr-legal-guest-input="${index}">
            <span>Acepto ${label}<small>${escapeHtml(item.document_type || "Documento")} · versión ${escapeHtml(item.version_label || "vigente")}</small></span>
          </label>`;
        }).join("")}
      </div></div>
      <footer class="hr-legal-modal__footer"><p class="hr-legal-modal__status" role="status" aria-live="polite"></p><div class="hr-legal-modal__actions">
        <button class="hr-legal-modal__submit" type="button" disabled>Aceptar y continuar</button>
      </div></footer>
    </section>
  `;
  document.body.appendChild(root);
  document.body.dataset.hrLegalPreviousOverflow = document.body.style.overflow || "";
  document.body.style.overflow = "hidden";

  const inputs = [...root.querySelectorAll("[data-hr-legal-guest-input]")];
  const submit = root.querySelector(".hr-legal-modal__submit");
  const status = root.querySelector(".hr-legal-modal__status");
  const sync = () => { submit.disabled = inputs.some((input) => !input.checked); };
  inputs.forEach((input) => input.addEventListener("change", sync));
  submit.addEventListener("click", async () => {
    submit.disabled = true;
    inputs.forEach((input) => { input.disabled = true; });
    status.textContent = "Registrando aceptación...";
    try {
      await recordGuestAcceptances(requirements, { module: "global", action: "site_access" });
      closeGlobalLegalModal();
    } catch (error) {
      status.textContent = error?.message || "No se pudo registrar la aceptación.";
      inputs.forEach((input) => { input.disabled = false; });
      sync();
    }
  });
  inputs[0]?.focus({ preventScroll: true });
  return true;
}

export async function mountGuestGlobalLegalModal() {
  try {
    const requirements = (await getGuestRequirements({ module: "global", action: "site_access" }))
      .filter((item) => item.is_required);
    return renderGuestGlobalLegalModal(requirements);
  } catch (error) {
    console.info("[HR] No se pudo comprobar la aceptación legal pública:", error?.message || error);
    return false;
  }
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
      <div class="hr-stack" data-legal-guest-list>
        ${requirements.map((item, index) => {
          const href = safeDocumentHref(item.storage_path);
          return `<label class="hr-legal-guest-item">
            <input type="checkbox" data-legal-guest-input="${escapeHtml(item.document_id)}" data-requirement-index="${index}">
            <span>Acepto ${href ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(displayLegalDocumentName(item))}</a>` : `<strong>${escapeHtml(displayLegalDocumentName(item))}</strong>`} <small>v${escapeHtml(item.version_label || "vigente")}</small></span>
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
  getPendingAuthenticatedRequirements,
  recordAuthenticatedAcceptance,
  mountAuthenticatedLegalModal,
  clearAuthenticatedLegalModal,
  mountGuestGlobalLegalModal,
  mountGuestAcceptance,
};

const autoMount = document.querySelector("[data-legal-guest]");
if (autoMount) mountGuestAcceptance(autoMount);
