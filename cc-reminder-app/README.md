# CC Reminder & Budget App

A Vue 3 + TypeScript + Vite web app for tracking credit-card bill reminders and reviewing spending from CSV bank statements. It has three tabs — **Reminders**, **Budget**, and **Backup** — and stores all working data in the browser's `localStorage`. There is no backend or account, and no data leaves the browser unless you export a CSV or backup file.

## Features

### Reminders

- **Upcoming**, **Overdue**, and **Completed** reminder lists. Upcoming covers open reminders due today through the next 7 days; overdue covers open reminders before today. Completed reminders are shown newest-first.
- Add, edit, duplicate, delete, complete/reopen, and snooze reminders. Editing preserves a reminder's identity, creation time, and completion state. Deleting opens a confirmation dialog identifying the reminder; cancelling keeps it and returns focus to the delete button.
- Optional recurrence repeats a reminder weekly or monthly. Completing a recurring reminder keeps the completed occurrence in history and creates one new open occurrence due exactly one calendar period after the original due date (month-end dates clamp to the last day of a shorter month), with a new ID and reset completion/notification markers. Duplicating creates a new open copy for the same due date with completion and notification markers cleared.
- Snooze options move a reminder forward by 1 day or 1 week, or to a custom date chosen in a dialog (defaulting to one day after today or the existing due date, whichever is later). Overdue reminders snooze from today; future reminders snooze from their due date. Snoozing resets the notification marker.
- Inline form validation with a required description and valid due date. The due date defaults to today in the local calendar.
- Keyboard and focus support: `Ctrl+N` opens the add-reminder dialog, `Escape` closes it, and `Enter` submits from the form fields. The description field is focused when the dialog opens and focus returns to **Add Reminder** after closing. Newly added, edited, duplicated, snoozed, or automatically generated recurring reminders briefly highlight (respecting `prefers-reduced-motion`).
- Optional browser notifications for reminders due today or overdue. Notifications require explicit permission, are sent once per due date, and only run while the app is open (on load, focus, tab visibility changes, and a one-minute interval). Denied and unsupported states are shown clearly.
- Reminders are persisted locally, and reminders due dates are stored as local `YYYY-MM-DD` calendar dates so they do not shift across time zones.

### Budget

- Starts empty with options to **Load sample data**, add a transaction manually, or upload a CSV statement. Loading sample data replaces a non-empty statement only after confirmation, resets filters and transient messages, and shows how many sample transactions were loaded.
- **Manual transactions**: description, amount, date, and optional category. Blank categories display and aggregate as `Uncategorized`. `Enter` submits the dialog from its fields, and filters reset so the new transaction is visible.
- **Edit and delete individual rows**: every row in the Spending Breakdown table has Edit and Delete actions. Editing reuses the transaction dialog with the same validation, preserves row order, updates totals, and resets filters so the edited row stays visible. Deleting asks for confirmation in a dialog that identifies the transaction and removes only that row. Because transactions are matched by their current in-memory reference, CSV export and version 1 backups keep their existing shape.
- **CSV upload**: `.csv` files up to 5 MB are read in the browser. Headers may use standard names or common bank aliases in any order, including separate Debit/Credit columns (debits become positive spending amounts; credits become negative refund/income amounts). Common date formats such as `MM/DD/YYYY`, `YYYY/MM/DD`, `YYYYMMDD`, and `Jan 5, 2026` are normalized to local `YYYY-MM-DD`. The import preview shows valid/invalid counts, the first 5 valid rows, and every parse issue with its line number. You can append valid rows to the current statement or replace it; replacing a non-empty statement requires confirmation. Imports with zero valid rows cannot be committed.
- Likely duplicate rows (matching date, description, and amount within the file or an existing transaction) are flagged as warnings in the import preview before the import is committed, without blocking the import.
- Parse warnings are kept separate from file-read errors and remain visible with the loaded statement until the next import, backup restore, or clear.
- **Filters**: description search (case-insensitive substring), category (including `Uncategorized`), and inclusive start/end dates. Filters narrow the summary totals, donut chart, category totals, and transaction table together, show a match count, can be cleared, and show an empty state when nothing matches. Filters are not persisted and never modify the underlying statement.
- **Spending insights**: an accessible custom SVG donut chart with a legend (positive-amount categories only), category chips/list sorted by total descending, and locale-aware USD currency formatting via `Intl.NumberFormat`. Blank categories are included in totals as `Uncategorized`.
- **Download CSV** exports the full loaded statement (not just the filtered view) as `budget.csv`, using the same format accepted by import.
- **Clear statement** requires confirmation.
- The Budget view is lazy-loaded in a separate chunk with a loading status, a 10-second timeout, and an error panel with a **Retry** action. The initial Reminders tab is unaffected by chunk loading.

### Backup & restore

- Export reminders and budget transactions together as a versioned JSON file named `cc-reminder-budget-backup-YYYY-MM-DD.json`.
- Import a `.json` backup up to 5 MB. The whole file is validated (JSON structure, schema version 1, list fields, and every reminder/transaction entry) before anything changes. Malformed files, unsupported versions, and files with invalid entries are rejected safely.
- A confirmation dialog shows what will be restored before current data is replaced. Importing a backup replaces both reminders and transactions and clears budget filters and transient errors.

### Accessibility

- Semantic page and section headings; dialogs use `aria-labelledby` headings.
- Reminder form uses `v-form` rules with synchronous inline error feedback and `aria-live` status/error regions for imports, backups, notifications, and lazy loading.
- Decorative icons are hidden from assistive technology, keyboard shortcuts and focus restoration are supported, and the reminder highlight animation respects reduced-motion preferences.
- Text contrast uses Vuetify theme tokens such as `text-medium-emphasis` rather than fixed grey classes.

## Getting started

### Prerequisites

- Node.js `^22.18.0 || >=24.12.0` (the CI job uses Node 22)
- npm, using the checked-in `package-lock.json`

### Install and run

```sh
npm install
npm run dev
```

Vite starts the development server with hot module replacement, normally at `http://localhost:5173`.

To create and preview a production build:

```sh
npm run build
npm run preview
```

The production output is written to `dist/`. The app is a static client-side bundle with no server runtime.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Vite development server with HMR. |
| `npm run build` | Run `type-check` and the production Vite build in parallel. |
| `npm run build-only` | Run only the production Vite build. |
| `npm run preview` | Serve the built `dist/` output locally. |
| `npm run type-check` | Run `vue-tsc --build` for Vue and TypeScript type checking. |
| `npm run test:unit` | Run Vitest in watch mode. Use `npm run test:unit -- --run` for one-shot runs. |
| `npm run lint` | Run oxlint and ESLint with auto-fix enabled (modifies files). |
| `npx eslint .` | Run the non-mutating ESLint check used by CI. |
| `npm run format` | Format `src/` with Prettier (modifies files). |
| `npm run format:check` | Check that `src/` matches Prettier formatting. |

### Verification and CI

Before considering a change complete, run:

```sh
npm run test:unit -- --run
npm run type-check
npx eslint .
npm run format:check
npm run build
```

The repository-level workflow at `.github/workflows/ci.yml` runs the `cc-reminder-app` job on Node 22 for pushes to `main` and pull requests. It runs `npm ci`, `npx eslint .`, `npm run format:check`, `npm run type-check`, `npm run test:unit -- --run`, and `npm run build`.

### Formatting and tests

- Prettier resolves the `.prettierrc` config: semicolons, single quotes, spaces rather than tabs, and 2-space indentation. `.editorconfig` sets UTF-8, LF line endings, final newlines, no trailing whitespace, and a 100-character line limit. Formatting scripts check `src/` only.
- Unit tests use Vitest with `jsdom`, `@vue/test-utils`, and Pinia. Test setup stubs browser APIs that `jsdom` does not implement (`ResizeObserver`, `visualViewport`), and specs live in `src/__tests__/`.
- Component tests mount Vuetify with a minimal `createVuetify()`. Vuetify may log warnings about custom `$` icon aliases not being registered in those test instances; those warnings are expected and do not fail the suite.

## Data storage

Pinia stores persist to `localStorage` through `pinia-plugin-persistedstate`. Only the data arrays are stored; filters, parse warnings, and transient UI status are not persisted.

| Storage key | Stored JSON | Notes |
| --- | --- | --- |
| `cc-reminders` | Array of `Reminder` objects | The legacy `{ "reminders": [...] }` shape is tolerated on read, and legacy date formats are normalized to local `YYYY-MM-DD`. Invalid entries are dropped during hydration. |
| `cc-budget` | Array of `Transaction` objects | The legacy `{ "transactions": [...] }` shape is tolerated on read. Invalid entries are dropped during hydration. |

`Reminder` shape:

```json
{
  "id": "string",
  "date": "YYYY-MM-DD",
  "description": "Credit card bill due",
  "createdAt": "2026-12-01T09:00:00.000Z",
  "completedAt": null,
  "notifiedOn": null,
  "recurrence": "none"
}
```

- `date` is a local calendar date key.
- `completedAt` is an ISO timestamp when completed, otherwise `null`.
- `notifiedOn` records the due date for which a due notification was sent, or `null`.
- `recurrence` is `"none"`, `"weekly"`, or `"monthly"`. Older persisted reminders and backups without this field normalize to `"none"`.

`Transaction` shape:

```json
{
  "date": "2026-12-05",
  "description": "Groceries",
  "amount": 84.25,
  "category": "Food"
}
```

Data is scoped to the browser profile and origin. Clearing site data removes it, and different origins (for example, localhost versus a deployed site) have separate storage. Use the Backup tab to move data between browsers or devices.

## CSV format

CSV imports accept comma-separated files (`.csv`, maximum 5 MB) with the columns:

```text
Date,Description,Amount,Category
2026-01-01,Groceries,150.50,Food
2026-01-05,"Coffee, beans",12.00,
```

Rules enforced by the parser:

- **Header**: optional. If the first cell contains `date` (case-insensitive), the first row is treated as a header.
- **Columns**: at least 3 columns are required; `Category` is optional and may be blank.
- **Date**: must be a real calendar date in `YYYY-MM-DD` format (for example, `2026-02-30` is rejected).
- **Amount**: a strict numeric value with an optional leading `+` or `-` and optional decimal part (for example, `-12.50`, `84.25`, or `0.5`). Currency symbols, thousands separators, and other text are rejected.
- **Description and Category**: trimmed of surrounding whitespace. A blank category is displayed and grouped as `Uncategorized`.
- Quoted fields, embedded commas, escaped quotes, and CRLF or LF line endings are supported by Papa Parse. Blank lines are skipped.
- Invalid rows are skipped and reported with line numbers; valid rows are still available in the import preview. Structural quote errors are surfaced as parse warnings. If no valid rows remain, the preview cannot be imported.

Exporting writes `budget.csv` with the header `Date,Description,Amount,Category`, LF line endings, and quoting where needed. Exports include every loaded transaction regardless of active filters, so the file can be re-imported without losing rows.

The built-in sample data uses this same format.

## Backup format

Backups are pretty-printed JSON with schema version 1:

```json
{
  "version": 1,
  "exportedAt": "2026-12-29T12:00:00.000Z",
  "reminders": [
    {
      "id": "string",
      "date": "2026-12-31",
      "description": "Credit card bill due",
      "createdAt": "2026-12-01T09:00:00.000Z",
      "completedAt": null,
      "notifiedOn": null,
      "recurrence": "none"
    }
  ],
  "transactions": [
    {
      "date": "2026-12-05",
      "description": "Groceries",
      "amount": 84.25,
      "category": "Food"
    }
  ]
}
```

`exportedAt` is informational. On import, the file must be valid JSON, contain a JSON object with version `1`, include `reminders` and `transactions` arrays, and pass validation for every entry. Any failure rejects the entire file without partially changing current data. Version 1 backups created before recurrence existed remain compatible; missing or invalid reminder recurrence values normalize to `"none"`.

## Browser support

The app targets modern evergreen browsers (current Chrome, Edge, Firefox, and Safari) with ES module support and these standard browser APIs:

- `localStorage` for persistence
- `FileReader` and `Blob`/`URL.createObjectURL` for CSV/backup uploads and downloads
- `Intl.NumberFormat` for locale-aware USD formatting
- `crypto.randomUUID` when available, with a timestamp-based fallback for reminder IDs

Browser notifications are optional. Where the `Notification` API is unavailable or permission is denied, the Reminders view explains the state and the rest of the app continues to work. Notifications require user permission (normally on HTTPS or localhost) and are delivered only while the app is open in a tab; there is no service worker or background push support. No polyfills are bundled for older browsers.

## Project structure

```text
src/
  main.ts                     Bootstraps Vue, Pinia + persistence, and Vuetify icons
  App.vue                     App bar, tabs, and lazy-loaded Budget view fallbacks
  reminder-view.vue           Reminder lists, add/edit/duplicate/snooze dialogs, shortcuts, notifications
  budget-view.vue             CSV import/preview, filters, add/edit/delete dialogs, table, chart
  backup-view.vue             Backup export/import and replace confirmation
  types.ts                    Shared Reminder and Transaction types
  components/
    SpendingChart.vue         Accessible SVG donut chart with legend
    BudgetLoading.vue         Loading fallback for the lazy Budget chunk
    BudgetLoadError.vue       Timeout/error fallback with Retry action
  stores/
    reminder.ts               Reminder state, notifications, persistence
    budget.ts                 Transaction state, filters, derived totals, persistence
  lib/
    csv.ts                    CSV parsing, validation errors, export, aggregation
    backup.ts                 Versioned backup create/serialize/parse
    validation.ts             Persisted-state and backup normalization
    date.ts                   Local YYYY-MM-DD date helpers
    format.ts                 Locale-aware USD currency formatter
    icons.ts                  Tree-shaken @mdi/js icon aliases
    budgetLoader.ts           Injection key for retrying the Budget chunk load
  __tests__/                  Vitest specs for stores, helpers, views, and fallbacks
```

See [AGENT.MD](./AGENT.MD) for contributor and coding-agent notes on architecture, invariants, and testing conventions.
