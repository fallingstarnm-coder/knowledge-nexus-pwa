/**
 * View-level building blocks shared by more than one module.
 */

import {
  PROJECT_STATUSES,
  PROJECT_PRIORITIES,
  ACCENTS,
  activityMeta,
} from "../store.js";
import { esc, icon, statusPill, projectSigil, projectInitials } from "../ui.js";
import { relativeTime } from "../utils.js";

export function projectOptions(projects, selectedId = "", noneLabel = "No project") {
  const rows = [`<option value="">${esc(noneLabel)}</option>`];
  const sorted = [...projects].sort((a, b) => a.name.localeCompare(b.name));
  for (const project of sorted) {
    rows.push(`<option value="${esc(project.id)}"${project.id === selectedId ? " selected" : ""}>${esc(project.name)}</option>`);
  }
  return rows.join("");
}

export function trackOptions(tracks, selectedId = "", noneLabel = "No skill track") {
  const rows = [`<option value="">${esc(noneLabel)}</option>`];
  const sorted = [...tracks].sort((a, b) => a.name.localeCompare(b.name));
  for (const track of sorted) {
    rows.push(`<option value="${esc(track.id)}"${track.id === selectedId ? " selected" : ""}>${esc(track.name)}</option>`);
  }
  return rows.join("");
}

export function activityTimeline(entries, emptyText = "No activity recorded yet.") {
  if (!entries || entries.length === 0) {
    return `<p class="panel__empty-line">${esc(emptyText)}</p>`;
  }
  return `
    <div class="timeline">
      ${entries.map((entry) => {
        const meta = activityMeta(entry.type);
        return `
          <div class="timeline__item tone-${esc(meta.tone)}">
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
      }).join("")}
    </div>
  `;
}

export function projectCard(project, progress) {
  const status = PROJECT_STATUSES.find((item) => item.id === project.status) || { label: project.status, tone: "gray" };
  const priority = PROJECT_PRIORITIES.find((item) => item.id === project.priority) || { label: project.priority, tone: "gray" };
  const tone = ACCENTS.some((item) => item.id === project.accent) ? project.accent : "cyan";
  const stack = Array.isArray(project.stack) ? project.stack : [];
  const visibleStack = stack.slice(0, 4);

  return `
    <article class="panel project-card tone-${tone}">
      <div class="project-card__top">
        <div class="project-card__ident">
          ${projectSigil(project)}
          <div>
            <span class="project-card__code">${esc(projectInitials(project.name))} · ${esc(priority.label)} priority</span>
            <h3 class="project-card__name"><a href="#/projects/${esc(project.id)}">${esc(project.name)}</a></h3>
          </div>
        </div>
        ${statusPill(status)}
      </div>
      <p class="project-card__tagline">${esc(project.tagline || "No tagline yet. Open the workspace to define its mission.")}</p>
      <div class="project-card__stack">
        ${visibleStack.map((item) => `<span class="chip chip--tone">${esc(item)}</span>`).join("")}
        ${stack.length > visibleStack.length ? `<span class="chip">+${stack.length - visibleStack.length}</span>` : ""}
      </div>
      <div class="project-card__progress">
        <div class="project-card__progress-head">
          <span>${progress.hasPlan ? `${progress.done}/${progress.total} steps complete` : "No objectives or milestones yet"}</span>
          <span>${progress.percent}%</span>
        </div>
        <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress.percent}" aria-label="${esc(project.name)} progress">
          <div class="progress__bar" style="width: ${progress.percent}%"></div>
        </div>
      </div>
      <div class="project-card__foot">
        <span class="project-card__updated">Updated ${esc(relativeTime(project.updatedAt))}</span>
        <div class="project-card__actions">
          <a class="icon-action" href="#/projects/${esc(project.id)}" aria-label="Open ${esc(project.name)} workspace" title="Open workspace">${icon("arrow-up-right", 15)}</a>
          <button class="icon-action" type="button" data-action="edit-project" data-id="${esc(project.id)}" aria-label="Edit ${esc(project.name)}" title="Edit project">${icon("edit", 15)}</button>
          <button class="icon-action is-danger" type="button" data-action="delete-project" data-id="${esc(project.id)}" aria-label="Delete ${esc(project.name)}" title="Delete project">${icon("trash", 15)}</button>
        </div>
      </div>
    </article>
  `;
}

export function sparkline(values, { width = 140, height = 26 } = {}) {
  const safe = Array.isArray(values) && values.length ? values.map((value) => Math.max(0, Number(value) || 0)) : [0, 0];
  const max = Math.max(1, ...safe);
  const step = safe.length > 1 ? width / (safe.length - 1) : width;
  const points = safe
    .map((value, index) => {
      const x = index * step;
      const y = height - 3 - (value / max) * (height - 8);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return `<svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true" focusable="false"><polyline points="${points}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/></svg>`;
}

export function knowledgeBars(typeCounts, total) {
  if (!typeCounts.length) return "";
  const max = Math.max(1, ...typeCounts.map((item) => item.count));
  return `
    <div class="knowledge-bars">
      ${typeCounts.map((item) => `
        <div class="knowledge-bar tone-${esc(item.tone)}">
          <div class="knowledge-bar__head">
            <span>${esc(item.label)}</span>
            <span class="knowledge-bar__count">${item.count}</span>
          </div>
          <div class="progress" aria-hidden="true">
            <div class="progress__bar" style="width: ${Math.round((item.count / max) * 100)}%"></div>
          </div>
        </div>
      `).join("")}
    </div>
  `;
}
