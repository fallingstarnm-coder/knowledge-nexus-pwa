/**
 * Project Laboratory — project index and dedicated project workspaces.
 */

import {
  getData,
  getProjectProgress,
  getProjectBundle,
  createProject,
  updateProject,
  deleteProject,
  addObjective,
  toggleObjective,
  deleteObjective,
  createMilestone,
  updateMilestone,
  toggleMilestone,
  deleteMilestone,
  addProjectNote,
  deleteJournalEntry,
  PROJECT_STATUSES,
  PROJECT_PRIORITIES,
  PROJECT_LOG_SOURCE,
  ACCENTS,
  JOURNAL_TYPES,
  NOTE_TYPES,
  activityMeta,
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
  statusPill,
  typeBadge,
  emptyState,
  dueMeta,
  hydrateIcons,
} from "../ui.js";
import {
  formatDate,
  relativeTime,
  formatMinutes,
  parseList,
  todayKey,
  truncate,
} from "../utils.js";
import { projectCard, projectOptions, activityTimeline } from "./shared.js";
import { openNoteReader } from "./vault.js";
import { openJournalEntry, openJournalModal } from "./journal.js";
import { openSnippetModal } from "./snippets.js";

/* --------------------------------------------------------------------------
   List state (kept while the user stays inside the module)
   -------------------------------------------------------------------------- */

let activeStatus = "all";
let searchQuery = "";
let sortMode = "updated";

/* --------------------------------------------------------------------------
   Helpers
   -------------------------------------------------------------------------- */

function projectTone(project) {
  return ACCENTS.some((accent) => accent.id === project?.accent) ? project.accent : "cyan";
}

function getFilteredProjects() {
  const data = getData();
  const query = searchQuery.trim().toLowerCase();
  let list = data.projects.map((project) => ({
    project,
    progress: getProjectProgress(project.id),
  }));

  if (activeStatus !== "all") {
    list = list.filter(({ project }) => project.status === activeStatus);
  }

  if (query) {
    list = list.filter(({ project }) => {
      const haystack = [
        project.name,
        project.tagline,
        project.description,
        ...(Array.isArray(project.stack) ? project.stack : []),
        ...(Array.isArray(project.tags) ? project.tags : []),
      ];
      return haystack.some((value) => String(value || "").toLowerCase().includes(query));
    });
  }

  list.sort((a, b) => {
    if (sortMode === "name") return a.project.name.localeCompare(b.project.name);
    if (sortMode === "created") return String(b.project.createdAt).localeCompare(String(a.project.createdAt));
    if (sortMode === "progress") {
      return (b.progress.percent - a.progress.percent) || String(b.project.updatedAt).localeCompare(String(a.project.updatedAt));
    }
    return String(b.project.updatedAt).localeCompare(String(a.project.updatedAt));
  });

  return list;
}

function resultsMarkup(list) {
  const data = getData();
  if (list.length > 0) {
    return `<div class="project-grid">${list.map(({ project, progress }) => projectCard(project, progress)).join("")}</div>`;
  }

  if (data.projects.length === 0) {
    return emptyState({
      iconName: "projects",
      title: "The Laboratory is quiet",
      text: "Initialize a project to define its mission, break it into objectives and milestones, and keep its engineering history in one workspace.",
      actions: `<button class="btn btn--primary" type="button" data-action="new-project">${icon("plus", 15)} Initialize project</button>`,
      tone: "blue",
    });
  }

  return emptyState({
    iconName: "search",
    title: "No projects match these filters",
    text: "Try a different status or clear the search to bring the full Laboratory back into view.",
    actions: `<button class="btn btn--ghost" type="button" data-action="reset-project-filters">${icon("refresh", 15)} Reset filters</button>`,
    tone: "blue",
  });
}

function updateProjectResults(root) {
  const container = root.querySelector("#project-results");
  const count = root.querySelector("#project-count");
  if (!container) return;
  const list = getFilteredProjects();
  if (count) count.textContent = `${list.length} ${list.length === 1 ? "project" : "projects"}`;
  container.innerHTML = resultsMarkup(list);
}

/* --------------------------------------------------------------------------
   Project index
   -------------------------------------------------------------------------- */

function renderProjectList(root) {
  const data = getData();
  const counts = new Map();
  for (const project of data.projects) {
    counts.set(project.status, (counts.get(project.status) || 0) + 1);
  }
  const filters = [
    { id: "all", label: "All", count: data.projects.length },
    ...PROJECT_STATUSES.map((status) => ({
      id: status.id,
      label: status.label,
      count: counts.get(status.id) || 0,
    })),
  ];
  const list = getFilteredProjects();

  root.innerHTML = `
    <div class="view-head tone-blue">
      <div class="view-head__copy">
        <span class="eyebrow">Module 02 <span>// 開発実験室</span></span>
        <h1 class="view-title">Project <em>Laboratory</em></h1>
        <p class="view-sub">A dedicated workspace for every build. Define objectives, chart milestones, record development notes and accomplishments, and keep the full history attached to the work.</p>
      </div>
      <div class="view-head__actions">
        <button class="btn btn--primary" type="button" data-action="new-project">${icon("plus", 15)} New project</button>
      </div>
    </div>

    <div class="toolbar tone-blue">
      <label class="search-field">
        <span class="sr-only">Search projects</span>
        <input id="project-search" type="search" placeholder="Search projects, stacks, tags…" value="${esc(searchQuery)}" autocomplete="off">
      </label>
      <div class="filter-chips" role="group" aria-label="Filter projects by status">
        ${filters.map((filter) => `
          <button class="filter-chip${activeStatus === filter.id ? " is-active" : ""}" type="button" data-action="filter-status" data-status="${esc(filter.id)}">
            ${esc(filter.label)} <span class="filter-chip__count">${filter.count}</span>
          </button>
        `).join("")}
      </div>
      <select class="select-compact" id="project-sort" aria-label="Sort projects">
        <option value="updated"${sortMode === "updated" ? " selected" : ""}>Recently updated</option>
        <option value="created"${sortMode === "created" ? " selected" : ""}>Newest first</option>
        <option value="name"${sortMode === "name" ? " selected" : ""}>Name A–Z</option>
        <option value="progress"${sortMode === "progress" ? " selected" : ""}>Most progress</option>
      </select>
      <span class="result-count" id="project-count">${list.length} ${list.length === 1 ? "project" : "projects"}</span>
    </div>

    <div id="project-results">${resultsMarkup(list)}</div>
  `;

  root.onclick = (event) => {
    const trigger = event.target.closest("[data-action]");
    if (!trigger) return;
    const action = trigger.dataset.action;

    if (action === "new-project") {
      openProjectModal();
    } else if (action === "filter-status") {
      activeStatus = trigger.dataset.status || "all";
      renderProjectList(root);
    } else if (action === "reset-project-filters") {
      activeStatus = "all";
      searchQuery = "";
      sortMode = "updated";
      renderProjectList(root);
    } else if (action === "edit-project") {
      openProjectModal(trigger.dataset.id);
    } else if (action === "delete-project") {
      handleDeleteProject(trigger.dataset.id);
    }
  };

  root.oninput = (event) => {
    if (event.target.id === "project-search") {
      searchQuery = event.target.value;
      updateProjectResults(root);
    }
  };

  root.onchange = (event) => {
    if (event.target.id === "project-sort") {
      sortMode = event.target.value;
      updateProjectResults(root);
    }
  };

  root.onsubmit = null;
}

async function handleDeleteProject(id) {
  const project = getData().projects.find((item) => item.id === id);
  if (!project) return;
  const confirmed = await confirmDialog({
    title: "Delete project?",
    message: `Delete “${project.name}”? Its objectives and milestones will be removed. Linked Vault notes, journal entries, and snippets are kept but unlinked from the project. This cannot be undone.`,
    confirmLabel: "Delete project",
    tone: "red",
  });
  if (!confirmed) return;
  try {
    await deleteProject(id);
    toast("Project deleted. Linked records were preserved.");
    if (window.location.hash.startsWith(`#/projects/${id}`)) {
      window.location.hash = "#/projects";
    }
  } catch (error) {
    toast(error.message || "Project could not be deleted.", "error");
  }
}

/* --------------------------------------------------------------------------
   Project create / edit modal
   -------------------------------------------------------------------------- */

export function openProjectModal(projectId = null) {
  const existing = projectId ? getData().projects.find((item) => item.id === projectId) : null;
  const editing = Boolean(existing);
  const selectedAccent = existing?.accent || "cyan";

  const body = `
    <form id="project-form" novalidate>
      <div class="form-grid">
        <label class="field field--full">
          <span class="field__label">Project name <em>required</em></span>
          <input name="name" type="text" maxlength="90" value="${esc(existing?.name || "")}" placeholder="e.g. Knowledge Nexus" autocomplete="off" autofocus>
        </label>

        <label class="field field--full">
          <span class="field__label">Tagline <em>one line</em></span>
          <input name="tagline" type="text" maxlength="160" value="${esc(existing?.tagline || "")}" placeholder="What is this build becoming?">
        </label>

        <label class="field">
          <span class="field__label">Status</span>
          <select name="status">
            ${PROJECT_STATUSES.map((status) => `<option value="${esc(status.id)}"${(existing?.status || "planning") === status.id ? " selected" : ""}>${esc(status.label)}</option>`).join("")}
          </select>
        </label>

        <label class="field">
          <span class="field__label">Priority</span>
          <select name="priority">
            ${PROJECT_PRIORITIES.map((priority) => `<option value="${esc(priority.id)}"${(existing?.priority || "medium") === priority.id ? " selected" : ""}>${esc(priority.label)}</option>`).join("")}
          </select>
        </label>

        <div class="field field--full field--color">
          <span class="field__label">Signal colour <em>project accent</em></span>
          <div class="color-row" role="radiogroup" aria-label="Project accent colour">
            ${ACCENTS.map((accent) => `
              <label class="color-swatch tone-${accent.id}${selectedAccent === accent.id ? " is-selected" : ""}">
                <input type="radio" name="accent" value="${esc(accent.id)}"${selectedAccent === accent.id ? " checked" : ""}>
                <i aria-hidden="true"></i>${esc(accent.label)}
              </label>
            `).join("")}
          </div>
        </div>

        <label class="field field--full">
          <span class="field__label">Repository <em>optional</em></span>
          <input name="repository" type="url" maxlength="400" value="${esc(existing?.repository || "")}" placeholder="https://github.com/you/project">
        </label>

        <label class="field">
          <span class="field__label">Stack <em>comma separated</em></span>
          <input name="stack" type="text" value="${esc((existing?.stack || []).join(", "))}" placeholder="JavaScript, IndexedDB, CSS">
        </label>

        <label class="field">
          <span class="field__label">Tags <em>comma separated</em></span>
          <input name="tags" type="text" value="${esc((existing?.tags || []).join(", "))}" placeholder="pwa, local-first, tooling">
        </label>

        <label class="field field--full">
          <span class="field__label">Mission / description <em>optional</em></span>
          <textarea name="description" rows="4" maxlength="5000" placeholder="What problem does this project solve? What are the constraints and direction?">${esc(existing?.description || "")}</textarea>
        </label>
      </div>
      <div class="form-error" data-form-error role="alert"></div>
    </form>
  `;

  const footer = `
    <button class="btn btn--ghost" type="button" data-modal-close>Cancel</button>
    <button class="btn btn--primary" type="submit" form="project-form" data-submit>${editing ? "Save changes" : "Initialize project"}</button>
  `;

  const modal = openModal({
    title: editing ? "Edit project" : "Initialize a project",
    kicker: "Project Laboratory // 開発実験室",
    subtitle: editing
      ? "Update the project record. Status changes are written to project history automatically."
      : "A project is a workspace for one build — its objectives, milestones, notes, and linked records.",
    tone: editing ? projectTone(existing) : "blue",
    size: "lg",
    body,
    footer,
    onMount(modalElement) {
      const form = modalElement.querySelector("#project-form");
      const errorBox = modalElement.querySelector("[data-form-error]");
      const submit = modalElement.querySelector("[data-submit]");

      modalElement.querySelectorAll(".color-swatch input").forEach((input) => {
        input.addEventListener("change", () => {
          modalElement.querySelectorAll(".color-swatch").forEach((label) => {
            label.classList.toggle("is-selected", Boolean(label.querySelector("input")?.checked));
          });
        });
      });

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (errorBox) errorBox.textContent = "";

        const formData = new FormData(form);
        const name = String(formData.get("name") || "").trim();
        if (!name) {
          if (errorBox) errorBox.textContent = "Give the project a name before initializing it.";
          form.elements.name?.focus();
          return;
        }

        let repository = String(formData.get("repository") || "").trim();
        if (repository && !/^https?:\/\//i.test(repository)) repository = `https://${repository}`;

        const payload = {
          name,
          tagline: String(formData.get("tagline") || "").trim(),
          description: String(formData.get("description") || "").trim(),
          status: String(formData.get("status") || "planning"),
          priority: String(formData.get("priority") || "medium"),
          accent: String(formData.get("accent") || "cyan"),
          repository,
          stack: parseList(String(formData.get("stack") || "")),
          tags: parseList(String(formData.get("tags") || "")),
        };

        try {
          setBusy(submit, true, "Saving…");
          const saved = editing
            ? await updateProject(projectId, payload)
            : await createProject(payload);
          closeModal();
          toast(editing ? "Project updated." : "Project initialized. Workspace is ready.");
          if (!editing) {
            window.location.hash = `#/projects/${saved.id}`;
          }
        } catch (error) {
          setBusy(submit, false);
          if (errorBox) errorBox.textContent = error.message || "The project could not be saved.";
        }
      });
    },
  });

  return modal;
}

/* --------------------------------------------------------------------------
   Milestone modal
   -------------------------------------------------------------------------- */

export function openMilestoneModal(projectId, milestoneId = null) {
  const project = getData().projects.find((item) => item.id === projectId);
  if (!project) {
    toast("Open a project before adding milestones.", "error");
    return null;
  }
  const existing = milestoneId ? getData().milestones.find((item) => item.id === milestoneId) : null;
  const editing = Boolean(existing);

  const body = `
    <form id="milestone-form" novalidate>
      <div class="form-grid">
        <label class="field field--full">
          <span class="field__label">Milestone title <em>required</em></span>
          <input name="title" type="text" maxlength="160" value="${esc(existing?.title || "")}" placeholder="e.g. Offline sync prototype" autocomplete="off" autofocus>
        </label>
        <label class="field">
          <span class="field__label">Target date <em>optional</em></span>
          <input name="dueDate" type="date" value="${esc(existing?.dueDate || "")}">
        </label>
        <label class="field">
          <span class="field__label">Status</span>
          <select name="status">
            <option value="pending"${existing?.status !== "completed" ? " selected" : ""}>Pending</option>
            <option value="completed"${existing?.status === "completed" ? " selected" : ""}>Completed</option>
          </select>
        </label>
        <label class="field field--full">
          <span class="field__label">Notes <em>optional</em></span>
          <textarea name="notes" rows="3" maxlength="2000" placeholder="Definition of done, constraints, or what this checkpoint unlocks…">${esc(existing?.notes || "")}</textarea>
        </label>
      </div>
      <div class="form-error" data-form-error role="alert"></div>
    </form>
  `;

  const footer = `
    <button class="btn btn--ghost" type="button" data-modal-close>Cancel</button>
    <button class="btn btn--primary" type="submit" form="milestone-form" data-submit>${editing ? "Save milestone" : "Add milestone"}</button>
  `;

  return openModal({
    title: editing ? "Edit milestone" : "Plan a milestone",
    kicker: `Project // ${project.name}`,
    subtitle: "Milestones are the checkpoints along the build. Overdue and upcoming dates surface on the Command Center.",
    tone: "violet",
    size: "md",
    body,
    footer,
    onMount(modalElement) {
      const form = modalElement.querySelector("#milestone-form");
      const errorBox = modalElement.querySelector("[data-form-error]");
      const submit = modalElement.querySelector("[data-submit]");

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (errorBox) errorBox.textContent = "";

        const formData = new FormData(form);
        const title = String(formData.get("title") || "").trim();
        if (!title) {
          if (errorBox) errorBox.textContent = "Give the milestone a title first.";
          form.elements.title?.focus();
          return;
        }

        const payload = {
          title,
          dueDate: String(formData.get("dueDate") || "") || null,
          status: String(formData.get("status") || "pending"),
          notes: String(formData.get("notes") || "").trim(),
        };

        try {
          setBusy(submit, true, "Saving…");
          if (editing) await updateMilestone(milestoneId, payload);
          else await createMilestone(projectId, payload);
          closeModal();
          toast(editing ? "Milestone updated." : "Milestone added to the plan.");
        } catch (error) {
          setBusy(submit, false);
          if (errorBox) errorBox.textContent = error.message || "The milestone could not be saved.";
        }
      });
    },
  });
}

/* --------------------------------------------------------------------------
   Project workspace
   -------------------------------------------------------------------------- */

function renderProjectDetail(root, projectId) {
  const bundle = getProjectBundle(projectId);
  if (!bundle) {
    root.innerHTML = `
      <div class="view-head tone-blue">
        <div class="view-head__copy">
          <a class="back-link" href="#/projects">${icon("arrow-left", 14)} Back to Laboratory</a>
          <span class="eyebrow">Project Laboratory <span>// 開発実験室</span></span>
          <h1 class="view-title">Workspace <em>not found</em></h1>
          <p class="view-sub">This project may have been deleted, or the link points to a record that is no longer in the local workspace.</p>
        </div>
        <div class="view-head__actions">
          <a class="btn btn--primary" href="#/projects">${icon("projects", 15)} Open Laboratory</a>
        </div>
      </div>
      ${emptyState({
        iconName: "projects",
        title: "No project at this address",
        text: "Return to the Laboratory to pick an existing project or initialize a new one.",
        actions: `<a class="btn btn--ghost" href="#/projects">View all projects</a>`,
        tone: "blue",
      })}
    `;
    root.onclick = null;
    root.oninput = null;
    root.onchange = null;
    root.onsubmit = null;
    return;
  }

  const { project, progress, objectives, milestones, notes, journal, snippets, history } = bundle;
  const tone = projectTone(project);
  const status = findMeta(PROJECT_STATUSES, project.status);
  const priority = findMeta(PROJECT_PRIORITIES, project.priority);
  const description = String(project.description || "").trim();
  const repoHref = /^https?:\/\//i.test(project.repository || "") ? project.repository : "";
  const stack = Array.isArray(project.stack) ? project.stack : [];
  const tags = Array.isArray(project.tags) ? project.tags : [];
  const devLog = history.filter((entry) => entry.type === "project.note" || entry.type === "project.accomplishment");
  const devNotes = journal.filter((entry) => entry.source === PROJECT_LOG_SOURCE);
  const connectedCount = notes.length + journal.length + snippets.length;

  const objectiveMarkup = objectives.length
    ? objectives.map((objective) => `
        <div class="objective${objective.done ? " is-done" : ""}">
          <button class="check-btn${objective.done ? " is-checked" : ""}" type="button" data-action="toggle-objective" data-id="${esc(objective.id)}" aria-label="${objective.done ? "Reopen" : "Complete"} objective: ${esc(objective.title)}" aria-pressed="${objective.done}">
            ${icon("check", 13)}
          </button>
          <div class="objective__text">
            ${esc(objective.title)}
            <span class="objective__meta">${objective.done && objective.completedAt ? `Completed ${esc(formatDate(objective.completedAt, { month: "short", day: "numeric" }))}` : `Added ${esc(formatDate(objective.createdAt, { month: "short", day: "numeric" }))}`}</span>
          </div>
          <button class="icon-action is-danger" type="button" data-action="delete-objective" data-id="${esc(objective.id)}" aria-label="Remove objective" title="Remove objective">${icon("trash", 14)}</button>
        </div>
      `).join("")
    : `<p class="panel__empty-line">No objectives yet. Add the outcomes that define progress for this project.</p>`;

  const milestoneMarkup = milestones.length
    ? milestones.map((milestone) => {
        const due = dueMeta(milestone);
        const done = milestone.status === "completed";
        return `
          <div class="milestone tone-${due.tone}${done ? " is-done" : ""}">
            <button class="check-btn${done ? " is-checked" : ""}" type="button" data-action="toggle-milestone" data-id="${esc(milestone.id)}" aria-label="${done ? "Reopen" : "Complete"} milestone: ${esc(milestone.title)}" aria-pressed="${done}">
              ${icon("check", 13)}
            </button>
            <div class="milestone__body">
              <div class="milestone__title">${esc(milestone.title)}</div>
              <div class="milestone__meta">
                <span class="${due.overdue ? "danger-text" : due.tone === "amber" ? "warn-text" : "muted"}">${esc(due.label)}</span>
                <span class="dot"></span>
                <span>${done ? "Done" : "Pending"}</span>
              </div>
              ${milestone.notes ? `<p class="milestone__notes">${esc(milestone.notes)}</p>` : ""}
            </div>
            <div class="milestone__actions">
              <button class="icon-action" type="button" data-action="edit-milestone" data-id="${esc(milestone.id)}" aria-label="Edit milestone" title="Edit milestone">${icon("edit", 14)}</button>
              <button class="icon-action is-danger" type="button" data-action="delete-milestone" data-id="${esc(milestone.id)}" aria-label="Delete milestone" title="Delete milestone">${icon("trash", 14)}</button>
            </div>
          </div>
        `;
      }).join("")
    : `<p class="panel__empty-line">No milestones planned. Add a checkpoint with a target date so it can surface on the Command Center.</p>`;

  const devLogItems = [
    ...devNotes.map((entry) => ({ kind: "note", entry })),
    ...devLog.filter((entry) => !entry.journalEntryId).map((entry) => ({ kind: "event", entry })),
  ]
    .sort((a, b) => String(b.entry.createdAt).localeCompare(String(a.entry.createdAt)))
    .slice(0, 12);

  const devLogMarkup = devLogItems.length
    ? `
      <div class="timeline">
        ${devLogItems.map(({ kind, entry }) => {
          if (kind === "event") {
            const meta = activityMeta(entry.type);
            return `
              <div class="timeline__item tone-${meta.tone}">
                <div class="timeline__rail">
                  <span class="timeline__dot">${icon(meta.icon, 12)}</span>
                </div>
                <div class="timeline__body">
                  <p class="timeline__message">${esc(entry.message)}</p>
                  <div class="timeline__meta">
                    <span>${esc(meta.label)}</span>
                    <span class="dot"></span>
                    <span>${esc(relativeTime(entry.createdAt))}</span>
                  </div>
                </div>
              </div>
            `;
          }
          const meta = findMeta(JOURNAL_TYPES, entry.type);
          return `
            <div class="timeline__item tone-${meta.tone}">
              <div class="timeline__rail">
                <span class="timeline__dot">${icon(meta.icon, 12)}</span>
              </div>
              <div class="timeline__body">
                <button class="timeline__message devlog-entry__open" type="button" data-action="open-journal" data-id="${esc(entry.id)}">${esc(truncate(entry.content, 300))}</button>
                <div class="timeline__meta">
                  <span>${esc(meta.label)}</span>
                  <span class="dot"></span>
                  <span>Journal entry · ${esc(relativeTime(entry.updatedAt))}</span>
                </div>
                <div class="devlog-entry__actions">
                  <button class="icon-action" type="button" data-action="edit-dev-note" data-id="${esc(entry.id)}" aria-label="Edit development note" title="Edit note">${icon("edit", 14)}</button>
                  <button class="icon-action is-danger" type="button" data-action="delete-dev-note" data-id="${esc(entry.id)}" aria-label="Delete development note" title="Delete note">${icon("trash", 14)}</button>
                </div>
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `
    : `<p class="panel__empty-line">No development notes yet. Use the composer above to record what you built, fixed, or decided.</p>`;

  const journalItems = journal.slice(0, 3).map((entry) => {
    const meta = findMeta(JOURNAL_TYPES, entry.type);
    return `
      <button class="connected-item tone-${meta.tone}" type="button" data-action="open-journal" data-id="${esc(entry.id)}">
        <span class="connected-item__icon">${icon(meta.icon, 13)}</span>
        <span class="connected-item__body">
          <span class="connected-item__title">${esc(entry.title)}</span>
          <span class="connected-item__meta">${esc(meta.label)} · ${esc(formatDate(entry.date, { month: "short", day: "numeric" }))}</span>
        </span>
        ${icon("chevron-right", 14)}
      </button>
    `;
  }).join("");

  const noteItems = notes.slice(0, 3).map((note) => {
    const meta = findMeta(NOTE_TYPES, note.type);
    return `
      <button class="connected-item tone-${meta.tone}" type="button" data-action="open-note" data-id="${esc(note.id)}">
        <span class="connected-item__icon">${icon(meta.icon, 13)}</span>
        <span class="connected-item__body">
          <span class="connected-item__title">${esc(note.title)}</span>
          <span class="connected-item__meta">${esc(meta.label)} · ${esc(relativeTime(note.updatedAt))}</span>
        </span>
        ${icon("chevron-right", 14)}
      </button>
    `;
  }).join("");

  const snippetItems = snippets.slice(0, 3).map((snippet) => `
    <button class="connected-item tone-lime" type="button" data-action="open-snippet" data-id="${esc(snippet.id)}">
      <span class="connected-item__icon">${icon("code", 13)}</span>
      <span class="connected-item__body">
        <span class="connected-item__title">${esc(snippet.title)}</span>
        <span class="connected-item__meta">${esc(snippet.language || "Code")} · ${esc(relativeTime(snippet.updatedAt))}</span>
      </span>
      ${icon("chevron-right", 14)}
    </button>
  `).join("");

  const connectedMarkup = connectedCount > 0
    ? `
      <div class="connected-list">
        ${journal.length ? `<p class="connected-label">Journal entries <span>${journal.length}</span></p>${journalItems}${journal.length > 3 ? `<p class="connected-label">+ ${journal.length - 3} more in the Engineering Journal</p>` : ""}` : ""}
        ${notes.length ? `<p class="connected-label">Vault notes <span>${notes.length}</span></p>${noteItems}${notes.length > 3 ? `<p class="connected-label">+ ${notes.length - 3} more in the Knowledge Vault</p>` : ""}` : ""}
        ${snippets.length ? `<p class="connected-label">Code snippets <span>${snippets.length}</span></p>${snippetItems}${snippets.length > 3 ? `<p class="connected-label">+ ${snippets.length - 3} more in the Snippet Library</p>` : ""}` : ""}
      </div>
    `
    : emptyState({
        iconName: "link",
        title: "No connected records",
        text: "Link journal entries, Vault notes, or snippets to this project and they will collect here for fast retrieval.",
        actions: `
          <a class="btn btn--ghost btn--sm" href="#/journal">Journal</a>
          <a class="btn btn--ghost btn--sm" href="#/vault">Vault</a>
          <a class="btn btn--ghost btn--sm" href="#/snippets">Snippets</a>
        `,
        tone: "cyan",
        compact: true,
      });

  const intelRows = [
    { iconName: "flag", label: "Status", value: statusPill(status) },
    { iconName: "spark", label: "Priority", value: `<span class="status-pill tone-${esc(priority.tone)} status-pill--plain">${esc(priority.label)}</span>` },
    { iconName: "analytics", label: "Progress", value: `<span class="mono">${progress.percent}% · ${progress.done}/${progress.total} steps</span>` },
    { iconName: "play", label: "Started", value: esc(project.startedAt ? formatDate(project.startedAt) : "Not yet") },
    { iconName: "check-circle", label: "Completed", value: esc(project.completedAt ? formatDate(project.completedAt) : "In progress") },
    { iconName: "calendar", label: "Created", value: esc(formatDate(project.createdAt)) },
    { iconName: "clock", label: "Updated", value: esc(relativeTime(project.updatedAt)) },
  ];

  root.innerHTML = `
    <a class="back-link" href="#/projects">${icon("arrow-left", 14)} Back to Laboratory</a>

    <section class="project-hero tone-${tone}" aria-labelledby="project-title">
      <div class="project-hero__inner">
        <div class="project-hero__main">
          <div class="project-hero__title-row">
            <h1 class="project-hero__title" id="project-title">${esc(project.name)}</h1>
            ${statusPill(status)}
          </div>
          ${project.tagline ? `<p class="project-hero__tagline">${esc(project.tagline)}</p>` : ""}
          ${description ? `<p class="project-hero__desc">${esc(description)}</p>` : ""}
          <div class="project-hero__meta">
            <span class="chip tone-${esc(priority.tone)}">${esc(priority.label)} priority</span>
            ${stack.map((item) => `<span class="chip chip--tone">${esc(item)}</span>`).join("")}
            ${tags.map((item) => `<span class="chip chip--tag">${esc(item)}</span>`).join("")}
          </div>
        </div>
        <div class="project-hero__actions">
          <button class="btn btn--primary btn--sm" type="button" data-action="new-milestone">${icon("plus", 14)} Add milestone</button>
          <button class="btn btn--ghost btn--sm" type="button" data-action="edit-project" data-id="${esc(project.id)}">${icon("edit", 14)} Edit</button>
          <button class="btn btn--danger btn--sm" type="button" data-action="delete-project" data-id="${esc(project.id)}">${icon("trash", 14)} Delete</button>
        </div>
      </div>
      <div class="detail-stats">
        <div class="detail-stat">
          <div class="detail-stat__value">${progress.percent}%</div>
          <div class="detail-stat__label">Plan progress</div>
        </div>
        <div class="detail-stat">
          <div class="detail-stat__value">${progress.objectivesDone}/${progress.objectivesTotal}</div>
          <div class="detail-stat__label">Objectives</div>
        </div>
        <div class="detail-stat">
          <div class="detail-stat__value">${progress.milestonesDone}/${progress.milestonesTotal}</div>
          <div class="detail-stat__label">Milestones</div>
        </div>
        <div class="detail-stat">
          <div class="detail-stat__value">${connectedCount}</div>
          <div class="detail-stat__label">Linked records</div>
        </div>
      </div>
    </section>

    <div class="detail-grid">
      <div class="stack">
        <section class="panel tone-blue" aria-labelledby="objectives-title">
          <div class="panel__head">
            <div class="panel__title-wrap">
              <span class="panel__icon" aria-hidden="true">${icon("target", 15)}</span>
              <div>
                <h2 class="panel__title" id="objectives-title">Objectives</h2>
                <span class="panel__kicker">${progress.objectivesDone} of ${progress.objectivesTotal} complete</span>
              </div>
            </div>
          </div>
          <div class="panel__body">
            <div class="objective-list">${objectiveMarkup}</div>
            <form class="inline-form" data-form="objective" novalidate>
              <label class="sr-only" for="objective-title">New objective</label>
              <input id="objective-title" name="title" type="text" maxlength="240" placeholder="Add an objective for this project…" autocomplete="off">
              <button class="btn btn--primary btn--sm" type="submit">${icon("plus", 14)} Add objective</button>
            </form>
          </div>
        </section>

        <section class="panel tone-violet" aria-labelledby="milestones-title">
          <div class="panel__head">
            <div class="panel__title-wrap">
              <span class="panel__icon" aria-hidden="true">${icon("flag", 15)}</span>
              <div>
                <h2 class="panel__title" id="milestones-title">Milestones</h2>
                <span class="panel__kicker">${progress.milestonesDone} complete · ${progress.milestonesTotal - progress.milestonesDone} pending</span>
              </div>
            </div>
            <button class="btn btn--outline btn--sm" type="button" data-action="new-milestone">${icon("plus", 13)} Add</button>
          </div>
          <div class="panel__body">
            <div class="milestone-list">${milestoneMarkup}</div>
          </div>
        </section>

        <section class="panel tone-pink" aria-labelledby="devlog-title">
          <div class="panel__head">
            <div class="panel__title-wrap">
              <span class="panel__icon" aria-hidden="true">${icon("terminal", 15)}</span>
              <div>
                <h2 class="panel__title" id="devlog-title">Development Log</h2>
                <span class="panel__kicker">Notes, accomplishments &amp; decisions</span>
              </div>
            </div>
          </div>
          <div class="panel__body">
            <form class="note-composer" data-form="dev-note" novalidate>
              <div class="note-composer__row">
                <label class="sr-only" for="dev-note-kind">Entry kind</label>
                <select id="dev-note-kind" name="kind">
                  <option value="note">Development note</option>
                  <option value="accomplishment">Accomplishment</option>
                </select>
                <span class="note-composer__hint">Saved to the Engineering Journal, linked to this project</span>
              </div>
              <label class="sr-only" for="dev-note-body">Development note</label>
              <textarea id="dev-note-body" name="body" maxlength="4000" placeholder="What did you build, fix, learn, or decide in this session?"></textarea>
              <div class="note-composer__foot">
                <span class="note-composer__hint">Stored locally in this project</span>
                <button class="btn btn--primary btn--sm" type="submit">${icon("save", 14)} Record entry</button>
              </div>
            </form>
            <div class="divider"></div>
            ${devLogMarkup}
          </div>
        </section>
      </div>

      <aside class="side-stack">
        <section class="panel tone-${tone}" aria-labelledby="intel-title">
          <div class="panel__head">
            <div class="panel__title-wrap">
              <span class="panel__icon" aria-hidden="true">${icon("info", 15)}</span>
              <div>
                <h2 class="panel__title" id="intel-title">Project Intel</h2>
                <span class="panel__kicker">Record details</span>
              </div>
            </div>
          </div>
          <div class="panel__body">
            <div class="data-table">
              ${intelRows.map((row) => `
                <div class="data-row">
                  <span class="data-row__label"><span class="data-row__icon" aria-hidden="true">${icon(row.iconName, 12)}</span>${esc(row.label)}</span>
                  <span class="data-row__value">${row.value}</span>
                </div>
              `).join("")}
            </div>
            ${repoHref ? `<div class="divider"></div><a class="btn btn--ghost btn--sm btn--block" href="${esc(repoHref)}" target="_blank" rel="noopener noreferrer">${icon("github", 14)} Open repository ${icon("external", 13)}</a>` : ""}
          </div>
        </section>

        <section class="panel tone-cyan" aria-labelledby="connected-title">
          <div class="panel__head">
            <div class="panel__title-wrap">
              <span class="panel__icon" aria-hidden="true">${icon("link", 15)}</span>
              <div>
                <h2 class="panel__title" id="connected-title">Connected Records</h2>
                <span class="panel__kicker">${connectedCount} linked across modules</span>
              </div>
            </div>
          </div>
          <div class="panel__body">${connectedMarkup}</div>
        </section>

        <section class="panel tone-cyan" aria-labelledby="history-title">
          <div class="panel__head">
            <div class="panel__title-wrap">
              <span class="panel__icon" aria-hidden="true">${icon("clock", 15)}</span>
              <div>
                <h2 class="panel__title" id="history-title">Project History</h2>
                <span class="panel__kicker">${history.length} events recorded</span>
              </div>
            </div>
          </div>
          <div class="panel__body">
            ${activityTimeline(history.slice(0, 12), "The project history begins when you initialize the project.")}
          </div>
          ${history.length > 12 ? `<div class="panel__foot"><span>Showing the 12 most recent events</span><span class="mono">${history.length} total</span></div>` : ""}
        </section>
      </aside>
    </div>
  `;

  root.onclick = async (event) => {
    const trigger = event.target.closest("[data-action]");
    if (!trigger) return;
    const action = trigger.dataset.action;
    const id = trigger.dataset.id;

    try {
      if (action === "edit-project") {
        openProjectModal(projectId);
      } else if (action === "delete-project") {
        await handleDeleteProject(projectId);
      } else if (action === "new-milestone") {
        openMilestoneModal(projectId);
      } else if (action === "toggle-objective") {
        const objective = getData().objectives.find((item) => item.id === id);
        const result = await toggleObjective(id);
        if (result?.done) toast("Objective completed.");
        else if (objective) toast("Objective reopened.", "info");
      } else if (action === "delete-objective") {
        const objective = getData().objectives.find((item) => item.id === id);
        if (!objective) return;
        const confirmed = await confirmDialog({
          title: "Remove objective?",
          message: `Remove “${truncate(objective.title, 120)}” from this project?`,
          confirmLabel: "Remove objective",
          tone: "red",
        });
        if (confirmed) await deleteObjective(id);
      } else if (action === "toggle-milestone") {
        const milestone = getData().milestones.find((item) => item.id === id);
        const result = await toggleMilestone(id);
        if (result?.status === "completed") toast("Milestone completed.");
        else if (milestone) toast("Milestone reopened.", "info");
      } else if (action === "edit-milestone") {
        openMilestoneModal(projectId, id);
      } else if (action === "delete-milestone") {
        const milestone = getData().milestones.find((item) => item.id === id);
        if (!milestone) return;
        const confirmed = await confirmDialog({
          title: "Delete milestone?",
          message: `Delete “${truncate(milestone.title, 120)}”? Its target date and notes will be removed from the project plan.`,
          confirmLabel: "Delete milestone",
          tone: "red",
        });
        if (confirmed) await deleteMilestone(id);
      } else if (action === "open-note") {
        openNoteReader(id);
      } else if (action === "open-journal") {
        openJournalEntry(id);
      } else if (action === "open-snippet") {
        openSnippetModal(id);
      } else if (action === "edit-dev-note") {
        openJournalModal(id);
      } else if (action === "delete-dev-note") {
        const entry = getData().journal.find((item) => item.id === id);
        if (!entry) return;
        const confirmed = await confirmDialog({
          title: "Delete development note?",
          message: `Delete “${truncate(entry.title, 120)}”? It will be removed from this project and from the Engineering Journal.`,
          confirmLabel: "Delete note",
          tone: "red",
        });
        if (confirmed) {
          await deleteJournalEntry(id);
          toast("Development note deleted.");
        }
      }
    } catch (error) {
      toast(error.message || "That action could not be completed.", "error");
    }
  };

  root.onsubmit = async (event) => {
    const form = event.target.closest("form[data-form]");
    if (!form) return;
    event.preventDefault();

    if (form.dataset.form === "objective") {
      const input = form.elements.title;
      const title = String(input?.value || "").trim();
      if (!title) {
        toast("Describe the objective first.", "error");
        input?.focus();
        return;
      }
      const button = form.querySelector('button[type="submit"]');
      try {
        setBusy(button, true, "Adding…");
        await addObjective(projectId, title);
        toast("Objective added.");
      } catch (error) {
        setBusy(button, false);
        toast(error.message || "Objective could not be added.", "error");
      }
    } else if (form.dataset.form === "dev-note") {
      const body = String(form.elements.body?.value || "").trim();
      const kind = form.elements.kind?.value === "accomplishment" ? "accomplishment" : "note";
      if (!body) {
        toast("Write a note before recording it.", "error");
        form.elements.body?.focus();
        return;
      }
      const button = form.querySelector('button[type="submit"]');
      try {
        setBusy(button, true, "Recording…");
        await addProjectNote(projectId, body, kind);
        toast(kind === "accomplishment" ? "Accomplishment recorded." : "Development note recorded.");
      } catch (error) {
        setBusy(button, false);
        toast(error.message || "Note could not be recorded.", "error");
      }
    }
  };

  root.oninput = null;
  root.onchange = null;
}

/* --------------------------------------------------------------------------
   View entry
   -------------------------------------------------------------------------- */

export async function render(root, route) {
  const projectId = route?.params?.id;
  if (projectId) renderProjectDetail(root, projectId);
  else renderProjectList(root);
}
