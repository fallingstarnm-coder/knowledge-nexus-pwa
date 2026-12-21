/**
 * Engineering Journal — dated development history grouped by month.
 * Entries can be linked to projects and filtered by type.
 */

import {
  getData,
  createJournalEntry,
  updateJournalEntry,
  deleteJournalEntry,
  JOURNAL_TYPES,
  findMeta,
} from "../store.js";
import {
  esc,
  icon,
  openModal,
  closeModal,
  confirmDialog,
  toast,
  setBusy,
  typeBadge,
  emptyState,
} from "../ui.js";
import {
  formatDate,
  formatMinutes,
  relativeTime,
  monthKey,
  toDate,
  todayKey,
  truncate,
  parseList,
} from "../utils.js";
import { projectOptions } from "./shared.js";

let journalSearch = "";
let journalType = "all";
let journalProject = "all";

function getFilteredEntries() {
  const data = getData();
  const query = journalSearch.trim().toLowerCase();
  const projectsById = new Map(data.projects.map((project) => [project.id, project]));

  return data.journal
    .filter((entry) => journalType === "all" || entry.type === journalType)
    .filter((entry) => {
      if (journalProject === "all") return true;
      if (journalProject === "none") return !entry.projectId;
      return entry.projectId === journalProject;
    })
    .filter((entry) => {
      if (!query) return true;
      const haystack = [
        entry.title,
        entry.content,
        ...(Array.isArray(entry.tags) ? entry.tags : []),
        projectsById.get(entry.projectId)?.name || "",
      ];
      return haystack.some((value) => String(value || "").toLowerCase().includes(query));
    })
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt)));
}

function entryCard(entry, projectsById) {
  const meta = findMeta(JOURNAL_TYPES, entry.type);
  const project = entry.projectId ? projectsById.get(entry.projectId) : null;
  const date = toDate(entry.date);
  const tags = Array.isArray(entry.tags) ? entry.tags : [];
  return `
    <article class="panel journal-entry tone-${meta.tone}">
      <div class="journal-entry__date" aria-label="${esc(formatDate(entry.date))}">
        <strong>${date ? esc(formatDate(date, { day: "numeric" })) : "—"}</strong>
        <span>${date ? esc(formatDate(date, { month: "short" })) : ""}</span>
      </div>
      <div class="journal-entry__body">
        <div class="journal-entry__meta">
          ${typeBadge(meta)}
          ${project ? `<a class="journal-entry__linked" href="#/projects/${esc(project.id)}">${icon("projects", 11)} ${esc(project.name)}</a>` : ""}
          ${entry.duration ? `<span class="chip">${esc(formatMinutes(entry.duration))}</span>` : ""}
        </div>
        <h3 class="journal-entry__title"><button type="button" data-action="open-entry" data-id="${esc(entry.id)}">${esc(entry.title)}</button></h3>
        <p class="journal-entry__excerpt">${esc(truncate(entry.content, 430))}</p>
        <div class="journal-entry__foot">
          <span class="note-card__date">Updated ${esc(relativeTime(entry.updatedAt))}</span>
          ${tags.slice(0, 5).map((tag) => `<span class="chip chip--tag">${esc(tag)}</span>`).join("")}
        </div>
      </div>
      <div class="journal-entry__actions">
        <button class="icon-action" type="button" data-action="edit-entry" data-id="${esc(entry.id)}" aria-label="Edit ${esc(entry.title)}" title="Edit entry">${icon("edit", 15)}</button>
        <button class="icon-action is-danger" type="button" data-action="delete-entry" data-id="${esc(entry.id)}" aria-label="Delete ${esc(entry.title)}" title="Delete entry">${icon("trash", 15)}</button>
      </div>
    </article>
  `;
}

function entriesMarkup(list) {
  const data = getData();
  if (list.length === 0) {
    if (data.journal.length === 0) {
      return emptyState({
        iconName: "journal",
        title: "The journal is blank",
        text: "Record development sessions, technical challenges, solutions, architectural decisions, experiments, lessons, and milestones. Dates and project links keep the story coherent.",
        actions: `<button class="btn btn--primary" type="button" data-action="new-entry">${icon("plus", 15)} Write first entry</button>`,
        tone: "pink",
      });
    }
    return emptyState({
      iconName: "search",
      title: "No entries match",
      text: "Try a different keyword, entry type, or project. Only locally stored entries are searched.",
      actions: `<button class="btn btn--ghost" type="button" data-action="reset-journal-filters">${icon("refresh", 15)} Reset filters</button>`,
      tone: "pink",
    });
  }

  const projectsById = new Map(data.projects.map((project) => [project.id, project]));
  const groups = new Map();
  for (const entry of list) {
    const key = monthKey(entry.date) || "unknown";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }

  return [...groups.entries()].map(([key, entries]) => {
    const first = entries[0];
    const monthDate = first?.date ? toDate(`${key}-01`) : toDate(first?.date || new Date());
    const label = monthDate ? formatDate(monthDate, { month: "long", year: "numeric" }) : "Undated";
    return `
      <section class="journal-group" aria-label="${esc(label)}">
        <div class="journal-group__label">${esc(label)} <span class="mono">· ${entries.length} ${entries.length === 1 ? "entry" : "entries"}</span></div>
        ${entries.map((entry) => entryCard(entry, projectsById)).join("")}
      </section>
    `;
  }).join("");
}

function updateJournalResults(root) {
  const container = root.querySelector("#journal-results");
  const count = root.querySelector("#journal-count");
  if (!container) return;
  const list = getFilteredEntries();
  if (count) count.textContent = `${list.length} ${list.length === 1 ? "entry" : "entries"}`;
  container.innerHTML = entriesMarkup(list);
}

function renderJournalList(root) {
  const data = getData();
  const list = getFilteredEntries();

  root.innerHTML = `
    <div class="view-head tone-pink">
      <div class="view-head__copy">
        <span class="eyebrow">Module 05 <span>// 技術日誌</span></span>
        <h1 class="view-title">Engineering <em>Journal</em></h1>
        <p class="view-sub">The running record of the work: sessions, challenges, solutions, architectural decisions, experiments, lessons, and milestones — dated, searchable, and connected to projects.</p>
      </div>
      <div class="view-head__actions">
        <button class="btn btn--primary" type="button" data-action="new-entry">${icon("plus", 15)} New entry</button>
      </div>
    </div>

    <div class="toolbar tone-pink">
      <label class="search-field">
        <span class="sr-only">Search journal entries</span>
        <input id="journal-search" type="search" placeholder="Search titles, content, tags, projects…" value="${esc(journalSearch)}" autocomplete="off">
      </label>
      <select class="select-compact" id="journal-type-filter" aria-label="Filter by entry type">
        <option value="all"${journalType === "all" ? " selected" : ""}>All entry types</option>
        ${JOURNAL_TYPES.map((type) => `<option value="${esc(type.id)}"${journalType === type.id ? " selected" : ""}>${esc(type.label)}</option>`).join("")}
      </select>
      <select class="select-compact" id="journal-project-filter" aria-label="Filter by project">
        <option value="all"${journalProject === "all" ? " selected" : ""}>All projects</option>
        <option value="none"${journalProject === "none" ? " selected" : ""}>Unlinked</option>
        ${data.projects.slice().sort((a, b) => a.name.localeCompare(b.name)).map((project) => `<option value="${esc(project.id)}"${journalProject === project.id ? " selected" : ""}>${esc(project.name)}</option>`).join("")}
      </select>
      <span class="result-count" id="journal-count">${list.length} ${list.length === 1 ? "entry" : "entries"}</span>
    </div>

    <div id="journal-results">${entriesMarkup(list)}</div>
  `;

  root.onclick = async (event) => {
    const trigger = event.target.closest("[data-action]");
    if (!trigger) return;
    const action = trigger.dataset.action;
    const id = trigger.dataset.id;

    try {
      if (action === "new-entry") {
        openJournalModal();
      } else if (action === "open-entry") {
        openJournalEntry(id);
      } else if (action === "edit-entry") {
        openJournalModal(id);
      } else if (action === "delete-entry") {
        const entry = getData().journal.find((item) => item.id === id);
        if (!entry) return;
        const confirmed = await confirmDialog({
          title: "Delete journal entry?",
          message: `Delete “${truncate(entry.title, 120)}”? The entry and its project link will be removed from this device. This cannot be undone.`,
          confirmLabel: "Delete entry",
          tone: "red",
        });
        if (confirmed) {
          await deleteJournalEntry(id);
          toast("Journal entry deleted.");
        }
      } else if (action === "reset-journal-filters") {
        journalSearch = "";
        journalType = "all";
        journalProject = "all";
        renderJournalList(root);
      }
    } catch (error) {
      toast(error.message || "That action could not be completed.", "error");
    }
  };

  root.oninput = (event) => {
    if (event.target.id === "journal-search") {
      journalSearch = event.target.value;
      updateJournalResults(root);
    }
  };

  root.onchange = (event) => {
    if (event.target.id === "journal-type-filter") {
      journalType = event.target.value;
      updateJournalResults(root);
    } else if (event.target.id === "journal-project-filter") {
      journalProject = event.target.value;
      updateJournalResults(root);
    }
  };

  root.onsubmit = null;
}

/* --------------------------------------------------------------------------
   Entry reader
   -------------------------------------------------------------------------- */

export function openJournalEntry(entryId) {
  const data = getData();
  const entry = data.journal.find((item) => item.id === entryId);
  if (!entry) {
    toast("That journal entry could not be found.", "error");
    return null;
  }
  const meta = findMeta(JOURNAL_TYPES, entry.type);
  const project = entry.projectId ? data.projects.find((item) => item.id === entry.projectId) : null;
  const tags = Array.isArray(entry.tags) ? entry.tags : [];

  const body = `
    <div class="reader__meta">
      ${typeBadge(meta)}
      <span class="chip"><span class="mono">${esc(formatDate(entry.date))}</span></span>
      ${entry.duration ? `<span class="chip">${esc(formatMinutes(entry.duration))}</span>` : ""}
      ${project ? `<a class="journal-entry__linked" href="#/projects/${esc(project.id)}" data-modal-close>${icon("projects", 11)} ${esc(project.name)}</a>` : ""}
    </div>
    <div class="reader__content">${esc(entry.content)}</div>
    ${tags.length ? `<div class="chip-row" style="margin-top: 14px;">${tags.map((tag) => `<span class="chip chip--tag">${esc(tag)}</span>`).join("")}</div>` : ""}
    <p class="panel__empty-line">Created ${esc(formatDate(entry.createdAt))} · Updated ${esc(relativeTime(entry.updatedAt))}</p>
  `;

  const footer = `
    <button class="btn btn--danger btn--sm" type="button" data-reader-delete>${icon("trash", 14)} Delete</button>
    <span style="flex: 1 1 auto;"></span>
    <button class="btn btn--ghost" type="button" data-modal-close>Close</button>
    <button class="btn btn--primary" type="button" data-reader-edit>${icon("edit", 15)} Edit entry</button>
  `;

  return openModal({
    title: entry.title,
    kicker: `Engineering Journal // ${meta.label}`,
    tone: meta.tone,
    size: "lg",
    body,
    footer,
    onMount(modal) {
      modal.querySelector("[data-reader-edit]")?.addEventListener("click", () => {
        closeModal({ reason: "edit-entry", restoreFocus: false });
        openJournalModal(entryId);
      });
      modal.querySelector("[data-reader-delete]")?.addEventListener("click", async () => {
        const confirmed = await confirmDialog({
          title: "Delete journal entry?",
          message: `Delete “${truncate(entry.title, 120)}”? The entry and its project link will be removed from this device. This cannot be undone.`,
          confirmLabel: "Delete entry",
          tone: "red",
        });
        if (confirmed) {
          try {
            await deleteJournalEntry(entryId);
            toast("Journal entry deleted.");
          } catch (error) {
            toast(error.message || "Entry could not be deleted.", "error");
          }
        } else {
          openJournalEntry(entryId);
        }
      });
    },
  });
}

/* --------------------------------------------------------------------------
   Entry create / edit modal
   -------------------------------------------------------------------------- */

export function openJournalModal(entryId = null, defaults = {}) {
  const data = getData();
  const existing = entryId ? data.journal.find((item) => item.id === entryId) : null;
  const editing = Boolean(existing);
  const selectedType = existing?.type || defaults.type || "session";
  const selectedProject = existing?.projectId || defaults.projectId || "";
  const selectedDate = existing?.date || defaults.date || todayKey();

  const body = `
    <form id="journal-form" novalidate>
      <div class="form-grid">
        <label class="field field--full">
          <span class="field__label">Entry title <em>required</em></span>
          <input name="title" type="text" maxlength="180" value="${esc(existing?.title || "")}" placeholder="e.g. Rebuilt sync queue around idempotent writes" autocomplete="off" autofocus>
        </label>
        <label class="field">
          <span class="field__label">Entry type</span>
          <select name="type">
            ${JOURNAL_TYPES.map((type) => `<option value="${esc(type.id)}"${selectedType === type.id ? " selected" : ""}>${esc(type.label)}</option>`).join("")}
          </select>
        </label>
        <label class="field">
          <span class="field__label">Date</span>
          <input name="date" type="date" value="${esc(selectedDate)}">
        </label>
        <label class="field">
          <span class="field__label">Project <em>optional</em></span>
          <select name="projectId">${projectOptions(data.projects, selectedProject, "No project")}</select>
        </label>
        <label class="field">
          <span class="field__label">Duration <em>minutes, dev sessions only</em></span>
          <input name="duration" type="number" min="1" max="1440" step="1" value="${esc(existing?.duration || defaults.duration || "")}" inputmode="numeric" placeholder="e.g. 45">
        </label>
        <label class="field field--full">
          <span class="field__label">Tags <em>comma separated</em></span>
          <input name="tags" type="text" value="${esc((existing?.tags || []).join(", "))}" placeholder="architecture, debugging, offline">
        </label>
        <label class="field field--full">
          <span class="field__label">Entry <em>required</em></span>
          <textarea name="content" rows="10" maxlength="30000" placeholder="What happened? What was the challenge or decision? What did you try, what worked, and what remains open?">${esc(existing?.content || defaults.content || "")}</textarea>
        </label>
      </div>
      <div class="form-error" data-form-error role="alert"></div>
    </form>
  `;

  const footer = `
    <button class="btn btn--ghost" type="button" data-modal-close>Cancel</button>
    <button class="btn btn--primary" type="submit" form="journal-form" data-submit>${editing ? "Save entry" : "Record entry"}</button>
  `;

  return openModal({
    title: editing ? "Edit journal entry" : "New journal entry",
    kicker: "Engineering Journal // 技術日誌",
    subtitle: "Write for the version of you who will debug this again in three months.",
    tone: findMeta(JOURNAL_TYPES, selectedType).tone,
    size: "lg",
    body,
    footer,
    onMount(modal) {
      const form = modal.querySelector("#journal-form");
      const errorBox = modal.querySelector("[data-form-error]");
      const submit = modal.querySelector("[data-submit]");

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (errorBox) errorBox.textContent = "";
        const formData = new FormData(form);
        const title = String(formData.get("title") || "").trim();
        const content = String(formData.get("content") || "").trim();
        const type = String(formData.get("type") || "session");
        const durationRaw = String(formData.get("duration") || "").trim();

        if (!title) {
          if (errorBox) errorBox.textContent = "Give this entry a title.";
          form.elements.title?.focus();
          return;
        }
        if (!content) {
          if (errorBox) errorBox.textContent = "Write the entry before saving it.";
          form.elements.content?.focus();
          return;
        }

        const payload = {
          title,
          content,
          type,
          date: String(formData.get("date") || todayKey()),
          projectId: String(formData.get("projectId") || "") || null,
          tags: parseList(String(formData.get("tags") || "")),
          duration: type === "session" && durationRaw ? Number(durationRaw) : null,
        };

        try {
          setBusy(submit, true, "Saving…");
          if (editing) await updateJournalEntry(entryId, payload);
          else await createJournalEntry(payload);
          closeModal();
          toast(editing ? "Journal entry updated." : "Journal entry recorded.");
        } catch (error) {
          setBusy(submit, false);
          if (errorBox) errorBox.textContent = error.message || "The entry could not be saved.";
        }
      });
    },
  });
}

export async function render(root) {
  renderJournalList(root);
}
