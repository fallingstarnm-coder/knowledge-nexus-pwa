/**
 * Knowledge Nexus — shared interface primitives.
 * Icons, toasts, modal dialogs, and small HTML builders. No domain logic here.
 */

import { escapeHtml, formatDate, formatDateTime, daysUntil } from "./utils.js";

export const esc = escapeHtml;

/* --------------------------------------------------------------------------
   Icons — a compact, consistent line set drawn for this interface
   -------------------------------------------------------------------------- */

const ICONS = {
  command: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m8 9 3 3-3 3M13 15h3"/>',
  projects: '<path d="M12 2 2 7l10 5 10-5-10-5Z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
  layers: '<path d="M12 2 2 7l10 5 10-5-10-5Z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
  vault: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/>',
  learning: '<path d="M2 9.5 12 5l10 4.5-10 4.5L2 9.5Z"/><path d="M6 12v5c3.5 2.2 8.5 2.2 12 0v-5"/><path d="M22 9.5V15"/>',
  journal: '<path d="M5 3h14v18H5z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  note: '<path d="M5 3h14v18H5z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  snippets: '<path d="m8 8-5 4 5 4M16 8l5 4-5 4M14 4l-4 16"/>',
  code: '<path d="m8 8-5 4 5 4M16 8l5 4-5 4M14 4l-4 16"/>',
  analytics: '<path d="M3 3v18h18"/><path d="M7 15v3M12 10v8M17 6v12"/>',
  data: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
  more: '<circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="m5 12 4.5 4.5L19 7"/>',
  circle: '<circle cx="12" cy="12" r="8"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
  pin: '<path d="M12 17v5"/><path d="M9 10.8V4h6v6.8l2 2.2H7l2-2.2Z"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9L12 3Z"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  upload: '<path d="M12 21V9M7 14l5-5 5 5M4 3h16"/>',
  install: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2M12 6v7M9 10l3 3 3-3"/>',
  terminal: '<path d="m4 17 6-6-6-6M12 19h8"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  spark: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="m19 16 .7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7L19 16Z"/>',
  play: '<path d="m7 4 13 8-13 8V4Z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9M10 13h4"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1"/><path d="M14 11a5 5 0 0 0-7.1 0l-2 2A5 5 0 0 0 12 20.1l1.1-1.1"/>',
  external: '<path d="M14 4h6v6M20 4 10 14M10 6H5a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5"/>',
  alert: '<path d="M12 3 2 20h20L12 3Z"/><path d="M12 9v5M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  "check-circle": '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 6.7M20 4v7h-7"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.4 8 8 9 4.6-1 8-4 8-9V6l-8-3Z"/><path d="m9 12 2 2 4-4"/>',
  "wifi-off": '<path d="m3 3 18 18M8.5 14.5a5 5 0 0 1 7 0M5.5 11.5a9 9 0 0 1 4-2.2M18.5 11.5a9 9 0 0 0-3.6-2.1M12 19h.01"/>',
  save: '<path d="M5 3h12l2 2v16H5V3Z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/>',
  folder: '<path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6Z"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4 2v-8L3 5Z"/>',
  tag: '<path d="M20 13 11 4H4v7l9 9 7-7Z"/><circle cx="7.5" cy="7.5" r="1"/>',
  "arrow-left": '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  "arrow-right": '<path d="M5 12h14M13 6l6 6-6 6"/>',
  "arrow-up-right": '<path d="M7 17 17 7M8 7h9v9"/>',
  "chevron-right": '<path d="m9 6 6 6-6 6"/>',
  "chevron-down": '<path d="m6 9 6 6 6-6"/>',
  github: '<path d="M9 19c-4 1.2-4-2-6-2.5M15 21v-3.4a3 3 0 0 0-.8-2.3c2.7-.3 5.6-1.3 5.6-6a4.7 4.7 0 0 0-1.3-3.3 4.4 4.4 0 0 0-.1-3.3s-1.1-.3-3.5 1.3a12 12 0 0 0-6.2 0C6 2.4 4.9 2.7 4.9 2.7a4.4 4.4 0 0 0-.1 3.3A4.7 4.7 0 0 0 3.5 9.3c0 4.7 2.9 5.7 5.6 6a3 3 0 0 0-.8 2.3V21"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9S14.5 18.5 12 21c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3Z"/>',
};

export function icon(name, size = 18, className = "") {
  const body = ICONS[name] || ICONS.circle;
  return `<svg class="${className}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
}

export function hydrateIcons(root = document) {
  root.querySelectorAll("[data-icon]").forEach((element) => {
    const name = element.getAttribute("data-icon");
    const size = Number(element.getAttribute("data-icon-size")) || 18;
    element.innerHTML = icon(name, size);
  });
}

/* --------------------------------------------------------------------------
   Small builders
   -------------------------------------------------------------------------- */

export function statusPill(meta, plain = false) {
  const tone = meta?.tone || "gray";
  const label = meta?.label || meta?.id || "Unknown";
  return `<span class="status-pill tone-${esc(tone)}${plain ? " status-pill--plain" : ""}">${esc(label)}</span>`;
}

export function typeBadge(meta) {
  const tone = meta?.tone || "gray";
  const label = meta?.label || meta?.id || "Unknown";
  return `<span class="type-badge tone-${esc(tone)}">${esc(label)}</span>`;
}

export function projectInitials(name) {
  const words = String(name || "Project").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "PR";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function projectSigil(project) {
  const seed = String(project?.id || project?.name || "N");
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  }
  const cells = [];
  for (let index = 0; index < 9; index += 1) {
    const on = ((hash >> (index % 16)) & 1) === 1 || index === 4;
    cells.push(`<i class="${on ? "on" : ""}"></i>`);
  }
  return `<span class="project-sigil" aria-hidden="true">${cells.join("")}</span>`;
}

export function emptyState({
  iconName = "spark",
  title = "Nothing here yet",
  text = "",
  actions = "",
  tone = "cyan",
  compact = false,
} = {}) {
  return `
    <div class="empty tone-${esc(tone)}${compact ? " empty--flush" : ""}">
      <span class="empty__glyph" aria-hidden="true">${icon(iconName, 28)}</span>
      <p class="empty__title">${esc(title)}</p>
      ${text ? `<p class="empty__text">${esc(text)}</p>` : ""}
      ${actions ? `<div class="empty__actions">${actions}</div>` : ""}
    </div>
  `;
}

export function dueMeta(milestone) {
  if (!milestone) return { label: "", tone: "gray", overdue: false };
  if (milestone.status === "completed") {
    return {
      label: milestone.completedAt ? `Completed ${formatDate(milestone.completedAt, { month: "short", day: "numeric" })}` : "Completed",
      tone: "lime",
      overdue: false,
    };
  }
  if (!milestone.dueDate) {
    return { label: "No target date", tone: "gray", overdue: false };
  }
  const delta = daysUntil(milestone.dueDate);
  if (delta === null) return { label: "No target date", tone: "gray", overdue: false };
  if (delta < 0) return { label: `Overdue by ${Math.abs(delta)}d`, tone: "red", overdue: true };
  if (delta === 0) return { label: "Due today", tone: "amber", overdue: false };
  if (delta === 1) return { label: "Due tomorrow", tone: "amber", overdue: false };
  return { label: `Due in ${delta}d · ${formatDate(milestone.dueDate, { month: "short", day: "numeric" })}`, tone: delta <= 7 ? "amber" : "blue", overdue: false };
}

export function activityTime(value) {
  return formatDateTime(value, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

/* --------------------------------------------------------------------------
   Toasts
   -------------------------------------------------------------------------- */

export function toast(message, type = "success") {
  const root = document.getElementById("toast-root");
  if (!root) return;

  const element = document.createElement("div");
  element.className = `toast toast--${type}`;
  element.setAttribute("role", type === "error" ? "alert" : "status");

  const iconWrap = document.createElement("span");
  iconWrap.className = "toast__icon";
  iconWrap.innerHTML = icon(type === "error" ? "alert" : type === "info" ? "info" : "check-circle", 14);

  const text = document.createElement("span");
  text.textContent = String(message ?? "");

  element.append(iconWrap, text);
  root.append(element);

  window.setTimeout(() => {
    element.classList.add("is-leaving");
    window.setTimeout(() => element.remove(), 240);
  }, type === "error" ? 4600 : 3000);
}

/* --------------------------------------------------------------------------
   Modal system
   -------------------------------------------------------------------------- */

let activeModal = null;

function getFocusable(container) {
  return [...container.querySelectorAll(
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
  )].filter((element) => element.offsetParent !== null);
}

export function openModal({
  title,
  kicker = "",
  subtitle = "",
  size = "md",
  tone = "cyan",
  body = "",
  footer = "",
  footerClass = "",
  sheet = false,
  className = "",
  onMount = null,
  onClose = null,
  dismissible = true,
  initialFocus = null,
} = {}) {
  if (activeModal) {
    closeModal({ reason: "replaced", restoreFocus: false });
  }

  const root = document.getElementById("modal-root");
  if (!root) return null;

  const previousFocus = document.activeElement;
  const backdrop = document.createElement("div");
  backdrop.className = `modal-backdrop tone-${tone}${sheet ? " modal-backdrop--sheet" : ""}`;

  backdrop.innerHTML = `
    <div class="modal modal--${esc(size)} tone-${esc(tone)}${sheet ? " modal--sheet" : ""}${className ? ` ${esc(className)}` : ""}" role="dialog" aria-modal="true" aria-labelledby="modal-title" tabindex="-1">
      <div class="modal__head">
        <div class="modal__title-wrap">
          ${kicker ? `<span class="modal__kicker">${esc(kicker)}</span>` : ""}
          <h2 class="modal__title" id="modal-title">${esc(title || "")}</h2>
          ${subtitle ? `<p class="modal__subtitle">${esc(subtitle)}</p>` : ""}
        </div>
        ${dismissible ? `<button class="modal__close" type="button" data-modal-close aria-label="Close dialog">${icon("close", 16)}</button>` : ""}
      </div>
      <div class="modal__body">${body}</div>
      ${footer ? `<div class="modal__foot ${footerClass}">${footer}</div>` : ""}
    </div>
  `;

  root.replaceChildren(backdrop);
  document.body.classList.add("modal-open");

  const modal = backdrop.querySelector(".modal");
  hydrateIcons(modal);

  const keyHandler = (event) => {
    if (event.key === "Escape" && dismissible) {
      event.preventDefault();
      closeModal({ reason: "escape" });
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = getFocusable(modal);
    if (focusable.length === 0) {
      event.preventDefault();
      modal.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  document.addEventListener("keydown", keyHandler, true);

  backdrop.addEventListener("mousedown", (event) => {
    if (dismissible && event.target === backdrop) closeModal({ reason: "backdrop" });
  });

  backdrop.addEventListener("click", (event) => {
    const closer = event.target.closest("[data-modal-close]");
    if (!closer || !dismissible) return;
    // Anchors that point somewhere navigate; the router closes the modal on
    // the resulting hashchange. Everything else is just a close control.
    const navigates = closer.tagName === "A" && Boolean(closer.getAttribute("href"));
    if (!navigates) event.preventDefault();
    closeModal({ reason: navigates ? "navigation" : "close-button", restoreFocus: !navigates });
  });

  activeModal = {
    backdrop,
    modal,
    previousFocus,
    keyHandler,
    options: { onClose, dismissible },
  };

  if (typeof onMount === "function") {
    onMount(modal, { close: closeModal });
  }

  window.requestAnimationFrame(() => {
    if (!activeModal || activeModal.modal !== modal) return;
    const target = (initialFocus && modal.querySelector(initialFocus))
      || modal.querySelector("[autofocus]")
      || getFocusable(modal)[0]
      || modal;
    if (target && typeof target.focus === "function") {
      target.focus({ preventScroll: true });
    }
  });

  return modal;
}

export function closeModal({ reason = "dismiss", restoreFocus = true } = {}) {
  if (!activeModal) return;
  const { keyHandler, previousFocus, options } = activeModal;
  activeModal = null;

  document.removeEventListener("keydown", keyHandler, true);

  const root = document.getElementById("modal-root");
  if (root) root.replaceChildren();
  document.body.classList.remove("modal-open");

  if (restoreFocus && previousFocus && typeof previousFocus.focus === "function" && document.contains(previousFocus)) {
    try {
      previousFocus.focus({ preventScroll: true });
    } catch {
      /* Focus restoration is best effort. */
    }
  }

  if (typeof options.onClose === "function") {
    options.onClose(reason);
  }
}

export function confirmDialog({
  title = "Confirm action",
  message = "",
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "red",
  kicker = "Confirmation",
  danger = true,
} = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    openModal({
      title,
      kicker,
      tone,
      size: "sm",
      body: `<p class="confirm-text">${esc(message)}</p>`,
      footer: `
        <button class="btn btn--ghost" type="button" data-modal-close>${esc(cancelLabel)}</button>
        <button class="btn ${danger ? "btn--danger" : "btn--primary"}" type="button" data-confirm>${esc(confirmLabel)}</button>
      `,
      onMount(modal) {
        const button = modal.querySelector("[data-confirm]");
        if (button) {
          button.addEventListener("click", () => {
            finish(true);
            closeModal({ reason: "confirmed" });
          });
        }
      },
      onClose() {
        finish(false);
      },
    });
  });
}

export function setBusy(button, busy, busyLabel = "Working…") {
  if (!button) return;
  if (busy) {
    if (!button.dataset.originalHtml) button.dataset.originalHtml = button.innerHTML;
    button.disabled = true;
    button.textContent = busyLabel;
  } else {
    button.disabled = false;
    if (button.dataset.originalHtml) {
      button.innerHTML = button.dataset.originalHtml;
      delete button.dataset.originalHtml;
    }
  }
}
