/**
 * Knowledge Nexus — application shell, routing, navigation, quick actions,
 * command palette, install experience, and service-worker registration.
 */

import {
  loadAll,
  getData,
  getStats,
  PROJECT_STATUSES,
  NOTE_TYPES,
  JOURNAL_TYPES,
  TRACK_KINDS,
  findMeta,
} from "./store.js";
import {
  hydrateIcons,
  icon,
  esc,
  openModal,
  closeModal,
  toast,
} from "./ui.js";
import { formatDate, relativeTime } from "./utils.js";
import {
  initInstallPrompt,
  canInstall,
  isStandalone,
  promptInstall,
  registerServiceWorker,
} from "./pwa.js";

import * as dashboardView from "./views/dashboard.js";
import * as projectsView from "./views/projects.js";
import * as vaultView from "./views/vault.js";
import * as learningView from "./views/learning.js";
import * as journalView from "./views/journal.js";
import * as snippetsView from "./views/snippets.js";
import * as editorView from "./views/editor.js";
import * as analyticsView from "./views/analytics.js";
import * as dataView from "./views/data.js";

/* --------------------------------------------------------------------------
   Navigation
   -------------------------------------------------------------------------- */

const NAV_ITEMS = [
  { id: "command", index: "01", label: "Command Center", short: "Command", jp: "作戦司令", icon: "command", tone: "cyan", route: "#/command" },
  { id: "projects", index: "02", label: "Project Laboratory", short: "Projects", jp: "開発実験室", icon: "projects", tone: "blue", route: "#/projects" },
  { id: "vault", index: "03", label: "Knowledge Vault", short: "Vault", jp: "知識保管庫", icon: "vault", tone: "violet", route: "#/vault" },
  { id: "learning", index: "04", label: "Learning Intelligence", short: "Learning", jp: "学習知能", icon: "learning", tone: "amber", route: "#/learning" },
  { id: "journal", index: "05", label: "Engineering Journal", short: "Journal", jp: "技術日誌", icon: "journal", tone: "pink", route: "#/journal" },
  { id: "snippets", index: "06", label: "Snippet Library", short: "Snippets", jp: "コード断片", icon: "snippets", tone: "lime", route: "#/snippets" },
  { id: "editor", index: "07", label: "Code Editor", short: "Editor", jp: "コードエディタ", icon: "terminal", tone: "lime", route: "#/editor" },
  { id: "analytics", index: "08", label: "Analytics", short: "Analytics", jp: "解析基盤", icon: "analytics", tone: "blue", route: "#/analytics" },
  { id: "data", index: "09", label: "Data & System", short: "Data", jp: "データ管理", icon: "data", tone: "gray", route: "#/data" },
];

const MORE_IDS = new Set(["learning", "snippets", "editor", "analytics", "data"]);
const BOTTOM_ITEMS = [
  { id: "command", label: "Command", icon: "command", route: "#/command" },
  { id: "projects", label: "Projects", icon: "projects", route: "#/projects" },
  { id: "vault", label: "Vault", icon: "vault", route: "#/vault" },
  { id: "journal", label: "Journal", icon: "journal", route: "#/journal" },
  { id: "more", label: "More", icon: "more", route: null },
];

const VIEWS = {
  command: dashboardView,
  projects: projectsView,
  vault: vaultView,
  learning: learningView,
  journal: journalView,
  snippets: snippetsView,
  editor: editorView,
  analytics: analyticsView,
  data: dataView,
};

const QUICK_ACTIONS = [
  { id: "project", title: "New project", sub: "Initialize a workspace", icon: "projects", tone: "blue", open: () => projectsView.openProjectModal() },
  { id: "note", title: "Vault note", sub: "Capture knowledge", icon: "note", tone: "violet", open: () => vaultView.openNoteModal() },
  { id: "journal", title: "Journal entry", sub: "Record engineering history", icon: "journal", tone: "pink", open: () => journalView.openJournalModal() },
  { id: "session", title: "Practice session", sub: "Log learning time", icon: "terminal", tone: "amber", open: () => learningView.openSessionModal() },
  { id: "track", title: "Skill track", sub: "Track a language or concept", icon: "learning", tone: "amber", open: () => learningView.openTrackModal() },
  { id: "snippet", title: "Code snippet", sub: "Save reusable code", icon: "code", tone: "lime", open: () => snippetsView.openSnippetModal() },
  { id: "lesson", title: "Lesson learned", sub: "Keep a reusable insight", icon: "spark", tone: "lime", open: () => learningView.openLessonModal() },
];

/* --------------------------------------------------------------------------
   Router state
   -------------------------------------------------------------------------- */

let booted = false;
let renderToken = 0;
let currentRoute = null;

function parseRoute() {
  const raw = (window.location.hash || "#/command").replace(/^#\/?/, "");
  const [pathPart, queryPart = ""] = raw.split("?");
  const segments = pathPart
    .split("/")
    .filter(Boolean)
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    });

  const query = {};
  new URLSearchParams(queryPart).forEach((value, key) => {
    query[key] = value;
  });

  return {
    name: segments[0] || "command",
    params: segments[1] ? { id: segments[1] } : {},
    query,
    path: raw,
  };
}

function updateChrome(route) {
  const navItem = NAV_ITEMS.find((item) => item.id === route.name) || NAV_ITEMS[0];
  document.querySelectorAll("[data-nav-id]").forEach((element) => {
    const id = element.dataset.navId;
    const active = id === "more" ? MORE_IDS.has(route.name) : id === route.name;
    element.classList.toggle("is-active", active);
    if (active) element.setAttribute("aria-current", "page");
    else element.removeAttribute("aria-current");
  });

  let label = navItem.label;
  let jp = navItem.jp;
  let index = navItem.index;

  if (route.name === "projects" && route.params.id) {
    label = "Project Workspace";
    jp = "開発現場";
  }

  const crumbIndex = document.getElementById("crumb-index");
  const crumbSection = document.getElementById("crumb-section");
  const crumbJp = document.getElementById("crumb-jp");
  if (crumbIndex) crumbIndex.textContent = index;
  if (crumbSection) crumbSection.textContent = label;
  if (crumbJp) crumbJp.textContent = jp;
  const recordCount = document.getElementById("system-records");
  if (recordCount) {
    const total = getStats().totalRecords;
    recordCount.textContent = `${total} ${total === 1 ? "record" : "records"}`;
  }
  document.title = `Knowledge Nexus — ${label}`;
}

function setupChrome() {
  const sideNav = document.getElementById("side-nav");
  const bottomNav = document.getElementById("bottom-nav");
  if (sideNav) {
    sideNav.innerHTML = NAV_ITEMS.map((item) => `
      <a class="side-nav__item tone-${item.tone}" href="${item.route}" data-nav-id="${item.id}" title="${esc(item.label)}">
        <span class="side-nav__icon" aria-hidden="true">${icon(item.icon, 16)}</span>
        <span class="side-nav__text">
          <span class="side-nav__label">${esc(item.label)}</span>
          <span class="side-nav__jp">${esc(item.jp)}</span>
        </span>
        <span class="side-nav__idx" aria-hidden="true">${item.index}</span>
      </a>
    `).join("");
  }

  if (bottomNav) {
    bottomNav.innerHTML = BOTTOM_ITEMS.map((item) => {
      if (item.id === "more") {
        return `
          <button class="bottom-nav__item" id="bottom-more-btn" type="button" aria-label="More modules" aria-haspopup="dialog">
            ${icon(item.icon, 20)}<span>${esc(item.label)}</span>
          </button>
        `;
      }
      return `
        <a class="bottom-nav__item" href="${item.route}" data-nav-id="${item.id}">
          ${icon(item.icon, 20)}<span>${esc(item.label)}</span>
        </a>
      `;
    }).join("");
  }
}

/* --------------------------------------------------------------------------
   Rendering
   -------------------------------------------------------------------------- */

function renderFatalError(error) {
  const view = document.getElementById("app");
  if (!view) return;
  view.innerHTML = `
    <div class="panel tone-red" style="max-width: 620px; margin: 12vh auto 0;">
      <div class="panel__head">
        <div class="panel__title-wrap">
          <span class="panel__icon" aria-hidden="true">${icon("alert", 15)}</span>
          <div>
            <h2 class="panel__title">Local core could not start</h2>
            <span class="panel__kicker">IndexedDB / storage error</span>
          </div>
        </div>
      </div>
      <div class="panel__body">
        <p class="confirm-text">${esc(error?.message || "The local database could not be opened.")}</p>
        <p class="field__hint" style="margin-top: 10px;">Check that this browser allows IndexedDB and local storage for this page. Private browsing modes sometimes restrict it. Your existing data is not modified by retrying.</p>
        <div class="data-actions" style="margin-top: 16px;">
          <button class="btn btn--primary" type="button" id="boot-retry">${icon("refresh", 15)} Retry startup</button>
        </div>
      </div>
    </div>
  `;
  view.querySelector("#boot-retry")?.addEventListener("click", () => window.location.reload());
}

async function renderCurrent({ preserveScroll = false } = {}) {
  const route = parseRoute();
  const viewModule = VIEWS[route.name];
  if (!viewModule) {
    window.location.hash = "#/command";
    return;
  }

  currentRoute = route;
  updateChrome(route);

  const view = document.getElementById("app");
  if (!view) return;
  const scrollPosition = window.scrollY;
  const token = ++renderToken;

  try {
    await viewModule.render(view, route);
  } catch (error) {
    console.error("Knowledge Nexus: view render failed.", error);
    if (token !== renderToken) return;
    view.innerHTML = `
      <div class="view-head tone-red">
        <div class="view-head__copy">
          <span class="eyebrow">System fault <span>// view error</span></span>
          <h1 class="view-title">This view hit a <em>snag</em></h1>
          <p class="view-sub">${esc(error?.message || "The view could not be rendered.")}</p>
        </div>
        <div class="view-head__actions">
          <button class="btn btn--primary" type="button" id="view-retry">${icon("refresh", 15)} Retry</button>
        </div>
      </div>
      <div class="panel tone-red"><div class="panel__body"><p class="confirm-text">Your stored records are untouched. Retrying re-renders this view from the local store.</p></div></div>
    `;
    view.querySelector("#view-retry")?.addEventListener("click", () => renderCurrent());
    return;
  }

  if (token !== renderToken) return;
  hydrateIcons(view);
  if (preserveScroll) window.scrollTo(0, scrollPosition);
  else window.scrollTo(0, 0);
}

/* --------------------------------------------------------------------------
   Quick create
   -------------------------------------------------------------------------- */

function openQuickCreate() {
  const body = `
    <div class="quick-menu">
      ${QUICK_ACTIONS.map((action) => `
        <button class="quick-menu__item tone-${action.tone}" type="button" data-create="${esc(action.id)}">
          <span class="quick-menu__icon" aria-hidden="true">${icon(action.icon, 16)}</span>
          <span class="quick-menu__text">
            <span class="quick-menu__title">${esc(action.title)}</span>
            <span class="quick-menu__sub">${esc(action.sub)}</span>
          </span>
          <span class="quick-menu__arrow" aria-hidden="true">${icon("chevron-right", 15)}</span>
        </button>
      `).join("")}
    </div>
  `;

  openModal({
    title: "Create something",
    kicker: "Quick access // 新規作成",
    tone: "cyan",
    size: "sm",
    body,
    onMount(modal) {
      modal.querySelectorAll("[data-create]").forEach((button) => {
        button.addEventListener("click", () => {
          const action = QUICK_ACTIONS.find((item) => item.id === button.dataset.create);
          if (!action) return;
          closeModal({ restoreFocus: false });
          action.open();
        });
      });
    },
  });
}

/* --------------------------------------------------------------------------
   More sheet (mobile)
   -------------------------------------------------------------------------- */

function openMoreSheet() {
  const extra = NAV_ITEMS.filter((item) => MORE_IDS.has(item.id));
  const body = `
    <div class="sheet-nav">
      ${extra.map((item) => `
        <a class="sheet-link tone-${item.tone}" href="${item.route}" data-modal-close>
          <span class="sheet-link__icon" aria-hidden="true">${icon(item.icon, 15)}</span>
          <span>
            <span class="sheet-link__label">${esc(item.label)}</span>
            <span class="sheet-link__jp">${esc(item.jp)}</span>
          </span>
        </a>
      `).join("")}
      <button class="sheet-link tone-cyan" type="button" data-more-search>
        <span class="sheet-link__icon" aria-hidden="true">${icon("search", 15)}</span>
        <span>
          <span class="sheet-link__label">Search Nexus</span>
          <span class="sheet-link__jp">横断検索</span>
        </span>
      </button>
      ${canInstall() ? `
        <button class="sheet-link tone-amber" type="button" data-more-install>
          <span class="sheet-link__icon" aria-hidden="true">${icon("install", 15)}</span>
          <span>
            <span class="sheet-link__label">Install app</span>
            <span class="sheet-link__jp">インストール</span>
          </span>
        </button>
      ` : ""}
    </div>
    <p class="field__hint" style="margin-top: 12px;">Everything in Knowledge Nexus lives on this device. Use Data &amp; System for export, import, and offline status.</p>
  `;

  openModal({
    title: "More modules",
    kicker: "Navigate // モジュール",
    tone: "cyan",
    size: "md",
    sheet: true,
    body,
    onMount(modal) {
      modal.querySelector("[data-more-search]")?.addEventListener("click", () => {
        closeModal({ restoreFocus: false });
        openSearchPalette();
      });
      modal.querySelector("[data-more-install]")?.addEventListener("click", async () => {
        closeModal({ restoreFocus: false });
        await handleInstall();
      });
    },
  });
}

/* --------------------------------------------------------------------------
   Command palette / global search
   -------------------------------------------------------------------------- */

function buildPaletteItems() {
  const data = getData();
  const items = [];

  for (const item of NAV_ITEMS) {
    items.push({
      group: "Navigate",
      title: item.label,
      meta: `${item.jp} · ${item.index}`,
      icon: item.icon,
      tone: item.tone,
      keywords: `${item.label} ${item.short} ${item.jp} ${item.id}`,
      action: () => {
        closeModal({ restoreFocus: false });
        window.location.hash = item.route;
      },
    });
  }

  for (const action of QUICK_ACTIONS) {
    items.push({
      group: "Quick create",
      title: action.title,
      meta: action.sub,
      icon: action.icon,
      tone: action.tone,
      keywords: `${action.title} ${action.sub} create new add`,
      action: () => {
        closeModal({ restoreFocus: false });
        action.open();
      },
    });
  }

  for (const project of data.projects) {
    const status = findMeta(PROJECT_STATUSES, project.status);
    const stack = Array.isArray(project.stack) ? project.stack : [];
    const tags = Array.isArray(project.tags) ? project.tags : [];
    items.push({
      group: "Projects",
      title: project.name || "Untitled project",
      meta: `${status.label} · ${stack.slice(0, 2).join(", ") || "project workspace"}`,
      icon: "projects",
      tone: project.accent || "blue",
      keywords: `${project.name || ""} ${project.tagline || ""} ${project.description || ""} ${stack.join(" ")} ${tags.join(" ")}`,
      action: () => {
        closeModal({ restoreFocus: false });
        window.location.hash = `#/projects/${project.id}`;
      },
    });
  }

  for (const note of data.notes) {
    const type = findMeta(NOTE_TYPES, note.type);
    const project = data.projects.find((item) => item.id === note.projectId);
    const tags = Array.isArray(note.tags) ? note.tags : [];
    items.push({
      group: "Vault",
      title: note.title || "Untitled entry",
      meta: `${type.label}${project ? ` · ${project.name}` : ""}${tags.length ? ` · #${tags[0]}` : ""}`,
      icon: "note",
      tone: type.tone,
      keywords: `${note.title || ""} ${note.content || ""} ${note.category || ""} ${tags.join(" ")} ${project?.name || ""}`,
      action: () => {
        closeModal({ restoreFocus: false });
        vaultView.openNoteReader(note.id);
      },
    });
  }

  for (const entry of data.journal) {
    const type = findMeta(JOURNAL_TYPES, entry.type);
    const project = data.projects.find((item) => item.id === entry.projectId);
    const tags = Array.isArray(entry.tags) ? entry.tags : [];
    items.push({
      group: "Journal",
      title: entry.title || "Untitled entry",
      meta: `${type.label} · ${formatDate(entry.date, { month: "short", day: "numeric" })}${project ? ` · ${project.name}` : ""}`,
      icon: "journal",
      tone: type.tone,
      keywords: `${entry.title || ""} ${entry.content || ""} ${tags.join(" ")} ${project?.name || ""} ${type.label}`,
      action: () => {
        closeModal({ restoreFocus: false });
        journalView.openJournalEntry(entry.id);
      },
    });
  }

  for (const snippet of data.snippets) {
    const project = data.projects.find((item) => item.id === snippet.projectId);
    const tags = Array.isArray(snippet.tags) ? snippet.tags : [];
    items.push({
      group: "Snippets",
      title: snippet.title || "Untitled snippet",
      meta: `${snippet.language || "Other"}${snippet.category ? ` · ${snippet.category}` : ""}${project ? ` · ${project.name}` : ""}`,
      icon: "code",
      tone: "lime",
      keywords: `${snippet.title || ""} ${snippet.description || ""} ${snippet.code || ""} ${snippet.language || ""} ${snippet.category || ""} ${tags.join(" ")} ${project?.name || ""}`,
      action: () => {
        closeModal({ restoreFocus: false });
        snippetsView.openSnippetModal(snippet.id);
      },
    });
  }

  for (const track of data.tracks) {
    const kind = findMeta(TRACK_KINDS, track.kind);
    items.push({
      group: "Learning",
      title: track.name || "Untitled track",
      meta: `${kind.label} · level ${track.proficiency || 1}/5 · ${track.status || "active"}`,
      icon: "learning",
      tone: kind.tone,
      keywords: `${track.name || ""} ${kind.label} ${track.notes || ""} ${track.status || ""}`,
      action: () => {
        closeModal({ restoreFocus: false });
        window.location.hash = "#/learning";
      },
    });
  }

  for (const lesson of data.lessons) {
    items.push({
      group: "Lessons",
      title: lesson.title || "Untitled lesson",
      meta: `Lesson learned · ${relativeTime(lesson.createdAt)}`,
      icon: "spark",
      tone: "lime",
      keywords: `${lesson.title || ""} ${lesson.body || ""} lesson learned`,
      action: () => {
        closeModal({ restoreFocus: false });
        learningView.openLessonModal(lesson.id);
      },
    });
  }

  return items;
}

function openSearchPalette() {
  const items = buildPaletteItems();
  const body = `
    <div class="palette">
      <div class="palette__head">
        <span class="search-trigger__icon" aria-hidden="true"></span>
        <label class="sr-only" for="palette-input">Search Knowledge Nexus</label>
        <input class="palette__input" id="palette-input" type="search" placeholder="Search projects, notes, code, journal…" autocomplete="off" spellcheck="false" autofocus>
        <span class="palette__esc" aria-hidden="true">ESC</span>
      </div>
      <div class="palette__results" data-palette-results aria-live="polite"></div>
    </div>
  `;

  const footer = `
    <span><kbd>Enter</kbd> open first result</span>
    <span><kbd>Esc</kbd> close</span>
    <span>Local search only</span>
  `;

  openModal({
    title: "Search Knowledge Nexus",
    kicker: "Command palette // 横断検索",
    tone: "cyan",
    size: "md",
    className: "modal--palette",
    body,
    footer,
    initialFocus: "#palette-input",
    onMount(modal) {
      const input = modal.querySelector("#palette-input");
      const resultsElement = modal.querySelector("[data-palette-results]");
      let visible = [];
      let selectedIndex = 0;

      const filterItems = (query) => {
        const normalized = query.trim().toLowerCase();
        if (!normalized) {
          return items.filter((item) => item.group === "Navigate" || item.group === "Quick create");
        }
        const tokens = normalized.split(/\s+/).filter(Boolean);
        return items.filter((item) => {
          const haystack = `${item.title} ${item.meta} ${item.keywords || ""}`.toLowerCase();
          return tokens.every((token) => haystack.includes(token));
        });
      };

      const draw = () => {
        const filtered = filterItems(input.value);
        const grouped = new Map();
        let count = 0;

        for (const item of filtered) {
          if (count >= 32) break;
          if (!grouped.has(item.group)) grouped.set(item.group, []);
          const groupItems = grouped.get(item.group);
          if (groupItems.length >= 5) continue;
          groupItems.push(item);
          count += 1;
        }

        visible = [...grouped.values()].flat();
        selectedIndex = Math.min(selectedIndex, Math.max(0, visible.length - 1));

        if (visible.length === 0) {
          resultsElement.innerHTML = `
            <div class="palette__group-label">No matches</div>
            <p class="panel__empty-line" style="padding: 8px 10px 14px;">Try a project name, note title, tag, language, or concept.</p>
          `;
          return;
        }

        let index = 0;
        resultsElement.innerHTML = [...grouped.entries()].map(([group, groupItems]) => `
          <div class="palette__group-label">${esc(group)}</div>
          ${groupItems.map((item) => {
            const itemIndex = index;
            index += 1;
            return `
              <button class="palette-item tone-${esc(item.tone)}${itemIndex === selectedIndex ? " is-selected" : ""}" type="button" data-result-index="${itemIndex}">
                <span class="palette-item__icon" aria-hidden="true">${icon(item.icon, 14)}</span>
                <span class="palette-item__body">
                  <span class="palette-item__title">${esc(item.title)}</span>
                  <span class="palette-item__meta">${esc(item.meta)}</span>
                </span>
                <span class="palette-item__arrow" aria-hidden="true">${icon("arrow-up-right", 14)}</span>
              </button>
            `;
          }).join("")}
        `).join("");
      };

      const choose = (index) => {
        const item = visible[index];
        if (item) item.action();
      };

      input.addEventListener("input", () => {
        selectedIndex = 0;
        draw();
      });

      input.addEventListener("keydown", (event) => {
        if (visible.length === 0) return;
        if (event.key === "ArrowDown") {
          event.preventDefault();
          selectedIndex = (selectedIndex + 1) % visible.length;
          draw();
          resultsElement.querySelector(`[data-result-index="${selectedIndex}"]`)?.scrollIntoView({ block: "nearest" });
        } else if (event.key === "ArrowUp") {
          event.preventDefault();
          selectedIndex = (selectedIndex - 1 + visible.length) % visible.length;
          draw();
          resultsElement.querySelector(`[data-result-index="${selectedIndex}"]`)?.scrollIntoView({ block: "nearest" });
        } else if (event.key === "Enter") {
          event.preventDefault();
          choose(selectedIndex);
        }
      });

      resultsElement.addEventListener("click", (event) => {
        const trigger = event.target.closest("[data-result-index]");
        if (!trigger) return;
        choose(Number(trigger.dataset.resultIndex));
      });

      draw();
    },
  });
}

/* --------------------------------------------------------------------------
   Install experience & connectivity
   -------------------------------------------------------------------------- */

function updateInstallButton() {
  const button = document.getElementById("install-btn");
  if (!button) return;
  const available = canInstall() && !isStandalone();
  button.hidden = !available;
  if (available) button.innerHTML = icon("install", 16);
}

async function handleInstall() {
  if (isStandalone()) {
    toast("Knowledge Nexus is already running as an installed app.", "info");
    return;
  }
  const outcome = await promptInstall();
  if (outcome === "accepted") toast("Knowledge Nexus installed.");
  else if (outcome === "dismissed") toast("Install prompt dismissed.", "info");
  else toast("Install prompt is not available right now. Use your browser's Install or Add to Home Screen option.", "info");
  updateInstallButton();
}

/* --------------------------------------------------------------------------
   Global events & boot
   -------------------------------------------------------------------------- */

function bindGlobalEvents() {
  document.getElementById("global-search-btn")?.addEventListener("click", openSearchPalette);
  document.getElementById("quick-add-btn")?.addEventListener("click", openQuickCreate);
  document.getElementById("install-btn")?.addEventListener("click", handleInstall);
  document.getElementById("bottom-more-btn")?.addEventListener("click", openMoreSheet);

  document.addEventListener("kn:install-available", updateInstallButton);
  document.addEventListener("kn:installed", updateInstallButton);

  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      openSearchPalette();
    }
  });

  window.addEventListener("hashchange", () => {
    if (document.body.classList.contains("modal-open")) {
      closeModal({ reason: "navigation", restoreFocus: false });
    }
    if (booted) renderCurrent();
  });

  window.addEventListener("kn:changed", () => {
    if (!booted) return;
    renderCurrent({ preserveScroll: true });
  });

  window.addEventListener("online", () => {
    toast("Back online. Everything remains stored locally.", "info");
    if (currentRoute?.name === "data") renderCurrent({ preserveScroll: true });
  });

  window.addEventListener("offline", () => {
    toast("Offline. The workspace continues from the local cache.", "info");
    if (currentRoute?.name === "data") renderCurrent({ preserveScroll: true });
  });
}

async function boot() {
  hydrateIcons(document);
  setupChrome();
  updateChrome(parseRoute());
  initInstallPrompt();
  bindGlobalEvents();
  updateInstallButton();
  registerServiceWorker();

  try {
    await loadAll();
  } catch (error) {
    console.error("Knowledge Nexus: startup failed.", error);
    renderFatalError(error);
    return;
  }

  booted = true;
  await renderCurrent();
}

boot();
