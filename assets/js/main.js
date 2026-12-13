const DATA_PATHS = {
  site: "data/site.json",
  bio: "data/bio.json",
  research: "data/research.json",
  awards: "data/awards.json",
  teaching: "data/teaching.json",
  service: "data/service.json",
  publications: "data/publications.json"
};

const DEFAULT_SITE = {
  title: "Farhan Sadaf",
  description: "Academic research website.",
  sections: {},
  navigation: []
};

const DEFAULT_BIO = {
  lab: {},
  portrait: {},
  favicon: {},
  bio: [],
  socials: []
};

const DEFAULT_RESEARCH = { categories: [] };
const DEFAULT_AWARDS = { awards: [] };
const DEFAULT_TEACHING = { courses: [] };
const DEFAULT_SERVICE = { groups: [] };
const DEFAULT_PUBLICATION_CONFIG = { sourceUrl: "", note: "* Indicates equal co-authorship", publications: [], pdfs: {}, duplicateAliases: {} };
const PUBLICATION_AREA_INPUT = '#publicationAreaOptions input[name="publication-area"]';
const DATA_LOAD_ERROR_MESSAGE = "Some site data could not be loaded. If you opened index.html directly, run: python3 -m http.server 8000";

let allPublications = [];
let hadDataLoadError = false;
let publicationConfig = DEFAULT_PUBLICATION_CONFIG;
let highlightedAuthorName = DEFAULT_SITE.title;
let publicationFlashTimer;

function setStatusMessage(message) {
  const status = document.getElementById("publicationStatus");
  if (status) status.textContent = message;
}

async function fetchJson(path, fallback) {
  try {
    const response = await fetch(path, { cache: "no-store" });
    if (!response.ok) throw new Error(`${path} returned ${response.status}`);
    return await response.json();
  } catch (error) {
    hadDataLoadError = true;
    setStatusMessage(DATA_LOAD_ERROR_MESSAGE);
    console.warn(`Using fallback for ${path}:`, error);
    return fallback;
  }
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function htmlAttr(value) {
  return escapeHtml(value).replace(/`/g, "&#096;");
}

function normalizeTitle(title) {
  return (title || "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function slugify(value) {
  return normalizeTitle(value).replace(/\s+/g, "-");
}

function renderLinkedSegments(segments) {
  if (typeof segments === "string") return escapeHtml(segments);
  if (!Array.isArray(segments)) return "";
  return segments.map(segment => {
    if (segment.url) {
      return `<a href="${htmlAttr(segment.url)}">${escapeHtml(segment.text)}</a>`;
    }
    return escapeHtml(segment.text);
  }).join("");
}

function setResponsiveResearchLabel(sections) {
  const label = document.getElementById("researchLabel");
  const mediaQuery = window.matchMedia("(max-width: 600px)");
  const desktopLabel = sections.research || "";
  const mobileLabel = sections.researchMobile || desktopLabel;
  const updateLabel = () => {
    label.textContent = mediaQuery.matches ? mobileLabel : desktopLabel;
  };

  updateLabel();

  if (mediaQuery.addEventListener) {
    mediaQuery.addEventListener("change", updateLabel);
  } else {
    mediaQuery.addListener(updateLabel);
  }
}

function renderSite(site) {
  document.title = site.title || DEFAULT_SITE.title;
  document.getElementById("pageTitle").textContent = site.title || DEFAULT_SITE.title;
  document.getElementById("brandName").textContent = site.title || DEFAULT_SITE.title;
  document.getElementById("metaDescription").setAttribute("content", site.description || DEFAULT_SITE.description);

  const sections = { ...DEFAULT_SITE.sections, ...(site.sections || {}) };
  setResponsiveResearchLabel(sections);
  document.getElementById("publicationsHeading").textContent = sections.publications;
  document.getElementById("awardsHeading").textContent = sections.awards;
  document.getElementById("teachingHeading").textContent = sections.teaching;
  document.getElementById("serviceHeading").textContent = sections.service;

  const navItems = Array.isArray(site.navigation) ? site.navigation : DEFAULT_SITE.navigation;
  const nav = document.getElementById("mainNav");
  const themeButton = document.getElementById("themeToggle");
  nav.innerHTML = navItems.map(item => `<a href="${htmlAttr(item.href)}">${escapeHtml(item.label)}</a>`).join("");
  nav.appendChild(themeButton);
}

function renderBio(bio) {
  const identity = document.getElementById("identityBlock");
  const portrait = bio.portrait || {};
  const socials = Array.isArray(bio.socials) ? bio.socials : [];
  const favicon = bio.favicon || {};
  const faviconLink = document.getElementById("faviconLink");

  if (faviconLink && favicon.src) {
    faviconLink.setAttribute("href", favicon.src);
    faviconLink.setAttribute("type", favicon.type || "image/png");
  }

  highlightedAuthorName = bio.name || DEFAULT_SITE.title;

  identity.innerHTML = `
    <div class="portrait-frame">
      <img class="portrait" src="${htmlAttr(portrait.src || "")}" alt="${htmlAttr(portrait.alt || bio.name || "Portrait")}" />
    </div>
    <div class="identity-details">
      <h2 class="identity-name">${escapeHtml(bio.cardTitle || bio.name || "")}</h2>
      <p class="identity-role">${escapeHtml(bio.role || "")}</p>
      <p class="identity-affiliation">${escapeHtml(bio.affiliation || "")}</p>
      <p class="bio identity-bio">${renderLinkedSegments(bio.bioMobile ?? bio.bio)}</p>
      <div class="socials" aria-label="Academic and social links">
        ${bio.email ? `
          <button class="icon-btn email-copy" type="button" aria-label="Copy email address" title="Copy ${htmlAttr(bio.email)}">
            <i class="fa-regular fa-envelope" aria-hidden="true"></i>
            <span class="email-copy-feedback" aria-live="polite" aria-atomic="true"></span>
          </button>
        ` : ""}
        ${socials.map(item => `
          <a class="icon-btn" href="${htmlAttr(item.url)}" aria-label="${htmlAttr(item.label)}" title="${htmlAttr(item.label)}">
            <i class="${htmlAttr(item.iconClass)}"></i>
          </a>
        `).join("")}
      </div>
    </div>
  `;

  fitIdentityText(identity, bio);
  const emailButton = identity.querySelector(".email-copy");
  if (emailButton) attachEmailCopyButton(emailButton, bio.email);

  document.getElementById("bioText").innerHTML = renderLinkedSegments(bio.bio);
}

function fitIdentityText(identity, { cardTitleShort, roleShort }) {
  if (!cardTitleShort && !roleShort) return;

  const heading = identity.querySelector(".identity-name");
  const role = identity.querySelector(".identity-role");
  const fullTitle = heading.textContent;
  const fullRole = role.textContent;
  const mobileLayout = window.matchMedia("(max-width: 720px)");
  const range = document.createRange();
  const wraps = element => {
    range.selectNodeContents(element);
    return range.getClientRects().length > 1;
  };

  const updateText = () => {
    if (heading.textContent !== fullTitle) heading.textContent = fullTitle;
    if (role.textContent !== fullRole) role.textContent = fullRole;
    if (!mobileLayout.matches) return;

    const useShortTitle = cardTitleShort && wraps(heading);
    if (useShortTitle) heading.textContent = cardTitleShort;
    if (roleShort && (useShortTitle || wraps(role))) role.textContent = roleShort;
  };

  updateText();
  window.addEventListener("resize", updateText);
  document.fonts.ready.then(updateText);
}

function attachEmailCopyButton(button, email) {
  const feedback = button.querySelector(".email-copy-feedback");
  let resetTimer;

  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(email);
      feedback.textContent = "Copied!";
      button.setAttribute("aria-label", "Email address copied. Click to copy again.");
    } catch (error) {
      feedback.textContent = "Retry";
      button.setAttribute("aria-label", "Could not copy email address. Click to try again.");
    }

    button.classList.add("is-feedback");
    clearTimeout(resetTimer);
    resetTimer = setTimeout(() => {
      button.classList.remove("is-feedback");
      feedback.textContent = "";
      button.setAttribute("aria-label", "Copy email address");
    }, 2000);
  });
}

function renderResearch(research) {
  const grid = document.getElementById("researchGrid");
  const categories = Array.isArray(research.categories) ? research.categories : [];
  grid.innerHTML = categories.map((category, index) => {
    const topics = Array.isArray(category.topics) ? category.topics : [];
    const isPaused = Boolean(category.pause);
    const stateLabel = isPaused ? "Paused" : "Playing";
    const iconClass = isPaused ? "fa-solid fa-pause" : "fa-solid fa-play";
    return `
      <article class="research-card${index === 0 ? " has-top-divider" : ""}">
        <button class="research-state" type="button" data-state="${isPaused ? "pause" : "play"}" aria-label="${stateLabel}: ${htmlAttr(category.name)}">
          <i class="${iconClass}" aria-hidden="true"></i>
        </button>
        <h3>${escapeHtml(category.name)}</h3>
        <p class="topic-line">
          ${topics.map(topic => `<a href="${htmlAttr(topic.href || "#")}">${escapeHtml(topic.label)}</a>`).join(", ")}
        </p>
      </article>
    `;
  }).join("");
}

function attachResearchStateButtons() {
  const feedback = document.getElementById("researchFeedback");
  const researchBlock = document.getElementById("research");
  let feedbackTimer = null;

  document.querySelectorAll(".research-state").forEach(button => {
    button.addEventListener("click", () => {
      button.classList.add("is-pressing");
      window.setTimeout(() => button.classList.remove("is-pressing"), 260);

      if (!feedback || !researchBlock) return;
      if (feedbackTimer) window.clearTimeout(feedbackTimer);

      const blockRect = researchBlock.getBoundingClientRect();
      const buttonRect = button.getBoundingClientRect();
      feedback.style.setProperty("--tooltip-left", `${buttonRect.left - blockRect.left + (buttonRect.width / 2)}px`);
      feedback.style.setProperty("--tooltip-top", `${buttonRect.top - blockRect.top}px`);
      feedback.textContent = button.dataset.state === "pause" ? "Past research" : "Current research";
      feedback.classList.add("is-visible");

      feedbackTimer = window.setTimeout(() => {
        feedback.classList.remove("is-visible");
      }, 1500);
    });
  });
}

function renderInstitutionList(listId, itemClass, items) {
  const list = document.getElementById(listId);
  const entries = Array.isArray(items) ? items : [];
  list.innerHTML = entries.map(entry => `
    <li class="${itemClass}">
      <span class="item-title">${escapeHtml(entry.title)}</span>
      <span class="item-meta">${escapeHtml([entry.institution, entry.dates].filter(Boolean).join(" · "))}</span>
    </li>
  `).join("");
}

function renderTeaching(data) {
  const container = document.getElementById("teachingList");
  const courses = Array.isArray(data.courses) ? data.courses : [];
  container.innerHTML = courses.length ? `
    <article class="course">
      <h3>${escapeHtml(data.defaultRole || "Lecturer")}</h3>
      <p class="item-meta">${escapeHtml(data.institutionFullName)}</p>
      <ul>
        ${courses.map(course => `
          <li><strong>${escapeHtml(course.title)}</strong> (${escapeHtml(course.code)}) &middot; ${escapeHtml(course.time ?? `Session ${course.session || ""}`)}</li>
        `).join("")}
      </ul>
    </article>
  ` : "";
}

function renderService(data) {
  const container = document.getElementById("serviceList");
  const groups = Array.isArray(data.groups) ? data.groups : [];
  container.innerHTML = groups.map(group => `
    <article class="course">
      <h3>${escapeHtml(group.title)}</h3>
      <ul>
        ${(Array.isArray(group.items) ? group.items : []).map(item => `<li>${escapeHtml(item.venue)} &middot; ${escapeHtml(item.year)}</li>`).join("")}
      </ul>
    </article>
  `).join("");
}

function aliasMatchFromConfig(normalizedTitle) {
  const aliases = publicationConfig.duplicateAliases || {};
  for (const [canonicalKey, aliasList] of Object.entries(aliases)) {
    if ((aliasList || []).some(alias => normalizeTitle(alias) === normalizedTitle)) return canonicalKey;
  }
  return null;
}

function canonicalize(pub) {
  const normalized = normalizeTitle(pub.title);
  const defaultRules = [
    {
      canonicalKey: "monocular-depth-estimation",
      match: title => title.includes("depth estimation") && title.includes("encoder")
    },
    {
      canonicalKey: "assistive-navigation-visually-impaired",
      match: title => title.includes("wayfinding") || title.includes("assistive navigation") || title.includes("visually impaired")
    }
  ];
  const defaultRule = defaultRules.find(rule => rule.match(normalized));
  return pub.canonicalKey || aliasMatchFromConfig(normalized) || (defaultRule && defaultRule.canonicalKey) || slugify(pub.title);
}

function scorePublication(pub) {
  const venue = normalizeTitle(pub.venue || "");
  let score = 0;
  if (pub.doi) score += 4;
  if (/journal|conference|ieee|springer|elsevier|visual computer|data in brief/.test(venue)) score += 3;
  if (/arxiv|preprint|ssrn/.test(venue)) score -= 2;
  if (/ssrn/.test(venue)) score -= 3;
  return score;
}

function applyPublicationConfig(pub) {
  const canonicalKey = pub.canonicalKey || canonicalize(pub);
  const pdfs = publicationConfig.pdfs || {};
  return {
    ...pub,
    canonicalKey,
    area: Array.isArray(pub.area)
      ? pub.area.filter(area => typeof area === "string").map(area => area.trim()).filter(Boolean)
      : [],
    pdf: pub.pdf || pdfs[pub.id] || pdfs[canonicalKey] || pdfs[normalizeTitle(pub.title)] || ""
  };
}

function dedupePublications(publications) {
  const best = new Map();
  publications.forEach(pub => {
    const enriched = applyPublicationConfig(pub);
    const existing = best.get(enriched.canonicalKey);
    if (!existing || scorePublication(enriched) > scorePublication(existing)) {
      best.set(enriched.canonicalKey, enriched);
    }
  });
  return Array.from(best.values()).sort((a, b) => {
    if (Number(b.year) !== Number(a.year)) return Number(b.year) - Number(a.year);
    return Number(b.order || 0) - Number(a.order || 0);
  });
}

async function loadPublications(config) {
  const status = document.getElementById("publicationStatus");
  publicationConfig = { ...DEFAULT_PUBLICATION_CONFIG, ...(config || {}) };
  const localPublications = Array.isArray(publicationConfig.publications) ? publicationConfig.publications : [];

  if (!publicationConfig.sourceUrl) {
    if (!hadDataLoadError) {
      status.textContent = localPublications.length ? "" : "No publication data available.";
    }
    return dedupePublications(localPublications);
  }

  try {
    const response = await fetch(publicationConfig.sourceUrl, { cache: "no-store" });
    if (!response.ok) throw new Error(`Publication endpoint returned ${response.status}`);
    const data = await response.json();
    status.textContent = hadDataLoadError ? DATA_LOAD_ERROR_MESSAGE : "";
    return dedupePublications(Array.isArray(data) ? data : data.publications || []);
  } catch (error) {
    status.textContent = localPublications.length
      ? "Could not load the publication endpoint; showing publications from data/publications.json."
      : DATA_LOAD_ERROR_MESSAGE;
    return dedupePublications(localPublications);
  }
}

function groupByYear(publications) {
  return publications.reduce((groups, pub) => {
    const year = pub.year || "Other";
    groups[year] = groups[year] || [];
    groups[year].push(pub);
    return groups;
  }, {});
}

function actionLinks(pub) {
  const links = [];
  if (pub.pdf) links.push(`<a class="pub-action" href="${htmlAttr(pub.pdf)}">PDF</a>`);
  return links.join("");
}

function publicationTitleHref(pub) {
  if (pub.doi) return `https://doi.org/${pub.doi}`;
  if (pub.arxiv) return `https://arxiv.org/abs/${pub.arxiv}`;
  return pub.link || "#";
}

function formatAuthorName(name) {
  const escaped = escapeHtml(name);
  return name === highlightedAuthorName ? `<strong>${escaped}</strong>` : escaped;
}

function formatAuthors(pub) {
  const authors = String(pub.authors || "").split(",").map(author => author.trim()).filter(Boolean);
  const equalContributionCount = Number(pub.equalContributionAuthorCount || 0);

  if (!authors.length) return "";

  return authors.map((author, index) => {
    const marker = index < equalContributionCount ? `<sup class="equal-marker">*</sup>` : "";
    return `${formatAuthorName(author)}${marker}`;
  }).join(", ");
}

function renderPublications() {
  const container = document.getElementById("publicationList");
  const areas = getPublicationAreaFilter();
  const filtered = areas === null
    ? allPublications
    : allPublications.filter(pub => pub.area.some(area => areas.includes(area)));
  const groups = groupByYear(filtered);
  const years = Object.keys(groups).sort((a, b) => Number(b) - Number(a));

  container.innerHTML = years.map(year => `
    <section class="pub-year" aria-label="Publications from ${escapeHtml(year)}">
      <div class="year-label">${escapeHtml(year)}</div>
      <div class="pub-list">
        <span class="pub-list-rule" aria-hidden="true"></span>
        ${groups[year].map(pub => `
          <article class="pub-item" id="${htmlAttr(pub.id || pub.canonicalKey)}">
            <p class="pub-title"><a href="${htmlAttr(publicationTitleHref(pub))}">${escapeHtml(pub.title)}</a></p>
            <p class="authors">${formatAuthors(pub)}</p>
            <p class="venue">${escapeHtml(pub.venue)}</p>
            <div class="pub-actions">${actionLinks(pub)}</div>
          </article>
        `).join("")}
      </div>
    </section>
  `).join("");

  document.getElementById("publicationNote").textContent = container.querySelector(".equal-marker")
    ? publicationConfig.note || DEFAULT_PUBLICATION_CONFIG.note
    : "";

  attachPublicationInteractions();
}

function clearPublicationFlash() {
  window.clearTimeout(publicationFlashTimer);
  document.querySelectorAll(".pub-item.is-highlighted").forEach(highlighted => {
    highlighted.classList.remove("is-highlighted");
  });
}

function flashPublication(item) {
  if (!item?.isConnected) return;
  clearPublicationFlash();
  void item.offsetWidth;
  item.classList.add("is-highlighted");
}

function highlightPublicationFromHash() {
  if (!location.hash) return;
  const item = document.querySelector(location.hash);
  if (item && item.classList.contains("pub-item")) flashPublication(item);
}

function attachPublicationInteractions() {
  document.querySelectorAll(".pub-item").forEach(item => {
    item.addEventListener("click", () => flashPublication(item));
  });
}

function getPublicationAreaFilter() {
  const allOption = document.getElementById("publicationAreaAll");
  if (!allOption || allOption.checked) return null;
  return Array.from(document.querySelectorAll(`${PUBLICATION_AREA_INPUT}:checked`), input => input.value);
}

function setPublicationAreas(areas) {
  const showAll = areas === null;
  document.getElementById("publicationAreaAll").checked = showAll;
  document.querySelectorAll(PUBLICATION_AREA_INPUT).forEach(input => {
    input.checked = showAll || areas.includes(input.value);
  });
  renderPublications();
}

function attachPublicationFilters(researchCategories) {
  const control = document.getElementById("pubFilters");
  const summary = document.getElementById("publicationFilterLabel");
  const options = document.getElementById("publicationAreaOptions");
  const publicationAreas = new Set(allPublications.flatMap(pub => pub.area));
  const researchAreas = Array.isArray(researchCategories) ? researchCategories.map(category => category.name) : [];
  const areas = [...new Set([...researchAreas, ...publicationAreas])].filter(area => publicationAreas.has(area));

  options.innerHTML = `
    <label><input type="checkbox" id="publicationAreaAll"> All</label>
    ${areas.map(area => `
      <label><input type="checkbox" name="publication-area" value="${htmlAttr(area)}"> ${escapeHtml(area)}</label>
    `).join("")}
  `;
  control.hidden = !areas.length;
  const allOption = document.getElementById("publicationAreaAll");

  options.addEventListener("change", event => {
    if (event.target === allOption) {
      setPublicationAreas(allOption.checked ? null : []);
    } else {
      setPublicationAreas(allOption.checked ? [event.target.value] : getPublicationAreaFilter());
    }
    highlightPublicationFromHash();
  });

  document.addEventListener("click", event => {
    if (!control.open || !allOption.checked) return;
    if (summary.contains(event.target) || options.contains(event.target)) return;
    control.open = false;
  }, { capture: true });

  document.getElementById("mainNav").addEventListener("click", event => {
    if (!event.target.closest('a[href="#publications"]')) return;
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    clearPublicationFlash();
    if (getPublicationAreaFilter() !== null) setPublicationAreas(null);
  });
}

function attachResearchPublicationLinks() {
  document.addEventListener("click", event => {
    const link = event.target.closest('a[href^="#pub-"]');
    if (!link) return;
    event.preventDefault();
    clearPublicationFlash();
    const targetId = link.getAttribute("href");
    if (getPublicationAreaFilter() !== null) setPublicationAreas(null);
    const target = document.querySelector(targetId);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      window.history.replaceState(null, "", targetId);
      publicationFlashTimer = window.setTimeout(() => flashPublication(target), 280);
    }
  });
}

const THEME_ICONS = {
  sun: `<svg class="theme-svg" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2.5v2.25M12 19.25v2.25M4.75 4.75l1.6 1.6M17.65 17.65l1.6 1.6M2.5 12h2.25M19.25 12h2.25M4.75 19.25l1.6-1.6M17.65 6.35l1.6-1.6"></path></svg>`,
  moon: `<svg class="theme-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 15.2A8.4 8.4 0 0 1 8.8 4 8.4 8.4 0 1 0 20 15.2Z"></path></svg>`
};

function setThemeIcon(theme) {
  const button = document.getElementById("themeToggle");
  button.querySelector(".theme-svg")?.remove();
  button.insertAdjacentHTML("afterbegin", theme === "dark" ? THEME_ICONS.sun : THEME_ICONS.moon);
  button.setAttribute("aria-label", theme === "dark" ? "Switch to light mode" : "Switch to dark mode");
}

function initTheme() {
  const button = document.getElementById("themeToggle");
  const currentTheme = document.documentElement.getAttribute("data-theme") || "dark";
  const rapidClickWindow = 1100;
  let lastThemeClickTime = -Infinity;
  let fadeTimer;
  setThemeIcon(currentTheme);
  const hint = document.createElement("span");
  hint.id = "themeHint";
  hint.className = "theme-hint";
  hint.setAttribute("role", "tooltip");
  hint.textContent = "Try smashing this!";
  button.appendChild(hint);
  button.setAttribute("aria-describedby", hint.id);
  button.addEventListener("click", () => {
    const root = document.documentElement;
    const now = performance.now();
    const isRapidClick = now - lastThemeClickTime <= rapidClickWindow;
    lastThemeClickTime = now;
    clearTimeout(fadeTimer);

    if (isRapidClick || root.classList.contains("easter-egg-active") || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      root.classList.remove("theme-fade");
    } else {
      root.classList.add("theme-fade");
      fadeTimer = setTimeout(() => root.classList.remove("theme-fade"), 400);
    }

    const nextTheme = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    root.setAttribute("data-theme", nextTheme);
    setThemeIcon(nextTheme);
  });
}

function initDoubleTapZoomGuard() {
  if (!("ontouchstart" in window)) return;

  let lastTapTime = 0;
  let lastTapX = 0;
  let lastTapY = 0;

  document.addEventListener("touchend", event => {
    if (!event.changedTouches || event.changedTouches.length !== 1) return;
    if (event.touches && event.touches.length > 0) return;
    if (event.target.closest(".pub-controls")) {
      lastTapTime = 0;
      return;
    }

    const touch = event.changedTouches[0];
    const now = Date.now();
    const elapsed = now - lastTapTime;
    const movedX = Math.abs(touch.clientX - lastTapX);
    const movedY = Math.abs(touch.clientY - lastTapY);
    const isDoubleTap = elapsed > 0 && elapsed < 350 && movedX < 28 && movedY < 28;

    if (isDoubleTap) {
      event.preventDefault();

      const clickable = event.target.closest("a, button");
      if (clickable && typeof clickable.click === "function") {
        window.setTimeout(() => clickable.click(), 0);
      }
    }

    lastTapTime = now;
    lastTapX = touch.clientX;
    lastTapY = touch.clientY;
  }, { capture: true, passive: false });
}

async function init() {
  const [site, bio, research, awards, teaching, service, publicationSettings] = await Promise.all([
    fetchJson(DATA_PATHS.site, DEFAULT_SITE),
    fetchJson(DATA_PATHS.bio, DEFAULT_BIO),
    fetchJson(DATA_PATHS.research, DEFAULT_RESEARCH),
    fetchJson(DATA_PATHS.awards, DEFAULT_AWARDS),
    fetchJson(DATA_PATHS.teaching, DEFAULT_TEACHING),
    fetchJson(DATA_PATHS.service, DEFAULT_SERVICE),
    fetchJson(DATA_PATHS.publications, DEFAULT_PUBLICATION_CONFIG)
  ]);

  renderSite({ ...DEFAULT_SITE, ...site });
  renderBio({ ...DEFAULT_BIO, ...bio });
  renderResearch({ ...DEFAULT_RESEARCH, ...research });
  attachResearchStateButtons();
  renderInstitutionList("awardsList", "award-item", awards?.awards);
  renderTeaching({ ...DEFAULT_TEACHING, ...teaching });
  renderService({ ...DEFAULT_SERVICE, ...service });

  initTheme();
  initDoubleTapZoomGuard();
  allPublications = await loadPublications(publicationSettings);
  attachPublicationFilters(research?.categories);
  setPublicationAreas(null);
  highlightPublicationFromHash();
  attachResearchPublicationLinks();
  window.addEventListener("hashchange", highlightPublicationFromHash);
}

init();
