/**
 * Analytics — readouts derived only from records stored on this device.
 * No synthetic benchmarks, trend forecasts, or placeholder charts.
 */

import {
  getStats,
  getProjectStatusCounts,
  getKnowledgeTypeCounts,
  getSkillMinutes,
  getActivityByDay,
  getActivityHeatmap,
  getLearningByWeek,
  getMonthlyJournal,
  getJournalTypeCounts,
  TRACK_KINDS,
  findMeta,
} from "../store.js";
import { esc, icon, emptyState } from "../ui.js";
import { formatDate, formatMinutes } from "../utils.js";

const TONE_COLORS = {
  cyan: "#5ff5ec",
  blue: "#5b9cff",
  violet: "#a482ff",
  pink: "#ff64b0",
  amber: "#ffc266",
  lime: "#9be36b",
  red: "#ff6b6b",
  gray: "#93a4bd",
};

/* --------------------------------------------------------------------------
   Chart builders
   -------------------------------------------------------------------------- */

function barChartSvg(series, { valueKey = "count", tone = "cyan", labelEvery = 5, height = 210 } = {}) {
  const width = 760;
  const pad = { top: 16, right: 10, bottom: 26, left: 34 };
  const innerWidth = width - pad.left - pad.right;
  const innerHeight = height - pad.top - pad.bottom;
  const values = series.map((item) => Math.max(0, Number(item[valueKey]) || 0));
  const max = Math.max(1, ...values);
  const step = innerWidth / Math.max(1, series.length);
  const barWidth = Math.min(34, Math.max(4, step * (series.length > 20 ? 0.58 : 0.46)));
  const barClass = tone === "cyan" ? "bar" : `bar bar--${tone}`;

  const gridValues = [...new Set([0, max / 2, max].map((value) => Math.round(value)))];
  const grid = gridValues.map((value) => {
    const y = pad.top + innerHeight - (value / max) * innerHeight;
    return `
      <line class="grid-line" x1="${pad.left}" y1="${y.toFixed(1)}" x2="${width - pad.right}" y2="${y.toFixed(1)}"></line>
      <text x="${pad.left - 7}" y="${(y + 3).toFixed(1)}" text-anchor="end">${esc(String(value))}</text>
    `;
  }).join("");

  const bars = series.map((item, index) => {
    const value = values[index];
    const barHeight = (value / max) * innerHeight;
    const x = pad.left + index * step + (step - barWidth) / 2;
    const y = pad.top + innerHeight - barHeight;
    const label = item.label || item.fullLabel || "";
    const showLabel = index % labelEvery === 0 || index === series.length - 1;
    return `
      <rect class="${barClass}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barWidth.toFixed(1)}" height="${Math.max(value > 0 ? 2 : 0, barHeight).toFixed(1)}" rx="2">
        <title>${esc(label)}: ${esc(String(value))}${valueKey === "minutes" ? " minutes" : valueKey === "count" ? " events" : ""}</title>
      </rect>
      ${showLabel ? `<text x="${(x + barWidth / 2).toFixed(1)}" y="${height - 8}" text-anchor="middle">${esc(label)}</text>` : ""}
    `;
  }).join("");

  return `
    <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc("Bar chart of " + valueKey)}">
      ${grid}
      <line class="axis-line" x1="${pad.left}" y1="${pad.top + innerHeight}" x2="${width - pad.right}" y2="${pad.top + innerHeight}"></line>
      ${bars}
    </svg>
  `;
}

function donutChart(items, { centerValue, centerLabel, ariaLabel } = {}) {
  const active = items.filter((item) => item.count > 0);
  const total = active.reduce((sum, item) => sum + item.count, 0);
  if (total === 0) return "";

  let cursor = 0;
  const stops = active.map((item) => {
    const start = cursor;
    const share = (item.count / total) * 100;
    cursor += share;
    const color = TONE_COLORS[item.tone] || TONE_COLORS.gray;
    return `${color} ${start.toFixed(2)}% ${cursor.toFixed(2)}%`;
  });
  const gradient = `conic-gradient(${stops.join(", ")})`;

  return `
    <div class="donut-layout">
      <div class="donut" role="img" aria-label="${esc(ariaLabel || "Distribution chart")}" style="background: ${gradient};">
        <div class="donut__center">
          <strong>${esc(String(centerValue ?? total))}</strong>
          <span>${esc(centerLabel || "total")}</span>
        </div>
      </div>
      <div class="legend-list">
        ${active.map((item) => `
          <div class="legend-list__item tone-${esc(item.tone)}">
            <span class="legend-list__swatch" aria-hidden="true"></span>
            <span>${esc(item.label)}</span>
            <span class="legend-list__value">${item.count} · ${Math.round((item.count / total) * 100)}%</span>
          </div>
        `).join("")}
      </div>
    </div>
  `;
}

function statCard({ tone, label, value, sub, iconName }) {
  return `
    <article class="stat-card tone-${esc(tone)}">
      <div class="stat-card__head">
        <span>${esc(label)}</span>
        <span class="stat-card__icon" aria-hidden="true">${icon(iconName, 14)}</span>
      </div>
      <div class="stat-card__value">${esc(String(value))}</div>
      <div class="stat-card__sub">${esc(sub)}</div>
    </article>
  `;
}

function chartPanel({ title, kicker, iconName, tone, body, footer = "" }) {
  return `
    <section class="panel chart-panel tone-${esc(tone)}">
      <div class="panel__head">
        <div class="panel__title-wrap">
          <span class="panel__icon" aria-hidden="true">${icon(iconName, 15)}</span>
          <div>
            <h2 class="panel__title">${esc(title)}</h2>
            <span class="panel__kicker">${esc(kicker)}</span>
          </div>
        </div>
      </div>
      <div class="chart-panel__body">${body}</div>
      ${footer ? `<div class="panel__foot">${footer}</div>` : ""}
    </section>
  `;
}

function emptyChart(title, text, iconName = "analytics") {
  return emptyState({ iconName, title, text, tone: "blue", compact: true });
}

/* --------------------------------------------------------------------------
   View
   -------------------------------------------------------------------------- */

export async function render(root) {
  const stats = getStats();
  const projectStatuses = getProjectStatusCounts();
  const knowledgeTypes = getKnowledgeTypeCounts();
  const journalTypes = getJournalTypeCounts();
  const skills = getSkillMinutes();
  const activityByDay = getActivityByDay(30);
  const activityTotal30 = activityByDay.reduce((sum, item) => sum + item.count, 0);
  const peakDay = activityByDay.reduce((best, item) => (item.count > (best?.count || 0) ? item : best), null);
  const learningWeeks = getLearningByWeek(8);
  const learningTotal8 = learningWeeks.reduce((sum, item) => sum + item.minutes, 0);
  const journalMonths = getMonthlyJournal(6);
  const journalTotal6 = journalMonths.reduce((sum, item) => sum + item.count, 0);
  const heatmap = getActivityHeatmap(14);
  const heatmapTotal = heatmap.reduce((sum, item) => sum + item.count, 0);
  const activeSkillCount = stats.skillsPracticed;
  const journalTypeActive = journalTypes.filter((type) => type.count > 0);

  const statMarkup = [
    statCard({
      tone: "cyan",
      label: "Development Sessions",
      value: stats.devSessions,
      sub: `${stats.journalTotal} journal ${stats.journalTotal === 1 ? "entry" : "entries"} stored`,
      iconName: "terminal",
    }),
    statCard({
      tone: "blue",
      label: "Active Projects",
      value: stats.activeProjects,
      sub: `${stats.completedProjects} completed · ${stats.projectsTotal} total`,
      iconName: "projects",
    }),
    statCard({
      tone: "amber",
      label: "Learning Activity",
      value: formatMinutes(stats.learningMinutes),
      sub: `${stats.learningSessions} ${stats.learningSessions === 1 ? "session" : "sessions"} · ${activeSkillCount} ${activeSkillCount === 1 ? "skill" : "skills"} practiced`,
      iconName: "learning",
    }),
    statCard({
      tone: "violet",
      label: "Milestones Completed",
      value: stats.milestonesDone,
      sub: `${stats.milestonesPending} pending · ${stats.milestonesTotal} total`,
      iconName: "flag",
    }),
  ].join("");

  const activityBody = activityTotal30 > 0
    ? barChartSvg(activityByDay, { valueKey: "count", tone: "cyan", labelEvery: 6 })
    : emptyChart("No activity in the last 30 days", "Create a project, log a session, or capture a note and the trend line will begin here.");

  const projectDonut = donutChart(projectStatuses, {
    centerValue: stats.projectsTotal,
    centerLabel: "projects",
    ariaLabel: "Projects by status",
  });

  const knowledgeDonut = donutChart(knowledgeTypes, {
    centerValue: stats.notesTotal,
    centerLabel: "entries",
    ariaLabel: "Vault entries by type",
  });

  const learningBody = learningTotal8 > 0
    ? barChartSvg(learningWeeks, { valueKey: "minutes", tone: "amber", labelEvery: 1 })
    : emptyChart("No learning minutes in the last 8 weeks", "Log a practice session in Learning Intelligence and weekly minutes will appear here.");

  const journalBody = journalTotal6 > 0
    ? barChartSvg(journalMonths, { valueKey: "count", tone: "pink", labelEvery: 1 })
    : emptyChart("No journal entries in the last 6 months", "Development sessions, challenges, and decisions will build a monthly rhythm here.");

  const skillsBody = skills.length > 0
    ? `
      <div class="bar-list">
        ${skills.map(({ track, minutes, sessionCount }) => {
          const kind = findMeta(TRACK_KINDS, track.kind);
          const maxMinutes = Math.max(1, ...skills.map((item) => item.minutes));
          const percent = Math.round((minutes / maxMinutes) * 100);
          return `
            <div class="bar-list__item tone-${kind.tone}">
              <div class="bar-list__head">
                <span>${esc(track.name)}</span>
                <span class="bar-list__value">${esc(formatMinutes(minutes))} · ${sessionCount} ${sessionCount === 1 ? "session" : "sessions"}</span>
              </div>
              <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}" aria-label="${esc(track.name)} share of practice time">
                <div class="progress__bar" style="width: ${percent}%"></div>
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `
    : emptyChart("No skills practiced yet", "Once you log a session against a track, this list shows where your practice time actually goes.", "target");

  const journalTypeBody = journalTypeActive.length > 0
    ? `
      <div class="bar-list">
        ${journalTypeActive.map((type) => {
          const percent = stats.journalTotal ? Math.round((type.count / stats.journalTotal) * 100) : 0;
          return `
            <div class="bar-list__item tone-${type.tone}">
              <div class="bar-list__head">
                <span>${esc(type.label)}</span>
                <span class="bar-list__value">${type.count} · ${percent}%</span>
              </div>
              <div class="progress" aria-hidden="true">
                <div class="progress__bar" style="width: ${percent}%"></div>
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `
    : `<p class="panel__empty-line">No journal entries yet. Once entries exist, this panel breaks them down by type.</p>`;

  const heatmapBody = heatmapTotal > 0
    ? `
      <div class="heatmap-wrap">
        <div class="heatmap" role="img" aria-label="Activity heatmap for the last 14 weeks. ${heatmapTotal} events recorded.">
          ${heatmap.map((cell) => `<span class="heatmap__cell" data-level="${cell.level}" title="${esc(cell.label)}: ${cell.count} ${cell.count === 1 ? "event" : "events"}"></span>`).join("")}
        </div>
      </div>
      <div class="heatmap-legend" aria-hidden="true">
        <span>Less</span>
        <i data-level="0"></i><i data-level="1"></i><i data-level="2"></i><i data-level="3"></i><i data-level="4"></i>
        <span>More</span>
      </div>
    `
    : emptyChart("No activity cells yet", "Every project update, practice session, journal entry, and Vault edit colors one cell. The map fills as you work.", "calendar");

  root.innerHTML = `
    <div class="view-head tone-blue">
      <div class="view-head__copy">
        <span class="eyebrow">Module 07 <span>// 解析基盤</span></span>
        <h1 class="view-title">Analytics <em>Array</em></h1>
        <p class="view-sub">A visual readout of the activity actually stored on this device. Every chart is computed from your projects, journal, learning sessions, Vault entries, snippets, and event history — nothing is estimated or fabricated.</p>
      </div>
      <div class="view-head__actions">
        <a class="btn btn--ghost" href="#/data">${icon("data", 15)} Data &amp; System</a>
      </div>
    </div>

    <section class="stat-grid" aria-label="Analytics summary">${statMarkup}</section>

    <div class="chart-grid">
      ${chartPanel({
        title: "Activity Trend",
        kicker: "Workspace events · last 30 days",
        iconName: "analytics",
        tone: "cyan",
        body: activityBody,
        footer: activityTotal30 > 0
          ? `<span>${activityTotal30} events in 30 days${peakDay?.count ? ` · peak ${esc(peakDay.label)} (${peakDay.count})` : ""}</span><span class="mono">${stats.activityTotal} all-time</span>`
          : `<span>All-time events: ${stats.activityTotal}</span>`,
      })}

      ${chartPanel({
        title: "Project Mix",
        kicker: "Projects by status",
        iconName: "projects",
        tone: "blue",
        body: projectDonut || emptyChart("No projects to chart", "Initialize a project in the Laboratory to see the portfolio mix here.", "projects"),
        footer: `<span>${stats.projectsTotal} ${stats.projectsTotal === 1 ? "project" : "projects"} recorded</span><span class="mono">${stats.completedProjects} completed</span>`,
      })}
    </div>

    <div class="chart-grid">
      ${chartPanel({
        title: "Learning Pulse",
        kicker: "Practice minutes · last 8 weeks",
        iconName: "learning",
        tone: "amber",
        body: learningBody,
        footer: learningTotal8 > 0
          ? `<span>${esc(formatMinutes(learningTotal8))} across 8 weeks</span><span class="mono">${stats.learningSessions} ${stats.learningSessions === 1 ? "session" : "sessions"} all-time</span>`
          : `<span>Practice time will appear here once sessions are logged.</span>`,
      })}

      ${chartPanel({
        title: "Knowledge Composition",
        kicker: "Vault entries by type",
        iconName: "vault",
        tone: "violet",
        body: knowledgeDonut || emptyChart("The Vault has no entries to chart", "Capture notes, references, concepts, tutorials, research, ideas, or fixes in the Knowledge Vault.", "vault"),
        footer: `<span>${stats.notesTotal} ${stats.notesTotal === 1 ? "entry" : "entries"} stored</span><span class="mono">${knowledgeTypes.filter((item) => item.count > 0).length} active categories</span>`,
      })}
    </div>

    <div class="chart-grid">
      ${chartPanel({
        title: "Journal Rhythm",
        kicker: "Entries per month · last 6 months",
        iconName: "journal",
        tone: "pink",
        body: journalBody,
        footer: journalTotal6 > 0
          ? `<span>${journalTotal6} ${journalTotal6 === 1 ? "entry" : "entries"} in 6 months</span><span class="mono">${stats.journalTotal} all-time</span>`
          : `<span>Journal entries will accumulate here by month.</span>`,
      })}

      ${chartPanel({
        title: "Skills Practiced",
        kicker: "Practice time by track",
        iconName: "target",
        tone: "violet",
        body: skillsBody,
        footer: `<span>${activeSkillCount} of ${stats.tracksTotal} tracks have logged practice</span>`,
      })}
    </div>

    <div class="chart-grid">
      ${chartPanel({
        title: "Activity Matrix",
        kicker: "Daily event density · last 14 weeks",
        iconName: "calendar",
        tone: "cyan",
        body: heatmapBody,
        footer: `<span>${heatmapTotal} events in the visible window</span><span class="mono">Weeks start on Sunday</span>`,
      })}

      ${chartPanel({
        title: "Journal Composition",
        kicker: "Entries by engineering type",
        iconName: "terminal",
        tone: "blue",
        body: journalTypeBody,
        footer: `<span>${stats.devSessions} dev ${stats.devSessions === 1 ? "session" : "sessions"} · ${stats.journalTotal} total entries</span>`,
      })}
    </div>
  `;

  root.onclick = null;
  root.oninput = null;
  root.onchange = null;
  root.onsubmit = null;
}
