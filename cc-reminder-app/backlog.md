# Backlog

Improvements and features discussed earlier but **not implemented yet**. Items are roughly ordered by impact versus effort. Check items off as they are completed and add the commit/PR reference.

For every item, the baseline expectation is:

- `npm run test:unit -- --run` passes
- `npm run type-check` passes
- `npx eslint .` passes
- `npm run build` succeeds

---

## 1. Replace `@mdi/font` with `@mdi/js`

**Why:** The build currently emits ~3.6 MB of icon font files (`.woff2`, `.woff`, `.ttf`, `.eot`) plus a large CSS file. Only a handful of icons are actually used.

**Scope:**

- Remove `@mdi/font` and its CSS import from `src/main.ts`.
- Add `@mdi/js`.
- Configure Vuetify with the `mdi-svg` icon set and aliases for the icons in use:
  - `mdi-home`, `mdi-plus`, `mdi-delete`, `mdi-check`, `mdi-undo`
  - `mdi-bell-outline`, `mdi-chart-pie`
  - `mdi-file-csv`, `mdi-file-document-outline`
- Remove the font fallback assets from the build.

**Files:** `src/main.ts`, `package.json`, possibly a new `src/lib/icons.ts`.

**Done when:** icons render correctly and the build no longer emits Material Design Icons font files.

---

## 2. Add Prettier config and a format check

**Why:** There is no `.prettierrc`, so `npx prettier --check src/` currently flags 7 files. The repo style (single quotes, no semicolons) is only implicit.

**Scope:**

- Add a `.prettierrc` matching the existing style, e.g.:
  ```json
  {
    "semi": false,
    "singleQuote": true
  }
  ```
- Run `npm run format` once to normalize the codebase.
- Add a `format:check` script: `prettier --check src/`.
- Make sure `eslint-config-prettier` remains the last ESLint config.

**Files:** `.prettierrc`, `package.json`, `eslint.config.ts` if needed.

**Done when:** `npm run format:check` passes and linting is still clean.

---

## 3. Add a CI workflow

**Why:** Lint, type-check, tests, and build are all run manually. A push/PR workflow prevents regressions.

**Scope:**

- Add `.github/workflows/ci.yml` at the repository root (`vue-practice`).
- Set `working-directory: cc-reminder-app` for each step.
- Run on pushes and pull requests:
  - `npm ci`
  - `npx eslint .`
  - `npm run format:check` (after item 2)
  - `npm run type-check`
  - `npm run test:unit -- --run`
  - `npm run build`
- Use a Node version compatible with `engines` (`22.18+` or `24.12+`).

**Done when:** the workflow passes on a clean checkout.

---

## 4. Validate persisted state shapes

**Why:** `pinia-plugin-persistedstate` already catches `JSON.parse` failures, so corrupt JSON will not crash startup. However, a syntactically valid but malformed value (missing `amount`, wrong types, invalid dates) can still produce `NaN` totals or odd reminder behaviour.

**Scope:**

- Budget store `deserialize`:
  - Keep only entries with a valid `YYYY-MM-DD` date, a finite numeric `amount`, and string `description`/`category`.
  - Drop invalid rows (or sanitize them) and keep the existing array/wrapped-object compatibility.
- Reminder store `normalizeReminder`:
  - Guard against missing/invalid `date`, `description`, and `id`.
  - Default missing `completedAt` to `null` (already done).
- Add tests for malformed persisted values in both stores.

**Files:** `src/stores/budget.ts`, `src/stores/reminder.ts`, tests.

**Done when:** malformed localStorage data hydrates to a safe state without `NaN` or runtime errors.

---

## 5. Add CSV import loading and failure states

**Why:** `FileReader` currently has no `onerror`/`onabort` handling, no loading indicator, and no file-type or size checks. A failed read is silent.

**Scope:**

- Add an `isImporting` state and show a progress/loading indicator while reading.
- Handle `FileReader` `error` and `abort` events with a user-visible message.
- Reject non-`.csv` files and optionally enforce a size limit.
- Reset the file input after import so the same file can be re-selected.
- Keep parse validation errors separate from file-read errors.

**Files:** `src/budget-view.vue`, `src/stores/budget.ts` if an import-error state is added.

**Done when:** successful, failed, and aborted imports all produce clear feedback.

---

## 6. Format currency with `Intl.NumberFormat`

**Why:** Amounts are hardcoded as `$` with `toFixed(2)` in several places, which ignores the user’s locale and makes currency changes difficult.

**Scope:**

- Add a shared currency formatter, e.g. `Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' })`.
- Use it for:
  - Total spending
  - Category chips and category list
  - Transaction amounts
- Keep the existing sign/color behaviour (negative = refund/success).

**Files:** `src/budget-view.vue`, possibly `src/lib/format.ts`.

**Done when:** all displayed amounts use the shared formatter.

---

## 7. Sort category totals by amount

**Why:** `spendingEntries` follows object insertion order, so the largest categories are not necessarily first.

**Scope:**

- Sort `spendingEntries` descending by amount in the budget store.
- Keep `spendingCategories` as a lookup object.
- Add a store test for the ordering.

**Files:** `src/stores/budget.ts`, `src/__tests__/budget-store.spec.ts`.

**Done when:** chips and the category list show highest spend first.

---

## 8. Expand component test coverage

**Why:** Store logic is well covered, but several UI flows are not.

**Scope:**

- Reminder view:
  - Submitting with an empty description shows validation.
  - Submitting with an empty date shows validation.
  - Adding a reminder closes the dialog and renders the item.
  - Escape closes the dialog.
  - Delete removes the item.
- Budget view:
  - Uploading a CSV via a mocked `FileReader` populates the table.
  - Invalid CSV rows render the warning alert.
  - Download CSV triggers a blob/anchor download.
- Keep the existing `visualViewport` and `ResizeObserver` stubs in `src/__tests__/setup.ts`.

**Files:** `src/__tests__/reminder-view.spec.ts`, `src/__tests__/budget-view.spec.ts`.

**Done when:** the main add/delete/upload/download flows have component coverage.

---

## 9. Use `crypto.randomUUID()` for reminder IDs

**Why:** IDs currently use `Date.now()` plus `Math.random()`, which is collision-prone in theory and less idiomatic.

**Scope:**

- Use `crypto.randomUUID()` when available.
- Keep a fallback for older environments/tests.
- Existing persisted IDs remain valid.

**Files:** `src/stores/reminder.ts`, reminder tests.

**Done when:** new reminders use UUIDs and tests still pass.

---

## Completed (for reference)

These were discussed earlier and are already implemented:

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
- Dead code and unused dependency cleanup.
