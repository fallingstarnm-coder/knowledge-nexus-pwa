/**
 * Data & System — portable backup, import, storage overview, PWA status,
 * and workspace reset controls.
 */

import { STORE_NAMES } from "../db.js";
import {
  getData,
  getStats,
  exportData,
  validateImportPayload,
  importData,
  clearAllData,
} from "../store.js";
import {
  esc,
  icon,
  openModal,
  closeModal,
  confirmDialog,
  toast,
  setBusy,
} from "../ui.js";
import { todayKey, downloadTextFile } from "../utils.js";
import { canInstall, isStandalone, promptInstall } from "../pwa.js";

const STORE_META = {
  projects: { label: "Projects", iconName: "projects", tone: "blue" },
  objectives: { label: "Objectives", iconName: "target", tone: "blue" },
  milestones: { label: "Milestones", iconName: "flag", tone: "violet" },
  notes: { label: "Vault entries", iconName: "vault", tone: "violet" },
  tracks: { label: "Skill tracks", iconName: "learning", tone: "amber" },
  sessions: { label: "Practice sessions", iconName: "terminal", tone: "amber" },
  lessons: { label: "Lessons learned", iconName: "learning", tone: "lime" },
  journal: { label: "Journal entries", iconName: "journal", tone: "pink" },
  snippets: { label: "Snippets", iconName: "code", tone: "lime" },
  activity: { label: "Activity events", iconName: "spark", tone: "cyan" },
};

function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(2)} MB`;
  return `${(value / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function countRows() {
  const data = getData();
  return STORE_NAMES.map((name) => {
    const meta = STORE_META[name] || { label: name, iconName: "data", tone: "gray" };
    const count = Array.isArray(data[name]) ? data[name].length : 0;
    return `
      <div class="data-row">
        <span class="data-row__label tone-${meta.tone}">
          <span class="data-row__icon" aria-hidden="true">${icon(meta.iconName, 12)}</span>
          ${esc(meta.label)}
        </span>
        <span class="data-row__value">${count}</span>
      </div>
    `;
  }).join("");
}

async function refreshRuntime(root) {
  const storageValue = root.querySelector("#data-storage-value");
  const storageSub = root.querySelector("#data-storage-sub");
  const storageFill = root.querySelector("#data-storage-fill");
  const storageNote = root.querySelector("#data-storage-note");
  const swStatus = root.querySelector("#data-sw-status");
  const swNote = root.querySelector("#data-sw-note");
  const networkStatus = root.querySelector("#data-network-status");
  const networkNote = root.querySelector("#data-network-note");

  if (networkStatus) {
    networkStatus.textContent = navigator.onLine ? "Online" : "Offline";
    if (networkNote) networkNote.textContent = navigator.onLine ? "Network reachable" : "Using the local workspace";
  }

  if ("storage" in navigator && typeof navigator.storage.estimate === "function") {
    try {
      const estimate = await navigator.storage.estimate();
      const usage = Number(estimate.usage) || 0;
      const quota = Number(estimate.quota) || 0;
      if (storageValue) storageValue.textContent = formatBytes(usage);
      if (storageSub) {
        const percent = quota > 0 ? (usage / quota) * 100 : 0;
        const percentLabel = percent > 0 && percent < 0.1 ? "<0.1%" : `${percent.toFixed(1)}%`;
        storageSub.textContent = quota > 0
          ? `of ${formatBytes(quota)} browser quota (${percentLabel})`
          : "Browser quota unavailable";
      }
      if (storageFill) {
        const percent = quota > 0 ? Math.min(100, Math.max(0.5, (usage / quota) * 100)) : 0;
        storageFill.style.width = `${percent}%`;
      }
      if (storageNote) {
        storageNote.textContent = usage > 0
          ? `${formatBytes(usage)} stored locally on this device.`
          : "No measurable storage used yet.";
      }
    } catch {
      if (storageValue) storageValue.textContent = "—";
      if (storageSub) storageSub.textContent = "Storage estimate unavailable in this browser";
    }
  } else {
    if (storageValue) storageValue.textContent = "—";
    if (storageSub) storageSub.textContent = "Storage estimate unavailable in this browser";
  }

  if ("serviceWorker" in navigator) {
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration?.active) {
        if (swStatus) swStatus.textContent = "Active";
        if (swNote) swNote.textContent = "App shell and fonts cached for offline use";
      } else if (registration?.installing || registration?.waiting) {
        if (swStatus) swStatus.textContent = "Installing";
        if (swNote) swNote.textContent = "Offline cache is being prepared";
      } else if (registration) {
        if (swStatus) swStatus.textContent = "Registered";
        if (swNote) swNote.textContent = "Waiting for activation";
      } else {
        if (swStatus) swStatus.textContent = "Not registered";
        if (swNote) swNote.textContent = "Service worker is not active in this context";
      }
    } catch {
      if (swStatus) swStatus.textContent = "Unavailable";
    }
  } else {
    if (swStatus) swStatus.textContent = "Unsupported";
    if (swNote) swNote.textContent = "This browser does not expose service workers";
  }
}

function openImportModal({ data, summary, fileName, total }) {
  const rows = STORE_NAMES
    .filter((name) => (summary[name] || 0) > 0)
    .map((name) => {
      const meta = STORE_META[name] || { label: name, iconName: "data", tone: "gray" };
      return `
        <div class="data-row">
          <span class="data-row__label tone-${meta.tone}">
            <span class="data-row__icon" aria-hidden="true">${icon(meta.iconName, 12)}</span>
            ${esc(meta.label)}
          </span>
          <span class="data-row__value">${summary[name]}</span>
        </div>
      `;
    }).join("");

  const body = `
    <p class="confirm-text">“${esc(fileName)}” contains <strong>${total}</strong> valid ${total === 1 ? "record" : "records"} across ${rows ? STORE_NAMES.filter((name) => (summary[name] || 0) > 0).length : 0} ${rows ? "stores" : "stores"}.</p>
    <div class="data-table" style="margin-top: 14px;">${rows}</div>
    <div class="install-note" style="margin-top: 16px;">
      <strong>Merge</strong> keeps every existing record and adds the imported ones, overwriting any record with the same id.<br>
      <strong>Replace everything</strong> clears all modules on this device first, then imports this file. Use this for a clean restore.
    </div>
    <div class="form-error" data-form-error role="alert" style="margin-top: 12px;"></div>
  `;

  const footer = `
    <button class="btn btn--ghost" type="button" data-modal-close>Cancel</button>
    <button class="btn btn--ghost" type="button" data-import-action="merge">Merge into workspace</button>
    <button class="btn btn--danger" type="button" data-import-action="replace">Replace everything</button>
  `;

  return openModal({
    title: "Import workspace data",
    kicker: "Data & System // restore",
    tone: "cyan",
    size: "md",
    body,
    footer,
    onMount(modal) {
      const buttons = [...modal.querySelectorAll("[data-import-action]")];
      const errorBox = modal.querySelector("[data-form-error]");
      const originals = buttons.map((button) => button.innerHTML);
      let processing = false;

      buttons.forEach((button, index) => {
        button.addEventListener("click", async () => {
          if (processing) return;
          processing = true;
          buttons.forEach((item) => { item.disabled = true; });
          button.textContent = "Importing…";
          if (errorBox) errorBox.textContent = "";

          const replace = button.dataset.importAction === "replace";
          try {
            await importData(data, { replace });
            closeModal();
            toast(replace ? "Workspace replaced from the export." : "Export merged into the workspace.");
          } catch (error) {
            processing = false;
            buttons.forEach((item, buttonIndex) => {
              item.disabled = false;
              item.innerHTML = originals[buttonIndex];
            });
            if (errorBox) errorBox.textContent = error.message || "The import could not be completed.";
          }
        });
      });
    },
  });
}

async function handleImportFile(file) {
  if (!file) return;
  if (file.size > 30 * 1024 * 1024) {
    toast("That file is larger than 30 MB. Import a Knowledge Nexus JSON export.", "error");
    return;
  }

  let parsed;
  try {
    const text = await file.text();
    parsed = JSON.parse(text);
  } catch {
    toast("That file is not valid JSON.", "error");
    return;
  }

  try {
    const { data, summary } = validateImportPayload(parsed);
    const total = Object.values(summary).reduce((sum, count) => sum + count, 0);
    openImportModal({ data, summary, fileName: file.name, total });
  } catch (error) {
    toast(error.message || "That file is not a Knowledge Nexus export.", "error");
  }
}

function handleExport() {
  const payload = exportData();
  const filename = `knowledge-nexus-${todayKey()}.json`;
  downloadTextFile(filename, JSON.stringify(payload, null, 2));
  toast(`Exported ${payload.counts ? Object.values(payload.counts).reduce((sum, count) => sum + count, 0) : 0} records to ${filename}.`);
}

export async function render(root) {
  const stats = getStats();
  const standalone = isStandalone();
  const installable = canInstall();
  const modeLabel = standalone ? "Installed" : installable ? "Installable" : "Browser";
  const hasRecords = stats.totalRecords > 0;

  root.innerHTML = `
    <div class="view-head tone-cyan">
      <div class="view-head__copy">
        <span class="eyebrow">Module 08 <span>// データ管理</span></span>
        <h1 class="view-title">Data &amp; <em>System</em></h1>
        <p class="view-sub">Your workspace is portable by design. Export everything as readable JSON, restore or merge an export, inspect local storage, and check the PWA shell — no account or server required.</p>
      </div>
      <div class="view-head__actions">
        <button class="btn btn--primary" type="button" data-action="export-data">${icon("download", 15)} Export workspace</button>
      </div>
    </div>

    <section class="stat-grid" aria-label="Data system summary">
      <article class="stat-card tone-cyan">
        <div class="stat-card__head"><span>Total Records</span><span class="stat-card__icon" aria-hidden="true">${icon("data", 14)}</span></div>
        <div class="stat-card__value">${stats.totalRecords}</div>
        <div class="stat-card__sub">Across ${STORE_NAMES.length} local stores</div>
      </article>
      <article class="stat-card tone-violet">
        <div class="stat-card__head"><span>Storage Used</span><span class="stat-card__icon" aria-hidden="true">${icon("database", 14)}</span></div>
        <div class="stat-card__value" id="data-storage-value">—</div>
        <div class="stat-card__sub" id="data-storage-sub">Calculating local usage…</div>
      </article>
      <article class="stat-card tone-blue">
        <div class="stat-card__head"><span>Export Format</span><span class="stat-card__icon" aria-hidden="true">${icon("download", 14)}</span></div>
        <div class="stat-card__value">JSON</div>
        <div class="stat-card__sub">Schema v1 · portable and human-readable</div>
      </article>
      <article class="stat-card tone-lime">
        <div class="stat-card__head"><span>App Mode</span><span class="stat-card__icon" aria-hidden="true">${icon("install", 14)}</span></div>
        <div class="stat-card__value">${esc(modeLabel)}</div>
        <div class="stat-card__sub">${standalone ? "Running from the home screen" : "Installable Progressive Web App"}</div>
      </article>
    </section>

    <div class="data-grid" style="margin-top: 20px;">
      <div class="stack">
        <section class="panel tone-cyan" aria-labelledby="backup-title">
          <div class="panel__head">
            <div class="panel__title-wrap">
              <span class="panel__icon" aria-hidden="true">${icon("download", 15)}</span>
              <div>
                <h2 class="panel__title" id="backup-title">Export &amp; Import</h2>
                <span class="panel__kicker">Backup, transfer, restore</span>
              </div>
            </div>
          </div>
          <div class="panel__body">
            <p class="confirm-text">Export writes every store — projects, objectives, milestones, notes, tracks, sessions, lessons, journal entries, snippets, and activity — into one JSON file. Keep it wherever you keep backups.</p>
            <div class="data-actions" style="margin-top: 14px;">
              <button class="btn btn--primary" type="button" data-action="export-data">${icon("download", 15)} Export JSON</button>
              <button class="btn btn--ghost" type="button" data-action="choose-import">${icon("upload", 15)} Import from file</button>
            </div>
            <input class="sr-only" id="import-file" type="file" accept="application/json,.json" aria-label="Choose a Knowledge Nexus export file">
            <button class="import-drop" type="button" data-action="choose-import" style="margin-top: 14px;">
              <span class="import-drop__title">${icon("upload", 15)} Choose a previous export</span>
              <span class="import-drop__text">Accepts a Knowledge Nexus .json export. You will choose merge or replace before anything changes.</span>
            </button>
            <p class="field__hint" style="margin-top: 12px;">No automatic upload happens. Files are read only when you pick them, and are written back only when you choose export.</p>
          </div>
        </section>

        <section class="panel tone-violet" aria-labelledby="records-title">
          <div class="panel__head">
            <div class="panel__title-wrap">
              <span class="panel__icon" aria-hidden="true">${icon("database", 15)}</span>
              <div>
                <h2 class="panel__title" id="records-title">Record Map</h2>
                <span class="panel__kicker">${stats.totalRecords} records on this device</span>
              </div>
            </div>
          </div>
          <div class="panel__body">
            <div class="data-table">${countRows()}</div>
          </div>
          <div class="panel__foot">
            <span>IndexedDB database: <span class="mono">knowledge-nexus</span></span>
            <span class="mono">schema v1</span>
          </div>
        </section>

        <section class="panel tone-red" aria-labelledby="clear-title">
          <div class="panel__head">
            <div class="panel__title-wrap">
              <span class="panel__icon" aria-hidden="true">${icon("trash", 15)}</span>
              <div>
                <h2 class="panel__title" id="clear-title">Clear Workspace</h2>
                <span class="panel__kicker">Destructive · export first</span>
              </div>
            </div>
          </div>
          <div class="panel__body">
            <p class="confirm-text">Remove every project, Vault entry, learning record, journal entry, snippet, and activity event from this device. The app remains installed; your data does not.</p>
            <div class="data-actions" style="margin-top: 14px;">
              <button class="btn btn--danger" type="button" data-action="clear-data"${hasRecords ? "" : " disabled"}>${icon("trash", 15)} Clear all local data</button>
            </div>
          </div>
        </section>
      </div>

      <div class="stack">
        <section class="panel tone-amber" aria-labelledby="install-title">
          <div class="panel__head">
            <div class="panel__title-wrap">
              <span class="panel__icon" aria-hidden="true">${icon("install", 15)}</span>
              <div>
                <h2 class="panel__title" id="install-title">Install as an App</h2>
                <span class="panel__kicker">Standalone window · offline shell</span>
              </div>
            </div>
          </div>
          <div class="panel__body">
            ${standalone
              ? `<div class="install-note"><strong>Installed.</strong> Knowledge Nexus is running from your home screen or app window. The interface and local data remain available without a network connection.</div>`
              : installable
                ? `<p class="confirm-text">This browser is ready to install Knowledge Nexus as a standalone app with its own window, icon, and offline cache.</p>
                   <div class="data-actions" style="margin-top: 14px;"><button class="btn btn--primary" type="button" data-action="install-app">${icon("install", 15)} Install Knowledge Nexus</button></div>`
                : `<p class="confirm-text">Installation is handled by your browser. If the install prompt is not offered automatically, use the browser menu.</p>`}
            <div class="install-note" style="margin-top: 14px;">
              <strong>iPhone / iPad:</strong> open in Safari, tap Share, then <em>Add to Home Screen</em>.<br>
              <strong>Windows / macOS Chrome or Edge:</strong> use the install icon in the address bar or the browser's <em>Install app</em> menu item.
            </div>
          </div>
        </section>

        <section class="panel tone-blue" aria-labelledby="runtime-title">
          <div class="panel__head">
            <div class="panel__title-wrap">
              <span class="panel__icon" aria-hidden="true">${icon("shield", 15)}</span>
              <div>
                <h2 class="panel__title" id="runtime-title">Runtime</h2>
                <span class="panel__kicker">Local environment status</span>
              </div>
            </div>
          </div>
          <div class="panel__body">
            <div class="data-table">
              <div class="data-row">
                <span class="data-row__label"><span class="data-row__icon tone-cyan" aria-hidden="true">${icon("globe", 12)}</span>Network</span>
                <span class="data-row__value" id="data-network-status">${navigator.onLine ? "Online" : "Offline"}</span>
              </div>
              <div class="data-row">
                <span class="data-row__label"><span class="data-row__icon tone-lime" aria-hidden="true">${icon("refresh", 12)}</span>Offline shell</span>
                <span class="data-row__value" id="data-sw-status">Checking…</span>
              </div>
              <div class="data-row">
                <span class="data-row__label"><span class="data-row__icon tone-violet" aria-hidden="true">${icon("database", 12)}</span>Persistence</span>
                <span class="data-row__value">IndexedDB</span>
              </div>
              <div class="data-row">
                <span class="data-row__label"><span class="data-row__icon tone-blue" aria-hidden="true">${icon("save", 12)}</span>Data schema</span>
                <span class="data-row__value">v1</span>
              </div>
            </div>
            <p class="field__hint" id="data-sw-note" style="margin-top: 10px;">Checking service worker status…</p>
            <div class="divider"></div>
            <div class="storage-meter" aria-hidden="true"><div class="storage-meter__fill" id="data-storage-fill" style="width: 0%;"></div></div>
            <p class="field__hint" id="data-storage-note" style="margin-top: 8px;">Reading storage estimate…</p>
          </div>
        </section>

        <section class="panel tone-cyan" aria-labelledby="principles-title">
          <div class="panel__head">
            <div class="panel__title-wrap">
              <span class="panel__icon" aria-hidden="true">${icon("shield", 15)}</span>
              <div>
                <h2 class="panel__title" id="principles-title">Data Principles</h2>
                <span class="panel__kicker">How this workspace behaves</span>
              </div>
            </div>
          </div>
          <div class="panel__body">
            <div class="system-list">
              <div class="system-list__item">${icon("check-circle", 15)}<span><strong>Local-first.</strong> Records live in IndexedDB on this device. Nothing leaves it unless you export or import a file yourself.</span></div>
              <div class="system-list__item">${icon("check-circle", 15)}<span><strong>Offline-capable.</strong> The app shell, styles, fonts, and scripts are cached by the service worker so the workspace opens without a connection.</span></div>
              <div class="system-list__item">${icon("check-circle", 15)}<span><strong>Portable.</strong> Every module is included in JSON exports. Import supports merge or full replacement.</span></div>
              <div class="system-list__item">${icon("check-circle", 15)}<span><strong>Extensible.</strong> Records are linked by stable ids and timestamps, leaving room for future sync and AI features without changing existing data.</span></div>
            </div>
          </div>
        </section>
      </div>
    </div>
  `;

  root.onclick = async (event) => {
    const trigger = event.target.closest("[data-action]");
    if (!trigger) return;
    const action = trigger.dataset.action;

    try {
      if (action === "export-data") {
        handleExport();
      } else if (action === "choose-import") {
        const input = root.querySelector("#import-file");
        if (input) {
          input.value = "";
          input.click();
        }
      } else if (action === "clear-data") {
        const confirmed = await confirmDialog({
          title: "Clear all local data?",
          message: "This removes every project, objective, milestone, note, skill track, practice session, lesson, journal entry, snippet, and activity event from this device. Export a backup first if you might want it back.",
          confirmLabel: "Clear everything",
          tone: "red",
        });
        if (confirmed) {
          await clearAllData();
          toast("Workspace cleared. A fresh local core is ready.");
        }
      } else if (action === "install-app") {
        if (standalone) {
          toast("Knowledge Nexus is already running as an installed app.", "info");
          return;
        }
        const outcome = await promptInstall();
        if (outcome === "accepted") toast("Knowledge Nexus installed.");
        else if (outcome === "dismissed") toast("Install prompt dismissed.", "info");
        else toast("Install prompt is not available right now. Use your browser's Install or Add to Home Screen option.", "info");
        render(root);
      }
    } catch (error) {
      toast(error.message || "That action could not be completed.", "error");
    }
  };

  root.onchange = async (event) => {
    if (event.target.id === "import-file") {
      const file = event.target.files && event.target.files[0];
      event.target.value = "";
      if (file) await handleImportFile(file);
    }
  };

  root.oninput = null;
  root.onsubmit = null;

  refreshRuntime(root);
}
