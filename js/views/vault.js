/**
 * Knowledge Vault — searchable library of notes, references, concepts,
 * tutorials, research, ideas, and troubleshooting solutions.
 */

import {
  getData,
  createNote,
  updateNote,
  deleteNote,
  toggleNotePin,
  NOTE_TYPES,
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
import { formatDate, relativeTime, truncate, parseList } from "../utils.js";
import { projectOptions } from "./shared.js";

let noteSearch = "";
let noteType = "all";
let noteProject = "all";

function getFilteredNotes() {
  const data = getData();
  const query = noteSearch.trim().toLowerCase();
  const projectsById = new Map(data.projects.map((project) => [project.id, project]));

  const list = data.notes
    .filter((note) => noteType === "all" || note.type === noteType)
    .filter((note) => {
      if (noteProject === "all") return true;
      if (noteProject === "none") return !note.projectId;
      return note.projectId === noteProject;
    })
    .filter((note) => {
      if (!query) return true;
      const haystack = [
        note.title,
        note.content,
        note.category,
        ...(Array.isArray(note.tags) ? note.tags : []),
        projectsById.get(note.projectId)?.name || "",
      ];
      return haystack.some((value) => String(value || "").toLowerCase().includes(query));
    })
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || String(b.updatedAt).localeCompare(String(a.updatedAt)));

  return list;
}

function noteCard(note, projectsById) {
  const meta = findMeta(NOTE_TYPES, note.type);
  const project = note.projectId ? projectsById.get(note.projectId) : null;
  const tags = Array.isArray(note.tags) ? note.tags : [];
  const excerpt = String(note.content || "").trim();
  return `
    <article class="panel note-card tone-${meta.tone}${note.pinned ? " is-pinned" : ""}">
      <div class="note-card__top">
        ${typeBadge(meta)}
        <button class="icon-action${note.pinned ? " is-active" : ""}" type="button" data-action="toggle-pin" data-id="${esc(note.id)}" aria-label="${note.pinned ? "Unpin" : "Pin"} ${esc(note.title)}" aria-pressed="${Boolean(note.pinned)}" title="${note.pinned ? "Unpin entry" : "Pin entry"}">${icon("pin", 15)}</button>
      </div>
      <h3 class="note-card__title"><button type="button" data-action="open-note" data-id="${esc(note.id)}">${esc(note.title)}</button></h3>
      ${project ? `<span class="note-card__project">${esc(project.name)}</span>` : ""}
      <p class="note-card__excerpt">${esc(excerpt ? truncate(excerpt, 300) : "No content recorded for this entry yet.")}</p>
      ${(tags.length || note.category) ? `
        <div class="chip-row">
          ${note.category ? `<span class="chip chip--tone">${esc(note.category)}</span>` : ""}
          ${tags.slice(0, 4).map((tag) => `<button class="chip chip--tag chip--button" type="button" data-action="filter-tag" data-tag="${esc(tag)}">${esc(tag)}</button>`).join("")}
          ${tags.length > 4 ? `<span class="chip">+${tags.length - 4}</span>` : ""}
        </div>
      ` : ""}
      <div class="note-card__foot">
        <span class="note-card__date">Updated ${esc(relativeTime(note.updatedAt))}</span>
        <div class="note-card__actions">
          <button class="icon-action" type="button" data-action="edit-note" data-id="${esc(note.id)}" aria-label="Edit ${esc(note.title)}" title="Edit entry">${icon("edit", 15)}</button>
          <button class="icon-action is-danger" type="button" data-action="delete-note" data-id="${esc(note.id)}" aria-label="Delete ${esc(note.title)}" title="Delete entry">${icon("trash", 15)}</button>
        </div>
      </div>
    </article>
  `;
}

function noteResultsMarkup(list) {
  const data = getData();
  if (list.length > 0) {
    const projectsById = new Map(data.projects.map((project) => [project.id, project]));
    return `<div class="note-grid">${list.map((note) => noteCard(note, projectsById)).join("")}</div>`;
  }

  if (data.notes.length === 0) {
    return emptyState({
      iconName: "vault",
      title: "The Vault is waiting",
      text: "Capture your first note, reference, concept, tutorial, research finding, idea, or troubleshooting solution. Everything is searchable, taggable, and linkable to a project.",
      actions: `<button class="btn btn--primary" type="button" data-action="new-note">${icon("plus", 15)} Create first entry</button>`,
      tone: "violet",
    });
  }

  return emptyState({
    iconName: "search",
    title: "No entries match",
    text: "Try a different keyword, category, or project. Filters only look through what is stored on this device.",
    actions: `<button class="btn btn--ghost" type="button" data-action="reset-note-filters">${icon("refresh", 15)} Reset filters</button>`,
    tone: "violet",
  });
}

function updateNoteResults(root) {
  const container = root.querySelector("#note-results");
  const count = root.querySelector("#note-count");
  if (!container) return;
  const list = getFilteredNotes();
  if (count) count.textContent = `${list.length} ${list.length === 1 ? "entry" : "entries"}`;
  container.innerHTML = noteResultsMarkup(list);
}

function renderNoteList(root) {
  const data = getData();
  const typeCounts = new Map();
  for (const note of data.notes) {
    typeCounts.set(note.type, (typeCounts.get(note.type) || 0) + 1);
  }
  const filters = [
    { id: "all", label: "All", count: data.notes.length },
    ...NOTE_TYPES.map((type) => ({ id: type.id, label: type.label, count: typeCounts.get(type.id) || 0 })),
  ];
  const list = getFilteredNotes();

  root.innerHTML = `
    <div class="view-head tone-violet">
      <div class="view-head__copy">
        <span class="eyebrow">Module 03 <span>// 知識保管庫</span></span>
        <h1 class="view-title">Knowledge <em>Vault</em></h1>
        <p class="view-sub">A durable library for the things worth keeping: technical references, programming concepts, tutorials, research, ideas, and fixes that took too long to find.</p>
      </div>
      <div class="view-head__actions">
        <button class="btn btn--primary" type="button" data-action="new-note">${icon("plus", 15)} New entry</button>
      </div>
    </div>

    <div class="toolbar tone-violet">
      <label class="search-field">
        <span class="sr-only">Search the Knowledge Vault</span>
        <input id="note-search" type="search" placeholder="Search titles, content, tags, categories…" value="${esc(noteSearch)}" autocomplete="off">
      </label>
      <div class="filter-chips" role="group" aria-label="Filter entries by type">
        ${filters.map((filter) => `
          <button class="filter-chip${noteType === filter.id ? " is-active" : ""}" type="button" data-action="filter-type" data-type="${esc(filter.id)}">
            ${esc(filter.label)} <span class="filter-chip__count">${filter.count}</span>
          </button>
        `).join("")}
      </div>
      <select class="select-compact" id="note-project-filter" aria-label="Filter entries by project">
        <option value="all"${noteProject === "all" ? " selected" : ""}>All projects</option>
        <option value="none"${noteProject === "none" ? " selected" : ""}>Unlinked</option>
        ${data.projects.slice().sort((a, b) => a.name.localeCompare(b.name)).map((project) => `<option value="${esc(project.id)}"${noteProject === project.id ? " selected" : ""}>${esc(project.name)}</option>`).join("")}
      </select>
      <span class="result-count" id="note-count">${list.length} ${list.length === 1 ? "entry" : "entries"}</span>
    </div>

    <div id="note-results">${noteResultsMarkup(list)}</div>
  `;

  root.onclick = async (event) => {
    const trigger = event.target.closest("[data-action]");
    if (!trigger) return;
    const action = trigger.dataset.action;
    const id = trigger.dataset.id;

    try {
      if (action === "new-note") {
        openNoteModal();
      } else if (action === "filter-type") {
        noteType = trigger.dataset.type || "all";
        renderNoteList(root);
      } else if (action === "filter-tag") {
        noteSearch = trigger.dataset.tag || "";
        noteType = "all";
        noteProject = "all";
        renderNoteList(root);
      } else if (action === "reset-note-filters") {
        noteSearch = "";
        noteType = "all";
        noteProject = "all";
        renderNoteList(root);
      } else if (action === "open-note") {
        openNoteReader(id);
      } else if (action === "edit-note") {
        openNoteModal(id);
      } else if (action === "toggle-pin") {
        const note = getData().notes.find((item) => item.id === id);
        const updated = await toggleNotePin(id);
        if (updated) toast(updated.pinned ? "Entry pinned to the top." : "Entry unpinned.", "info");
        else if (!note) toast("Entry not found.", "error");
      } else if (action === "delete-note") {
        const note = getData().notes.find((item) => item.id === id);
        if (!note) return;
        const confirmed = await confirmDialog({
          title: "Delete Vault entry?",
          message: `Delete “${truncate(note.title, 120)}”? Its content and tags will be removed from this device. This cannot be undone.`,
          confirmLabel: "Delete entry",
          tone: "red",
        });
        if (confirmed) {
          await deleteNote(id);
          toast("Vault entry deleted.");
        }
      }
    } catch (error) {
      toast(error.message || "That action could not be completed.", "error");
    }
  };

  root.oninput = (event) => {
    if (event.target.id === "note-search") {
      noteSearch = event.target.value;
      updateNoteResults(root);
    }
  };

  root.onchange = (event) => {
    if (event.target.id === "note-project-filter") {
      noteProject = event.target.value;
      updateNoteResults(root);
    }
  };

  root.onsubmit = null;
}

/* --------------------------------------------------------------------------
   Note reader
   -------------------------------------------------------------------------- */

export function openNoteReader(noteId) {
  const data = getData();
  const note = data.notes.find((item) => item.id === noteId);
  if (!note) {
    toast("That Vault entry could not be found.", "error");
    return null;
  }
  const meta = findMeta(NOTE_TYPES, note.type);
  const project = note.projectId ? data.projects.find((item) => item.id === note.projectId) : null;
  const tags = Array.isArray(note.tags) ? note.tags : [];

  const body = `
    <div class="reader__meta">
      ${typeBadge(meta)}
      ${note.pinned ? `<span class="chip chip--tone tone-amber">${icon("pin", 11)} Pinned</span>` : ""}
      ${note.category ? `<span class="chip chip--tone">${esc(note.category)}</span>` : ""}
      ${project ? `<a class="journal-entry__linked" href="#/projects/${esc(project.id)}" data-modal-close>${icon("projects", 11)} ${esc(project.name)}</a>` : ""}
    </div>
    <div class="reader__content">${esc(note.content || "No content recorded for this entry yet.")}</div>
    ${tags.length ? `<div class="chip-row" style="margin-top: 14px;">${tags.map((tag) => `<span class="chip chip--tag">${esc(tag)}</span>`).join("")}</div>` : ""}
    <p class="panel__empty-line">Created ${esc(formatDate(note.createdAt))} · Updated ${esc(relativeTime(note.updatedAt))}</p>
  `;

  const footer = `
    <button class="btn btn--danger btn--sm" type="button" data-reader-delete>${icon("trash", 14)} Delete</button>
    <span style="flex: 1 1 auto;"></span>
    <button class="btn btn--ghost" type="button" data-modal-close>Close</button>
    <button class="btn btn--primary" type="button" data-reader-edit>${icon("edit", 15)} Edit entry</button>
  `;

  return openModal({
    title: note.title,
    kicker: `Knowledge Vault // ${meta.label}`,
    tone: meta.tone,
    size: "lg",
    body,
    footer,
    footerClass: "",
    onMount(modal) {
      modal.querySelector("[data-reader-edit]")?.addEventListener("click", () => {
        closeModal({ reason: "edit-note", restoreFocus: false });
        openNoteModal(noteId);
      });
      modal.querySelector("[data-reader-delete]")?.addEventListener("click", async () => {
        const confirmed = await confirmDialog({
          title: "Delete Vault entry?",
          message: `Delete “${truncate(note.title, 120)}”? Its content and tags will be removed from this device. This cannot be undone.`,
          confirmLabel: "Delete entry",
          tone: "red",
        });
        if (confirmed) {
          try {
            await deleteNote(noteId);
            toast("Vault entry deleted.");
          } catch (error) {
            toast(error.message || "Entry could not be deleted.", "error");
          }
        } else {
          openNoteReader(noteId);
        }
      });
    },
  });
}

/* --------------------------------------------------------------------------
   Note create / edit modal
   -------------------------------------------------------------------------- */

export function openNoteModal(noteId = null, defaults = {}) {
  const data = getData();
  const existing = noteId ? data.notes.find((item) => item.id === noteId) : null;
  const editing = Boolean(existing);
  const selectedType = existing?.type || defaults.type || "note";
  const selectedProject = existing?.projectId || defaults.projectId || "";
  const selectedPinned = existing ? Boolean(existing.pinned) : Boolean(defaults.pinned);

  const body = `
    <form id="note-form" novalidate>
      <div class="form-grid">
        <label class="field field--full">
          <span class="field__label">Title <em>required</em></span>
          <input name="title" type="text" maxlength="160" value="${esc(existing?.title || "")}" placeholder="e.g. IndexedDB transaction patterns" autocomplete="off" autofocus>
        </label>

        <label class="field">
          <span class="field__label">Entry type</span>
          <select name="type">
            ${NOTE_TYPES.map((type) => `<option value="${esc(type.id)}"${selectedType === type.id ? " selected" : ""}>${esc(type.label)}</option>`).join("")}
          </select>
        </label>

        <label class="field">
          <span class="field__label">Project <em>optional</em></span>
          <select name="projectId">
            ${projectOptions(data.projects, selectedProject, "No project")}
          </select>
        </label>

        <label class="field">
          <span class="field__label">Category / collection <em>optional</em></span>
          <input name="category" type="text" maxlength="60" value="${esc(existing?.category || defaults.category || "")}" placeholder="e.g. Storage, Architecture, Reference">
        </label>

        <label class="field">
          <span class="field__label">Tags <em>comma separated</em></span>
          <input name="tags" type="text" value="${esc((existing?.tags || []).join(", "))}" placeholder="indexeddb, offline, pwa">
        </label>

        <label class="field field--full">
          <span class="field__label">Content <em>plain text, code blocks allowed</em></span>
          <textarea name="content" rows="10" maxlength="60000" placeholder="Write the reference, explanation, research notes, or solution here…">${esc(existing?.content || "")}</textarea>
        </label>

        <label class="check-field field--full">
          <input name="pinned" type="checkbox"${selectedPinned ? " checked" : ""}>
          <span>Pin this entry to the top of the Vault for quick access.</span>
        </label>
      </div>
      <div class="form-error" data-form-error role="alert"></div>
    </form>
  `;

  const footer = `
    <button class="btn btn--ghost" type="button" data-modal-close>Cancel</button>
    <button class="btn btn--primary" type="submit" form="note-form" data-submit>${editing ? "Save entry" : "Store in Vault"}</button>
  `;

  return openModal({
    title: editing ? "Edit Vault entry" : "Capture knowledge",
    kicker: "Knowledge Vault // 知識保管庫",
    subtitle: editing
      ? "Update the entry. Its revision time changes; its creation time is preserved."
      : "Store a note, technical reference, concept, tutorial, research finding, idea, or troubleshooting solution.",
    tone: findMeta(NOTE_TYPES, selectedType).tone,
    size: "lg",
    body,
    footer,
    onMount(modal) {
      const form = modal.querySelector("#note-form");
      const errorBox = modal.querySelector("[data-form-error]");
      const submit = modal.querySelector("[data-submit]");

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (errorBox) errorBox.textContent = "";

        const formData = new FormData(form);
        const title = String(formData.get("title") || "").trim();
        if (!title) {
          if (errorBox) errorBox.textContent = "Give this entry a title so it can be found later.";
          form.elements.title?.focus();
          return;
        }

        const payload = {
          title,
          type: String(formData.get("type") || "note"),
          projectId: String(formData.get("projectId") || "") || null,
          category: String(formData.get("category") || "").trim(),
          tags: parseList(String(formData.get("tags") || "")),
          content: String(formData.get("content") || "").trim(),
          pinned: formData.get("pinned") === "on",
        };

        try {
          setBusy(submit, true, "Saving…");
          if (editing) await updateNote(noteId, payload);
          else await createNote(payload);
          closeModal();
          toast(editing ? "Vault entry updated." : "Entry stored in the Knowledge Vault.");
        } catch (error) {
          setBusy(submit, false);
          if (errorBox) errorBox.textContent = error.message || "The entry could not be saved.";
        }
      });
    },
  });
}

export async function render(root) {
  renderNoteList(root);
}
