# Backlog

Improvements and features discussed earlier but **not implemented yet**. Items are roughly ordered by impact versus effort. Check items off as they are completed and add the commit/PR reference.

For every item, the baseline expectation is:

- `npm run test:unit -- --run` passes
- `npm run type-check` passes
- `npx eslint .` passes
- `npm run build` succeeds

---

## 1. Patch Vite and refresh dependencies

**Why:** `npm audit --omit=dev` currently reports a critical Vite advisory (GHSA-p4f5-76q4-ffq7) affecting `8.3.0`–`8.3.6`; the project is on `8.3.4`. A patched release is available. Several direct dependencies are also behind their latest compatible versions.

**Scope:**

- Upgrade Vite to a patched release (`>=8.3.7`, preferably the latest `8.x`).
- Run `npm audit` and `npm outdated`, then update other compatible direct dependencies.
- Confirm no new audit findings remain for production dependencies.

**Files:** `package.json`, `package-lock.json`.

**Done when:** the critical advisory is gone and install, tests, type-check, lint, format check, and build still pass.

---

## 2. Add due-date notifications

**Why:** The app is called a reminder app, but it only shows reminders when opened. There is no browser notification when a bill becomes due.

**Scope:**

- Request Notification permission from an explicit user action.
- Notify once when an open reminder becomes due while the app is open.
- Persist a `lastNotifiedAt`/`notifiedOn` value so reopening the app does not spam notifications.
- Handle denied/unsupported permissions with a clear status message.
- Document the limitation that notifications require the app to be open unless a service worker is added later.

**Files:** `src/stores/reminder.ts`, `src/reminder-view.vue`, `src/types.ts`, tests.

**Done when:** due reminders produce at most one notification per due date and unsupported browsers fail gracefully.

---

## 3. Add a spending chart

**Why:** The app’s purpose mentions a spending pie chart, but the budget view currently shows only chips and a category list.

**Scope:**

- Render category totals as a pie/doughnut chart with accessible labels and values.
- Keep the existing chips/list as a fallback or detailed view.
- Avoid loading the chart library until the Budget tab is opened.

**Files:** `src/budget-view.vue`, `package.json`, tests.

**Done when:** the chart reflects the same category totals as the existing summary and renders correctly on an empty statement.

---

## 4. Add budget filters and date ranges

**Why:** Imported statements can contain months of transactions, but the table and totals currently show everything with no way to narrow the view.

**Scope:**

- Add a date-range filter and category filter for the transaction table and totals.
- Add a description search field.
- Make the active filters clearable and show an empty state when nothing matches.
- Keep imported data unchanged when filters are applied.

**Files:** `src/budget-view.vue`, `src/stores/budget.ts`, tests.

**Done when:** users can narrow the displayed statement without altering the persisted data.

---

## 5. Add reminder editing and snoozing

**Why:** Reminders can be added, completed, reopened, and deleted, but changing a due date or description requires deleting and recreating the reminder.

**Scope:**

- Reuse the reminder dialog for editing an existing reminder.
- Add a “Snooze” action that moves the due date forward by a preset interval (e.g. one day/week).
- Keep validation consistent between add and edit flows.
- Add component and store tests for both actions.

**Files:** `src/reminder-view.vue`, `src/stores/reminder.ts`, tests.

**Done when:** reminders can be edited and snoozed without losing their identity or completion state.

---

## 6. Add backup export and import

**Why:** Reminders and budget data live only in `localStorage`. Clearing browser data or switching devices loses everything.

**Scope:**

- Export both stores to a single JSON backup file.
- Import a backup with schema validation and a clear confirmation before replacing current data.
- Reuse the persisted-state validation helpers so malformed backups are rejected safely.
- Include a version field for future migrations.

**Files:** `src/App.vue` or a new settings view, `src/lib/backup.ts`, store tests.

**Done when:** a user can export, clear, and restore reminders and transactions without data corruption.

---

## 7. Improve CSV import with preview and merge/replace choice

**Why:** Importing a CSV currently replaces the entire statement immediately. A mistaken file selection can overwrite existing data, and there is no preview before committing.

**Scope:**

- Parse the selected file into a preview with valid/invalid row counts.
- Let the user choose between replacing and appending to the current statement.
- Confirm before replacing a non-empty statement.
- Keep parse errors separate from file-read errors.

**Files:** `src/budget-view.vue`, `src/stores/budget.ts`, tests.

**Done when:** users can inspect an import and cannot accidentally overwrite data without confirmation.

---

## 8. Accessibility and keyboard pass

**Why:** Most controls have labels, but dialogs and status messages still need stronger keyboard and screen-reader behavior.

**Scope:**

- Use `v-form`/rules for the reminder dialog and submit on Enter.
- Move focus into the dialog on open and restore it on close.
- Add `aria-live` status regions for import progress and success/failure messages.
- Review tab order, headings, and contrast in both views.

**Files:** `src/reminder-view.vue`, `src/budget-view.vue`, `src/App.vue`.

**Done when:** the main add/edit/import flows are usable with a keyboard and announced correctly by a screen reader.

---

## 9. Add a loading/error fallback for the lazy budget view

**Why:** `BudgetView` is lazy-loaded, but there is no loading or failure UI if its chunk is slow or fails to download.

**Scope:**

- Provide `loadingComponent`, `errorComponent`, and a timeout to `defineAsyncComponent`.
- Add a retry action for failed chunk loads.
- Keep the initial reminder tab unaffected.

**Files:** `src/App.vue`, new small components if needed.

**Done when:** slow or failed Budget-tab loads show clear feedback instead of a blank panel.

---

## 10. Refresh the README and AGENT documentation

**Why:** `README.md` is still the generic Vite starter, and `AGENT.MD` references outdated details such as the MDI font, Chart.js, and lightly used Pinia.

**Scope:**

- Document the app’s features, scripts, data storage keys, CSV format, and browser support.
- Update `AGENT.MD` to match the current architecture and file layout.
- Include the CI and formatting/test expectations.

**Files:** `README.md`, `AGENT.MD`.

**Done when:** a new contributor can understand and run the app from the docs alone.

---

## Completed (for reference)

These were discussed earlier and are already implemented:

- Generated new reminder IDs with `crypto.randomUUID()` and kept a timestamp fallback.
- Expanded component coverage for reminder add/validate/escape/delete flows and CSV download.
- Sorted category totals by amount descending so the highest spend appears first.
- Formatted all displayed budget amounts with a shared locale-aware `Intl.NumberFormat` USD formatter.
- Validated persisted budget and reminder state shapes, dropping malformed entries so totals stay finite and reminder dates stay valid.
- Added a `cc-reminder-app` CI job running install, ESLint, Prettier check, type-check, unit tests, and build.
- Replaced `@mdi/font` with tree-shaken `@mdi/js` SVG icons (`mdi-svg` icon set); build no longer emits icon font files.
- CSV import loading indicator, file-type and 5 MB size checks, FileReader error/abort feedback, input reset, and separate file-read vs parse errors.
- Day-rollover reactivity for upcoming/overdue reminders (interval, focus, visibility).
- Local-date default for the reminder due date (UTC bug fixed).
- `Ctrl+N` shortcut suppresses the browser default; uppercase `N` supported.
- Completed/paid reminders with reopen support.
- Removed redundant Vuetify component imports (rely on auto-import).
- Removed the duplicate MDI CDN stylesheet and set `<html lang="en">`.
- Wired the home button to scroll back to the top.
- Tab navigation with a lazily loaded budget view.
- Persisted budget store with hydration and legacy shape support.
- Budget starts empty; explicit “Load sample data”.
- “Clear statement” flow with confirmation.
- Uncategorized transactions included in category totals.
- All invalid CSV rows reported with per-line errors and a skipped-row summary.
- Strict CSV date/amount validation and symmetric CSV export.
- Removed the artificial 500 ms sample-loading delay.
- Reminder persistence/migration and budget totals consistency.
- Added Prettier config with `format` / `format:check` scripts and normalized `src/`.
- Dead code and unused dependency cleanup.
