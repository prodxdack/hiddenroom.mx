export const supabase = await window.HiddenRoomSupabase.getClient();

export async function revealMediaAdminLink() {
  const link = document.querySelector("[data-media-admin-link]");
  if (!link) return;

  const viewAs = await Promise.resolve(window.HiddenRoomViewAs?.ready?.());
  if (viewAs?.active) {
    link.hidden = true;
    return;
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  document.querySelectorAll("[data-hr-account]").forEach((accountLink) => {
    accountLink.textContent = user.email || "Usuario";
    accountLink.href = "/portal/dashboard.html";
  });

  const [{ data: profile }, { data: permission }] = await Promise.all([
    supabase.from("users").select("roles").eq("id", user.id).maybeSingle(),
    supabase
      .from("user_permissions")
      .select("id")
      .eq("user_id", user.id)
      .eq("permission_key", "media.posts")
      .maybeSingle(),
  ]);

  const isAdmin = String(profile?.roles || "")
    .split(",")
    .some((role) => role.trim().toLowerCase() === "admin");

  if (!isAdmin && !permission) return;

  link.hidden = false;
}

export const MEDIA_CATEGORIES = [
  "Noticias",
  "Coberturas",
  "Entrevistas",
  "Artículos",
  "Comunicados",
  "Live Sessions",
  "Lanzamientos",
];

const HR_EMOJI_PATTERN = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u{E0020}-\u{E007F}\uFE0F\u200D\u20E3]/gu;

export function stripEmoji(value = "", { compact = true } = {}) {
  const cleaned = String(value ?? "").replace(HR_EMOJI_PATTERN, "");
  return compact ? cleaned.replace(/[ \t]{2,}/g, " ").trim() : cleaned;
}

export function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  })[char]);
}

export function slugify(value = "") {
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

export function formatDate(value, options = {}) {
  if (!value) return "Sin fecha";
  return new Intl.DateTimeFormat("es-MX", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    ...options,
  }).format(new Date(value));
}

function decodeEscapedHTML(value = "") {
  const source = String(value ?? "");
  const escapedTag = /&lt;\/?(?:div|p|br|h[2-4]|strong|b|em|i|u|blockquote|ul|ol|li|a|figure|figcaption|img|hr)\b/i;
  if (!escapedTag.test(source)) return source;

  const decoder = document.createElement("textarea");
  decoder.innerHTML = source;
  return decoder.value;
}

export function sanitizeContent(html = "") {
  const parser = new DOMParser();
  const source = decodeEscapedHTML(html);
  const doc = parser.parseFromString(`<div>${source}</div>`, "text/html");
  const allowedTags = new Set([
    "DIV", "P", "BR", "H2", "H3", "H4", "STRONG", "B", "EM", "I", "U",
    "BLOCKQUOTE", "UL", "OL", "LI", "A", "FIGURE", "FIGCAPTION", "IMG", "HR",
  ]);
  const allowedAttributes = {
    A: new Set(["href", "target", "rel"]),
    IMG: new Set(["src", "alt", "title", "loading"]),
  };

  [...doc.body.querySelectorAll("*")].forEach((node) => {
    if (!allowedTags.has(node.tagName)) {
      node.replaceWith(...node.childNodes);
      return;
    }

    [...node.attributes].forEach((attribute) => {
      if (!allowedAttributes[node.tagName]?.has(attribute.name)) {
        node.removeAttribute(attribute.name);
      }
    });

    if (node.tagName === "A") {
      const href = node.getAttribute("href") || "";
      if (!/^(https?:|mailto:|\/|#)/i.test(href)) node.removeAttribute("href");
      node.setAttribute("rel", "noopener noreferrer");
    }

    if (node.tagName === "IMG") {
      const src = node.getAttribute("src") || "";
      if (!/^(https?:|\/)/i.test(src)) node.remove();
      else node.setAttribute("loading", "lazy");
    }
  });

  return doc.body.firstElementChild?.innerHTML || "";
}

export function postURL(slug) {
  return `/media/post.html?slug=${encodeURIComponent(slug)}`;
}

export function setMeta(selector, value, attribute = "content") {
  const element = document.querySelector(selector);
  if (element && value) element.setAttribute(attribute, value);
}
