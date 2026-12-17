import {
  MEDIA_CATEGORIES,
  escapeHTML,
  formatDate,
  postURL,
  revealMediaAdminLink,
  supabase,
  stripEmoji,
} from "./config.js?v=20261213-no-emoji-media-v1";

const PAGE_SIZE = 9;
const state = { page: 0, loading: false, done: false, editorialIds: [] };
const previewDrafts = new URLSearchParams(window.location.search).get("preview") === "drafts"
  || ["localhost", "127.0.0.1"].includes(window.location.hostname);
const postsGrid = document.getElementById("posts-grid");
const featuredGrid = document.getElementById("featured-grid");
const featuredSection = document.getElementById("featured-section");
const editorialStatus = document.getElementById("editorial-status");
const status = document.getElementById("media-status");
const loadMore = document.getElementById("load-more");
const search = document.getElementById("media-search");
const category = document.getElementById("media-category");
const categoryNav = document.getElementById("media-category-nav");

MEDIA_CATEGORIES.forEach((name) => {
  const option = document.createElement("option");
  option.value = name;
  option.textContent = name;
  category.append(option);
});

const requestedCategory = new URLSearchParams(window.location.search).get("category");
if (MEDIA_CATEGORIES.includes(requestedCategory)) category.value = requestedCategory;

categoryNav.innerHTML = [
  ["", "Todo"],
  ...MEDIA_CATEGORIES.map((name) => [name, name]),
].map(([value, label]) => `
  <a href="/media/${value ? `?category=${encodeURIComponent(value)}` : ""}"
     data-media-category="${escapeHTML(value)}"
     ${value === category.value ? 'aria-current="page"' : ""}>${escapeHTML(label)}</a>
`).join("");

function revealActiveCategory() {
  if (!category.value) return;
  categoryNav.querySelector('[aria-current="page"]')?.scrollIntoView({
    block: "nearest",
    inline: "center",
    behavior: "auto",
  });
}

if (category.value) requestAnimationFrame(revealActiveCategory);

function loadingMarkup() {
  return '<div class="media-skeleton-grid" role="status" aria-label="Cargando publicaciones">' +
    '<div class="media-skeleton-card media-skeleton-card--lead" aria-hidden="true"><span class="media-skeleton-card__image"></span><span class="media-skeleton-line media-skeleton-line--short"></span><span class="media-skeleton-line"></span><span class="media-skeleton-line media-skeleton-line--medium"></span></div>' +
    '<div class="media-skeleton-card" aria-hidden="true"><span class="media-skeleton-card__image"></span><span class="media-skeleton-line media-skeleton-line--short"></span><span class="media-skeleton-line"></span><span class="media-skeleton-line media-skeleton-line--medium"></span></div>' +
    '<div class="media-skeleton-card" aria-hidden="true"><span class="media-skeleton-card__image"></span><span class="media-skeleton-line media-skeleton-line--short"></span><span class="media-skeleton-line"></span><span class="media-skeleton-line media-skeleton-line--medium"></span></div>' +
  '</div>';
}

function contentType(post) {
  return stripEmoji(post.content_type || post.type || "Artículo");
}

function postHref(post) {
  return post.url || postURL(post.slug);
}

function card(post, variant = "standard") {
  const title = stripEmoji(post.title);
  const excerpt = stripEmoji(post.excerpt);
  const categoryName = stripEmoji(post.category || "Media");
  const author = stripEmoji(post.author_name || "Hidden Room");
  const href = postHref(post);
  const coverFile = post.cover_image ? post.cover_image.split("/").pop().split("?")[0] : "";
  const localCover = post.slug && coverFile
    ? `/media/articles/${post.slug}/assets/${coverFile}`
    : "";
  const coverFallback = localCover
    ? ` onerror="this.onerror=null;this.src='${escapeHTML(localCover)}'"`
    : "";
  const cover = post.cover_image
    ? `<a class="media-card__image" href="${escapeHTML(href)}" aria-label="Abrir ${escapeHTML(title)}"><img src="${escapeHTML(post.cover_image)}" alt="" loading="lazy"${coverFallback}></a>`
    : "";
  const published = post.published_at || post.created_at;
  const meta = `
    <div class="media-card__meta">
      <span class="media-card__category">${escapeHTML(categoryName)}</span>
      <span class="media-card__type">${escapeHTML(contentType(post))}</span>
    </div>`;
  const footer = `
    <div class="media-card__footer">
      <span>${escapeHTML(author)}</span>
      ${published ? `<time datetime="${escapeHTML(published)}">${formatDate(published, { day: "2-digit", month: "short", year: "numeric" })}</time>` : ""}
    </div>`;

  return `
    <article class="media-card media-card--${escapeHTML(variant)}">
      ${cover}
      <div class="media-card__body">
        ${meta}
        <h3><a href="${escapeHTML(href)}">${escapeHTML(title)}</a></h3>
        ${excerpt ? `<p>${escapeHTML(excerpt)}</p>` : ""}
        ${footer}
        <a class="media-card__read" href="${escapeHTML(href)}">Abrir historia <i class="ph ph-arrow-up-right" aria-hidden="true"></i></a>
      </div>
    </article>
  `;
}

function filteredQuery() {
  let query = supabase
    .from("media_posts")
    .select("id,slug,title,excerpt,cover_image,category,tags,author_name,published_at,created_at,featured", { count: "exact" })
    .eq("status", "published")
    .lte("published_at", new Date().toISOString())
    .order("published_at", { ascending: false });

  if (category.value) query = query.eq("category", category.value);
  const term = search.value.trim().replace(/[,%()]/g, " ");
  if (term) query = query.or(`title.ilike.%${term}%,excerpt.ilike.%${term}%`);
  if (state.editorialIds.length) query = query.not("id", "in", `(${state.editorialIds.join(",")})`);
  return query;
}


async function loadStaticFallback() {
  try {
    const response = await fetch("./articles/index.json?v=20261217-media-loader-v2", { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    if (payload.schemaVersion !== 1 || !Array.isArray(payload.articles)) return;
    const posts = payload.articles
      .filter((article) => article.status === "published" || (previewDrafts && article.status === "draft"))
      .map((article) => ({
        slug: article.slug,
        title: article.title,
        excerpt: article.excerpt,
        category: article.category,
        author_name: article.author,
        published_at: article.publishedAt,
        cover_image: article.coverImage,
        url: article.url,
        content_type: article.contentType,
      }));
    state.staticFallback = posts;
  } catch (error) {
    console.error("[Media] static editorial fallback:", error);
  }
}

async function loadFeatured() {
  await loadStaticFallback();
  const { data, error } = await supabase
    .from("media_posts")
    .select("id,slug,title,excerpt,cover_image,category,author_name,published_at,created_at,featured")
    .eq("status", "published")
    .lte("published_at", new Date().toISOString())
    .order("featured", { ascending: false })
    .order("published_at", { ascending: false })
    .limit(3);

  if (error) {
    console.error("[Media] editorial selection:", error);
  }
  const remotePosts = data || [];
  const staticPosts = state.staticFallback || [];
  const posts = [...remotePosts, ...staticPosts.filter((post) => !remotePosts.some((remote) => remote.slug === post.slug))];
  if (!posts.length) {
    editorialStatus.hidden = false;
    editorialStatus.textContent = error
      ? "La selección editorial no está disponible en este momento."
      : "No hay publicaciones destacadas.";
    return;
  }
  state.editorialIds = remotePosts.map((post) => post.id).filter(Boolean);
  featuredGrid.innerHTML = posts.slice(0, 3).map((post, index) => card(post, index === 0 ? "lead" : "secondary")).join("");
  featuredSection.hidden = false;
}

async function loadPosts(reset = false) {
  if (state.loading) return;
  if (reset) {
    state.page = 0;
    state.done = false;
    postsGrid.innerHTML = loadingMarkup();
  }
  if (state.done) return;

  state.loading = true;
  postsGrid.classList.add("hr-filtering");
  status.textContent = "Cargando publicaciones…";
  loadMore.hidden = true;

  const from = state.page * PAGE_SIZE;
  const { data, error, count } = await filteredQuery().range(from, from + PAGE_SIZE - 1);
  state.loading = false;
  postsGrid.classList.remove("hr-filtering");

  if (error) {
    console.error("[Media] feed:", error);
    postsGrid.querySelector(".media-loading, .media-skeleton-grid")?.remove();
    postsGrid.innerHTML = '<div class="media-empty"><h2>Sin publicaciones</h2><p>El archivo Media no está disponible en este momento.</p></div>';
    status.textContent = "El archivo Media no está disponible en este momento.";
    state.done = true;
    return;
  }

  postsGrid.querySelector(".media-loading, .media-skeleton-grid")?.remove();
  const remotePosts = data || [];
  const fallbackTerm = search.value.trim().toLowerCase();
  const staticPosts = (state.staticFallback || []).filter((post) => {
    const matchesCategory = !category.value || post.category === category.value;
    const haystack = `${post.title} ${post.excerpt}`.toLowerCase();
    return matchesCategory && (!fallbackTerm || haystack.includes(fallbackTerm));
  });
  const posts = [...remotePosts, ...staticPosts.filter((post) => !remotePosts.some((remote) => remote.slug === post.slug))];
  postsGrid.insertAdjacentHTML("beforeend", posts.map((post) => card(post)).join(""));
  state.page += 1;
  state.done = Boolean(state.staticFallback) || from + remotePosts.length >= (count || 0) || remotePosts.length < PAGE_SIZE;

  if (!postsGrid.children.length) {
    status.textContent = "No encontramos publicaciones con esos filtros.";
    postsGrid.innerHTML = '<div class="media-empty"><h2>Sin publicaciones</h2><p>Prueba otra búsqueda o categoría.</p></div>';
  } else {
    status.textContent = `${(count || remotePosts.length) + staticPosts.length} publicaciones en el archivo.`;
  }
  loadMore.hidden = state.done;
}

let searchTimer;
const hrMediaLifecycle = () => window.clearTimeout(searchTimer);
window.HiddenRoomApp?.register(hrMediaLifecycle);
search.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => loadPosts(true), 280);
});
function syncCategoryNav() {
  categoryNav.querySelectorAll("[data-media-category]").forEach((link) => {
    link.toggleAttribute("aria-current", link.dataset.mediaCategory === category.value);
  });
}

category.addEventListener("change", () => {
  syncCategoryNav();
  loadPosts(true);
});
categoryNav.addEventListener("click", (event) => {
  const link = event.target.closest("[data-media-category]");
  if (!link) return;
  event.preventDefault();
  category.value = link.dataset.mediaCategory || "";
  history.replaceState(null, "", link.href);
  syncCategoryNav();
  revealActiveCategory();
  loadPosts(true);
});
loadMore.addEventListener("click", () => loadPosts());

loadFeatured().finally(() => loadPosts(true));
revealMediaAdminLink();

