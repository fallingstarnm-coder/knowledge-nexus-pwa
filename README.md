# Knowledge Nexus

**A local-first personal developer headquarters** — projects, knowledge, learning, engineering history, and reusable code in one installable Progressive Web App.

No build step, no framework, no account, no server. Open the app, and everything is stored in IndexedDB on the device.

---

## What is implemented

| Module | Capabilities |
| --- | --- |
| **Command Center** | Welcome state, current development activity, active projects, learning progress, upcoming milestones, recent activity, knowledge matrix, and quick-create actions. Every figure comes from stored records. |
| **Project Laboratory** | Create, edit, filter, search, and delete projects. Each project has a workspace with objectives, milestones, a development log (notes and accomplishments, saved as journal entries linked to the project and editable in place), project intel, connected records, and full history. |
| **Knowledge Vault** | Notes, technical references, concepts, tutorials, research, ideas, and troubleshooting entries. Search, type filters, project filters, tags, categories, pinning, reading and editing. |
| **Learning Intelligence** | Skill tracks (language, framework, concept, tool, skill), self-assessed proficiency, practice sessions, confidence, lessons learned, a practice radar that flags stale or low-confidence subjects, and a practice streak. |
| **Engineering Journal** | Dated entries grouped by month: development sessions, challenges, solutions, architectural decisions, experiments, lessons, and milestones. Filter by type or project. |
| **Snippet Library** | Save code with language, description, category, tags, and project link. Search, filter, favourite, edit, delete, and copy to clipboard. |
| **Code Editor** | Full-page editor for writing and keeping code: language-aware highlighting, line numbers, Tab/Shift-Tab indent, undo/redo, copy, and one-tap save into the Snippet Library. Drafts survive module switches; saved snippets open again from the recent list or a `#/editor/<id>` link. |
| **Analytics** | Actual stored activity only: 30-day activity trend, 8-week learning pulse, 6-month journal rhythm, project mix, Vault composition, skills practiced, journal composition, and a 14-week activity heatmap. |
| **Data & System** | Full JSON export, import with merge or replace, record counts, storage estimate, service-worker status, install instructions, and a guarded workspace reset. |

The interface is dark-first and responsive across iPhone, iPad, and desktop. Mobile uses a five-item bottom navigation bar plus a "More" sheet; tablet uses a compact icon rail; desktop uses the full sidebar.

## Running it

It is a static site. Serve the project folder over HTTPS (or `http://localhost`) so the service worker and install prompt are available.

```bash
# any static server works, for example:
python3 -m http.server 8080
# then open http://localhost:8080
```

Deploying the folder to any HTTPS static host (Cloudflare Pages, Netlify, FreeMilk preview) works as-is. GitHub Pages can also serve it directly from the `main` branch with no build step.

## GitHub Pages

In the repository, open **Settings → Pages → Build and deployment**, set **Source** to **Deploy from a branch**, choose branch **main** and folder **/ (root)**, then save.

The site then lives at:

https://fallingstarnm-coder.github.io/knowledge-nexus-pwa/

No workflow or build step is required. On iPhone or iPad, open that address in Safari, tap **Share → Add to Home Screen**, then launch **Nexus** from the home screen. On Windows or macOS, use the install icon in Chrome or Edge, or install Knowledge Nexus from the in-app Data & System panel when the browser offers it.

## Installing as a PWA

- **iPhone / iPad (Safari):** Share → *Add to Home Screen*.
- **Windows / macOS (Chrome or Edge):** use the install icon in the address bar, or the in-app install button when the browser offers it.
- After the first load, the service worker caches the app shell and local fonts, so the workspace opens offline.
- `manifest.webmanifest` supplies standalone display, theme colour, shortcuts, and SVG icons (including a maskable variant). For public app-store packaging, add PNG renders of `assets/icons/icon.svg` at 192×192 and 512×512 alongside the SVG entries.

## Architecture

```
index.html                  app shell and static chrome
manifest.webmanifest        PWA metadata, icons, shortcuts
sw.js                       cache-first static assets + offline navigation fallback
css/app.css                 design tokens, layout, components, responsive rules
js/
  utils.js                  pure helpers: ids, dates, escaping, file download
  db.js                     generic IndexedDB wrapper and store schema
  store.js                  domain logic, relationships, analytics selectors, export/import
  ui.js                     icons, toasts, modal system, shared HTML builders
  pwa.js                    install prompt lifecycle and service-worker registration
  editor.js                 CodeMirror wrapper: modes per language, shared editor options
  app.js                    hash router, navigation, quick create, command palette, boot
  views/
    shared.js               project cards, selects, timelines, sparklines
    dashboard.js            Command Center
    projects.js             Project Laboratory + project workspace
    vault.js                Knowledge Vault + note reader/editor
    learning.js             Learning Intelligence + track/session/lesson modals
    journal.js              Engineering Journal + entry reader/editor
    snippets.js             Snippet Library + editor + clipboard
    editor.js               Code Editor page (saves into the snippets store)
    analytics.js            derived charts and readouts
    data.js                 export/import, install, runtime, clear
assets/
  fonts/                    locally hosted variable fonts (offline-safe)
  icons/                    application and maskable icons
  vendor/codemirror/        CodeMirror 5.65 (MIT), vendored so it works offline
```

**Separation of concerns:** views only read through `store.js` selectors and write through `store.js` actions. `db.js` is the only file that opens IndexedDB transactions. Styling lives entirely in `css/app.css`. Application routing and global actions live in `js/app.js`.

## Data model

IndexedDB database: `knowledge-nexus` (schema v1). Every record has a stable string `id`, and timestamps are ISO strings.

| Store | Key fields | Relationships |
| --- | --- | --- |
| `projects` | `name`, `tagline`, `description`, `status`, `priority`, `accent`, `stack[]`, `tags[]`, `repository`, `startedAt`, `completedAt` | referenced by everything below |
| `objectives` | `projectId`, `title`, `done`, `completedAt` | → `projects.id` |
| `milestones` | `projectId`, `title`, `dueDate`, `status`, `notes`, `completedAt` | → `projects.id` |
| `notes` | `title`, `type`, `category`, `content`, `tags[]`, `pinned` | → `projects.id` (optional) |
| `tracks` | `name`, `kind`, `proficiency` (1–5), `status`, `notes` | referenced by sessions and lessons |
| `sessions` | `trackId`, `concept`, `duration`, `mode`, `confidence` (1–5), `date`, `notes` | → `tracks.id` |
| `lessons` | `title`, `body` | → `tracks.id`, `projects.id` (optional) |
| `journal` | `title`, `type`, `content`, `date`, `duration`, `tags[]`, `source` (`"project-log"` for Development Log notes) | → `projects.id` (optional) |
| `snippets` | `title`, `description`, `language`, `category`, `code`, `tags[]`, `favorite` | → `projects.id` (optional) |
| `activity` | `type`, `message`, `entityType`, `entityId`, `projectId`, `createdAt` | event stream for timelines and analytics |

The store is append/update-only from the UI's perspective; deleting a project preserves linked notes, journal entries, and snippets by clearing their `projectId`, while project-owned objectives and milestones are removed. Activity events are generated by store actions, so history cannot drift from the data.

### Preparing for sync or AI

- **Sync:** `db.js` exposes `readAllStores` / `writeAllStores`; `store.js` exposes `exportData` / `importData`. A sync adapter can map records by `id` and `updatedAt`, and merge with the existing import path.
- **AI:** selectors such as `getProjectBundle`, `getTrackStats`, `getRecentActivity`, and the per-store getters provide a clean read layer. A future AI feature should call these selectors or add a new store, not reach into the DOM.
- **New modules:** add a store to `STORE_DEFS` (increment `DB_VERSION`), add actions/selectors in `store.js`, and add a view registered in `js/app.js`.

## Export file shape

```json
{
  "app": "Knowledge Nexus",
  "schema": 1,
  "exportedAt": "2026-01-01T00:00:00.000Z",
  "counts": { "projects": 2, "notes": 14 },
  "data": {
    "projects": [],
    "objectives": [],
    "milestones": [],
    "notes": [],
    "tracks": [],
    "sessions": [],
    "lessons": [],
    "journal": [],
    "snippets": [],
    "activity": []
  }
}
```

Import validates that the file is a Knowledge Nexus export with valid records, shows a store-by-store summary, and asks whether to merge or replace all data before changing anything.

## Privacy and offline behaviour

- No analytics, telemetry, external fonts, CDNs, or network calls at runtime.
- Service worker caches the app shell and local font files. Navigations use network-first with a cached shell fallback; static assets are cache-first and refreshed quietly when online.
- All user data stays in IndexedDB on the device until the user exports a file.
- Clearing the workspace is explicit and confirmed; it leaves the app installed and ready for a fresh start.

## Known boundaries in v1

- Single-device, single-user; no sync or accounts yet (by design).
- CodeMirror 5 is vendored under `assets/vendor/codemirror/` and loaded with plain `<script>` tags (no build step). Every vendored file is listed in `sw.js` so the editor works offline; add new mode files there too and bump `CACHE_VERSION`.
- The Code Editor highlights code and edits through CodeMirror's own hidden input, so touch selection, undo and indentation use the editor toolbar on phones rather than the keyboard.
- Vault note content is plain text with preserved whitespace, not a Markdown renderer.
- Snippet and note attachments are not supported; code and text are stored inline.
- The service worker caches the shell; if you change files while developing, bump `CACHE_VERSION` in `sw.js` or hard-reload to see updates.
