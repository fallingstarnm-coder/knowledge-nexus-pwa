/**
 * Code Editor — a full page for writing code and saving it straight into the
 * Snippet Library. Editing runs on the vendored CodeMirror build; records are
 * ordinary snippets, so the library, analytics, and export/import all keep
 * working unchanged.
 */

import {
  getData,
  createSnippet,
  updateSnippet,
  deleteSnippet,
  SNIPPET_LANGUAGES,
} from "../store.js";
import {
  esc,
  icon,
  confirmDialog,
  toast,
  setBusy,
} from "../ui.js";
import { relativeTime, parseList } from "../utils.js";
import { attachCodeEditor } from "../editor.js";
import { projectOptions } from "./shared.js";

let draft = null;
let mounted = null;
let routeWatcherAttached = false;

function blankDraft() {
  return {
    id: null,
    title: "",
    language: "JavaScript",
    category: "",
    description: "",
    tags: "",
    projectId: "",
    code: "",
    dirty: false,
  };
}

function draftFromSnippet(snippet) {
  return {
    id: snippet.id,
    title: snippet.title || "",
    language: snippet.language || "Other",
    category: snippet.category || "",
    description: snippet.description || "",
    tags: (Array.isArray(snippet.tags) ? snippet.tags : []).join(", "),
    projectId: snippet.projectId || "",
    code: snippet.code || "",
    dirty: false,
  };
}

function destroyMounted() {
  if (mounted?.controller) mounted.controller.destroy();
  mounted = null;
}

function ensureRouteWatcher() {
  if (routeWatcherAttached) return;
  routeWatcherAttached = true;
  window.addEventListener("hashchange", () => {
    const raw = (window.location.hash || "").replace(/^#\/?/, "");
    const name = raw.split("?")[0].split("/")[0];
    if (name !== "editor") destroyMounted();
  });
}

function currentCode() {
  if (!draft) return "";
  if (mounted?.controller) return mounted.controller.getValue();
  const area = mounted?.root?.querySelector("#editor-code");
  if (area && typeof area.value === "string") return area.value;
  return draft.code || "";
}

function updateStatus() {
  if (!mounted || !draft) return;
  const controller = mounted.controller;
  const code = currentCode();
  const lines = code ? code.split("\n").length : 0;
  const chars = code.length;

  if (mounted.status) {
    let state = "Saved in local workspace";
    if (draft.dirty) state = "Unsaved changes";
    else if (!draft.id) state = "New draft";
    mounted.status.textContent = `${lines} ${lines === 1 ? "line" : "lines"} · ${chars.toLocaleString()} ${chars === 1 ? "char" : "chars"} · ${state}`;
  }
  if (mounted.saveLabel) mounted.saveLabel.textContent = draft.id ? "Save changes" : "Save snippet";
  if (mounted.deleteButton) mounted.deleteButton.hidden = !draft.id;
  if (mounted.cursor) {
    const pos = controller ? controller.editor.getCursor() : null;
    mounted.cursor.textContent = pos ? `Ln ${pos.line + 1}, Col ${pos.ch + 1}` : "";
  }
}

function markDirty() {
  if (!draft) return;
  draft.dirty = true;
  updateStatus();
}

function recentSnippetList(recent, currentId) {
  if (recent.length === 0) {
    return `<p class="panel__empty-line">Nothing saved yet. This draft will be the first entry in the library.</p>`;
  }
  return `
    <div class="editor-recent">
      ${recent.map((snippet) => `
        <button class="editor-recent__item${snippet.id === currentId ? " is-active" : ""}" type="button" data-action="open-snippet" data-id="${esc(snippet.id)}">
          <span class="editor-recent__title">${esc(snippet.title)}</span>
          <span class="editor-recent__meta">${esc(snippet.language || "Other")} · ${esc(relativeTime(snippet.updatedAt))}</span>
        </button>
      `).join("")}
    </div>
  `;
}

export async function render(root, route) {
  destroyMounted();
  ensureRouteWatcher();

  const requestedId = route?.params?.id || null;
  if (requestedId) {
    const snippet = getData().snippets.find((item) => item.id === requestedId);
    if (snippet) {
      if (draft && draft.dirty && draft.id !== snippet.id) {
        const confirmed = await confirmDialog({
          kicker: "Code Editor",
          title: "Switch snippet?",
          message: "This draft has unsaved changes. Opening another snippet discards them; snippets already saved in the library are untouched.",
          confirmLabel: "Discard and open",
          tone: "lime",
          danger: false,
        });
        if (!confirmed) {
          if (draft.id) {
            window.history.replaceState(null, "", `#/editor/${draft.id}`);
            return render(root, { name: "editor", params: { id: draft.id } });
          }
          window.history.replaceState(null, "", "#/editor");
          return render(root, { name: "editor", params: {} });
        }
      }
      if (!draft || draft.id !== snippet.id || !draft.dirty) draft = draftFromSnippet(snippet);
    } else {
      draft = blankDraft();
      window.history.replaceState(null, "", "#/editor");
    }
  } else if (!draft) {
    draft = blankDraft();
  } else if (draft.id && !draft.dirty) {
    // Keep an untouched draft in step with the stored snippet: it may have
    // been edited or deleted from the Snippet Library since it was opened.
    const fresh = getData().snippets.find((item) => item.id === draft.id);
    if (fresh) {
      draft = draftFromSnippet(fresh);
    } else {
      draft = blankDraft();
      window.history.replaceState(null, "", "#/editor");
    }
  }

  const current = draft;
  const data = getData();
  const recent = data.snippets
    .slice()
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
    .slice(0, 8);

  root.innerHTML = `
    <div class="view-head tone-lime">
      <div class="view-head__copy">
        <span class="eyebrow">Module 07 <span>// コードエディタ</span></span>
        <h1 class="view-title">Code <em>Editor</em></h1>
        <p class="view-sub">A full workspace for writing code: highlighted editing, a language switch, and one-tap saving into the Snippet Library. Everything stays on this device and opens offline.</p>
      </div>
      <div class="view-head__actions">
        <button class="btn btn--ghost" type="button" data-action="new-draft">${icon("plus", 15)} New draft</button>
        <button class="btn btn--primary" type="button" data-action="save-draft">${icon("save", 15)} <span data-save-label>${current.id ? "Save changes" : "Save snippet"}</span></button>
      </div>
    </div>

    <div class="editor-layout">
      <section class="panel editor-panel tone-lime">
        <div class="editor-meta">
          <label class="field editor-meta__title">
            <span class="field__label">Snippet title <em>required</em></span>
            <input id="editor-title" type="text" maxlength="140" value="${esc(current.title)}" placeholder="e.g. IndexedDB transaction helper" autocomplete="off">
          </label>
          <label class="field">
            <span class="field__label">Language</span>
            <select id="editor-language">
              ${SNIPPET_LANGUAGES.map((language) => `<option value="${esc(language)}"${current.language === language ? " selected" : ""}>${esc(language)}</option>`).join("")}
            </select>
          </label>
          <label class="field">
            <span class="field__label">Project <em>optional</em></span>
            <select id="editor-project">${projectOptions(data.projects, current.projectId, "No project")}</select>
          </label>
        </div>

        <div class="editor-bar">
          <div class="editor-bar__keys">
            <button class="editor-key" type="button" data-action="indent" aria-label="Indent selection">Tab</button>
            <button class="editor-key" type="button" data-action="outdent" aria-label="Outdent selection">⇧Tab</button>
            <button class="editor-key" type="button" data-action="undo" aria-label="Undo">Undo</button>
            <button class="editor-key" type="button" data-action="redo" aria-label="Redo">Redo</button>
          </div>
          <div class="editor-bar__right">
            <span class="editor-cursor" id="editor-cursor" aria-hidden="true"></span>
            <button class="editor-key" type="button" data-action="copy-code" aria-label="Copy code to clipboard">${icon("copy", 12)} Copy</button>
            <button class="editor-key editor-key--danger" type="button" data-action="delete-snippet" aria-label="Delete snippet"${current.id ? "" : " hidden"}>${icon("trash", 12)} Delete</button>
          </div>
        </div>

        <div class="code-editor code-editor--page">
          <textarea id="editor-code" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Code">${esc(current.code)}</textarea>
        </div>

        <p class="editor-status" id="editor-status" role="status" aria-live="polite"></p>

        <div class="editor-details">
          <label class="field field--full">
            <span class="field__label">Description <em>optional — what does it do and when do you reach for it?</em></span>
            <input id="editor-description" type="text" maxlength="600" value="${esc(current.description)}" placeholder="Short note on purpose, caveats, or usage.">
          </label>
          <label class="field">
            <span class="field__label">Category <em>optional</em></span>
            <input id="editor-category" type="text" maxlength="60" value="${esc(current.category)}" placeholder="e.g. Utility, API, Query, Pattern">
          </label>
          <label class="field">
            <span class="field__label">Tags <em>comma separated</em></span>
            <input id="editor-tags" type="text" value="${esc(current.tags)}" placeholder="storage, async, browser">
          </label>
        </div>
      </section>

      <aside class="editor-side">
        <section class="panel tone-lime">
          <div class="panel__head">
            <div class="panel__title-wrap">
              <span class="panel__icon" aria-hidden="true">${icon("snippets", 15)}</span>
              <div>
                <h2 class="panel__title">Library</h2>
                <span class="panel__kicker">最近の断片</span>
              </div>
            </div>
          </div>
          <div class="panel__body">
            ${recentSnippetList(recent, current.id)}
            <a class="btn btn--ghost btn--sm btn--block editor-side__link" href="#/snippets">Open Snippet Library</a>
          </div>
        </section>
      </aside>
    </div>
  `;

  const textarea = root.querySelector("#editor-code");
  const controller = attachCodeEditor(textarea, {
    language: current.language,
    onSave: () => saveDraft(),
    onChange: (value) => {
      if (!draft) return;
      draft.code = value;
      markDirty();
    },
  });

  mounted = {
    root,
    controller,
    status: root.querySelector("#editor-status"),
    cursor: root.querySelector("#editor-cursor"),
    saveLabel: root.querySelector("[data-save-label]"),
    deleteButton: root.querySelector('[data-action="delete-snippet"]'),
  };

  if (controller) {
    controller.editor.on("cursorActivity", () => updateStatus());
  } else {
    root.querySelector("#editor-code")?.addEventListener("input", (event) => {
      if (!draft) return;
      draft.code = event.target.value;
      markDirty();
    });
  }

  updateStatus();

  root.onclick = async (event) => {
    const trigger = event.target.closest("[data-action]");
    if (!trigger) return;
    const action = trigger.dataset.action;
    const id = trigger.dataset.id;

    try {
      if (action === "save-draft") {
        await saveDraft();
      } else if (action === "new-draft") {
        await startNewDraft();
      } else if (action === "open-snippet") {
        await openSnippet(id);
      } else if (action === "delete-snippet") {
        await deleteCurrentSnippet();
      } else if (action === "copy-code") {
        await copyCode();
      } else if (action === "indent") {
        mounted?.controller?.focus();
        mounted?.controller?.exec("indentMore");
      } else if (action === "outdent") {
        mounted?.controller?.focus();
        mounted?.controller?.exec("indentLess");
      } else if (action === "undo") {
        mounted?.controller?.focus();
        mounted?.controller?.exec("undo");
      } else if (action === "redo") {
        mounted?.controller?.focus();
        mounted?.controller?.exec("redo");
      }
    } catch (error) {
      toast(error.message || "That action could not be completed.", "error");
    }
  };

  root.oninput = (event) => {
    if (!draft) return;
    const target = event.target;
    if (target.id === "editor-title") {
      draft.title = target.value;
      markDirty();
    } else if (target.id === "editor-description") {
      draft.description = target.value;
      markDirty();
    } else if (target.id === "editor-category") {
      draft.category = target.value;
      markDirty();
    } else if (target.id === "editor-tags") {
      draft.tags = target.value;
      markDirty();
    }
  };

  root.onchange = (event) => {
    if (!draft) return;
    const target = event.target;
    if (target.id === "editor-language") {
      draft.language = target.value;
      mounted?.controller?.setLanguage(target.value);
      markDirty();
    } else if (target.id === "editor-project") {
      draft.projectId = target.value;
      markDirty();
    }
  };

  root.onsubmit = null;
}

async function saveDraft() {
  if (!draft) return;
  const title = String(draft.title || "").trim();
  const code = String(currentCode() || "").replace(/\s+$/g, "");

  if (!title) {
    toast("Give the snippet a title before saving.", "error");
    mounted?.root.querySelector("#editor-title")?.focus();
    return;
  }
  if (!code.trim()) {
    toast("Write some code before saving.", "error");
    mounted?.controller?.focus();
    return;
  }

  const payload = {
    title,
    description: String(draft.description || "").trim(),
    language: draft.language,
    category: String(draft.category || "").trim(),
    projectId: draft.projectId || null,
    tags: parseList(String(draft.tags || "")),
    code,
  };

  const button = mounted?.root.querySelector('[data-action="save-draft"]');
  const editing = Boolean(draft.id);

  try {
    setBusy(button, true, "Saving…");
    const saved = editing ? await updateSnippet(draft.id, payload) : await createSnippet(payload);
    draft.id = saved.id;
    draft.title = saved.title;
    draft.description = saved.description || "";
    draft.category = saved.category || "";
    draft.language = saved.language;
    draft.tags = (Array.isArray(saved.tags) ? saved.tags : []).join(", ");
    draft.projectId = saved.projectId || "";
    draft.dirty = false;

    if (window.location.hash !== `#/editor/${saved.id}`) {
      window.history.replaceState(null, "", `#/editor/${saved.id}`);
    }
    setBusy(button, false);
    const liveButton = mounted?.root.querySelector('[data-action="save-draft"]');
    if (liveButton && liveButton !== button) setBusy(liveButton, false);
    updateStatus();
    toast(editing ? "Snippet updated in the library." : "Snippet saved to the library.");
  } catch (error) {
    setBusy(button, false);
    const message = error?.message || "The snippet could not be saved.";
    if (editing && draft && /not found/i.test(message)) {
      // The snippet was removed from the library while it was open here.
      draft.id = null;
      draft.dirty = true;
      if (window.location.hash !== "#/editor") window.history.replaceState(null, "", "#/editor");
      updateStatus();
    }
    toast(message, "error");
  }
}

async function startNewDraft() {
  if (draft?.dirty) {
    const confirmed = await confirmDialog({
      kicker: "Code Editor",
      title: "Start a new draft?",
      message: "This draft has unsaved changes. Starting a new draft discards them; snippets already saved in the library are untouched.",
      confirmLabel: "Discard and start new",
      tone: "lime",
      danger: false,
    });
    if (!confirmed) return;
  }
  draft = blankDraft();
  if (window.location.hash !== "#/editor") window.history.replaceState(null, "", "#/editor");
  const root = document.getElementById("app");
  if (root) await render(root, { name: "editor", params: {} });
}

async function openSnippet(id) {
  if (!id) return;
  if (draft?.id === id) {
    mounted?.controller?.focus();
    return;
  }
  const snippet = getData().snippets.find((item) => item.id === id);
  if (!snippet) {
    toast("That snippet could not be found.", "error");
    return;
  }
  if (draft?.dirty) {
    const confirmed = await confirmDialog({
      kicker: "Code Editor",
      title: "Switch snippet?",
      message: "This draft has unsaved changes. Opening another snippet discards them; snippets already saved in the library are untouched.",
      confirmLabel: "Discard and open",
      tone: "lime",
      danger: false,
    });
    if (!confirmed) return;
  }
  draft = draftFromSnippet(snippet);
  window.history.replaceState(null, "", `#/editor/${snippet.id}`);
  const root = document.getElementById("app");
  if (root) await render(root, { name: "editor", params: { id: snippet.id } });
}

async function deleteCurrentSnippet() {
  if (!draft?.id) return;
  const snippet = getData().snippets.find((item) => item.id === draft.id);
  if (!snippet) return;
  const confirmed = await confirmDialog({
    kicker: "Code Editor",
    title: "Delete snippet?",
    message: `Delete “${snippet.title}” (${snippet.language || "Other"})? Its code and description will be removed from this device. This cannot be undone.`,
    confirmLabel: "Delete snippet",
    tone: "red",
  });
  if (!confirmed) return;
  try {
    await deleteSnippet(snippet.id);
    draft = blankDraft();
    if (window.location.hash !== "#/editor") window.history.replaceState(null, "", "#/editor");
    const root = document.getElementById("app");
    if (root) await render(root, { name: "editor", params: {} });
    toast("Snippet deleted.");
  } catch (error) {
    toast(error?.message || "The snippet could not be deleted.", "error");
  }
}

async function copyCode() {
  const text = currentCode();
  if (!text.trim()) {
    toast("Nothing to copy yet.", "error");
    return;
  }
  let copied = false;
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      copied = false;
    }
  }
  if (!copied) {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }
    area.remove();
  }
  if (copied) toast("Code copied to the clipboard.");
  else toast("Clipboard access was blocked by the browser.", "error");
}
