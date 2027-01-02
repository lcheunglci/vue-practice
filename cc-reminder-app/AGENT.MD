# CC Reminder & Budget App — Contributor and Agent Guide

Vue 3 + TypeScript + Vite single-page app for credit-card bill due-date reminders, CSV bank-statement budgeting, and versioned JSON backup/restore. Everything runs client-side and persists to `localStorage`; there is no backend, router, or server-side data store.

## Purpose

- Track credit-card bill due dates as reminders, with editing, completion, snoozing, and optional browser notifications.
- Import, preview, filter, manually extend, and export spending transactions from CSV statements.
- Visualize spending by category with an accessible custom SVG donut chart and sorted category totals.
- Export and restore both data stores in one validated, versioned JSON backup.

## Stack

- Vue 3 (`<script setup lang="ts">`) + TypeScript + Vite 8
- Vuetify 3 with `vite-plugin-vuetify` auto-import and tree-shaken `@mdi/js` SVG icons (`mdi-svg` icon set; no icon font, no CDN stylesheet)
- Pinia 4 + `pinia-plugin-persistedstate` 4 for `localStorage` persistence
- Papa Parse 5 for CSV parsing and unparsing
- Accessible custom SVG donut chart in `src/components/SpendingChart.vue` (no Chart.js or other chart library)
- Vitest 4 + `jsdom` + `@vue/test-utils`; ESLint 10 + oxlint; Prettier 3.9
- No `vue-router`; `src/App.vue` switches tabs with Vuetify `v-tabs` / `v-window`

## Commands and verification

```sh
npm install
npm run dev                 # Vite dev server (normally http://localhost:5173)
npm run build               # type-check + production build
npm run preview             # preview dist/
npm run test:unit -- --run  # one-shot unit test run
npm run type-check          # vue-tsc --build
npx eslint .                # non-mutating ESLint check
npm run format:check        # Prettier check for src/
npm run lint                # oxlint + ESLint with --fix (modifies files)
npm run format              # Prettier write for src/ (modifies files)
```

Before finishing any change, ensure all of the following pass:

```sh
npm run test:unit -- --run
npm run type-check
npx eslint .
npm run format:check
npm run build
```

### CI expectations

The repository-level workflow `.github/workflows/ci.yml` defines the `cc-reminder-app` job (Node 22, working directory `cc-reminder-app`) for pushes to `main` and pull requests. It runs:

1. `npm ci`
2. `npx eslint .`
3. `npm run format:check`
4. `npm run type-check`
5. `npm run test:unit -- --run`
6. `npm run build`

### Formatting conventions

- Prettier resolves `.prettierrc` first: semicolons, single quotes, spaces, 2-space indentation, no tabs. `.prettierrc.json` also exists in the directory but is shadowed by `.prettierrc`; treat `.prettierrc` as authoritative unless intentionally consolidating config.
- `.editorconfig` sets UTF-8, LF line endings, final newlines, trimmed trailing whitespace, and a 100-character max line length for source files.
- `format` and `format:check` only cover `src/`, not repository configuration or Markdown docs.

## Architecture and files

```text
index.html                    HTML shell; lang="en", mounts #app
src/main.ts                   Creates Pinia (with persistedstate) and Vuetify (light theme, SVG icon aliases), mounts App
src/App.vue                   App bar, Reminders/Budget/Backup tabs, lazy BudgetView with loading/error/retry
src/reminder-view.vue         Upcoming/overdue/completed lists, add/edit dialog, keyboard shortcuts, notification UI
src/budget-view.vue           Summary cards, filters, chart/chips/categories, CSV upload + preview, manual entry, table, dialogs
src/backup-view.vue           Backup export, import validation, restore confirmation and status
src/types.ts                  Shared Reminder and Transaction interfaces
src/components/SpendingChart.vue      Custom accessible SVG donut chart with legend
src/components/BudgetLoading.vue      Loading fallback for the lazy Budget chunk
src/components/BudgetLoadError.vue    Error/timeout fallback with Retry action
src/stores/reminder.ts        Reminder state, derived lists, day rollover, notifications, persistence
src/stores/budget.ts          Transaction state, filters, derived spending totals, CSV import, persistence
src/lib/csv.ts                Papa Parse wrapper, row validation, error summary, CSV export, category aggregation
src/lib/backup.ts             Versioned backup creation, serialization, validation/parsing (version 1)
src/lib/validation.ts         Shared persisted-state/backup normalization for reminders and transactions
src/lib/date.ts               Local YYYY-MM-DD helpers (toDateKey, isValidDateKey, addDaysToDateKey)
src/lib/format.ts             Locale-aware USD currency formatter (Intl.NumberFormat)
src/lib/icons.ts              Tree-shaken @mdi/js icon aliases
src/lib/budgetLoader.ts       InjectionKey used to retry the lazy Budget chunk load
src/__tests__/                Vitest specs and jsdom setup stubs
```

Other relevant files:

- `eslint.config.ts` — flat ESLint config using Vue, TypeScript, Vitest, oxlint bridge, and Prettier formatting skip.
- `.oxlintrc.json` — correctness-oriented oxlint rules for browser ESLint/TypeScript/Vue/Vitest code.
- `vite.config.ts` — Vue, JSX, Vue DevTools, Vuetify auto-import, and `@` alias to `src/`.
- `vitest.config.ts` — merges Vite config, uses `jsdom`, setup file, inlines Vuetify for tests.
- `backlog.md` — prioritized improvement list and completed history.
- `README.md` — user-facing features, formats, scripts, storage, and browser support.

## Behavior and invariants

### Reminders (`src/stores/reminder.ts`, `src/reminder-view.vue`)

- Reminder dates are local `YYYY-MM-DD` keys. Use the helpers in `src/lib/date.ts`; never derive these keys from UTC (`toISOString`) or slice timestamps for local dates.
- Derived lists:
  - `upcomingReminders`: open reminders with `today <= date <= today + 7 days`, sorted by date ascending.
  - `overdueReminders`: open reminders with `date < today`, sorted by date ascending.
  - `completedReminders`: reminders with `completedAt`, sorted by completion timestamp descending.
- Day rollover is reactive: `checkDueReminders()` runs on mount, window focus, visible-tab changes, and a 60-second interval. Store listeners/timer are cleaned up with `onScopeDispose`.
- `addReminder` generates IDs with `crypto.randomUUID()` when available, otherwise a timestamp fallback. It accepts a `ReminderRecurrence` (`'none' | 'weekly' | 'monthly'`, default `'none'`) and rejects invalid values.
- `updateReminder` trims the description, preserves `id`, `createdAt`, and `completedAt`, and clears `notifiedOn` only when the due date changes. Passing a recurrence updates it; omitting it preserves the existing recurrence. Invalid recurrences throw.
- `duplicateReminder(id)` creates a new open copy with the same date, description, and recurrence, a fresh ID/`createdAt`, and `completedAt`/`notifiedOn` cleared. It returns `null` for a missing ID.
- Deleting from upcoming, overdue, or completed lists opens a confirmation dialog identifying the reminder's description and due date. Confirming calls `deleteReminder(id)`; cancelling leaves the reminder unchanged and returns focus to the delete button (or to Add Reminder if the delete button is gone after confirming). `Escape` closes the dialog.
- `completeReminder(id)` marks an open reminder complete and returns the newly created next occurrence for recurring reminders (or `null`). Weekly advances 7 days; monthly advances one calendar month via `addMonthsToDateKey`, clamping month-end dates to the last day of the target month. The completed occurrence stays in history; the next occurrence has a new ID, no completion/notification markers, and keeps the recurrence. Completing an already-completed reminder does nothing.
- `snoozeReminder(id, days)` accepts positive integers (the UI offers 1 day and 1 week). It bases the new date on `max(today, due date)`, so overdue reminders move from today while future reminders move forward from their due date, and resets `notifiedOn`.
- `snoozeReminderToDate(id, dueDate)` moves a reminder to an explicitly chosen valid due date and resets `notifiedOn`. The UI's custom snooze dialog defaults to one day after `max(today, due date)`; invalid dates throw and missing IDs return `null`.
- Notifications are opt-in via `requestNotificationPermission()`. `notifyDueReminders()` only runs when permission is `granted`, only notifies open reminders due today or overdue, and uses `notifiedOn` to send at most once per due date. Unsupported and error states are surfaced without breaking the app.
- The add/edit dialog uses `v-form` rules plus synchronous `descriptionError`/`dueDateError` refs bound to `error-messages` so feedback is immediate. The native Repeat `<select>` (`#reminder-recurrence`) maps to `reminder.recurrence`; keep validation refs and recurrence options in sync if either changes.
- Shortcuts and focus:
  - Global `Ctrl+N` opens the add dialog and suppresses the browser default.
  - `Escape` closes the dialog when open.
  - `Enter` submits from form fields, ignoring composing IME input, buttons, links, textareas, and contenteditable elements.
  - Description receives focus on open; focus returns to the Add Reminder button after closing.
  - New/edited/duplicated/snoozed reminders and newly generated recurring occurrences highlight for 1.5 seconds; the animation is disabled under `prefers-reduced-motion`.
  - Upcoming, overdue, and completed rows show a repeats label for recurring reminders. Every open/completed row has a Duplicate action, and open rows have a Snooze menu with 1 day, 1 week, and **Snooze to date...** (opens a validated dialog).

### Budget (`src/stores/budget.ts`, `src/budget-view.vue`)

- `transactions` is the single source of truth. The summary cards, donut chart, category chips/list, and transaction table all derive from `filteredTransactions`, so they cannot disagree when filters or skipped CSV rows exist.
- Transactions have no persisted `id`; edit and delete actions match the current row object reference in `transactions`. Keep that identity model unless intentionally migrating CSV, persistence, and backup formats together.
  - `updateTransaction(original, next)` finds the matching row, validates/trims through the same helper as `addTransaction`, replaces the row in place (preserving order), resets filters so the edited row remains visible, and returns the normalized transaction or `null` if the row is stale.
  - `deleteTransaction(transaction)` removes only the matching row, returns `false` when the row is no longer present, and leaves active filters alone.
- The Add Transaction dialog doubles as the edit dialog. `editingTransaction` controls the Add/Edit heading and Add/Save button; editing pre-fills the raw amount as text, and both flows share the existing validation, `Enter` submission, focus handling, and live error alert. Delete works from row action buttons in the Spending Breakdown table and opens a confirmation dialog identifying the transaction; focus and headings follow the existing dialog conventions.
- Filters:
  - `descriptionFilter`: trimmed, case-insensitive substring match.
  - `categoryFilter`: exact category match, with blank categories mapped to `Uncategorized`.
  - `startDateFilter` / `endDateFilter`: inclusive `YYYY-MM-DD` bounds.
  - Filters are transient (not persisted). `importParsed`, `addTransaction`, `replaceTransactions`, and `clear` reset them. `addTransaction` resets filters so the new entry is visible.
- `spendingCategories` uses `aggregateByCategory`, which includes every row and buckets blank/whitespace categories under `UNCATEGORIZED_CATEGORY` (`Uncategorized`). `spendingEntries` sorts category totals by amount descending. `totalSpending` and `categoryCount` derive from the filtered set.
- The SVG chart displays only categories with positive amounts and shows a note when non-positive entries exist; the category list still shows all totals. Currency display goes through `src/lib/format.ts` (locale-aware USD).
- Manual entry validates a non-empty description, valid date, and strict amount using `parseAmountText`; category is optional and trimmed. The form error is shown in an `aria-live` alert, and `Enter` submits from fields.
- CSV import:
  - `parseCSV` uses Papa Parse (`header: false`, greedy empty-line skipping) and enforces at least 3 columns, valid dates, and strict numeric amounts (no currency symbols or thousands separators). Quoted fields, commas, quotes, and CRLF/LF are supported.
  - Header rows are detected from alias columns (`Date`/`Transaction Date`/`Posted Date`/etc., description aliases such as `Memo`/`Merchant`/`Payee`, `Amount`, `Category`, and `Debit`/`Credit` aliases) in any order, or by the legacy rule that the first cell contains `date`. Headerless files keep the positional `Date,Description,Amount,Category` mapping.
  - Separate debit/credit columns normalize debits to positive spending amounts and credits to negative refund/income amounts; rows with both non-zero columns or blank/invalid values are skipped with an amount error.
  - `parseDateText` in `src/lib/date.ts` normalizes common bank formats (`YYYY-MM-DD`, slash/dot variants, `YYYYMMDD`, month-first/day-first numeric dates with month-first ambiguous default, and month-name formats) to local `YYYY-MM-DD`; impossible dates are rejected.
  - Parse results are `{ data, errors, warnings }`: valid row objects, line-numbered skipped-row errors, and duplicate warnings. Structural quote errors are surfaced; delimiter warnings are ignored because column validation catches bad input.
  - Duplicate warnings compare normalized date, description, and amount within the file and against `options.existingTransactions`. The view passes the current statement when reading a file and shows duplicate warnings in the preview without blocking commit.
  - `importParsed(result, 'append' | 'replace')` commits valid rows and replaces `csvErrors` with the import's parse warnings (duplicate warnings are preview-only). `loadFromText` is the replace path used by sample data.
  - The view previews the first 5 valid rows, valid/invalid counts, duplicate warnings, and all parse issues. **Append** keeps existing rows; **Replace** swaps the statement and requires a confirmation dialog when the current statement is non-empty. Imports with zero valid rows are disabled.
  - File-level checks reject non-`.csv` names and files over 5 MB. FileReader `error`/`abort` messages stay in `importError`, separate from parse warnings in `csvErrors`.
- Loading sample data replaces the statement through `loadFromText`, shows a success status with the loaded count, and resets filters, parse warnings, and transient errors. When the current statement is non-empty, the view opens the `Load sample data?` confirmation dialog first; when it is empty, loading is immediate.
- `downloadCSV` exports the complete `csvData` (ignoring active filters) as `budget.csv` with header `Date,Description,Amount,Category`, LF newlines, and Papa Parse quoting. The output round-trips through `parseCSV`.
- Clearing the statement requires confirmation and resets data, warnings, filters, and status messages.

### Backup (`src/lib/backup.ts`, `src/backup-view.vue`)

- Backup schema version is `BACKUP_VERSION = 1` with shape `{ version, exportedAt, reminders, transactions }`. Increment the version and update parsing/tests if the persisted shape changes incompatibly.
- `serializeBackup` writes pretty-printed JSON; the UI downloads it as `cc-reminder-budget-backup-YYYY-MM-DD.json`.
- `parseBackup` is strict and all-or-nothing: it rejects empty text, invalid JSON, non-object roots, missing/non-integer/unsupported versions, non-array `reminders`/`transactions`, and any invalid reminder or transaction entry. It reuses the normalization helpers in `src/lib/validation.ts`.
- Import is read-only until the user confirms in the replace dialog. Confirming calls `reminderStore.replaceReminders` and `budgetStore.replaceTransactions`, clearing budget filters and transient errors.
- Backup imports reject non-`.json` files and files over 5 MB. Parse/validation errors and success messages use separate live regions.

### Persistence (`src/lib/validation.ts`, stores)

- Storage keys:
  - `cc-reminders` — JSON array of `Reminder` objects. Serializer writes only the array; deserializer tolerates both the array and a legacy `{ reminders: [...] }` wrapper.
  - `cc-budget` — JSON array of `Transaction` objects. Serializer writes only the array; deserializer tolerates both the array and a legacy `{ transactions: [...] }` wrapper.
- Hydration runs persisted entries through `normalizePersistedReminders` / `normalizePersistedTransactions` and drops invalid entries. `normalizeDate` converts legacy ISO timestamps to local `YYYY-MM-DD` keys using local date math. Reminder `notifiedOn` is kept only when it matches the normalized due date. Missing or invalid reminder `recurrence` values normalize to `'none'`, keeping older persisted data and version 1 backups compatible while new exports include the field.
- Transient state — filters, CSV parse warnings, import/status messages, and notification errors — is not persisted.
- Use the shared `Reminder` and `Transaction` types from `src/types.ts`; avoid introducing `any`.

### Lazy Budget loading (`src/App.vue`, `src/components/Budget*`, `src/lib/budgetLoader.ts`)

- `App.vue` keeps `ReminderView` and `BackupView` eager, but loads `BudgetView` with `defineAsyncComponent` so Papa Parse and the chart ship in a separate Budget chunk. Do not statically import `budget-view.vue` from the initial entry path.
- Async component options: `BudgetLoading` as `loadingComponent`, `BudgetLoadError` as `errorComponent`, `delay: 0`, and `timeout: 10_000`.
- `BudgetLoadError` injects a retry callback under `BUDGET_LOAD_RETRY_KEY`; `App.vue` increments `budgetLoadAttempt`, which is bound as the component `:key` so the async wrapper remounts and runs the loader again. The injection falls back to `window.location.reload()` if no provider exists.
- The loading fallback uses `role="status"` / polite live region; the error fallback uses `role="alert"` / assertive live region.

## UI and accessibility conventions

- Vuetify components are auto-imported by `vite-plugin-vuetify`; do not manually import them in SFCs. Script imports are for Vue/Pinia APIs, local helpers, and types.
- Icons use the tree-shaken `@mdi/js` SVG set via aliases in `src/lib/icons.ts` (rendered as `$alias`, including `$contentCopy` for Duplicate actions). Add new icons by importing the `mdi*` path and adding an alias; never reintroduce `@mdi/font`, a CDN stylesheet, or import the full icon set.
- Decorative icons use `aria-hidden="true"`. Dialogs are labelled with semantic headings via `aria-labelledby`; page/section structure uses `h1`/`h2`/`h3` appropriately.
- Use `aria-live` regions (`role="status"` polite for progress/success, `role="alert"` assertive for errors) for asynchronous feedback. Scope test selectors when multiple live regions can appear.
- Prefer `text-medium-emphasis` and theme tokens over fixed grey classes for contrast.
- Preserve keyboard shortcuts, dialog focus handling, dialog Enter submission, menu `role="menu"`/`menuitem` semantics, and reduced-motion handling when changing views.
- Dates use native `type="date"` inputs; do not add a date-picker dependency for the existing forms.

## Testing conventions

- Specs live in `src/__tests__/` and run under Vitest + `jsdom`. `setup.ts` stubs `ResizeObserver` and `visualViewport` for Vuetify overlays/layout.
- Test stores, CSV/backup/date/format helpers, chart behavior, view interactions (including row edit/delete actions), lazy fallback behavior, and backup flow. Add or update tests when changing behavior.
- Clear `localStorage` in `beforeEach`/`afterEach` to isolate persisted stores.
- Component tests mount Pinia (`createPinia()` + `piniaPluginPersistedstate`) and a minimal `createVuetify()` unless specifically testing icon aliases. Minimal Vuetify instances emit `Could not find aliased icon "$..."` warnings for app-specific `$` icons; these are expected, not failures.
- Reminder dialog tests rely on synchronous validation after click/`Enter` plus `nextTick()`. Keep the synchronous error refs in step with `v-form` rules. Recurrence is changed in tests by setting `#reminder-recurrence` and dispatching `change`; custom snooze tests use the menu item and the dialog's date input.
- For lazy-loading tests, mock `../budget-view.vue` with `vi.hoisted`/`vi.mock`, use `flushPromises()` for resolved/rejected loads, and fake timers for the 10-second timeout (see `src/__tests__/budget-load-fallback.spec.ts`).
- Avoid relying on exact test counts or timing-sensitive sleeps; wait on DOM assertions or `flushPromises()`.

## Browser support

- Target modern evergreen browsers with ES modules, `localStorage`, `FileReader`, `Blob`/`URL.createObjectURL`, and `Intl.NumberFormat`.
- `crypto.randomUUID` is feature-detected with a timestamp fallback.
- Browser notifications are optional and feature-detected; they run only while the app is open (no service worker/background push) and require permission on HTTPS or localhost.
- No polyfills or legacy browser targets are configured.

## Working notes

- Keep changes consistent with existing structure and naming; put shared parsing/validation/date/format logic in `src/lib/` rather than duplicating it in views.
- Preserve the separation between reminder and budget stores; backups couple them only through the versioned schema in `src/lib/backup.ts`.
- Update `README.md` / `AGENT.MD` when features, scripts, formats, or architecture change, and update `backlog.md` when completing backlog items.
- Keep tests, type-check, ESLint, format check, and the production build passing before handing work back.
