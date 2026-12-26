/**
 * Snippet Library — reusable code and command reference.
 * Snippets can be searched, tagged, linked to projects, edited, and copied.
 */

import {
  getData,
  createSnippet,
  updateSnippet,
  deleteSnippet,
  toggleSnippetFavorite,
  SNIPPET_LANGUAGES,
} from "../store.js";
import {
  esc,
  icon,
  openModal,
  closeModal,
  confirmDialog,
  toast,
  setBusy,
  emptyState,
} from "../ui.js";
import { relativeTime, truncate, parseList } from "../utils.js";
import { attachCodeEditor } from "../editor.js";
import { projectOptions } from "./shared.js";

let snippetSearch = "";
let snippetLanguage = "all";
let snippetProject = "all";

function getFilteredSnippets() {
  const data = getData();
  const query = snippetSearch.trim().toLowerCase();
  const projectsById = new Map(data.projects.map((project) => [project.id, project]));

  return data.snippets
    .filter((snippet) => snippetLanguage === "all" || snippet.language === snippetLanguage)
    .filter((snippet) => {
      if (snippetProject === "all") return true;
      if (snippetProject === "none") return !snippet.projectId;
      return snippet.projectId === snippetProject;
    })
    .filter((snippet) => {
      if (!query) return true;
      const haystack = [
        snippet.title,
        snippet.description,
        snippet.code,
        snippet.category,
        snippet.language,
        ...(Array.isArray(snippet.tags) ? snippet.tags : []),
        projectsById.get(snippet.projectId)?.name || "",
      ];
      return haystack.some((value) => String(value || "").toLowerCase().includes(query));
    })
    .sort((a, b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)) || String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

async function writeClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      /* Fall through to the legacy path. */
    }
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.top = "-1000px";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }
  area.remove();
  return copied;
}

async function copySnippet(id) {
  const snippet = getData().snippets.find((item) => item.id === id);
  if (!snippet) {
    toast("That snippet could not be found.", "error");
    return;
  }
  const copied = await writeClipboard(snippet.code);
  if (copied) toast(`Copied “${truncate(snippet.title, 40)}” to the clipboard.`);
  else toast("Clipboard access was blocked by the browser.", "error");
}

function snippetCard(snippet, projectsById) {
  const project = snippet.projectId ? projectsById.get(snippet.projectId) : null;
  const tags = Array.isArray(snippet.tags) ? snippet.tags : [];
  const favorite = Boolean(snippet.favorite);
  return `
    <article class="panel snippet-card tone-lime">
      <div class="snippet-card__top">
        <h3 class="snippet-card__title">${esc(snippet.title)}</h3>
        <button class="icon-action${favorite ? " is-active" : ""}" type="button" data-action="toggle-favorite" data-id="${esc(snippet.id)}" aria-label="${favorite ? "Remove from favorites" : "Add to favorites"}: ${esc(snippet.title)}" aria-pressed="${favorite}" title="${favorite ? "Remove favorite" : "Favorite snippet"}">
          ${icon("star", 15)}
        </button>
      </div>
      ${snippet.description ? `<p class="snippet-card__desc">${esc(snippet.description)}</p>` : ""}
      <div class="code-block">
        <div class="code-block__bar">
          <span>${esc(snippet.language || "Other")}${snippet.category ? ` · ${esc(snippet.category)}` : ""}</span>
          <button class="code-block__copy" type="button" data-action="copy-snippet" data-id="${esc(snippet.id)}" aria-label="Copy ${esc(snippet.title)} to clipboard">${icon("copy", 12)} Copy</button>
        </div>
        <pre><code>${esc(snippet.code)}</code></pre>
      </div>
      <div class="snippet-card__foot">
        <div class="snippet-card__meta">
          ${project ? `<span class="chip chip--tone tone-blue">${esc(project.name)}</span>` : ""}
          ${tags.slice(0, 3).map((tag) => `<span class="chip chip--tag">${esc(tag)}</span>`).join("")}
          ${tags.length > 3 ? `<span class="chip">+${tags.length - 3}</span>` : ""}
          ${!project && tags.length === 0 ? `<span class="note-card__date">Updated ${esc(relativeTime(snippet.updatedAt))}</span>` : ""}
        </div>
        <div class="snippet-card__actions">
          <a class="icon-action" href="#/editor/${esc(snippet.id)}" aria-label="Open snippet in the Code Editor: ${esc(snippet.title)}" title="Open in Code Editor">${icon("terminal", 15)}</a>
          <button class="icon-action" type="button" data-action="edit-snippet" data-id="${esc(snippet.id)}" aria-label="Edit snippet: ${esc(snippet.title)}" title="Edit snippet">${icon("edit", 15)}</button>
          <button class="icon-action is-danger" type="button" data-action="delete-snippet" data-id="${esc(snippet.id)}" aria-label="Delete snippet: ${esc(snippet.title)}" title="Delete snippet">${icon("trash", 15)}</button>
        </div>
      </div>
    </article>
  `;
}

function snippetsMarkup(list) {
  const data = getData();
  if (list.length > 0) {
    const projectsById = new Map(data.projects.map((project) => [project.id, project]));
    return `<div class="snippet-grid">${list.map((snippet) => snippetCard(snippet, projectsById)).join("")}</div>`;
  }

  if (data.snippets.length === 0) {
    return emptyState({
      iconName: "code",
      title: "No snippets saved",
      text: "Keep the functions, commands, queries, and patterns you reach for repeatedly. Add a title and description so future-you can find them in seconds.",
      actions: `<button class="btn btn--primary" type="button" data-action="new-snippet">${icon("plus", 15)} Save first snippet</button>`,
      tone: "lime",
    });
  }

  return emptyState({
    iconName: "search",
    title: "No snippets match",
    text: "Try another keyword, language, or project filter. Search looks inside titles, descriptions, tags, and code.",
    actions: `<button class="btn btn--ghost" type="button" data-action="reset-snippet-filters">${icon("refresh", 15)} Reset filters</button>`,
    tone: "lime",
  });
}

function updateSnippetResults(root) {
  const container = root.querySelector("#snippet-results");
  const count = root.querySelector("#snippet-count");
  if (!container) return;
  const list = getFilteredSnippets();
  if (count) count.textContent = `${list.length} ${list.length === 1 ? "snippet" : "snippets"}`;
  container.innerHTML = snippetsMarkup(list);
}

export async function render(root) {
  const data = getData();
  const list = getFilteredSnippets();

  root.innerHTML = `
    <div class="view-head tone-lime">
      <div class="view-head__copy">
        <span class="eyebrow">Module 06 <span>// コード断片</span></span>
        <h1 class="view-title">Snippet <em>Library</em></h1>
        <p class="view-sub">A reusable programming reference: the patterns, commands, queries, and small utilities worth keeping. Save, tag, link to projects, search, and copy without leaving the workspace.</p>
      </div>
      <div class="view-head__actions">
        <button class="btn btn--primary" type="button" data-action="new-snippet">${icon("plus", 15)} New snippet</button>
      </div>
    </div>

    <div class="toolbar tone-lime">
      <label class="search-field">
        <span class="sr-only">Search snippets</span>
        <input id="snippet-search" type="search" placeholder="Search titles, code, descriptions, tags…" value="${esc(snippetSearch)}" autocomplete="off">
      </label>
      <select class="select-compact" id="snippet-language-filter" aria-label="Filter by language">
        <option value="all"${snippetLanguage === "all" ? " selected" : ""}>All languages</option>
        ${SNIPPET_LANGUAGES.map((language) => `<option value="${esc(language)}"${snippetLanguage === language ? " selected" : ""}>${esc(language)}</option>`).join("")}
      </select>
      <select class="select-compact" id="snippet-project-filter" aria-label="Filter by project">
        <option value="all"${snippetProject === "all" ? " selected" : ""}>All projects</option>
        <option value="none"${snippetProject === "none" ? " selected" : ""}>Unlinked</option>
        ${data.projects.slice().sort((a, b) => a.name.localeCompare(b.name)).map((project) => `<option value="${esc(project.id)}"${snippetProject === project.id ? " selected" : ""}>${esc(project.name)}</option>`).join("")}
      </select>
      <span class="result-count" id="snippet-count">${list.length} ${list.length === 1 ? "snippet" : "snippets"}</span>
    </div>

    <div id="snippet-results">${snippetsMarkup(list)}</div>
  `;

  root.onclick = async (event) => {
    const trigger = event.target.closest("[data-action]");
    if (!trigger) return;
    const action = trigger.dataset.action;
    const id = trigger.dataset.id;

    try {
      if (action === "new-snippet") {
        openSnippetModal();
      } else if (action === "copy-snippet") {
        await copySnippet(id);
      } else if (action === "toggle-favorite") {
        const updated = await toggleSnippetFavorite(id);
        if (updated) toast(updated.favorite ? "Snippet added to favorites." : "Snippet removed from favorites.", "info");
      } else if (action === "edit-snippet") {
        openSnippetModal(id);
      } else if (action === "delete-snippet") {
        const snippet = getData().snippets.find((item) => item.id === id);
        if (!snippet) return;
        const confirmed = await confirmDialog({
          title: "Delete snippet?",
          message: `Delete “${truncate(snippet.title, 120)}” (${snippet.language || "Other"})? Its code and description will be removed from this device. This cannot be undone.`,
          confirmLabel: "Delete snippet",
          tone: "red",
        });
        if (confirmed) {
          await deleteSnippet(id);
          toast("Snippet deleted.");
        }
      } else if (action === "reset-snippet-filters") {
        snippetSearch = "";
        snippetLanguage = "all";
        snippetProject = "all";
        render(root);
      }
    } catch (error) {
      toast(error.message || "That action could not be completed.", "error");
    }
  };

  root.oninput = (event) => {
    if (event.target.id === "snippet-search") {
      snippetSearch = event.target.value;
      updateSnippetResults(root);
    }
  };

  root.onchange = (event) => {
    if (event.target.id === "snippet-language-filter") {
      snippetLanguage = event.target.value;
      updateSnippetResults(root);
    } else if (event.target.id === "snippet-project-filter") {
      snippetProject = event.target.value;
      updateSnippetResults(root);
    }
  };

  root.onsubmit = null;
}

/* --------------------------------------------------------------------------
   Snippet create / edit modal
   -------------------------------------------------------------------------- */

export function openSnippetModal(snippetId = null, defaults = {}) {
  const data = getData();
  const existing = snippetId ? data.snippets.find((item) => item.id === snippetId) : null;
  const editing = Boolean(existing);
  const selectedLanguage = existing?.language || defaults.language || "JavaScript";
  const selectedProject = existing?.projectId || defaults.projectId || "";
  const selectedFavorite = existing ? Boolean(existing.favorite) : Boolean(defaults.favorite);

  const body = `
    <form id="snippet-form" novalidate>
      <div class="form-grid">
        <label class="field field--full">
          <span class="field__label">Snippet title <em>required</em></span>
          <input name="title" type="text" maxlength="140" value="${esc(existing?.title || "")}" placeholder="e.g. IndexedDB transaction helper" autocomplete="off" autofocus>
        </label>

        <label class="field field--full">
          <span class="field__label">Description <em>optional — what does it do and when do you reach for it?</em></span>
          <input name="description" type="text" maxlength="600" value="${esc(existing?.description || "")}" placeholder="Short note on purpose, caveats, or usage.">
        </label>

        <label class="field">
          <span class="field__label">Language</span>
          <select name="language">
            ${SNIPPET_LANGUAGES.map((language) => `<option value="${esc(language)}"${selectedLanguage === language ? " selected" : ""}>${esc(language)}</option>`).join("")}
          </select>
        </label>

        <label class="field">
          <span class="field__label">Category <em>optional</em></span>
          <input name="category" type="text" maxlength="60" value="${esc(existing?.category || defaults.category || "")}" placeholder="e.g. Utility, API, Query, Pattern">
        </label>

        <label class="field">
          <span class="field__label">Project <em>optional</em></span>
          <select name="projectId">${projectOptions(data.projects, selectedProject, "No project")}</select>
        </label>

        <label class="field">
          <span class="field__label">Tags <em>comma separated</em></span>
          <input name="tags" type="text" value="${esc((existing?.tags || []).join(", "))}" placeholder="storage, async, browser">
        </label>

        <div class="field field--full">
          <span class="field__label">Code <em>required</em></span>
          <div class="code-editor code-editor--field">
            <textarea id="snippet-code" name="code" class="field--code" rows="12" maxlength="100000" spellcheck="false" autocomplete="off" autocapitalize="off" placeholder="Paste or write the reusable code here…">${esc(existing?.code || defaults.code || "")}</textarea>
          </div>
        </div>

        <label class="check-field field--full">
          <input name="favorite" type="checkbox"${selectedFavorite ? " checked" : ""}>
          <span>Mark as a favorite to keep it near the top of the library.</span>
        </label>
      </div>
      <div class="form-error" data-form-error role="alert"></div>
    </form>
  `;

  const footer = `
    <button class="btn btn--ghost" type="button" data-modal-close>Cancel</button>
    <button class="btn btn--primary" type="submit" form="snippet-form" data-submit>${editing ? "Save snippet" : "Save to library"}</button>
  `;

  let codeEditor = null;

  return openModal({
    title: editing ? "Edit snippet" : "Save a reusable snippet",
    kicker: "Snippet Library // コード断片",
    subtitle: editing
      ? "Update the code or its context. The revision time changes; the creation time is preserved."
      : "Code stays in your local workspace. Add enough context that you can trust it again later.",
    tone: "lime",
    size: "lg",
    body,
    footer,
    onClose() {
      codeEditor?.destroy();
      codeEditor = null;
    },
    onMount(modal) {
      const form = modal.querySelector("#snippet-form");
      const errorBox = modal.querySelector("[data-form-error]");
      const submit = modal.querySelector("[data-submit]");

      codeEditor = attachCodeEditor(modal.querySelector("#snippet-code"), {
        language: selectedLanguage,
        onSave: () => submit?.click(),
      });

      form.elements.language?.addEventListener("change", (event) => {
        codeEditor?.setLanguage(event.target.value);
      });

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (errorBox) errorBox.textContent = "";
        codeEditor?.save();
        const formData = new FormData(form);
        const title = String(formData.get("title") || "").trim();
        const code = String(formData.get("code") || "");
        if (!title) {
          if (errorBox) errorBox.textContent = "Give this snippet a title so it can be found later.";
          form.elements.title?.focus();
          return;
        }
        if (!code.trim()) {
          if (errorBox) errorBox.textContent = "Add the code you want to save.";
          if (codeEditor) codeEditor.focus();
          else form.elements.code?.focus();
          return;
        }

        const payload = {
          title,
          description: String(formData.get("description") || "").trim(),
          language: String(formData.get("language") || "Other"),
          category: String(formData.get("category") || "").trim(),
          projectId: String(formData.get("projectId") || "") || null,
          tags: parseList(String(formData.get("tags") || "")),
          code: code.replace(/\s+$/g, ""),
          favorite: formData.get("favorite") === "on",
        };

        try {
          setBusy(submit, true, "Saving…");
          if (editing) await updateSnippet(snippetId, payload);
          else await createSnippet(payload);
          closeModal();
          toast(editing ? "Snippet updated." : "Snippet saved to the library.");
        } catch (error) {
          setBusy(submit, false);
          if (errorBox) errorBox.textContent = error.message || "The snippet could not be saved.";
        }
      });
    },
  });
}
