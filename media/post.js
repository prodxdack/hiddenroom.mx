import {
  escapeHTML,
  formatDate,
  postURL,
  revealMediaAdminLink,
  sanitizeContent,
  setMeta,
  stripEmoji,
  supabase,
} from "./config.js?v=20261214-media-html-entities-v1";

const slug = new URLSearchParams(window.location.search).get("slug")?.trim();
const article = document.getElementById("post-article");
const status = document.getElementById("post-status");

function relatedCard(post) {
  const title = stripEmoji(post.title);
  const category = stripEmoji(post.category);
  const excerpt = stripEmoji(post.excerpt || "");
  return `
    <article class="media-card hr-media-card hr-hover-lift">
      <a class="media-card__image" href="${postURL(post.slug)}" aria-label="Abrir ${escapeHTML(title)}">
        ${post.cover_image
          ? `<img src="${escapeHTML(post.cover_image)}" alt="" loading="lazy">`
          : `<div class="media-card__placeholder" aria-hidden="true">HR</div>`}
      </a>
      <div class="media-card__body hr-card-body hr-stack">
        <div class="media-card__meta hr-cluster"><span>${escapeHTML(category)}</span><time>${formatDate(post.published_at)}</time></div>
        <h3><a href="${postURL(post.slug)}">${escapeHTML(title)}</a></h3>
        <p>${escapeHTML(excerpt)}</p>
      </div>
    </article>
  `;
}

function updateSEO(post) {
  const canonical = `https://hiddenroom.mx${postURL(post.slug)}`;
  const image = post.cover_image || "https://hiddenroom.mx/assets/img/social_preview.webp";
  document.title = `${post.title} — Hidden Room Media`;
  setMeta('meta[name="description"]', post.excerpt || post.title);
  setMeta('meta[property="og:title"]', post.title);
  setMeta('meta[property="og:description"]', post.excerpt || post.title);
  setMeta('meta[property="og:image"]', image);
  setMeta('meta[property="og:url"]', canonical);
  setMeta('link[rel="canonical"]', canonical, "href");
  document.getElementById("article-jsonld").textContent = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    description: post.excerpt || "",
    image: image ? [image] : [],
    datePublished: post.published_at,
    dateModified: post.updated_at,
    author: { "@type": "Person", name: post.author_name || "Hidden Room Media" },
    publisher: {
      "@type": "Organization",
      name: "Hidden Room",
      logo: { "@type": "ImageObject", url: "https://hiddenroom.mx/assets/img/white_logo.webp" },
    },
    mainEntityOfPage: canonical,
  });
}

function setupShare(post) {
  const url = `https://hiddenroom.mx${postURL(post.slug)}`;
  const text = `${post.title} — Hidden Room Media`;
  document.getElementById("share-x").href = `https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  document.getElementById("share-facebook").href = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
  document.getElementById("share-whatsapp").href = `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;
  document.getElementById("share-copy").addEventListener("click", async (event) => {
    await navigator.clipboard.writeText(url);
    event.currentTarget.textContent = "Copiado";
  });
}

function nextStepFor(post) {
  const category = String(post.category || "").toLowerCase();
  const slugValue = String(post.slug || "").toLowerCase();
  if (slugValue.includes("licencia") || category.includes("producc")) {
    return {
      eyebrow: "Si la idea ya está lista",
      title: "Encuentra el beat que la empuja.",
      copy: "Explora beats, revisa sus licencias y elige una base que puedas llevar a tu siguiente lanzamiento.",
      label: "Explorar Beat Store",
      href: "/store/beat_store/",
    };
  }
  if (category.includes("escena") || category.includes("live")) {
    return {
      eyebrow: "Sal del cuarto",
      title: "La escena también se escucha en vivo.",
      copy: "Revisa las próximas fechas de Hidden Room y encuentra dónde volver a encontrarte con la comunidad.",
      label: "Ver próximos eventos",
      href: "/eventos/",
    };
  }
  return {
    eyebrow: "Siguiente paso",
    title: "Dale forma a tu siguiente track.",
    copy: "Si la idea ya tiene dirección, conoce el Studio de Hidden Room y prepara una sesión con el equipo.",
    label: "Conocer Studio",
    href: "/studio/",
  };
}

function renderNextStep(post) {
  const section = document.getElementById("post-next-step");
  if (!section) return;
  const nextStep = nextStepFor(post);
  section.innerHTML = `<div class="media-next-step__copy"><p class="hr-eyebrow">${escapeHTML(nextStep.eyebrow)}</p><h2 id="post-next-step-title">${escapeHTML(nextStep.title)}</h2><p>${escapeHTML(nextStep.copy)}</p></div><a class="hr-btn hr-btn-primary" href="${escapeHTML(nextStep.href)}">${escapeHTML(nextStep.label)} <i class="ph ph-arrow-up-right" aria-hidden="true"></i></a>`;
  section.hidden = false;
}

function markdownToSafeHtml(markdown = "") {
  const escape = (value) => escapeHTML(value).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  const inline = (value) => escape(value).replace(/\[([^\]]+)\]\(([^)]+)\)/g, (match, label, href) => {
    const safeHref = /^(https?:|mailto:|\/|#)/i.test(href) ? href : "#";
    return `<a href="${escapeHTML(safeHref)}">${label}</a>`;
  });
  const blocks = [];
  let paragraph = [];
  let list = [];
  const flushParagraph = () => {
    if (paragraph.length) blocks.push(`<p>${inline(paragraph.join(" "))}</p>`);
    paragraph = [];
  };
  const flushList = () => {
    if (list.length) blocks.push(`<ul>${list.map((item) => `<li>${inline(item)}</li>`).join("")}</ul>`);
    list = [];
  };

  String(markdown).split(/\r?\n/).forEach((line) => {
    const value = line.trim();
    if (!value) {
      flushParagraph();
      flushList();
      return;
    }
    const heading = value.match(/^(#{2,3})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      flushList();
      blocks.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`);
      return;
    }
    const bullet = value.match(/^[-*]\s+(.+)$/);
    if (bullet) {
      flushParagraph();
      list.push(bullet[1]);
      return;
    }
    flushList();
    paragraph.push(value);
  });
  flushParagraph();
  flushList();
  return blocks.join("");
}

async function loadStaticArticle(articleSlug) {
  try {
    const response = await fetch("../content/media/articles.json", { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const articles = await response.json();
    const source = Array.isArray(articles) ? articles.find((item) => item.slug === articleSlug) : null;
    if (!source) return null;
    return {
      id: `static-${source.slug}`,
      slug: source.slug,
      title: source.title,
      excerpt: source.excerpt,
      category: source.category || "Media",
      author_name: source.author || "Hidden Room Media",
      published_at: source.publishedAt,
      updated_at: source.publishedAt,
      cover_image: source.coverImage,
      content: markdownToSafeHtml(source.body),
      tags: [],
      views: 0,
    };
  } catch (error) {
    console.warn("[Media] static article fallback:", error);
    return null;
  }
}

async function loadRelated(post) {
  const { data } = await supabase
    .from("media_posts")
    .select("slug,title,excerpt,cover_image,category,published_at")
    .eq("status", "published")
    .eq("category", post.category)
    .neq("id", post.id)
    .lte("published_at", new Date().toISOString())
    .order("published_at", { ascending: false })
    .limit(3);

  if (!data?.length) return;
  document.getElementById("related-grid").innerHTML = data.map(relatedCard).join("");
  document.getElementById("related-section").hidden = false;
}

async function init() {
  if (!slug) {
    status.textContent = "Artículo no encontrado.";
    return;
  }

  const result = await supabase
    .from("media_posts")
    .select("*")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  const remotePost = result.data;
  const post = remotePost || await loadStaticArticle(slug);

  if (!post) {
    console.error("[Media] post:", result.error);
    status.innerHTML = `No encontramos este artículo. <a href="/media/">Volver al archivo</a>.`;
    return;
  }

  const cleanPost = {
    ...post,
    title: stripEmoji(post.title),
    excerpt: stripEmoji(post.excerpt || ""),
    category: stripEmoji(post.category || "Media"),
    author_name: stripEmoji(post.author_name || "Hidden Room Media"),
    content: stripEmoji(post.content || "", { compact: false }),
    tags: (post.tags || []).map((tag) => stripEmoji(tag)).filter(Boolean),
  };

  updateSEO(cleanPost);
  document.getElementById("post-category").textContent = cleanPost.category;
  document.getElementById("post-category").href = `/media/?category=${encodeURIComponent(cleanPost.category)}`;
  document.getElementById("post-title").textContent = cleanPost.title;
  document.getElementById("post-excerpt").textContent = cleanPost.excerpt;
  document.getElementById("post-author").textContent = cleanPost.author_name;
  document.getElementById("post-date").textContent = formatDate(cleanPost.published_at);
  document.getElementById("post-date").dateTime = cleanPost.published_at || "";
  document.getElementById("post-views").textContent = `${cleanPost.views || 0} lecturas`;
  document.getElementById("post-content").innerHTML = sanitizeContent(cleanPost.content);
  document.getElementById("post-tags").innerHTML = cleanPost.tags
    .map((tag) => `<span class="hr-chip">#${escapeHTML(tag)}</span>`)
    .join("");

  if (cleanPost.cover_image) {
    document.getElementById("post-cover").src = cleanPost.cover_image;
    document.getElementById("post-cover").alt = cleanPost.title;
    document.getElementById("post-cover-wrap").hidden = false;
  }

  setupShare(cleanPost);
  renderNextStep(cleanPost);
  status.hidden = true;
  article.hidden = false;
  if (remotePost) {
    supabase.functions.invoke("register-media-post-view", { body: { slug: cleanPost.slug } }).catch(() => {});
    loadRelated(cleanPost);
  }
}

init();
revealMediaAdminLink();
