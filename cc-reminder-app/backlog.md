# Backlog

Improvements and features discussed earlier but **not implemented yet**. Items are roughly ordered by impact versus effort. Check items off as they are completed and add the commit/PR reference.

For every item, the baseline expectation is:

- `npm run test:unit -- --run` passes
- `npm run type-check` passes
- `npx eslint .` passes
- `npm run build` succeeds

---

## 1. Add edit and delete actions for individual budget transactions

**Why:** Imported and manually added rows can currently only be corrected or removed by replacing the whole statement or clearing it.

**Scope:**

- Add edit and delete actions to the Spending Breakdown table.
- Reuse the Add Transaction dialog in edit mode with the same validation and optional category behavior.
- Add confirmation or undo for row deletion.
- Decide how to identify rows for editing/deleting (transactions currently have no `id`) while keeping CSV import/export and version 1 backups compatible.
- Add store actions and tests; ensure edits persist and flow through CSV export and backups.

**Files:** `src/stores/budget.ts`, `src/budget-view.vue`, `src/types.ts`, `src/lib/validation.ts`, `src/lib/backup.ts`, `src/__tests__/`.

**Done when:** a user can fix or remove a single transaction without clearing or re-importing the statement, with persisted, exported, and backed-up data staying consistent.

---

## 2. Add recurring/duplicate reminders and custom snooze

**Why:** Credit-card bills repeat on a schedule, but every reminder must currently be recreated manually. Snooze is limited to 1 day or 1 week, and there is no quick way to copy an existing reminder.

**Scope:**

- Add optional recurrence (for example weekly or monthly) with clear rules for creating the next due reminder and resetting its notification marker.
- Add a Duplicate action for one-off copies of an existing reminder.
- Add a custom snooze date option alongside the 1 day and 1 week choices.
- Persist any new reminder fields with backward-compatible normalization and backup support.
- Add tests for recurrence, duplication, custom snooze, persistence, and backup round-trips.

**Files:** `src/stores/reminder.ts`, `src/reminder-view.vue`, `src/types.ts`, `src/lib/validation.ts`, `src/lib/backup.ts`, `src/__tests__/`.

**Done when:** repeating bills can be managed without recreating reminders each cycle, and reminders can be snoozed to a chosen date.

---

## 3. Confirm before Load sample data replaces a statement

**Why:** CSV replace and Clear statement require confirmation, but loading sample data replaces an existing statement immediately and silently discards it.

**Scope:**

- Prompt for confirmation when **Load sample data** would replace a non-empty statement.
- Reuse the existing confirmation dialog pattern, keeping sample loading immediate when the statement is empty.
- Show clear success feedback and keep existing filter/status resets.
- Add tests for empty and non-empty statements, cancel, and confirm flows.

**Files:** `src/budget-view.vue`, `src/__tests__/budget-view.spec.ts`.

**Done when:** existing transactions cannot be overwritten by sample data without explicit confirmation.

---

## 4. Add undo or confirmation for reminder deletion

**Why:** Deleting a reminder is immediate and permanent, so an accidental click loses the reminder without recovery.

**Scope:**

- Add a confirmation dialog or an undo snackbar for deleting reminders from upcoming, overdue, or completed lists.
- Preserve accessible dialog/button labeling, focus handling, and live-region announcements where appropriate.
- Add tests for cancel, confirm, and undo behavior as implemented.

**Files:** `src/reminder-view.vue`, `src/stores/reminder.ts`, `src/__tests__/reminder-view.spec.ts`.

**Done when:** a reminder cannot be permanently lost from a single accidental delete action.

---

## 5. Improve CSV import compatibility and duplicate detection

**Why:** The CSV parser currently expects fixed positional columns, strict `YYYY-MM-DD` dates, and numeric amounts. Real bank exports often use different headers, date formats, debit/credit columns, or duplicate rows.

**Scope:**

- Add an optional column-mapping step or header aliases for Date, Description, Amount, Category, and separate debit/credit columns.
- Support common bank date formats while normalizing stored dates to local `YYYY-MM-DD`.
- Detect likely duplicate transactions and surface warnings before the user commits an import.
- Preserve existing strict validation, preview steps, append/replace behavior, parse-warning reporting, and round-trippable CSV export.
- Add parser and view tests for mapped columns, date formats, debit/credit amounts, duplicates, and invalid rows.

**Files:** `src/lib/csv.ts`, `src/budget-view.vue`, `src/stores/budget.ts`, `src/lib/date.ts`, `src/__tests__/`.

**Done when:** common bank CSV exports can be imported without manual preprocessing, and likely duplicates are flagged before committing.

---

## 6. Harden persisted-state recovery

**Why:** The custom `localStorage` deserializers call `JSON.parse` directly, so corrupted or partial stored JSON could throw during hydration. Storage can also be unavailable or full in some browser contexts.

**Scope:**

- Add shared safe read/write helpers that catch invalid JSON and storage failures, fall back to empty state, and avoid crashing app startup.
- Preserve support for legacy `{ reminders: [...] }` / `{ transactions: [...] }` shapes and entry normalization.
- Surface a clear warning or reset option when stored data has to be discarded.
- Add tests for corrupted JSON, legacy shapes, invalid entries, and storage failures.

**Files:** `src/stores/reminder.ts`, `src/stores/budget.ts`, `src/lib/validation.ts`, `src/__tests__/`.

**Done when:** corrupted or unavailable `localStorage` cannot crash hydration, and users can recover cleanly.

---

## 7. Align lint/formatting configuration and CI checks

**Why:** CI runs `npx eslint .` and `format:check` but does not run oxlint, `npm run lint` modifies files, and `.prettierrc` / `.prettierrc.json` contain conflicting settings (with `.prettierrc` currently taking precedence).

**Scope:**

- Consolidate the duplicate Prettier configs into one authoritative configuration (semicolons, single quotes, 2-space indentation, no tabs).
- Add a non-mutating `lint:check` script that runs both oxlint and ESLint.
- Run the non-mutating lint check and format check in CI, and update contributor docs to match.
- Optionally add one combined verification script for the full local check set.

**Files:** `package.json`, `.prettierrc`, `.prettierrc.json`, `eslint.config.ts`, `.oxlintrc.json`, `.github/workflows/ci.yml` (repository root), `README.md`, `AGENT.MD`.

**Done when:** formatting/lint configuration has a single source of truth and local checks match CI, including oxlint.

---

## 8. Add end-to-end smoke tests

**Why:** Unit and component tests cover most logic, but there are no real-browser tests for tab navigation, dialogs, CSV upload/download, backup restore, or lazy chunk loading.

**Scope:**

- Add Playwright configuration and an `e2e` script for the app.
- Cover key smoke flows: add/complete/snooze a reminder, CSV preview and append/replace, filters, manual transaction entry, and backup export/import.
- Use accessible role/label selectors and avoid timing-sensitive sleeps.
- Run the smoke suite in CI against a production preview build.

**Files:** `package.json`, Playwright config and test files, `.github/workflows/ci.yml` (repository root), `README.md`, `AGENT.MD`.

**Done when:** core user flows pass in a real browser locally and in CI.

---

## 9. Add transaction table sorting and large-statement handling

**Why:** The breakdown table always follows CSV order, and large statements render every row at once, which can become difficult to review or slow to render.

**Scope:**

- Add sortable Date, Description, Amount, and Category columns with accessible header controls and direction indicators.
- Add pagination or virtualization for large transaction tables.
- Keep sorting/pagination scoped to the table while filters, chart, and totals continue to derive from the full filtered set unless intentionally changed.
- Add tests for sort direction, ties, filter interactions, and page boundaries.

**Files:** `src/budget-view.vue`, `src/stores/budget.ts`, `src/__tests__/budget-view.spec.ts`.

**Done when:** users can reorder transactions by column and browse large statements comfortably.

---

## 10. Make currency configurable

**Why:** `formatCurrency` is locale-aware but hard-codes USD, which limits use for non-US statements.

**Scope:**

- Add a persisted currency preference (defaulting to USD to preserve current behavior) and pass it through `Intl.NumberFormat`.
- Update all amount displays and dialogs, including previews, chart labels, totals, and transaction table rows.
- Keep CSV amounts as plain numbers and backups backward-compatible.
- Add tests for formatting and persistence, and document the setting.

**Files:** `src/lib/format.ts`, `src/stores/budget.ts`, `src/budget-view.vue`, `src/components/SpendingChart.vue`, `src/__tests__/`.

**Done when:** displayed currency can be changed without altering stored numeric amounts or breaking existing data.

---

## 11. Allow exporting the filtered CSV view

**Why:** **Download CSV** always exports the full statement, which keeps exports complete, but users may also want a file containing only the rows matching their active filters.

**Scope:**

- Keep the full-statement export available, and add an option to export only the currently filtered rows when filters are active.
- Make the scope explicit in the button/menu labels and use a distinct filename such as `budget-filtered.csv`.
- Keep the standard CSV format so filtered exports can be re-imported, and disable/hide filtered export when no rows match.
- Add tests for full versus filtered exports and document the behavior.

**Files:** `src/budget-view.vue`, `src/lib/csv.ts`, `src/__tests__/budget-view.spec.ts`, `README.md`.

**Done when:** users can export either the complete statement or just the filtered result, with clear labels and round-trippable output.

---

## Completed (for reference)

These were discussed earlier and are already implemented:

- Refreshed `README.md` and `AGENT.MD` to cover the current features, architecture, scripts, data storage keys, CSV/backup formats, browser support, accessibility conventions, and CI/formatting/test expectations.
- Added loading and timeout/error fallbacks for the lazy-loaded Budget view, with a live loading status, a friendly retry panel, and an injected retry action that restarts the failed chunk load.
- Added an accessibility and keyboard pass: the reminder dialog now uses `v-form` with field rules and inline validation, dialogs have labelled headings, decorative icons are hidden from screen readers, status/error messages use `aria-live` regions for import progress and success/failure feedback, and headings/contrast were reviewed across the views.
- Added CSV import preview with valid/invalid row counts and per-line parse errors, an append/replace choice, a confirmation dialog before replacing a non-empty statement, and kept parse warnings separate from file-read errors.
- Added manual budget transaction entry through an Add transaction dialog with shared amount/date validation, optional categories, filter reset so the new entry is visible, and persistence/export/backup support.
- Added a Backup tab that exports reminders and budget transactions as a versioned JSON file (version 1), validates imported backups with the shared persisted-state normalization helpers, rejects malformed files or entries safely, and requires confirmation before replacing current data.
- Added reminder editing through the shared reminder dialog and one-day/one-week snoozing actions that preserve reminder identity and completion state, reset due-notification markers when rescheduled, and use today as the snooze base for overdue reminders.
- Added budget description search, category, and date-range filters that narrow the table, chart, category totals, and spending summary; filters are clearable, show an empty state when nothing matches, and never mutate or persist changes to the loaded transactions.
- Pressing Enter in the add-reminder dialog now submits the form with the same validation as the Add button, while ignoring closed dialogs and dialog buttons; the description field is focused whenever the dialog opens, focus returns to the Add Reminder button after closing, and newly added reminders briefly highlight with a border-color blink animation.
- Added an accessible SVG donut spending chart with a legend, matching category totals, and empty/non-positive fallbacks; it ships in the lazy-loaded Budget chunk without adding a chart library.
- Added due-date browser notifications with explicit permission opt-in, once-per-due-date persistence, and graceful denied/unsupported states.
- Upgraded Vite to 8.4.4 and refreshed semver-compatible dependencies; `npm audit --omit=dev` reports 0 vulnerabilities. Remaining audit findings are moderate dev-only transitive advisories through `@vue/test-utils`.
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
