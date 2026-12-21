/**
 * Learning Intelligence — skill tracks, practice sessions, and lessons learned.
 * Progress is intentionally lightweight: self-assessed proficiency plus
 * evidence from real practice sessions, without grades or gamified pressure.
 */

import {
  getData,
  getStats,
  getTrackStats,
  getPracticeQueue,
  getLearningStreak,
  createTrack,
  updateTrack,
  deleteTrack,
  createSession,
  deleteSession,
  createLesson,
  updateLesson,
  deleteLesson,
  TRACK_KINDS,
  TRACK_STATUSES,
  SESSION_MODES,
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
  emptyState,
} from "../ui.js";
import {
  formatDate,
  formatMinutes,
  relativeTime,
  todayKey,
  truncate,
  clamp,
  toDate,
  daysSince,
} from "../utils.js";
import { projectOptions, trackOptions } from "./shared.js";

let learningTab = "tracks";

const PROFICIENCY_LEVELS = [
  { value: 1, label: "1 · Exploring" },
  { value: 2, label: "2 · Foundation" },
  { value: 3, label: "3 · Working" },
  { value: 4, label: "4 · Fluent" },
  { value: 5, label: "5 · Deep" },
];

const CONFIDENCE_LEVELS = [
  { value: 1, label: "Shaky" },
  { value: 2, label: "Low" },
  { value: 3, label: "Okay" },
  { value: 4, label: "Solid" },
  { value: 5, label: "Fluent" },
];

function lastPracticedLabel(value) {
  const elapsed = daysSince(value);
  if (elapsed === 0) return "today";
  if (elapsed === 1) return "yesterday";
  if (elapsed !== null && elapsed < 7) return `${elapsed} days ago`;
  return formatDate(value, { month: "short", day: "numeric" });
}

/* --------------------------------------------------------------------------
   Tabs
   -------------------------------------------------------------------------- */

function tracksMarkup(data) {
  const tracks = data.tracks
    .map((track) => ({ track, stats: getTrackStats(track) }))
    .sort((a, b) => {
      const order = { active: 0, paused: 1, mastered: 2 };
      const statusDiff = (order[a.track.status] ?? 9) - (order[b.track.status] ?? 9);
      if (statusDiff !== 0) return statusDiff;
      return a.track.name.localeCompare(b.track.name);
    });

  if (tracks.length === 0) {
    return emptyState({
      iconName: "learning",
      title: "No skill tracks yet",
      text: "Add a language, framework, concept, tool, or skill you want to grow. Each track keeps its own proficiency, practice log, and lessons.",
      actions: `<button class="btn btn--primary" type="button" data-action="add-track">${icon("plus", 15)} Add your first track</button>`,
      tone: "amber",
    });
  }

  return `
    <div class="track-grid">
      ${tracks.map(({ track, stats }) => {
        const kind = findMeta(TRACK_KINDS, track.kind);
        const status = findMeta(TRACK_STATUSES, track.status);
        const level = Math.round(clamp(track.proficiency ?? 1, 1, 5));
        const segments = Array.from({ length: 5 }, (_, index) => `<span class="meter__seg${index < level ? " on" : ""}"></span>`).join("");
        return `
          <article class="panel track-card tone-${kind.tone}">
            <div class="track-card__top">
              <div>
                <h3 class="track-card__name">${esc(track.name)}</h3>
                <div class="track-card__kind">${esc(kind.label)}</div>
              </div>
              ${statusPill(status)}
            </div>
            <div class="track-card__stats">
              <span><strong>${esc(formatMinutes(stats?.minutes || 0))}</strong> logged</span>
              <span><strong>${stats?.sessionCount || 0}</strong> ${stats?.sessionCount === 1 ? "session" : "sessions"}</span>
              <span>Confidence <strong>${stats?.avgConfidence ? `${stats.avgConfidence.toFixed(1)}/5` : "—"}</strong></span>
              <span>${stats?.lastDate ? `Last practiced ${esc(lastPracticedLabel(stats.lastDate))}` : "Not practiced yet"}</span>
            </div>
            <div class="meter" role="meter" aria-valuemin="1" aria-valuemax="5" aria-valuenow="${level}" aria-label="${esc(track.name)} proficiency">
              <div class="meter__bars">${segments}</div>
              <span class="meter__label">Level ${level}/5</span>
            </div>
            ${stats?.needsPractice ? `<p class="track-card__notes warn-text">Review recommended — ${esc(stats.reason)}.</p>` : ""}
            ${track.notes ? `<p class="track-card__notes">${esc(track.notes)}</p>` : ""}
            <div class="track-card__foot">
              <button class="btn btn--outline btn--xs" type="button" data-action="log-session-track" data-id="${esc(track.id)}">${icon("plus", 12)} Log practice</button>
              <div class="track-card__actions">
                <button class="icon-action" type="button" data-action="edit-track" data-id="${esc(track.id)}" aria-label="Edit ${esc(track.name)}" title="Edit track">${icon("edit", 15)}</button>
                <button class="icon-action is-danger" type="button" data-action="delete-track" data-id="${esc(track.id)}" aria-label="Delete ${esc(track.name)}" title="Delete track">${icon("trash", 15)}</button>
              </div>
            </div>
          </article>
        `;
      }).join("")}
    </div>
  `;
}

function sessionsMarkup(data) {
  if (data.sessions.length === 0) {
    return emptyState({
      iconName: "terminal",
      title: "No practice sessions logged",
      text: "Record what you studied or practiced, for how long, and how confident you felt. The log builds an honest picture over time.",
      actions: `<button class="btn btn--primary" type="button" data-action="add-session">${icon("plus", 15)} Log a session</button>`,
      tone: "cyan",
    });
  }

  const trackNames = new Map(data.tracks.map((track) => [track.id, track.name]));
  const sessions = [...data.sessions].sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt)));

  return `
    <section class="panel tone-cyan">
      <div class="panel__head panel__head--bordered">
        <div class="panel__title-wrap">
          <span class="panel__icon" aria-hidden="true">${icon("terminal", 15)}</span>
          <div>
            <h2 class="panel__title">Practice Sessions</h2>
            <span class="panel__kicker">${sessions.length} ${sessions.length === 1 ? "session" : "sessions"} · ${esc(formatMinutes(sessions.reduce((sum, item) => sum + (Number(item.duration) || 0), 0)))}</span>
          </div>
        </div>
        <button class="btn btn--outline btn--sm" type="button" data-action="add-session">${icon("plus", 13)} Log session</button>
      </div>
      <div class="panel__body">
        <div class="session-list">
          ${sessions.map((session) => {
            const mode = findMeta(SESSION_MODES, session.mode);
            const date = toDate(session.date);
            const confidence = Math.round(clamp(session.confidence ?? 3, 1, 5));
            const dots = Array.from({ length: 5 }, (_, index) => `<i class="${index < confidence ? "on" : ""}"></i>`).join("");
            return `
              <div class="session-row tone-${mode.tone}">
                <div class="date-chip" aria-hidden="true">
                  <strong>${date ? esc(formatDate(date, { day: "numeric" })) : "—"}</strong>
                  <span>${date ? esc(formatDate(date, { month: "short" })) : ""}</span>
                </div>
                <div class="session-row__body">
                  <div class="session-row__title">${esc(session.concept)}</div>
                  <div class="session-row__meta">
                    <span>${esc(trackNames.get(session.trackId) || "Removed track")}</span>
                    <span class="dot"></span>
                    <span>${esc(mode.label)}</span>
                    <span class="dot"></span>
                    <span>${esc(formatMinutes(session.duration))}</span>
                  </div>
                  ${session.notes ? `<p class="session-row__notes">${esc(session.notes)}</p>` : ""}
                </div>
                <div class="session-row__side">
                  <span class="confidence" role="img" aria-label="Confidence ${confidence} of 5">${dots}</span>
                  <button class="icon-action is-danger" type="button" data-action="delete-session" data-id="${esc(session.id)}" aria-label="Delete session: ${esc(session.concept)}" title="Delete session">${icon("trash", 15)}</button>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </div>
    </section>
  `;
}

function lessonsMarkup(data) {
  if (data.lessons.length === 0) {
    return emptyState({
      iconName: "learning",
      title: "No lessons recorded",
      text: "Capture the thing that finally clicked, the mistake worth avoiding, or the principle a session taught you. Future-you will thank present-you.",
      actions: `<button class="btn btn--primary" type="button" data-action="add-lesson">${icon("plus", 15)} Record a lesson</button>`,
      tone: "lime",
    });
  }

  const trackNames = new Map(data.tracks.map((track) => [track.id, track.name]));
  const projectNames = new Map(data.projects.map((project) => [project.id, project.name]));
  const lessons = [...data.lessons].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  return `
    <div class="lesson-grid">
      ${lessons.map((lesson) => `
        <article class="panel lesson-card tone-lime">
          <div class="note-card__top">
            <span class="chip chip--tone">Lesson learned</span>
            <div class="track-card__actions">
              <button class="icon-action" type="button" data-action="edit-lesson" data-id="${esc(lesson.id)}" aria-label="Edit lesson: ${esc(lesson.title)}" title="Edit lesson">${icon("edit", 15)}</button>
              <button class="icon-action is-danger" type="button" data-action="delete-lesson" data-id="${esc(lesson.id)}" aria-label="Delete lesson: ${esc(lesson.title)}" title="Delete lesson">${icon("trash", 15)}</button>
            </div>
          </div>
          <h3 class="lesson-card__title">${esc(lesson.title)}</h3>
          <p class="lesson-card__body">${esc(lesson.body)}</p>
          ${(lesson.trackId || lesson.projectId) ? `
            <div class="chip-row">
              ${lesson.trackId ? `<span class="chip chip--tone tone-amber">${esc(trackNames.get(lesson.trackId) || "Track")}</span>` : ""}
              ${lesson.projectId ? `<span class="chip chip--tone tone-blue">${esc(projectNames.get(lesson.projectId) || "Project")}</span>` : ""}
            </div>
          ` : ""}
          <div class="lesson-card__foot">
            <span class="note-card__date">Recorded ${esc(relativeTime(lesson.createdAt))}</span>
          </div>
        </article>
      `).join("")}
    </div>
  `;
}

/* --------------------------------------------------------------------------
   Learning view
   -------------------------------------------------------------------------- */

export async function render(root) {
  const data = getData();
  const stats = getStats();
  const queue = getPracticeQueue();
  const streak = getLearningStreak();
  const activeCount = data.tracks.filter((track) => track.status === "active").length;
  const masteredCount = data.tracks.filter((track) => track.status === "mastered").length;
  const pausedCount = data.tracks.filter((track) => track.status === "paused").length;

  if (!["tracks", "sessions", "lessons"].includes(learningTab)) learningTab = "tracks";

  const headerActions = learningTab === "tracks"
    ? `
      <button class="btn btn--primary" type="button" data-action="add-track">${icon("plus", 15)} Add track</button>
      <button class="btn btn--ghost" type="button" data-action="add-session">${icon("terminal", 15)} Log session</button>
    `
    : learningTab === "sessions"
      ? `
        <button class="btn btn--primary" type="button" data-action="add-session">${icon("plus", 15)} Log session</button>
        <button class="btn btn--ghost" type="button" data-action="add-track">${icon("plus", 15)} Add track</button>
      `
      : `
        <button class="btn btn--primary" type="button" data-action="add-lesson">${icon("plus", 15)} Record lesson</button>
        <button class="btn btn--ghost" type="button" data-action="add-session">${icon("terminal", 15)} Log session</button>
      `;

  const radarMarkup = queue.length
    ? `
      <div class="radar-grid">
        ${queue.map(({ track, stats: trackStats }) => `
          <div class="radar-item">
            <span class="radar-item__icon" aria-hidden="true">${icon("target", 15)}</span>
            <div class="radar-item__body">
              <div class="radar-item__name">${esc(track.name)}</div>
              <div class="radar-item__reason">${esc(trackStats.reason)}</div>
            </div>
            <button class="btn btn--outline btn--xs" type="button" data-action="log-session-track" data-id="${esc(track.id)}">${icon("plus", 11)} Practice</button>
          </div>
        `).join("")}
      </div>
    `
    : `<p class="panel__empty-line">${activeCount === 0 && data.tracks.length === 0 ? "Add a skill track to start building your practice radar." : "No active subjects are flagged right now. Keep logging sessions to keep the radar accurate."}</p>`;

  const tabCounts = {
    tracks: data.tracks.length,
    sessions: data.sessions.length,
    lessons: data.lessons.length,
  };

  const tabContent = learningTab === "sessions"
    ? sessionsMarkup(data)
    : learningTab === "lessons"
      ? lessonsMarkup(data)
      : tracksMarkup(data);

  root.innerHTML = `
    <div class="view-head tone-amber">
      <div class="view-head__copy">
        <span class="eyebrow">Module 04 <span>// 学習知能</span></span>
        <h1 class="view-title">Learning <em>Intelligence</em></h1>
        <p class="view-sub">Track languages, frameworks, concepts, tools, and skills without turning learning into a grade book. Proficiency is self-assessed; sessions and confidence show where another pass would help.</p>
      </div>
      <div class="view-head__actions">${headerActions}</div>
    </div>

    <section class="stat-grid" aria-label="Learning statistics">
      <article class="stat-card tone-amber">
        <div class="stat-card__head"><span>Learning Time</span><span class="stat-card__icon" aria-hidden="true">${icon("clock", 14)}</span></div>
        <div class="stat-card__value">${esc(formatMinutes(stats.learningMinutes))}</div>
        <div class="stat-card__sub">${stats.learningSessions} ${stats.learningSessions === 1 ? "session" : "sessions"} logged</div>
      </article>
      <article class="stat-card tone-cyan">
        <div class="stat-card__head"><span>Active Tracks</span><span class="stat-card__icon" aria-hidden="true">${icon("learning", 14)}</span></div>
        <div class="stat-card__value">${activeCount}</div>
        <div class="stat-card__sub">${stats.tracksTotal} total · ${masteredCount} mastered · ${pausedCount} paused</div>
      </article>
      <article class="stat-card tone-violet">
        <div class="stat-card__head"><span>Skills Practiced</span><span class="stat-card__icon" aria-hidden="true">${icon("target", 14)}</span></div>
        <div class="stat-card__value">${stats.skillsPracticed}</div>
        <div class="stat-card__sub">${data.tracks.length ? `${stats.skillsPracticed} of ${data.tracks.length} ${data.tracks.length === 1 ? "track has" : "tracks have"} sessions` : "No tracks yet"}</div>
      </article>
      <article class="stat-card tone-lime">
        <div class="stat-card__head"><span>Practice Streak</span><span class="stat-card__icon" aria-hidden="true">${icon("spark", 14)}</span></div>
        <div class="stat-card__value">${streak}<span style="font-size: 0.5em; letter-spacing: 0.08em; color: var(--faint);"> ${streak === 1 ? "day" : "days"}</span></div>
        <div class="stat-card__sub">${streak > 0 ? "Consecutive days with a logged session" : "Log a session to start a streak"}</div>
      </article>
    </section>

    <section class="panel radar-panel tone-amber" aria-labelledby="radar-title" style="margin-top: 20px;">
      <div class="panel__head">
        <div class="panel__title-wrap">
          <span class="panel__icon" aria-hidden="true">${icon("target", 15)}</span>
          <div>
            <h2 class="panel__title" id="radar-title">Practice Radar</h2>
            <span class="panel__kicker">Subjects that would benefit from another pass</span>
          </div>
        </div>
        ${queue.length ? `<span class="status-pill tone-amber">${queue.length} flagged</span>` : `<span class="status-pill tone-lime">Clear</span>`}
      </div>
      <div class="panel__body">${radarMarkup}</div>
    </section>

    <div class="tabs" role="tablist" aria-label="Learning sections">
      ${[
        { id: "tracks", label: "Skill Tracks" },
        { id: "sessions", label: "Sessions" },
        { id: "lessons", label: "Lessons" },
      ].map((tab) => `
        <button class="tab${learningTab === tab.id ? " is-active" : ""}" type="button" role="tab" aria-selected="${learningTab === tab.id}" data-action="set-tab" data-tab="${tab.id}">
          ${esc(tab.label)}<span class="tab__count">${tabCounts[tab.id]}</span>
        </button>
      `).join("")}
    </div>

    <div role="tabpanel">${tabContent}</div>
  `;

  root.onclick = async (event) => {
    const trigger = event.target.closest("[data-action]");
    if (!trigger) return;
    const action = trigger.dataset.action;
    const id = trigger.dataset.id;

    try {
      if (action === "set-tab") {
        learningTab = trigger.dataset.tab || "tracks";
        render(root);
      } else if (action === "add-track") {
        openTrackModal();
      } else if (action === "add-session") {
        openSessionModal();
      } else if (action === "add-lesson") {
        openLessonModal();
      } else if (action === "log-session-track") {
        openSessionModal({ trackId: id });
      } else if (action === "edit-track") {
        openTrackModal(id);
      } else if (action === "delete-track") {
        const track = getData().tracks.find((item) => item.id === id);
        if (!track) return;
        const sessionCount = getData().sessions.filter((item) => item.trackId === id).length;
        const confirmed = await confirmDialog({
          title: "Delete skill track?",
          message: `Delete “${track.name}”? ${sessionCount ? `Its ${sessionCount} practice ${sessionCount === 1 ? "session" : "sessions"} will also be removed. ` : ""}Lessons stay in the library but are unlinked from this track.`,
          confirmLabel: "Delete track",
          tone: "red",
        });
        if (confirmed) {
          await deleteTrack(id);
          toast("Skill track removed.");
        }
      } else if (action === "delete-session") {
        const session = getData().sessions.find((item) => item.id === id);
        if (!session) return;
        const confirmed = await confirmDialog({
          title: "Delete practice session?",
          message: `Remove “${truncate(session.concept, 110)}” (${formatMinutes(session.duration)}) from the practice log?`,
          confirmLabel: "Delete session",
          tone: "red",
        });
        if (confirmed) {
          await deleteSession(id);
          toast("Practice session removed.");
        }
      } else if (action === "edit-lesson") {
        openLessonModal(id);
      } else if (action === "delete-lesson") {
        const lesson = getData().lessons.find((item) => item.id === id);
        if (!lesson) return;
        const confirmed = await confirmDialog({
          title: "Delete lesson?",
          message: `Delete the lesson “${truncate(lesson.title, 110)}”?`,
          confirmLabel: "Delete lesson",
          tone: "red",
        });
        if (confirmed) {
          await deleteLesson(id);
          toast("Lesson removed.");
        }
      }
    } catch (error) {
      toast(error.message || "That action could not be completed.", "error");
    }
  };

  root.oninput = null;
  root.onchange = null;
  root.onsubmit = null;
}

/* --------------------------------------------------------------------------
   Track modal
   -------------------------------------------------------------------------- */

export function openTrackModal(trackId = null) {
  const existing = trackId ? getData().tracks.find((item) => item.id === trackId) : null;
  const editing = Boolean(existing);
  const selectedKind = existing?.kind || "language";
  const selectedStatus = existing?.status || "active";
  const selectedLevel = Math.round(clamp(existing?.proficiency ?? 1, 1, 5));

  const body = `
    <form id="track-form" novalidate>
      <div class="form-grid">
        <label class="field field--full">
          <span class="field__label">Skill or subject <em>required</em></span>
          <input name="name" type="text" maxlength="90" value="${esc(existing?.name || "")}" placeholder="e.g. Rust, TypeScript, System design, SQL" autocomplete="off" autofocus>
        </label>
        <label class="field">
          <span class="field__label">Kind</span>
          <select name="kind">
            ${TRACK_KINDS.map((kind) => `<option value="${esc(kind.id)}"${selectedKind === kind.id ? " selected" : ""}>${esc(kind.label)}</option>`).join("")}
          </select>
        </label>
        <label class="field">
          <span class="field__label">Status</span>
          <select name="status">
            ${TRACK_STATUSES.map((status) => `<option value="${esc(status.id)}"${selectedStatus === status.id ? " selected" : ""}>${esc(status.label)}</option>`).join("")}
          </select>
        </label>
        <label class="field field--full">
          <span class="field__label">Current proficiency <em>self-assessed</em></span>
          <select name="proficiency">
            ${PROFICIENCY_LEVELS.map((level) => `<option value="${level.value}"${selectedLevel === level.value ? " selected" : ""}>${esc(level.label)}</option>`).join("")}
          </select>
          <span class="field__hint">Keep this honest rather than aspirational. Session confidence and recent practice feed the Practice Radar separately.</span>
        </label>
        <label class="field field--full">
          <span class="field__label">Notes <em>optional</em></span>
          <textarea name="notes" rows="3" maxlength="3000" placeholder="What are you trying to learn? What resource or approach are you using?">${esc(existing?.notes || "")}</textarea>
        </label>
      </div>
      <div class="form-error" data-form-error role="alert"></div>
    </form>
  `;

  const footer = `
    <button class="btn btn--ghost" type="button" data-modal-close>Cancel</button>
    <button class="btn btn--primary" type="submit" form="track-form" data-submit>${editing ? "Save track" : "Add skill track"}</button>
  `;

  return openModal({
    title: editing ? "Edit skill track" : "Add a skill track",
    kicker: "Learning Intelligence // 学習知能",
    subtitle: editing
      ? "Adjust proficiency, status, or notes as your understanding changes."
      : "Track a language, framework, concept, tool, or skill. Sessions and lessons can then be attached to it.",
    tone: "amber",
    size: "md",
    body,
    footer,
    onMount(modal) {
      const form = modal.querySelector("#track-form");
      const errorBox = modal.querySelector("[data-form-error]");
      const submit = modal.querySelector("[data-submit]");

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (errorBox) errorBox.textContent = "";
        const formData = new FormData(form);
        const name = String(formData.get("name") || "").trim();
        if (!name) {
          if (errorBox) errorBox.textContent = "Give this skill or subject a name first.";
          form.elements.name?.focus();
          return;
        }

        const payload = {
          name,
          kind: String(formData.get("kind") || "language"),
          status: String(formData.get("status") || "active"),
          proficiency: Number(formData.get("proficiency") || 1),
          notes: String(formData.get("notes") || "").trim(),
        };

        try {
          setBusy(submit, true, "Saving…");
          if (editing) await updateTrack(trackId, payload);
          else await createTrack(payload);
          closeModal();
          toast(editing ? "Skill track updated." : "Skill track added to Learning Intelligence.");
        } catch (error) {
          setBusy(submit, false);
          if (errorBox) errorBox.textContent = error.message || "The skill track could not be saved.";
        }
      });
    },
  });
}

/* --------------------------------------------------------------------------
   Session modal
   -------------------------------------------------------------------------- */

export function openSessionModal(defaults = {}) {
  const data = getData();
  if (data.tracks.length === 0) {
    toast("Add a skill track before logging practice.", "info");
    openTrackModal();
    return null;
  }

  const selectedTrack = defaults.trackId || "";
  const selectedMode = defaults.mode || "practice";
  const selectedConfidence = Math.round(clamp(defaults.confidence ?? 3, 1, 5));

  const body = `
    <form id="session-form" novalidate>
      <div class="form-grid">
        <label class="field">
          <span class="field__label">Skill track <em>required</em></span>
          <select name="trackId">
            ${trackOptions(data.tracks, selectedTrack, "Select a track…")}
          </select>
        </label>
        <label class="field">
          <span class="field__label">Date</span>
          <input name="date" type="date" value="${esc(defaults.date || todayKey())}">
        </label>
        <label class="field field--full">
          <span class="field__label">Concept or focus <em>required</em></span>
          <input name="concept" type="text" maxlength="160" value="${esc(defaults.concept || "")}" placeholder="e.g. IndexedDB transactions, closures, query planning" autocomplete="off" autofocus>
        </label>
        <label class="field">
          <span class="field__label">Minutes <em>1–1440</em></span>
          <input name="duration" type="number" min="1" max="1440" step="1" value="${esc(defaults.duration || 25)}" inputmode="numeric">
        </label>
        <label class="field">
          <span class="field__label">Mode</span>
          <select name="mode">
            ${SESSION_MODES.map((mode) => `<option value="${esc(mode.id)}"${selectedMode === mode.id ? " selected" : ""}>${esc(mode.label)}</option>`).join("")}
          </select>
        </label>
        <div class="field field--full">
          <span class="field__label">Confidence after this session</span>
          <div class="confidence-input" role="radiogroup" aria-label="Confidence after this session">
            ${CONFIDENCE_LEVELS.map((level) => `
              <label class="confidence-option">
                <input type="radio" name="confidence" value="${level.value}"${selectedConfidence === level.value ? " checked" : ""}>
                <b>${level.value}</b> ${esc(level.label)}
              </label>
            `).join("")}
          </div>
          <span class="field__hint">Used only to flag subjects that may need another pass. It is not a grade.</span>
        </div>
        <label class="field field--full">
          <span class="field__label">Session notes <em>optional</em></span>
          <textarea name="notes" rows="3" maxlength="3000" placeholder="What clicked? What is still fuzzy? What should you try next?">${esc(defaults.notes || "")}</textarea>
        </label>
      </div>
      <div class="form-error" data-form-error role="alert"></div>
    </form>
  `;

  const footer = `
    <button class="btn btn--ghost" type="button" data-modal-close>Cancel</button>
    <button class="btn btn--primary" type="submit" form="session-form" data-submit>Log practice</button>
  `;

  return openModal({
    title: "Log a practice session",
    kicker: "Learning Intelligence // 学習記録",
    subtitle: "Record the time you actually spent. Small, honest sessions reveal patterns better than occasional heroic ones.",
    tone: "amber",
    size: "md",
    body,
    footer,
    onMount(modal) {
      const form = modal.querySelector("#session-form");
      const errorBox = modal.querySelector("[data-form-error]");
      const submit = modal.querySelector("[data-submit]");

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (errorBox) errorBox.textContent = "";
        const formData = new FormData(form);
        const trackId = String(formData.get("trackId") || "");
        const concept = String(formData.get("concept") || "").trim();
        const duration = Number(formData.get("duration") || 0);

        if (!trackId) {
          if (errorBox) errorBox.textContent = "Choose the skill track this session belongs to.";
          form.elements.trackId?.focus();
          return;
        }
        if (!concept) {
          if (errorBox) errorBox.textContent = "Describe what you studied or practiced.";
          form.elements.concept?.focus();
          return;
        }
        if (!Number.isFinite(duration) || duration < 1) {
          if (errorBox) errorBox.textContent = "Enter how many minutes this session lasted (at least 1).";
          form.elements.duration?.focus();
          return;
        }

        try {
          setBusy(submit, true, "Logging…");
          await createSession({
            trackId,
            concept,
            duration,
            mode: String(formData.get("mode") || "practice"),
            confidence: Number(formData.get("confidence") || 3),
            date: String(formData.get("date") || todayKey()),
            notes: String(formData.get("notes") || "").trim(),
          });
          closeModal();
          toast("Practice session logged. Learning stats updated.");
        } catch (error) {
          setBusy(submit, false);
          if (errorBox) errorBox.textContent = error.message || "The session could not be logged.";
        }
      });
    },
  });
}

/* --------------------------------------------------------------------------
   Lesson modal
   -------------------------------------------------------------------------- */

export function openLessonModal(lessonId = null) {
  const data = getData();
  const existing = lessonId ? data.lessons.find((item) => item.id === lessonId) : null;
  const editing = Boolean(existing);
  const selectedTrack = existing?.trackId || "";
  const selectedProject = existing?.projectId || "";

  const body = `
    <form id="lesson-form" novalidate>
      <div class="form-grid">
        <label class="field field--full">
          <span class="field__label">Lesson title <em>required</em></span>
          <input name="title" type="text" maxlength="160" value="${esc(existing?.title || "")}" placeholder="e.g. Await inside loops hides ordering bugs" autocomplete="off" autofocus>
        </label>
        <label class="field">
          <span class="field__label">Related track <em>optional</em></span>
          <select name="trackId">${trackOptions(data.tracks, selectedTrack, "No track")}</select>
        </label>
        <label class="field">
          <span class="field__label">Related project <em>optional</em></span>
          <select name="projectId">${projectOptions(data.projects, selectedProject, "No project")}</select>
        </label>
        <label class="field field--full">
          <span class="field__label">What did you learn? <em>required</em></span>
          <textarea name="body" rows="7" maxlength="12000" placeholder="Describe the insight, the context it came from, and how you will use it next time…">${esc(existing?.body || "")}</textarea>
        </label>
      </div>
      <div class="form-error" data-form-error role="alert"></div>
    </form>
  `;

  const footer = `
    <button class="btn btn--ghost" type="button" data-modal-close>Cancel</button>
    <button class="btn btn--primary" type="submit" form="lesson-form" data-submit>${editing ? "Save lesson" : "Record lesson"}</button>
  `;

  return openModal({
    title: editing ? "Edit lesson learned" : "Record a lesson learned",
    kicker: "Learning Intelligence // 教訓",
    subtitle: "A lesson is a reusable insight: what happened, why it matters, and what to do differently next time.",
    tone: "lime",
    size: "md",
    body,
    footer,
    onMount(modal) {
      const form = modal.querySelector("#lesson-form");
      const errorBox = modal.querySelector("[data-form-error]");
      const submit = modal.querySelector("[data-submit]");

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (errorBox) errorBox.textContent = "";
        const formData = new FormData(form);
        const title = String(formData.get("title") || "").trim();
        const body = String(formData.get("body") || "").trim();
        if (!title) {
          if (errorBox) errorBox.textContent = "Give the lesson a short, memorable title.";
          form.elements.title?.focus();
          return;
        }
        if (!body) {
          if (errorBox) errorBox.textContent = "Write down what you learned so future-you can use it.";
          form.elements.body?.focus();
          return;
        }

        const payload = {
          title,
          body,
          trackId: String(formData.get("trackId") || "") || null,
          projectId: String(formData.get("projectId") || "") || null,
        };

        try {
          setBusy(submit, true, "Saving…");
          if (editing) await updateLesson(lessonId, payload);
          else await createLesson(payload);
          closeModal();
          toast(editing ? "Lesson updated." : "Lesson recorded.");
        } catch (error) {
          setBusy(submit, false);
          if (errorBox) errorBox.textContent = error.message || "The lesson could not be saved.";
        }
      });
    },
  });
}
