/**
 * Shared pure helpers: identifiers, dates, text, and formatting.
 * Nothing here touches the DOM, IndexedDB, or application state.
 */

export function uid() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function nowIso() {
  return new Date().toISOString();
}

export function clamp(value, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return min;
  return Math.min(max, Math.max(min, number));
}

export function cleanText(value, maxLength = 0) {
  let text = String(value ?? "").trim();
  if (maxLength > 0 && text.length > maxLength) {
    text = text.slice(0, maxLength).trimEnd();
  }
  return text;
}

export function truncate(text, maxLength = 160) {
  const value = String(text ?? "").replace(/\s+/g, " ").trim();
  if (value.length <= maxLength) return value;
  return `${value.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function parseList(value) {
  const input = Array.isArray(value) ? value : String(value ?? "").split(/[,\n]/);
  const seen = new Set();
  const result = [];
  for (const raw of input) {
    const item = String(raw ?? "").trim();
    if (!item) continue;
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

/* --------------------------------------------------------------------------
   Date helpers — all calendar keys are local-time YYYY-MM-DD strings
   -------------------------------------------------------------------------- */

export function toDate(value) {
  if (value instanceof Date) return new Date(value.getTime());
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day);
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function startOfDay(value) {
  const date = toDate(value) || new Date();
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(value, amount) {
  const date = startOfDay(value);
  date.setDate(date.getDate() + amount);
  return date;
}

export function dateKey(value) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = toDate(value);
  if (!date) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function todayKey() {
  return dateKey(new Date());
}

export function startOfWeek(value = new Date(), weekStartsOn = 0) {
  const date = startOfDay(value);
  const difference = (date.getDay() - weekStartsOn + 7) % 7;
  return addDays(date, -difference);
}

export function monthKey(value) {
  const date = toDate(value);
  if (!date) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function daysUntil(value) {
  if (!value) return null;
  const target = startOfDay(value);
  const today = startOfDay(new Date());
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

export function daysSince(value) {
  if (!value) return null;
  const target = startOfDay(value);
  const today = startOfDay(new Date());
  return Math.round((today.getTime() - target.getTime()) / 86400000);
}

export function formatDate(value, options = null) {
  if (!value) return "—";
  const date = toDate(value);
  if (!date) return "—";
  const settings = options && Object.keys(options).length
    ? { ...options }
    : { month: "short", day: "numeric", year: "numeric" };
  try {
    return new Intl.DateTimeFormat("en-US", settings).format(date);
  } catch {
    return date.toDateString();
  }
}

export function formatDateTime(value, options = {}) {
  if (!value) return "—";
  const date = toDate(value);
  if (!date) return "—";
  const settings = {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    ...options,
  };
  try {
    return new Intl.DateTimeFormat("en-US", settings).format(date);
  } catch {
    return date.toLocaleString();
  }
}

export function relativeTime(value) {
  if (!value) return "—";
  const date = toDate(value);
  if (!date) return "—";
  const seconds = Math.round((Date.now() - date.getTime()) / 1000);

  if (seconds < 0) {
    const future = Math.abs(seconds);
    if (future < 3600) return `in ${Math.max(1, Math.floor(future / 60))}m`;
    if (future < 86400) return `in ${Math.floor(future / 3600)}h`;
    return formatDate(date, { month: "short", day: "numeric" });
  }

  if (seconds < 45) return "just now";
  if (seconds < 3600) return `${Math.max(1, Math.floor(seconds / 60))}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  const options = { month: "short", day: "numeric" };
  if (date.getFullYear() !== new Date().getFullYear()) options.year = "numeric";
  return formatDate(date, options);
}

export function formatMinutes(totalMinutes) {
  const minutes = Math.max(0, Math.round(Number(totalMinutes) || 0));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

export function pluralize(count, singular, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function greeting() {
  const hour = new Date().getHours();
  if (hour < 5) return "Still at the terminal";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function debounce(fn, delay = 180) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

export function downloadTextFile(filename, content, mime = "application/json") {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
