/**
 * Command Center — the landing workstation.
 * Every number and list on this page is derived from locally stored records.
 */

import {
  getData,
  getStats,
  getRecentActivity,
  getUpcomingMilestones,
  getKnowledgeTypeCounts,
  getTrackStats,
  getLearningStreak,
  getPracticeQueue,
  getActivityByDay,
  getLearningByWeek,
  getProjectProgress,
  PROJECT_STATUSES,
  ACCENTS,
  JOURNAL_TYPES,
  TRACK_KINDS,
  findMeta,
} from "../store.js";
import {
  esc,
  icon,
  statusPill,
  typeBadge,
  emptyState,
  dueMeta,
  projectSigil,
} from "../ui.js";
import {
  formatMinutes,
  formatDate,
  relativeTime,
  truncate,
  dateKey,
  addDays,
  toDate,
} from "../utils.js";
import { activityTimeline, knowledgeBars, sparkline } from "./shared.js";
import { openProjectModal } from "./projects.js";
import { openNoteModal } from "./vault.js";
import { openJournalModal } from "./journal.js";
import { openSessionModal, openTrackModal } from "./learning.js";

function countByDay(records, days, dateField = "createdAt") {
  const series = [];
  const counts = new Map();
  for (const record of records) {
    const key = dateKey(record[dateField]);
    if (key) counts.set(key, (counts.get(key) || 0) + 1);
  }
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    series.push(counts.get(dateKey(addDays(new Date(), -offset))) || 0);
  }
  return series;
}

function statCard({ tone, label, value, sub, iconName, spark }) {
  return `
    <article class="stat-card tone-${esc(tone)}">
      <div class="stat-card__head">
        <span>${esc(label)}</span>
        <span class="stat-card__icon" aria-hidden="true">${icon(iconName, 14)}</span>
      </div>
      <div class="stat-card__value">${esc(String(value))}</div>
      <div class="stat-card__sub">${esc(sub)}</div>
      ${spark ? `<div class="stat-card__spark" aria-hidden="true">${spark}</div>` : ""}
    </article>
  `;
}

export async function render(root) {
  const data = getData();
  const stats = getStats();
  const hasAnything = [
    stats.projectsTotal,
    stats.objectivesTotal,
    stats.milestonesTotal,
    stats.notesTotal,
    stats.tracksTotal,
    stats.learningSessions,
    stats.lessonsTotal,
    stats.journalTotal,
    stats.snippetsTotal,
  ].some((count) => count > 0);
  const now = new Date();
  const dateLabel = formatDate(now, { weekday: "long", month: "short", day: "numeric" });
  const knowledgeCounts = getKnowledgeTypeCounts();
  const knowledgeTotal = stats.notesTotal;
  const activeProjects = data.projects
    .filter((project) => project.status === "active")
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  const recentJournal = data.journal.slice(0, 3);
  const tracks = data.tracks
    .map((track) => ({ track, stats: getTrackStats(track) }))
    .sort((a, b) => {
      const activeDiff = Number(b.track.status === "active") - Number(a.track.status === "active");
      if (activeDiff !== 0) return activeDiff;
      return (b.stats?.sessionCount || 0) - (a.stats?.sessionCount || 0);
    })
    .slice(0, 4);
  const queue = getPracticeQueue();
  const upcoming = getUpcomingMilestones(5);
  const recentActivity = getRecentActivity(6);
  const activityByDay = getActivityByDay(14);
  const activityCount14 = activityByDay.reduce((sum, item) => sum + item.count, 0);
  const notesPinned = data.notes.filter((note) => note.pinned).length;
  const weekAgo = Date.now() - 7 * 86400000;
  const notesThisWeek = data.notes.filter((note) => new Date(note.createdAt).getTime() >= weekAgo).length;
  const streak = getLearningStreak();
  const weeklyLearning = getLearningByWeek(8).map((week) => Number(week.minutes) || 0);
  const projectSeries = countByDay(data.projects, 14, "createdAt");
  const noteSeries = countByDay(data.notes, 14, "createdAt");

  const statsMarkup = [
    statCard({
      tone: "blue",
      label: "Active Projects",
      value: stats.activeProjects,
      sub: `${stats.projectsTotal} total · ${stats.completedProjects} completed`,
      iconName: "projects",
      spark: sparkline(projectSeries),
    }),
    statCard({
      tone: "violet",
      label: "Vault Entries",
      value: stats.notesTotal,
      sub: `${notesPinned} pinned · ${notesThisWeek} added this week`,
      iconName: "vault",
      spark: sparkline(noteSeries),
    }),
    statCard({
      tone: "amber",
      label: "Learning Minutes",
      value: formatMinutes(stats.learningMinutes),
      sub: `${stats.learningSessions} ${stats.learningSessions === 1 ? "session" : "sessions"} · ${streak} ${streak === 1 ? "day" : "days"} streak`,
      iconName: "learning",
      spark: sparkline(weeklyLearning),
    }),
    statCard({
      tone: "cyan",
      label: "Activity (14d)",
      value: activityCount14,
      sub: `${stats.journalTotal} journal ${stats.journalTotal === 1 ? "entry" : "entries"} · ${stats.snippetsTotal} ${stats.snippetsTotal === 1 ? "snippet" : "snippets"}`,
      iconName: "analytics",
      spark: sparkline(activityByDay.map((item) => item.count)),
    }),
  ].join("");

  const activeProjectsMarkup = activeProjects.length
    ? activeProjects.slice(0, 4).map((project) => {
        const progress = getProjectProgress(project.id);
        const status = findMeta(PROJECT_STATUSES, project.status);
        const tone = ACCENTS.some((item) => item.id === project.accent) ? project.accent : "cyan";
        return `
          <div class="project-mini tone-${tone}">
            <div class="project-mini__top">
              <a class="project-mini__name" href="#/projects/${esc(project.id)}">${esc(project.name)}</a>
              ${statusPill(status)}
            </div>
            <div class="project-mini__meta">
              <span>${progress.percent}% complete</span>
              <span class="dot"></span>
              <span>${progress.hasPlan ? `${progress.done}/${progress.total} steps` : "No plan yet"}</span>
              <span class="dot"></span>
              <span>Updated ${esc(relativeTime(project.updatedAt))}</span>
            </div>
            <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress.percent}" aria-label="${esc(project.name)} progress">
              <div class="progress__bar" style="width: ${progress.percent}%"></div>
            </div>
          </div>
        `;
      }).join("")
    : emptyState({
        iconName: "projects",
        title: "No active projects",
        text: data.projects.length
          ? "Move a project to Active from its workspace, or initialize a new one to start tracking objectives and milestones."
          : "Initialize your first project to give objectives, milestones, journal entries, and snippets a home.",
        actions: `
          <button class="btn btn--primary btn--sm" type="button" data-quick="project">${icon("plus", 14)} New project</button>
          <a class="btn btn--ghost btn--sm" href="#/projects">Open Laboratory</a>
        `,
        tone: "blue",
        compact: true,
      });

  const currentDevMarkup = recentJournal.length
    ? recentJournal.map((entry) => {
        const meta = findMeta(JOURNAL_TYPES, entry.type);
        const project = data.projects.find((item) => item.id === entry.projectId);
        return `
          <div class="project-mini tone-${meta.tone}">
            <div class="project-mini__title-row">
              ${typeBadge(meta)}
              <a class="project-mini__name" href="#/journal">${esc(entry.title)}</a>
            </div>
            <div class="project-mini__meta">
              <span>${esc(formatDate(entry.date, { month: "short", day: "numeric" }))}</span>
              ${project ? `<span class="dot"></span><span>${esc(project.name)}</span>` : ""}
              ${entry.duration ? `<span class="dot"></span><span>${esc(formatMinutes(entry.duration))}</span>` : ""}
            </div>
            ${entry.content ? `<p class="project-mini__excerpt">${esc(truncate(entry.content, 190))}</p>` : ""}
          </div>
        `;
      }).join("")
    : emptyState({
        iconName: "journal",
        title: "No development activity logged",
        text: "Record a development session, a problem you hit, or an architectural decision in the Engineering Journal. It will surface here.",
        actions: `<button class="btn btn--primary btn--sm" type="button" data-quick="journal">${icon("plus", 14)} Log journal entry</button>`,
        tone: "pink",
        compact: true,
      });

  const learningMarkup = tracks.length
    ? tracks.map(({ track, stats: trackStats }) => {
        const kind = findMeta(TRACK_KINDS, track.kind);
        return `
          <div class="learning-mini tone-${kind.tone}">
            <div class="project-mini__top">
              <span class="learning-mini__name">${esc(track.name)}</span>
              <span class="learning-mini__meta">Lv ${track.proficiency}/5</span>
            </div>
            <div class="learning-mini__meta">
              ${esc(formatMinutes(trackStats?.minutes || 0))} · ${trackStats?.sessionCount || 0} ${trackStats?.sessionCount === 1 ? "session" : "sessions"}${trackStats?.needsPractice ? " · review recommended" : ""}
            </div>
            <div class="learning-mini__bar">
              <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${trackStats?.percent || 0}" aria-label="${esc(track.name)} proficiency">
                <div class="progress__bar" style="width: ${trackStats?.percent || 0}%"></div>
              </div>
            </div>
          </div>
        `;
      }).join("")
    : emptyState({
        iconName: "learning",
        title: "No skill tracks yet",
        text: "Add a language, framework, concept, or tool you want to grow. Then log practice sessions to make progress visible.",
        actions: `<button class="btn btn--primary btn--sm" type="button" data-quick="track">${icon("plus", 14)} Add skill track</button>`,
        tone: "amber",
        compact: true,
      });

  const upcomingMarkup = upcoming.length
    ? upcoming.map((milestone) => {
        const due = dueMeta(milestone);
        const date = milestone.dueDate ? toDate(milestone.dueDate) : null;
        const project = milestone.project;
        const title = project
          ? `<a href="#/projects/${esc(project.id)}">${esc(milestone.title)}</a>`
          : esc(milestone.title);
        return `
          <div class="milestone-mini tone-${due.tone}">
            <div class="milestone-mini__date" aria-hidden="true">
              <strong>${date ? esc(formatDate(date, { day: "numeric" })) : "—"}</strong>
              <span>${date ? esc(formatDate(date, { month: "short" })) : "open"}</span>
            </div>
            <div class="milestone-mini__body">
              <div class="milestone-mini__title">${title}</div>
              <div class="milestone-mini__meta">
                ${project ? `<span>${esc(project.name)}</span><span class="dot"></span>` : ""}
                <span class="${due.overdue ? "danger-text" : due.tone === "amber" ? "warn-text" : "muted"}">${esc(due.label)}</span>
              </div>
            </div>
          </div>
        `;
      }).join("")
    : emptyState({
        iconName: "flag",
        title: "No upcoming milestones",
        text: "Give a project a target date in the Project Laboratory and it will appear here as the next checkpoint.",
        actions: `<a class="btn btn--ghost btn--sm" href="#/projects">Open Laboratory</a>`,
        tone: "violet",
        compact: true,
      });

  const knowledgeMarkup = knowledgeTotal > 0
    ? knowledgeBars(knowledgeCounts, knowledgeTotal)
    : emptyState({
        iconName: "vault",
        title: "The Vault is empty",
        text: "Capture a note, reference, concept, tutorial, or troubleshooting solution. Tags and project links keep it findable later.",
        actions: `<button class="btn btn--primary btn--sm" type="button" data-quick="note">${icon("plus", 14)} Capture knowledge</button>`,
        tone: "violet",
        compact: true,
      });

  const heroActions = `
    <button class="btn btn--primary" type="button" data-quick="project">${icon("plus", 16)} New project</button>
    <button class="btn btn--ghost" type="button" data-quick="note">${icon("note", 16)} Capture note</button>
    <button class="btn btn--ghost" type="button" data-quick="session">${icon("terminal", 16)} Log practice</button>
    <button class="btn btn--ghost" type="button" data-quick="journal">${icon("journal", 16)} Journal entry</button>
  `;

  root.innerHTML = `
    <section class="hero" aria-labelledby="hero-title">
      <div class="hero__copy">
        <span class="hero__eyebrow">${hasAnything ? "Local session" : "First boot"} // ${esc(dateLabel)}</span>
        <h1 class="hero__title" id="hero-title">${hasAnything ? "Welcome back, <em>operator</em>." : "Build your <em>nexus</em>."}</h1>
        <p class="hero__text">
          ${hasAnything
            ? "Your local workshop is online. Projects, knowledge, learning, and engineering history are indexed on this device — pick up where you left off."
            : "A personal developer headquarters for projects, knowledge, learning, and engineering history. Start with a project, capture a reference in the Vault, or log the session you just finished."}
        </p>
        <div class="hero__actions">${heroActions}</div>
        <div class="hero__meta">
          <span><strong>${stats.totalRecords}</strong> local records</span>
          <span><strong>${stats.activeProjects}</strong> active ${stats.activeProjects === 1 ? "project" : "projects"}</span>
          <span><strong>${stats.tracksTotal}</strong> skill tracks</span>
          <span><strong>Local time</strong> ${esc(formatDate(now, { hour: "numeric", minute: "2-digit" }))}</span>
        </div>
      </div>
      <div class="console" aria-label="Local system status">
        <div class="console__bar">
          <span class="console__dots" aria-hidden="true"><i></i><i></i><i></i></span>
          <span>nexus://status</span>
          <span>local</span>
        </div>
        <div class="console__body">
          <p><span class="c-cyan">$</span> nexus status</p>
          <div class="console__line"><span>core</span><span class="c-lime">online</span></div>
          <div class="console__line"><span>storage</span><span class="c-cyan">IndexedDB</span></div>
          <div class="console__line"><span>projects.active</span><span>${stats.activeProjects}</span></div>
          <div class="console__line"><span>vault.entries</span><span>${stats.notesTotal}</span></div>
          <div class="console__line"><span>learning.minutes</span><span class="c-amber">${esc(formatMinutes(stats.learningMinutes))}</span></div>
          <div class="console__line"><span>journal.entries</span><span>${stats.journalTotal}</span></div>
          <div class="console__line"><span>sync.mode</span><span class="c-violet">local-only</span></div>
          <p class="console__prompt"><span>›</span> <span class="console__cursor" aria-hidden="true"></span></p>
        </div>
      </div>
    </section>

    <section class="stat-grid" aria-label="Workspace statistics">${statsMarkup}</section>

    <div class="dash-grid">
      <div class="stack">
        <section class="panel tone-blue" aria-labelledby="dash-projects-title">
          <div class="panel__head">
            <div class="panel__title-wrap">
              <span class="panel__icon" aria-hidden="true">${icon("projects", 15)}</span>
              <div>
                <h2 class="panel__title" id="dash-projects-title">Active Projects</h2>
                <span class="panel__kicker">Project Laboratory</span>
              </div>
            </div>
            <a class="link-btn" href="#/projects">Laboratory ${icon("arrow-right", 13)}</a>
          </div>
          <div class="panel__body">${activeProjectsMarkup}</div>
          ${activeProjects.length ? `<div class="panel__foot"><span>${stats.activeProjects} active · ${stats.projectsTotal} total ${stats.projectsTotal === 1 ? "project" : "projects"}</span><a class="link-btn" href="#/projects">View all ${icon("arrow-right", 13)}</a></div>` : ""}
        </section>

        <section class="panel tone-pink" aria-labelledby="dash-dev-title">
          <div class="panel__head">
            <div class="panel__title-wrap">
              <span class="panel__icon" aria-hidden="true">${icon("terminal", 15)}</span>
              <div>
                <h2 class="panel__title" id="dash-dev-title">Current Development Activity</h2>
                <span class="panel__kicker">Latest engineering records</span>
              </div>
            </div>
            <a class="link-btn" href="#/journal">Journal ${icon("arrow-right", 13)}</a>
          </div>
          <div class="panel__body">${currentDevMarkup}</div>
          ${recentJournal.length ? `<div class="panel__foot"><span>${stats.devSessions} dev ${stats.devSessions === 1 ? "session" : "sessions"} · ${stats.journalTotal} journal ${stats.journalTotal === 1 ? "entry" : "entries"}</span><a class="link-btn" href="#/journal">Open journal ${icon("arrow-right", 13)}</a></div>` : ""}
        </section>

        <section class="panel tone-amber" aria-labelledby="dash-learning-title">
          <div class="panel__head">
            <div class="panel__title-wrap">
              <span class="panel__icon" aria-hidden="true">${icon("learning", 15)}</span>
              <div>
                <h2 class="panel__title" id="dash-learning-title">Learning Progress</h2>
                <span class="panel__kicker">Skills &amp; practice</span>
              </div>
            </div>
            <a class="link-btn" href="#/learning">Learning ${icon("arrow-right", 13)}</a>
          </div>
          <div class="panel__body">${learningMarkup}</div>
          ${tracks.length ? `<div class="panel__foot"><span>${stats.tracksTotal} ${stats.tracksTotal === 1 ? "track" : "tracks"} · ${esc(formatMinutes(stats.learningMinutes))} total practice${queue.length ? ` · ${queue.length} flagged for review` : ""}</span><a class="link-btn" href="#/learning">Open Learning ${icon("arrow-right", 13)}</a></div>` : ""}
        </section>
      </div>

      <div class="stack">
        <section class="panel tone-violet" aria-labelledby="dash-milestones-title">
          <div class="panel__head">
            <div class="panel__title-wrap">
              <span class="panel__icon" aria-hidden="true">${icon("flag", 15)}</span>
              <div>
                <h2 class="panel__title" id="dash-milestones-title">Upcoming Milestones</h2>
                <span class="panel__kicker">Next checkpoints</span>
              </div>
            </div>
          </div>
          <div class="panel__body">${upcomingMarkup}</div>
        </section>

        <section class="panel tone-cyan" aria-labelledby="dash-activity-title">
          <div class="panel__head">
            <div class="panel__title-wrap">
              <span class="panel__icon" aria-hidden="true">${icon("spark", 15)}</span>
              <div>
                <h2 class="panel__title" id="dash-activity-title">Recent Activity</h2>
                <span class="panel__kicker">Local event stream</span>
              </div>
            </div>
          </div>
          <div class="panel__body">${activityTimeline(recentActivity, "Actions you take across the workspace will appear here.")}</div>
        </section>

        <section class="panel tone-violet" aria-labelledby="dash-knowledge-title">
          <div class="panel__head">
            <div class="panel__title-wrap">
              <span class="panel__icon" aria-hidden="true">${icon("vault", 15)}</span>
              <div>
                <h2 class="panel__title" id="dash-knowledge-title">Knowledge Matrix</h2>
                <span class="panel__kicker">Vault composition</span>
              </div>
            </div>
            <a class="link-btn" href="#/vault">Vault ${icon("arrow-right", 13)}</a>
          </div>
          <div class="panel__body">${knowledgeMarkup}</div>
          ${knowledgeTotal > 0 ? `<div class="panel__foot"><span>${knowledgeTotal} entries across ${knowledgeCounts.filter((item) => item.count > 0).length} categories</span><a class="link-btn" href="#/vault">Browse Vault ${icon("arrow-right", 13)}</a></div>` : ""}
        </section>
      </div>
    </div>
  `;

  root.onclick = (event) => {
    const trigger = event.target.closest("[data-quick]");
    if (!trigger) return;
    const kind = trigger.dataset.quick;
    if (kind === "project") openProjectModal();
    else if (kind === "note") openNoteModal();
    else if (kind === "journal") openJournalModal();
    else if (kind === "session") openSessionModal();
    else if (kind === "track") openTrackModal();
  };
}
