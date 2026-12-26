/**
 * Knowledge Nexus — domain store.
 *
 * All reads and writes for projects, knowledge, learning, journal entries,
 * snippets, and activity flow through this module. Views never touch IndexedDB
 * directly. Records are linked by id (projectId, trackId) so modules can be
 * queried together and new systems can be added without a schema rewrite.
 */

import {
  STORE_NAMES,
  getAll,
  put,
  deleteRecord,
  writeAllStores,
  clearAllStores,
} from "./db.js";
import {
  uid,
  nowIso,
  cleanText,
  truncate,
  parseList,
  clamp,
  todayKey,
  dateKey,
  toDate,
  startOfDay,
  addDays,
  startOfWeek,
  daysSince,
  formatDate,
  formatMinutes,
} from "./utils.js";

/* --------------------------------------------------------------------------
   Taxonomy
   -------------------------------------------------------------------------- */

export const PROJECT_STATUSES = [
  { id: "planning", label: "Planning", tone: "violet", icon: "spark" },
  { id: "active", label: "Active", tone: "cyan", icon: "terminal" },
  { id: "paused", label: "Paused", tone: "amber", icon: "pause" },
  { id: "completed", label: "Completed", tone: "lime", icon: "check" },
  { id: "archived", label: "Archived", tone: "gray", icon: "archive" },
];

export const PROJECT_PRIORITIES = [
  { id: "low", label: "Low", tone: "gray" },
  { id: "medium", label: "Medium", tone: "blue" },
  { id: "high", label: "High", tone: "amber" },
  { id: "critical", label: "Critical", tone: "red" },
];

export const ACCENTS = [
  { id: "cyan", label: "Cyan", tone: "cyan" },
  { id: "blue", label: "Blue", tone: "blue" },
  { id: "violet", label: "Violet", tone: "violet" },
  { id: "pink", label: "Pink", tone: "pink" },
  { id: "amber", label: "Amber", tone: "amber" },
  { id: "lime", label: "Lime", tone: "lime" },
];

// Journal entries written from a project's Development Log carry this origin,
// so the project can list them without a second copy of the text.
export const PROJECT_LOG_SOURCE = "project-log";

export const NOTE_TYPES = [
  { id: "note", label: "Note", tone: "blue", icon: "note" },
  { id: "reference", label: "Reference", tone: "cyan", icon: "vault" },
  { id: "concept", label: "Concept", tone: "violet", icon: "spark" },
  { id: "tutorial", label: "Tutorial", tone: "amber", icon: "learning" },
  { id: "research", label: "Research", tone: "pink", icon: "search" },
  { id: "idea", label: "Idea", tone: "lime", icon: "spark" },
  { id: "troubleshooting", label: "Troubleshooting", tone: "red", icon: "terminal" },
];

export const TRACK_KINDS = [
  { id: "language", label: "Language", tone: "cyan" },
  { id: "framework", label: "Framework", tone: "blue" },
  { id: "concept", label: "Concept", tone: "violet" },
  { id: "tool", label: "Tool", tone: "amber" },
  { id: "skill", label: "Skill", tone: "lime" },
];

export const TRACK_STATUSES = [
  { id: "active", label: "Active", tone: "cyan" },
  { id: "paused", label: "Paused", tone: "amber" },
  { id: "mastered", label: "Mastered", tone: "lime" },
];

export const SESSION_MODES = [
  { id: "study", label: "Study", tone: "blue" },
  { id: "practice", label: "Practice", tone: "cyan" },
  { id: "project", label: "Project", tone: "violet" },
  { id: "reading", label: "Reading", tone: "amber" },
];

export const JOURNAL_TYPES = [
  { id: "session", label: "Dev session", tone: "cyan", icon: "terminal" },
  { id: "challenge", label: "Challenge", tone: "amber", icon: "flag" },
  { id: "solution", label: "Solution", tone: "lime", icon: "check" },
  { id: "decision", label: "Decision", tone: "violet", icon: "target" },
  { id: "experiment", label: "Experiment", tone: "pink", icon: "spark" },
  { id: "lesson", label: "Lesson", tone: "blue", icon: "learning" },
  { id: "milestone", label: "Milestone", tone: "lime", icon: "flag" },
];

export const SNIPPET_LANGUAGES = [
  "JavaScript", "TypeScript", "Python", "HTML", "CSS", "SQL", "Bash", "Swift",
  "Go", "Rust", "Java", "C#", "C++", "PHP", "Ruby", "JSON", "YAML", "Markdown", "Other",
];

export const ACTIVITY_META = {
  "project.created": { label: "Project", tone: "cyan", icon: "projects" },
  "project.updated": { label: "Project", tone: "blue", icon: "projects" },
  "project.status": { label: "Status", tone: "violet", icon: "flag" },
  "project.note": { label: "Dev note", tone: "blue", icon: "note" },
  "project.accomplishment": { label: "Accomplishment", tone: "lime", icon: "check" },
  "project.deleted": { label: "Project", tone: "gray", icon: "trash" },
  "objective.added": { label: "Objective", tone: "blue", icon: "target" },
  "objective.completed": { label: "Objective", tone: "lime", icon: "check" },
  "objective.reopened": { label: "Objective", tone: "amber", icon: "target" },
  "milestone.created": { label: "Milestone", tone: "violet", icon: "flag" },
  "milestone.updated": { label: "Milestone", tone: "blue", icon: "flag" },
  "milestone.completed": { label: "Milestone", tone: "lime", icon: "flag" },
  "milestone.reopened": { label: "Milestone", tone: "amber", icon: "flag" },
  "note.created": { label: "Vault", tone: "violet", icon: "note" },
  "note.updated": { label: "Vault", tone: "blue", icon: "note" },
  "note.deleted": { label: "Vault", tone: "gray", icon: "trash" },
  "track.created": { label: "Learning", tone: "amber", icon: "learning" },
  "track.updated": { label: "Learning", tone: "blue", icon: "learning" },
  "track.deleted": { label: "Learning", tone: "gray", icon: "trash" },
  "session.logged": { label: "Practice", tone: "amber", icon: "terminal" },
  "session.deleted": { label: "Practice", tone: "gray", icon: "trash" },
  "lesson.recorded": { label: "Lesson", tone: "lime", icon: "learning" },
  "lesson.updated": { label: "Lesson", tone: "blue", icon: "learning" },
  "lesson.deleted": { label: "Lesson", tone: "gray", icon: "trash" },
  "journal.created": { label: "Journal", tone: "pink", icon: "journal" },
  "journal.updated": { label: "Journal", tone: "blue", icon: "journal" },
  "journal.deleted": { label: "Journal", tone: "gray", icon: "trash" },
  "snippet.created": { label: "Snippet", tone: "lime", icon: "snippets" },
  "snippet.updated": { label: "Snippet", tone: "blue", icon: "snippets" },
  "snippet.deleted": { label: "Snippet", tone: "gray", icon: "trash" },
  "data.imported": { label: "System", tone: "cyan", icon: "data" },
  "data.cleared": { label: "System", tone: "amber", icon: "data" },
};

export function findMeta(list, id) {
  return list.find((item) => item.id === id) || {
    id,
    label: id ? String(id) : "Unknown",
    tone: "gray",
    icon: "circle",
  };
}

export function activityMeta(type) {
  return ACTIVITY_META[type] || { label: "Activity", tone: "gray", icon: "circle" };
}

/* --------------------------------------------------------------------------
   In-memory projection of persistent data
   -------------------------------------------------------------------------- */

const state = {
  projects: [],
  objectives: [],
  milestones: [],
  notes: [],
  tracks: [],
  sessions: [],
  lessons: [],
  journal: [],
  snippets: [],
  activity: [],
};

let loaded = false;

export function getData() {
  return state;
}

export function isLoaded() {
  return loaded;
}

function emit(entity, action, id) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("kn:changed", {
      detail: { entity, action, id },
    }));
  }
}

function sortState() {
  state.activity.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  state.sessions.sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt)));
  state.journal.sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt)));
  state.notes.sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || String(b.updatedAt).localeCompare(String(a.updatedAt)));
  state.snippets.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  state.lessons.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  state.projects.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

export async function loadAll() {
  const results = await Promise.all(STORE_NAMES.map((name) => getAll(name)));
  STORE_NAMES.forEach((name, index) => {
    state[name] = Array.isArray(results[index]) ? results[index] : [];
  });
  sortState();
  await migrateProjectLogNotes();
  loaded = true;
  return state;
}

/* Development Log notes used to be stored only as activity events. Promote the
   ones that are still plain notes into journal entries linked to their project,
   so they appear in the Engineering Journal and can be edited from there. */
async function migrateProjectLogNotes() {
  const legacy = state.activity.filter((item) => !item.journalEntryId
    && item.entityType === "project"
    && (item.type === "project.note" || item.type === "project.accomplishment"));

  for (const item of legacy) {
    if (!item.projectId || !getProjectRecord(item.projectId)) continue;
    const body = legacyNoteBody(item.message);
    if (!body) continue;

    // A stable id keeps the promotion idempotent if it is interrupted between
    // the journal write and the activity marker.
    const entryId = `project-log-${item.id}`;
    const existing = state.journal.find((record) => record.id === entryId) || null;
    const timestamp = item.createdAt || nowIso();
    const entry = existing || {
      id: entryId,
      title: projectNoteTitle(body),
      type: item.type === "project.accomplishment" ? "milestone" : "session",
      content: body,
      date: dateKey(toDate(timestamp)) || todayKey(),
      projectId: item.projectId,
      duration: null,
      tags: [],
      source: PROJECT_LOG_SOURCE,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const updatedActivity = { ...item, journalEntryId: entry.id };

    try {
      if (!existing) await put("journal", entry);
      await put("activity", updatedActivity);
    } catch (error) {
      console.warn("Knowledge Nexus: development note could not be linked to the journal.", error);
      continue;
    }

    if (!existing) state.journal.unshift(entry);
    state.activity = state.activity.map((record) => (record.id === item.id ? updatedActivity : record));
  }

  if (legacy.length) sortState();
}

/* --------------------------------------------------------------------------
   Shared internal helpers
   -------------------------------------------------------------------------- */

const isOneOf = (list, id) => list.some((item) => item.id === id);
const exists = (collection, id) => Boolean(id) && state[collection].some((record) => record.id === id);

function normalizeDate(value) {
  const raw = cleanText(value, 10);
  if (!raw) return todayKey();
  const parsed = toDate(raw);
  if (!parsed || dateKey(parsed) !== raw) return todayKey();
  return raw;
}

function projectNoteTitle(text) {
  const firstLine = String(text).split(/\r?\n/).map((line) => line.trim()).find(Boolean) || "";
  return cleanText(firstLine, 80) || cleanText(text, 80) || "Development note";
}

// Development Log notes recorded before they became journal entries stored
// their text after the project name in the activity message.
const LEGACY_NOTE_PREFIXES = ["Development note for “", "Accomplishment recorded in “"];

function legacyNoteBody(message) {
  const text = String(message || "");
  const opener = LEGACY_NOTE_PREFIXES.find((prefix) => text.startsWith(prefix));
  if (!opener) return "";
  const closing = text.indexOf("”: ", opener.length);
  if (closing < 0) return "";
  return cleanText(text.slice(closing + "”: ".length), 30000);
}

async function logActivity(type, message, meta = {}) {
  const entry = {
    id: uid(),
    type,
    message,
    entityType: meta.entityType || null,
    entityId: meta.entityId || null,
    projectId: meta.projectId || null,
    createdAt: nowIso(),
  };
  state.activity.unshift(entry);
  try {
    await put("activity", entry);
  } catch (error) {
    console.warn("Knowledge Nexus: activity could not be persisted.", error);
  }
  return entry;
}

async function touchProject(projectId) {
  const project = state.projects.find((item) => item.id === projectId);
  if (!project) return;
  const updated = { ...project, updatedAt: nowIso() };
  state.projects = state.projects.map((item) => (item.id === projectId ? updated : item));
  try {
    await put("projects", updated);
  } catch (error) {
    console.warn("Knowledge Nexus: project timestamp could not be updated.", error);
  }
}

async function touchTrack(trackId) {
  const track = state.tracks.find((item) => item.id === trackId);
  if (!track) return;
  const updated = { ...track, updatedAt: nowIso() };
  state.tracks = state.tracks.map((item) => (item.id === trackId ? updated : item));
  try {
    await put("tracks", updated);
  } catch (error) {
    console.warn("Knowledge Nexus: track timestamp could not be updated.", error);
  }
}

function getProjectRecord(projectId) {
  return state.projects.find((project) => project.id === projectId) || null;
}

function getTrackRecord(trackId) {
  return state.tracks.find((track) => track.id === trackId) || null;
}

/* --------------------------------------------------------------------------
   Project Laboratory
   -------------------------------------------------------------------------- */

export async function createProject(data = {}) {
  const name = cleanText(data.name, 90);
  if (!name) throw new Error("A project name is required.");

  const timestamp = nowIso();
  const status = isOneOf(PROJECT_STATUSES, data.status) ? data.status : "planning";
  const project = {
    id: uid(),
    name,
    tagline: cleanText(data.tagline, 160),
    description: cleanText(data.description, 5000),
    status,
    priority: isOneOf(PROJECT_PRIORITIES, data.priority) ? data.priority : "medium",
    accent: isOneOf(ACCENTS, data.accent) ? data.accent : "cyan",
    repository: cleanText(data.repository, 400),
    stack: parseList(data.stack),
    tags: parseList(data.tags),
    createdAt: timestamp,
    updatedAt: timestamp,
    startedAt: status === "active" ? timestamp : null,
    completedAt: status === "completed" ? timestamp : null,
  };

  state.projects.unshift(project);
  try {
    await put("projects", project);
  } catch (error) {
    state.projects = state.projects.filter((item) => item.id !== project.id);
    throw error;
  }

  await logActivity("project.created", `Project “${name}” initialized`, {
    entityType: "project",
    entityId: project.id,
    projectId: project.id,
  });
  emit("project", "created", project.id);
  return project;
}

export async function updateProject(id, patch = {}) {
  const current = getProjectRecord(id);
  if (!current) throw new Error("Project not found.");

  const timestamp = nowIso();
  const next = { ...current };

  if ("name" in patch) {
    const name = cleanText(patch.name, 90);
    if (!name) throw new Error("A project name is required.");
    next.name = name;
  }
  if ("tagline" in patch) next.tagline = cleanText(patch.tagline, 160);
  if ("description" in patch) next.description = cleanText(patch.description, 5000);
  if ("repository" in patch) next.repository = cleanText(patch.repository, 400);
  if ("stack" in patch) next.stack = parseList(patch.stack);
  if ("tags" in patch) next.tags = parseList(patch.tags);
  if ("priority" in patch && isOneOf(PROJECT_PRIORITIES, patch.priority)) next.priority = patch.priority;
  if ("accent" in patch && isOneOf(ACCENTS, patch.accent)) next.accent = patch.accent;

  const previousStatus = next.status;
  if ("status" in patch) {
    if (!isOneOf(PROJECT_STATUSES, patch.status)) throw new Error("Unknown project status.");
    next.status = patch.status;
    if (next.status === "active" && !next.startedAt) next.startedAt = timestamp;
    if (next.status === "completed") {
      next.completedAt = next.completedAt || timestamp;
      next.startedAt = next.startedAt || timestamp;
    }
    if (next.status !== "completed") next.completedAt = null;
  }
  next.updatedAt = timestamp;

  await put("projects", next);
  state.projects = state.projects.map((item) => (item.id === id ? next : item)).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));

  if (next.status !== previousStatus) {
    const label = findMeta(PROJECT_STATUSES, next.status).label;
    await logActivity("project.status", `Project “${next.name}” moved to ${label}`, {
      entityType: "project",
      entityId: id,
      projectId: id,
    });
  } else {
    await logActivity("project.updated", `Project “${next.name}” updated`, {
      entityType: "project",
      entityId: id,
      projectId: id,
    });
  }

  emit("project", "updated", id);
  return next;
}

export async function deleteProject(id) {
  const project = getProjectRecord(id);
  if (!project) return;

  const objectives = state.objectives.filter((item) => item.projectId === id);
  const milestones = state.milestones.filter((item) => item.projectId === id);
  const notes = state.notes.filter((item) => item.projectId === id).map((item) => ({ ...item, projectId: null }));
  const journal = state.journal.filter((item) => item.projectId === id).map((item) => ({ ...item, projectId: null }));
  const snippets = state.snippets.filter((item) => item.projectId === id).map((item) => ({ ...item, projectId: null }));

  await Promise.all([
    deleteRecord("projects", id),
    ...objectives.map((item) => deleteRecord("objectives", item.id)),
    ...milestones.map((item) => deleteRecord("milestones", item.id)),
    ...notes.map((item) => put("notes", item)),
    ...journal.map((item) => put("journal", item)),
    ...snippets.map((item) => put("snippets", item)),
  ]);

  state.projects = state.projects.filter((item) => item.id !== id);
  state.objectives = state.objectives.filter((item) => item.projectId !== id);
  state.milestones = state.milestones.filter((item) => item.projectId !== id);
  state.notes = state.notes.map((item) => (item.projectId === id ? { ...item, projectId: null } : item));
  state.journal = state.journal.map((item) => (item.projectId === id ? { ...item, projectId: null } : item));
  state.snippets = state.snippets.map((item) => (item.projectId === id ? { ...item, projectId: null } : item));

  await logActivity("project.deleted", `Project “${project.name}” deleted`, {
    entityType: "project",
    entityId: id,
  });
  emit("project", "deleted", id);
}

export function getProjectProgress(projectId) {
  const objectives = state.objectives.filter((item) => item.projectId === projectId);
  const milestones = state.milestones.filter((item) => item.projectId === projectId);
  const objectivesDone = objectives.filter((item) => item.done).length;
  const milestonesDone = milestones.filter((item) => item.status === "completed").length;
  const done = objectivesDone + milestonesDone;
  const total = objectives.length + milestones.length;
  return {
    objectivesTotal: objectives.length,
    objectivesDone,
    milestonesTotal: milestones.length,
    milestonesDone,
    done,
    total,
    percent: total ? Math.round((done / total) * 100) : 0,
    hasPlan: total > 0,
  };
}

export function getProjectBundle(id) {
  const project = getProjectRecord(id);
  if (!project) return null;

  const objectives = state.objectives
    .filter((item) => item.projectId === id)
    .sort((a, b) => Number(Boolean(a.done)) - Number(Boolean(b.done)) || String(b.createdAt).localeCompare(String(a.createdAt)));

  const milestones = state.milestones
    .filter((item) => item.projectId === id)
    .sort((a, b) => {
      const doneDiff = Number(a.status === "completed") - Number(b.status === "completed");
      if (doneDiff !== 0) return doneDiff;
      if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      if (a.dueDate) return -1;
      if (b.dueDate) return 1;
      return String(b.createdAt).localeCompare(String(a.createdAt));
    });

  const notes = state.notes
    .filter((item) => item.projectId === id)
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  const journal = state.journal
    .filter((item) => item.projectId === id)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt)));
  const snippets = state.snippets
    .filter((item) => item.projectId === id)
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  const history = state.activity
    .filter((item) => item.projectId === id)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  return {
    project,
    progress: getProjectProgress(id),
    objectives,
    milestones,
    notes,
    journal,
    snippets,
    history,
  };
}

export async function addObjective(projectId, title) {
  const project = getProjectRecord(projectId);
  if (!project) throw new Error("Project not found.");
  const text = cleanText(title, 240);
  if (!text) throw new Error("Describe the objective first.");

  const objective = {
    id: uid(),
    projectId,
    title: text,
    done: false,
    createdAt: nowIso(),
    completedAt: null,
  };
  state.objectives.unshift(objective);
  await put("objectives", objective);
  await touchProject(projectId);
  await logActivity("objective.added", `Objective added to “${project.name}”: ${truncate(text, 110)}`, {
    entityType: "objective",
    entityId: objective.id,
    projectId,
  });
  emit("objective", "created", objective.id);
  return objective;
}

export async function toggleObjective(id) {
  const current = state.objectives.find((item) => item.id === id);
  if (!current) return null;
  const next = {
    ...current,
    done: !current.done,
    completedAt: current.done ? null : nowIso(),
  };
  state.objectives = state.objectives.map((item) => (item.id === id ? next : item));
  await put("objectives", next);
  await touchProject(next.projectId);
  const project = getProjectRecord(next.projectId);
  const projectLabel = project ? `“${project.name}”` : "project";
  await logActivity(
    next.done ? "objective.completed" : "objective.reopened",
    next.done
      ? `Objective completed in ${projectLabel}: ${truncate(next.title, 110)}`
      : `Objective reopened in ${projectLabel}: ${truncate(next.title, 110)}`,
    { entityType: "objective", entityId: id, projectId: next.projectId }
  );
  emit("objective", "updated", id);
  return next;
}

export async function deleteObjective(id) {
  const current = state.objectives.find((item) => item.id === id);
  if (!current) return;
  await deleteRecord("objectives", id);
  state.objectives = state.objectives.filter((item) => item.id !== id);
  await touchProject(current.projectId);
  const project = getProjectRecord(current.projectId);
  if (project) {
    await logActivity("project.note", `Objective removed from “${project.name}”: ${truncate(current.title, 110)}`, {
      entityType: "objective",
      entityId: id,
      projectId: current.projectId,
    });
  }
  emit("objective", "deleted", id);
}

export async function createMilestone(projectId, data = {}) {
  const project = getProjectRecord(projectId);
  if (!project) throw new Error("Project not found.");
  const title = cleanText(data.title, 160);
  if (!title) throw new Error("A milestone title is required.");

  const timestamp = nowIso();
  const status = data.status === "completed" ? "completed" : "pending";
  const milestone = {
    id: uid(),
    projectId,
    title,
    dueDate: data.dueDate ? normalizeDate(data.dueDate) : null,
    status,
    notes: cleanText(data.notes, 2000),
    createdAt: timestamp,
    completedAt: status === "completed" ? timestamp : null,
    updatedAt: timestamp,
  };
  state.milestones.unshift(milestone);
  await put("milestones", milestone);
  await touchProject(projectId);
  await logActivity(
    status === "completed" ? "milestone.completed" : "milestone.created",
    status === "completed"
      ? `Milestone completed in “${project.name}”: ${truncate(title, 110)}`
      : `Milestone planned for “${project.name}”: ${truncate(title, 110)}`,
    { entityType: "milestone", entityId: milestone.id, projectId }
  );
  emit("milestone", "created", milestone.id);
  return milestone;
}

export async function updateMilestone(id, patch = {}) {
  const current = state.milestones.find((item) => item.id === id);
  if (!current) throw new Error("Milestone not found.");
  const timestamp = nowIso();
  const next = { ...current, updatedAt: timestamp };

  if ("title" in patch) {
    const title = cleanText(patch.title, 160);
    if (!title) throw new Error("A milestone title is required.");
    next.title = title;
  }
  if ("dueDate" in patch) next.dueDate = patch.dueDate ? normalizeDate(patch.dueDate) : null;
  if ("notes" in patch) next.notes = cleanText(patch.notes, 2000);

  const previousStatus = next.status;
  if ("status" in patch && (patch.status === "pending" || patch.status === "completed")) {
    next.status = patch.status;
    next.completedAt = patch.status === "completed" ? (current.completedAt || timestamp) : null;
  }

  await put("milestones", next);
  state.milestones = state.milestones.map((item) => (item.id === id ? next : item));
  await touchProject(next.projectId);

  if (next.status !== previousStatus) {
    const project = getProjectRecord(next.projectId);
    const projectLabel = project ? ` in “${project.name}”` : "";
    await logActivity(
      next.status === "completed" ? "milestone.completed" : "milestone.reopened",
      next.status === "completed"
        ? `Milestone completed${projectLabel}: ${truncate(next.title, 110)}`
        : `Milestone reopened${projectLabel}: ${truncate(next.title, 110)}`,
      { entityType: "milestone", entityId: id, projectId: next.projectId }
    );
  } else {
    await logActivity("milestone.updated", `Milestone updated: ${truncate(next.title, 110)}`, {
      entityType: "milestone",
      entityId: id,
      projectId: next.projectId,
    });
  }

  emit("milestone", "updated", id);
  return next;
}

export async function toggleMilestone(id) {
  const current = state.milestones.find((item) => item.id === id);
  if (!current) return null;
  return updateMilestone(id, {
    status: current.status === "completed" ? "pending" : "completed",
  });
}

export async function deleteMilestone(id) {
  const current = state.milestones.find((item) => item.id === id);
  if (!current) return;
  await deleteRecord("milestones", id);
  state.milestones = state.milestones.filter((item) => item.id !== id);
  await touchProject(current.projectId);
  emit("milestone", "deleted", id);
}

export async function addProjectNote(projectId, text, kind = "note") {
  const project = getProjectRecord(projectId);
  if (!project) throw new Error("Project not found.");
  const body = cleanText(text, 4000);
  if (!body) throw new Error("Write a note first.");

  const entry = await createJournalEntry({
    title: projectNoteTitle(body),
    content: body,
    type: kind === "accomplishment" ? "milestone" : "session",
    projectId,
    source: PROJECT_LOG_SOURCE,
  });
  await touchProject(projectId);
  emit("project", "note", projectId);
  return entry;
}

/* --------------------------------------------------------------------------
   Knowledge Vault
   -------------------------------------------------------------------------- */

export async function createNote(data = {}) {
  const title = cleanText(data.title, 160);
  if (!title) throw new Error("A title is required.");

  const timestamp = nowIso();
  const projectId = data.projectId && exists("projects", data.projectId) ? data.projectId : null;
  const note = {
    id: uid(),
    title,
    type: isOneOf(NOTE_TYPES, data.type) ? data.type : "note",
    category: cleanText(data.category, 60),
    content: cleanText(data.content, 60000),
    tags: parseList(data.tags),
    projectId,
    pinned: Boolean(data.pinned),
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  state.notes.unshift(note);
  await put("notes", note);
  await logActivity("note.created", `Vault entry created: “${truncate(title, 100)}”`, {
    entityType: "note",
    entityId: note.id,
    projectId,
  });
  emit("note", "created", note.id);
  return note;
}

export async function updateNote(id, patch = {}) {
  const current = state.notes.find((item) => item.id === id);
  if (!current) throw new Error("Entry not found.");
  const next = { ...current, updatedAt: nowIso() };

  if ("title" in patch) {
    const title = cleanText(patch.title, 160);
    if (!title) throw new Error("A title is required.");
    next.title = title;
  }
  if ("type" in patch && isOneOf(NOTE_TYPES, patch.type)) next.type = patch.type;
  if ("category" in patch) next.category = cleanText(patch.category, 60);
  if ("content" in patch) next.content = cleanText(patch.content, 60000);
  if ("tags" in patch) next.tags = parseList(patch.tags);
  if ("projectId" in patch) next.projectId = patch.projectId && exists("projects", patch.projectId) ? patch.projectId : null;
  if ("pinned" in patch) next.pinned = Boolean(patch.pinned);

  await put("notes", next);
  state.notes = state.notes.map((item) => (item.id === id ? next : item));
  await logActivity("note.updated", `Vault entry updated: “${truncate(next.title, 100)}”`, {
    entityType: "note",
    entityId: id,
    projectId: next.projectId,
  });
  emit("note", "updated", id);
  return next;
}

export async function toggleNotePin(id) {
  const current = state.notes.find((item) => item.id === id);
  if (!current) return null;
  const next = { ...current, pinned: !current.pinned, updatedAt: nowIso() };
  await put("notes", next);
  state.notes = state.notes.map((item) => (item.id === id ? next : item));
  emit("note", "updated", id);
  return next;
}

export async function deleteNote(id) {
  const current = state.notes.find((item) => item.id === id);
  if (!current) return;
  await deleteRecord("notes", id);
  state.notes = state.notes.filter((item) => item.id !== id);
  await logActivity("note.deleted", `Vault entry deleted: “${truncate(current.title, 100)}”`, {
    entityType: "note",
    entityId: id,
    projectId: current.projectId || null,
  });
  emit("note", "deleted", id);
}

/* --------------------------------------------------------------------------
   Learning Intelligence
   -------------------------------------------------------------------------- */

export async function createTrack(data = {}) {
  const name = cleanText(data.name, 90);
  if (!name) throw new Error("A skill or subject name is required.");

  const timestamp = nowIso();
  const track = {
    id: uid(),
    name,
    kind: isOneOf(TRACK_KINDS, data.kind) ? data.kind : "language",
    proficiency: Math.round(clamp(data.proficiency ?? 1, 1, 5)),
    status: isOneOf(TRACK_STATUSES, data.status) ? data.status : "active",
    notes: cleanText(data.notes, 3000),
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  state.tracks.unshift(track);
  await put("tracks", track);
  await logActivity("track.created", `Learning track added: ${name}`, {
    entityType: "track",
    entityId: track.id,
  });
  emit("track", "created", track.id);
  return track;
}

export async function updateTrack(id, patch = {}) {
  const current = state.tracks.find((item) => item.id === id);
  if (!current) throw new Error("Track not found.");
  const next = { ...current, updatedAt: nowIso() };

  if ("name" in patch) {
    const name = cleanText(patch.name, 90);
    if (!name) throw new Error("A skill or subject name is required.");
    next.name = name;
  }
  if ("kind" in patch && isOneOf(TRACK_KINDS, patch.kind)) next.kind = patch.kind;
  if ("proficiency" in patch) next.proficiency = Math.round(clamp(patch.proficiency, 1, 5));
  if ("status" in patch && isOneOf(TRACK_STATUSES, patch.status)) next.status = patch.status;
  if ("notes" in patch) next.notes = cleanText(patch.notes, 3000);

  await put("tracks", next);
  state.tracks = state.tracks.map((item) => (item.id === id ? next : item));
  await logActivity("track.updated", `Learning track updated: ${next.name}`, {
    entityType: "track",
    entityId: id,
  });
  emit("track", "updated", id);
  return next;
}

export async function deleteTrack(id) {
  const current = state.tracks.find((item) => item.id === id);
  if (!current) return;
  const sessions = state.sessions.filter((item) => item.trackId === id);
  const lessons = state.lessons.filter((item) => item.trackId === id).map((item) => ({ ...item, trackId: null }));

  await Promise.all([
    deleteRecord("tracks", id),
    ...sessions.map((item) => deleteRecord("sessions", item.id)),
    ...lessons.map((item) => put("lessons", item)),
  ]);

  state.tracks = state.tracks.filter((item) => item.id !== id);
  state.sessions = state.sessions.filter((item) => item.trackId !== id);
  state.lessons = state.lessons.map((item) => (item.trackId === id ? { ...item, trackId: null } : item));

  await logActivity("track.deleted", `Learning track removed: ${current.name}`, {
    entityType: "track",
    entityId: id,
  });
  emit("track", "deleted", id);
}

export async function createSession(data = {}) {
  const track = getTrackRecord(data.trackId);
  if (!track) throw new Error("Select a skill track for this session.");
  const concept = cleanText(data.concept, 160);
  if (!concept) throw new Error("Describe what you studied or practiced.");

  const duration = Math.round(clamp(data.duration ?? 25, 1, 1440));
  const session = {
    id: uid(),
    trackId: track.id,
    concept,
    duration,
    mode: isOneOf(SESSION_MODES, data.mode) ? data.mode : "study",
    confidence: Math.round(clamp(data.confidence ?? 3, 1, 5)),
    date: normalizeDate(data.date),
    notes: cleanText(data.notes, 3000),
    createdAt: nowIso(),
  };

  state.sessions.unshift(session);
  await put("sessions", session);
  await touchTrack(track.id);
  await logActivity("session.logged", `Practice logged: ${track.name} — ${truncate(concept, 90)} (${formatMinutes(duration)})`, {
    entityType: "session",
    entityId: session.id,
  });
  emit("session", "created", session.id);
  return session;
}

export async function deleteSession(id) {
  const current = state.sessions.find((item) => item.id === id);
  if (!current) return;
  await deleteRecord("sessions", id);
  state.sessions = state.sessions.filter((item) => item.id !== id);
  await logActivity("session.deleted", `Practice session removed: ${truncate(current.concept, 90)}`, {
    entityType: "session",
    entityId: id,
  });
  emit("session", "deleted", id);
}

export async function createLesson(data = {}) {
  const title = cleanText(data.title, 160);
  const body = cleanText(data.body, 12000);
  if (!title) throw new Error("A lesson title is required.");
  if (!body) throw new Error("Write down the lesson learned.");

  const timestamp = nowIso();
  const lesson = {
    id: uid(),
    title,
    body,
    trackId: data.trackId && exists("tracks", data.trackId) ? data.trackId : null,
    projectId: data.projectId && exists("projects", data.projectId) ? data.projectId : null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  state.lessons.unshift(lesson);
  await put("lessons", lesson);
  await logActivity("lesson.recorded", `Lesson recorded: “${truncate(title, 100)}”`, {
    entityType: "lesson",
    entityId: lesson.id,
    projectId: lesson.projectId,
  });
  emit("lesson", "created", lesson.id);
  return lesson;
}

export async function updateLesson(id, patch = {}) {
  const current = state.lessons.find((item) => item.id === id);
  if (!current) throw new Error("Lesson not found.");
  const next = { ...current, updatedAt: nowIso() };

  if ("title" in patch) {
    const title = cleanText(patch.title, 160);
    if (!title) throw new Error("A lesson title is required.");
    next.title = title;
  }
  if ("body" in patch) {
    const body = cleanText(patch.body, 12000);
    if (!body) throw new Error("Write down the lesson learned.");
    next.body = body;
  }
  if ("trackId" in patch) next.trackId = patch.trackId && exists("tracks", patch.trackId) ? patch.trackId : null;
  if ("projectId" in patch) next.projectId = patch.projectId && exists("projects", patch.projectId) ? patch.projectId : null;

  await put("lessons", next);
  state.lessons = state.lessons.map((item) => (item.id === id ? next : item));
  await logActivity("lesson.updated", `Lesson updated: “${truncate(next.title, 100)}”`, {
    entityType: "lesson",
    entityId: id,
    projectId: next.projectId,
  });
  emit("lesson", "updated", id);
  return next;
}

export async function deleteLesson(id) {
  const current = state.lessons.find((item) => item.id === id);
  if (!current) return;
  await deleteRecord("lessons", id);
  state.lessons = state.lessons.filter((item) => item.id !== id);
  await logActivity("lesson.deleted", `Lesson removed: “${truncate(current.title, 100)}”`, {
    entityType: "lesson",
    entityId: id,
    projectId: current.projectId || null,
  });
  emit("lesson", "deleted", id);
}

export function getTrackStats(track) {
  if (!track) return null;
  const sessions = state.sessions
    .filter((item) => item.trackId === track.id)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt)));
  const totalMinutes = sessions.reduce((sum, item) => sum + (Number(item.duration) || 0), 0);
  const avgConfidence = sessions.length
    ? sessions.reduce((sum, item) => sum + (Number(item.confidence) || 0), 0) / sessions.length
    : 0;
  const lastDate = sessions[0]?.date || null;
  const sinceLast = lastDate ? daysSince(lastDate) : null;

  let reason = "";
  if (track.status === "active") {
    if (sessions.length === 0) reason = "No practice logged yet";
    else if (avgConfidence > 0 && avgConfidence < 3) reason = `Low confidence (${avgConfidence.toFixed(1)}/5)`;
    else if (sinceLast !== null && sinceLast > 14) reason = `Last practiced ${sinceLast} days ago`;
  }

  return {
    minutes: totalMinutes,
    sessionCount: sessions.length,
    avgConfidence,
    lastDate,
    daysSinceLast: sinceLast,
    needsPractice: Boolean(reason),
    reason,
    percent: (Number(track.proficiency) || 1) * 20,
  };
}

export function getPracticeQueue() {
  return state.tracks
    .filter((track) => track.status === "active")
    .map((track) => ({ track, stats: getTrackStats(track) }))
    .filter((item) => item.stats.needsPractice)
    .sort((a, b) => {
      if (a.stats.sessionCount === 0 && b.stats.sessionCount !== 0) return -1;
      if (b.stats.sessionCount === 0 && a.stats.sessionCount !== 0) return 1;
      return a.stats.avgConfidence - b.stats.avgConfidence;
    });
}

export function getLearningStreak() {
  const days = new Set(state.sessions.map((item) => item.date).filter(Boolean));
  if (days.size === 0) return 0;
  let cursor = startOfDay(new Date());
  if (!days.has(dateKey(cursor))) cursor = addDays(cursor, -1);
  let streak = 0;
  while (days.has(dateKey(cursor))) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/* --------------------------------------------------------------------------
   Engineering Journal
   -------------------------------------------------------------------------- */

export async function createJournalEntry(data = {}) {
  const title = cleanText(data.title, 180);
  const content = cleanText(data.content, 30000);
  if (!title) throw new Error("A journal title is required.");
  if (!content) throw new Error("Write something in the entry first.");

  const timestamp = nowIso();
  const type = isOneOf(JOURNAL_TYPES, data.type) ? data.type : "session";
  const projectId = data.projectId && exists("projects", data.projectId) ? data.projectId : null;
  const entry = {
    id: uid(),
    title,
    type,
    content,
    date: normalizeDate(data.date),
    projectId,
    duration: type === "session" && data.duration ? Math.round(clamp(data.duration, 1, 1440)) : null,
    tags: parseList(data.tags),
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  if (data.source === PROJECT_LOG_SOURCE) entry.source = PROJECT_LOG_SOURCE;

  state.journal.unshift(entry);
  await put("journal", entry);
  const typeLabel = findMeta(JOURNAL_TYPES, type).label;
  await logActivity("journal.created", `${typeLabel} recorded: “${truncate(title, 100)}”`, {
    entityType: "journal",
    entityId: entry.id,
    projectId,
  });
  emit("journal", "created", entry.id);
  return entry;
}

export async function updateJournalEntry(id, patch = {}) {
  const current = state.journal.find((item) => item.id === id);
  if (!current) throw new Error("Journal entry not found.");
  const next = { ...current, updatedAt: nowIso() };

  if ("title" in patch) {
    const title = cleanText(patch.title, 180);
    if (!title) throw new Error("A journal title is required.");
    next.title = title;
  }
  if ("content" in patch) {
    const content = cleanText(patch.content, 30000);
    if (!content) throw new Error("Write something in the entry first.");
    next.content = content;
  }
  if ("type" in patch && isOneOf(JOURNAL_TYPES, patch.type)) next.type = patch.type;
  if ("date" in patch) next.date = normalizeDate(patch.date);
  if ("projectId" in patch) next.projectId = patch.projectId && exists("projects", patch.projectId) ? patch.projectId : null;
  if ("duration" in patch) next.duration = patch.duration ? Math.round(clamp(patch.duration, 1, 1440)) : null;
  if ("tags" in patch) next.tags = parseList(patch.tags);

  await put("journal", next);
  state.journal = state.journal.map((item) => (item.id === id ? next : item)).sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt)));
  await logActivity("journal.updated", `Journal entry updated: “${truncate(next.title, 100)}”`, {
    entityType: "journal",
    entityId: id,
    projectId: next.projectId,
  });
  emit("journal", "updated", id);
  return next;
}

export async function deleteJournalEntry(id) {
  const current = state.journal.find((item) => item.id === id);
  if (!current) return;
  await deleteRecord("journal", id);
  state.journal = state.journal.filter((item) => item.id !== id);
  await logActivity("journal.deleted", `Journal entry deleted: “${truncate(current.title, 100)}”`, {
    entityType: "journal",
    entityId: id,
    projectId: current.projectId || null,
  });
  emit("journal", "deleted", id);
}

/* --------------------------------------------------------------------------
   Snippet Library
   -------------------------------------------------------------------------- */

export async function createSnippet(data = {}) {
  const title = cleanText(data.title, 140);
  const code = String(data.code ?? "").replace(/\s+$/g, "");
  if (!title) throw new Error("A snippet title is required.");
  if (!code.trim()) throw new Error("Add the code you want to save.");

  const timestamp = nowIso();
  const snippet = {
    id: uid(),
    title,
    description: cleanText(data.description, 600),
    language: SNIPPET_LANGUAGES.includes(data.language) ? data.language : "Other",
    category: cleanText(data.category, 60),
    code,
    tags: parseList(data.tags),
    projectId: data.projectId && exists("projects", data.projectId) ? data.projectId : null,
    favorite: Boolean(data.favorite),
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  state.snippets.unshift(snippet);
  await put("snippets", snippet);
  await logActivity("snippet.created", `Snippet saved: “${truncate(title, 100)}” [${snippet.language}]`, {
    entityType: "snippet",
    entityId: snippet.id,
    projectId: snippet.projectId,
  });
  emit("snippet", "created", snippet.id);
  return snippet;
}

export async function updateSnippet(id, patch = {}) {
  const current = state.snippets.find((item) => item.id === id);
  if (!current) throw new Error("Snippet not found.");
  const next = { ...current, updatedAt: nowIso() };

  if ("title" in patch) {
    const title = cleanText(patch.title, 140);
    if (!title) throw new Error("A snippet title is required.");
    next.title = title;
  }
  if ("description" in patch) next.description = cleanText(patch.description, 600);
  if ("language" in patch && SNIPPET_LANGUAGES.includes(patch.language)) next.language = patch.language;
  if ("category" in patch) next.category = cleanText(patch.category, 60);
  if ("code" in patch) {
    const code = String(patch.code ?? "").replace(/\s+$/g, "");
    if (!code.trim()) throw new Error("Add the code you want to save.");
    next.code = code;
  }
  if ("tags" in patch) next.tags = parseList(patch.tags);
  if ("projectId" in patch) next.projectId = patch.projectId && exists("projects", patch.projectId) ? patch.projectId : null;
  if ("favorite" in patch) next.favorite = Boolean(patch.favorite);

  await put("snippets", next);
  state.snippets = state.snippets.map((item) => (item.id === id ? next : item));
  await logActivity("snippet.updated", `Snippet updated: “${truncate(next.title, 100)}”`, {
    entityType: "snippet",
    entityId: id,
    projectId: next.projectId,
  });
  emit("snippet", "updated", id);
  return next;
}

export async function toggleSnippetFavorite(id) {
  const current = state.snippets.find((item) => item.id === id);
  if (!current) return null;
  const next = { ...current, favorite: !current.favorite, updatedAt: nowIso() };
  await put("snippets", next);
  state.snippets = state.snippets.map((item) => (item.id === id ? next : item));
  emit("snippet", "updated", id);
  return next;
}

export async function deleteSnippet(id) {
  const current = state.snippets.find((item) => item.id === id);
  if (!current) return;
  await deleteRecord("snippets", id);
  state.snippets = state.snippets.filter((item) => item.id !== id);
  await logActivity("snippet.deleted", `Snippet deleted: “${truncate(current.title, 100)}”`, {
    entityType: "snippet",
    entityId: id,
    projectId: current.projectId || null,
  });
  emit("snippet", "deleted", id);
}

/* --------------------------------------------------------------------------
   Analytics and dashboard selectors
   -------------------------------------------------------------------------- */

export function getStats() {
  const activeProjects = state.projects.filter((item) => item.status === "active").length;
  const completedProjects = state.projects.filter((item) => item.status === "completed").length;
  const learningMinutes = state.sessions.reduce((sum, item) => sum + (Number(item.duration) || 0), 0);
  const skillsPracticed = new Set(state.sessions.map((item) => item.trackId).filter(Boolean)).size;
  const milestonesDone = state.milestones.filter((item) => item.status === "completed").length;
  const milestonesPending = state.milestones.filter((item) => item.status !== "completed").length;
  const objectivesDone = state.objectives.filter((item) => item.done).length;
  const objectivesTotal = state.objectives.length;
  const totalRecords = STORE_NAMES.reduce((sum, name) => sum + state[name].length, 0);

  return {
    projectsTotal: state.projects.length,
    activeProjects,
    completedProjects,
    milestonesDone,
    milestonesPending,
    milestonesTotal: state.milestones.length,
    objectivesDone,
    objectivesTotal,
    notesTotal: state.notes.length,
    journalTotal: state.journal.length,
    devSessions: state.journal.filter((item) => item.type === "session").length,
    learningMinutes,
    learningSessions: state.sessions.length,
    tracksTotal: state.tracks.length,
    skillsPracticed,
    lessonsTotal: state.lessons.length,
    snippetsTotal: state.snippets.length,
    activityTotal: state.activity.length,
    totalRecords,
  };
}

export function getRecentActivity(limit = 8) {
  return state.activity.slice(0, Math.max(0, limit));
}

export function getUpcomingMilestones(limit = 6) {
  return state.milestones
    .filter((item) => item.status !== "completed")
    .map((item) => ({ ...item, project: getProjectRecord(item.projectId) }))
    .sort((a, b) => {
      if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      if (a.dueDate) return -1;
      if (b.dueDate) return 1;
      return String(b.createdAt).localeCompare(String(a.createdAt));
    })
    .slice(0, Math.max(0, limit));
}

export function getKnowledgeTypeCounts() {
  const counts = new Map();
  for (const note of state.notes) {
    counts.set(note.type, (counts.get(note.type) || 0) + 1);
  }
  return NOTE_TYPES.map((type) => ({ ...type, count: counts.get(type.id) || 0 }));
}

export function getJournalTypeCounts() {
  const counts = new Map();
  for (const entry of state.journal) {
    counts.set(entry.type, (counts.get(entry.type) || 0) + 1);
  }
  return JOURNAL_TYPES.map((type) => ({ ...type, count: counts.get(type.id) || 0 }));
}

export function getProjectStatusCounts() {
  const counts = new Map();
  for (const project of state.projects) {
    counts.set(project.status, (counts.get(project.status) || 0) + 1);
  }
  return PROJECT_STATUSES.map((status) => ({ ...status, count: counts.get(status.id) || 0 }));
}

export function getSkillMinutes() {
  return state.tracks
    .map((track) => {
      const stats = getTrackStats(track);
      return { track, minutes: stats?.minutes || 0, sessionCount: stats?.sessionCount || 0 };
    })
    .filter((item) => item.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes);
}

export function getActivityByDay(days = 30) {
  const count = Math.max(1, Math.min(366, Math.round(days)));
  const today = startOfDay(new Date());
  const start = addDays(today, -(count - 1));
  const counts = new Map();
  for (const item of state.activity) {
    const key = dateKey(item.createdAt);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const series = [];
  for (let index = 0; index < count; index += 1) {
    const day = addDays(start, index);
    const key = dateKey(day);
    series.push({
      date: key,
      count: counts.get(key) || 0,
      label: formatDate(day, { month: "short", day: "numeric" }),
    });
  }
  return series;
}

export function getActivityHeatmap(weeks = 14) {
  const totalWeeks = Math.max(1, Math.min(26, Math.round(weeks)));
  const today = startOfDay(new Date());
  const start = addDays(startOfWeek(today, 0), -(totalWeeks - 1) * 7);
  const counts = new Map();
  for (const item of state.activity) {
    const key = dateKey(item.createdAt);
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  const cells = [];
  for (let index = 0; index < totalWeeks * 7; index += 1) {
    const day = addDays(start, index);
    if (day.getTime() > today.getTime()) break;
    const key = dateKey(day);
    const count = counts.get(key) || 0;
    let level = 0;
    if (count >= 7) level = 4;
    else if (count >= 4) level = 3;
    else if (count >= 2) level = 2;
    else if (count >= 1) level = 1;
    cells.push({ date: key, count, level, label: formatDate(day, { month: "short", day: "numeric" }) });
  }
  return cells;
}

export function getLearningByWeek(weeks = 8) {
  const totalWeeks = Math.max(1, Math.min(26, Math.round(weeks)));
  const currentWeekStart = startOfWeek(new Date(), 1);
  const buckets = new Map();
  const series = [];

  for (let offset = totalWeeks - 1; offset >= 0; offset -= 1) {
    const start = addDays(currentWeekStart, -7 * offset);
    const key = dateKey(start);
    const bucket = {
      start: key,
      end: dateKey(addDays(start, 6)),
      label: formatDate(start, { month: "short", day: "numeric" }),
      minutes: 0,
      sessions: 0,
    };
    buckets.set(key, bucket);
    series.push(bucket);
  }

  for (const session of state.sessions) {
    if (!session.date) continue;
    const weekStart = startOfWeek(toDate(session.date), 1);
    const bucket = buckets.get(dateKey(weekStart));
    if (!bucket) continue;
    bucket.minutes += Number(session.duration) || 0;
    bucket.sessions += 1;
  }

  return series;
}

export function getMonthlyJournal(months = 6) {
  const totalMonths = Math.max(1, Math.min(24, Math.round(months)));
  const today = new Date();
  const series = [];
  const lookup = new Map();

  for (let offset = totalMonths - 1; offset >= 0; offset -= 1) {
    const start = new Date(today.getFullYear(), today.getMonth() - offset, 1);
    const key = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}`;
    const bucket = {
      key,
      label: formatDate(start, { month: "short" }),
      fullLabel: formatDate(start, { month: "long", year: "numeric" }),
      count: 0,
    };
    lookup.set(key, bucket);
    series.push(bucket);
  }

  for (const entry of state.journal) {
    const date = toDate(entry.date);
    if (!date) continue;
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const bucket = lookup.get(key);
    if (bucket) bucket.count += 1;
  }

  return series;
}

/* --------------------------------------------------------------------------
   Export, import, reset
   -------------------------------------------------------------------------- */

export function exportData() {
  const data = {};
  for (const name of STORE_NAMES) {
    data[name] = JSON.parse(JSON.stringify(state[name]));
  }
  return {
    app: "Knowledge Nexus",
    schema: 1,
    exportedAt: nowIso(),
    counts: Object.fromEntries(STORE_NAMES.map((name) => [name, data[name].length])),
    data,
  };
}

function summarizeImport(data) {
  const summary = {};
  for (const name of STORE_NAMES) {
    summary[name] = Array.isArray(data?.[name])
      ? data[name].filter((item) => item && typeof item === "object" && typeof item.id === "string" && item.id).length
      : 0;
  }
  return summary;
}

export function validateImportPayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("This file is not a Knowledge Nexus export.");
  }
  const data = payload.data && typeof payload.data === "object" && !Array.isArray(payload.data)
    ? payload.data
    : null;
  if (!data) {
    throw new Error("The export is missing its data section.");
  }
  const known = STORE_NAMES.some((name) => Array.isArray(data[name]));
  if (!known) {
    throw new Error("No Knowledge Nexus records were found in this file.");
  }
  const summary = summarizeImport(data);
  return { data, summary };
}

export async function importData(data, { replace = false } = {}) {
  const normalized = {};
  for (const name of STORE_NAMES) {
    normalized[name] = Array.isArray(data?.[name])
      ? data[name].filter((item) => item && typeof item === "object" && typeof item.id === "string" && item.id)
      : [];
  }

  await writeAllStores(normalized, { replace });

  if (replace) {
    for (const name of STORE_NAMES) state[name] = normalized[name];
  } else {
    for (const name of STORE_NAMES) {
      const merged = new Map(state[name].map((item) => [item.id, item]));
      for (const record of normalized[name]) merged.set(record.id, record);
      state[name] = [...merged.values()];
    }
  }

  sortState();
  const summary = summarizeImport(normalized);
  await logActivity(
    "data.imported",
    `Workspace imported (${replace ? "replace" : "merge"}): ${Object.values(summary).reduce((sum, count) => sum + count, 0)} records`,
    { entityType: "data" }
  );
  emit("data", "imported");
  return summary;
}

export async function clearAllData() {
  await clearAllStores();
  for (const name of STORE_NAMES) state[name] = [];
  emit("data", "cleared");
}

export { formatMinutes };
