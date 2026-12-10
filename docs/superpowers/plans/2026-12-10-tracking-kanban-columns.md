# Acompanhamento: Colunas Dinâmicas do Kanban — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persist a per-column `showInTracking` flag in D1 so the **Acompanhamento** sidebar dynamically renders one block per tracked Kanban column (strictly showing that column's open, non-overdue items) alongside a quick selector in the panel header and a toggle in the Kanban column modal.

**Architecture:** Add `show_in_tracking` to `kanban_columns` via D1 migration `0006_kanban_column_tracking.sql` and expose it as `showInTracking: boolean` through the Hono Worker, local fallback, and `WorkspaceContext`. Extract tracking grouping/sorting logic into a pure utility (`src/utils/tracking.ts`) covered by Node native tests, then wire `RightFocusPanel`, `MobileHomeTrackingBlock`, and `KanbanView`/`SimpleListModal` to it.

**Tech Stack:** React 19, TypeScript 5.7, Vite 6, Cloudflare Workers + Hono + D1 (SQLite), `lucide-react`, Node native test runner (`node --test`).

**Spec:** `docs/superpowers/specs/2026-12-10-tracking-kanban-columns-design.md`

## Global Constraints

- `show_in_tracking` must be stored in D1 (`kanban_columns`) via `migrations/0006_kanban_column_tracking.sql`, defaulting to `1` for `col_todo` / `col_doing` (and existing columns named *"a fazer"* / *"em andamento"*) and `0` for new/other columns.
- **Atrasadas** remains fixed at the top of **Acompanhamento** for all overdue items regardless of Kanban column.
- Tracked column blocks must render in `kanbanColumns` order using each column's `name` and `color`, listing **only** items where `!completed && !isOverdue(item) && item.kanbanColumnId === col.id` (no heuristic name matching at runtime, no pulling in unboarded projects or reminder items).
- Must pass `npm run typecheck` (both `tsconfig.json` and `tsconfig.worker.json`), `npm run build`, and `node --test tests/tracking.test.ts`.

## Review Focus

1. **Legacy localStorage snapshot without `showInTracking`:** `readLocal()` in `src/services/api.ts` must backfill `showInTracking` (`true` for `col_todo`/`col_doing` or names matching `a fazer`/`em andamento`, `false` otherwise) so existing local-mode users see *A Fazer* and *Em Andamento* instead of an empty panel.
2. **Overdue item inside a tracked column:** Must appear only in **Atrasadas**, never duplicated inside its column's block.
3. **Completed item inside a tracked column (with or without past reminder):** Must not appear in **Atrasadas** or in any tracked column block.
4. **Projects or reminder items outside tracked columns (or with empty `kanbanColumnId`):** Must not leak into any tracked column block (unless overdue, in which case they appear in **Atrasadas**).
5. **Zero tracked columns selected:** Panel must render cleanly with an empty-state prompt and a button to open the column selector, and collapsed/mobile summaries must not break.

---

### Task 1: Persist `showInTracking` in D1, Worker, Types, Local Fallback & WorkspaceContext

**Files:**
- Create: `migrations/0006_kanban_column_tracking.sql`
- Modify: `shared/types.ts:8-13`
- Modify: `worker/index.ts:49-64,100-185,557-576`
- Modify: `src/services/api.ts:12-30,93-118`
- Modify: `src/context/WorkspaceContext.tsx:155-161,1290-1355`

**Interfaces:**
- Produces:
  - `KanbanColumn` in `shared/types.ts` with `showInTracking: boolean`
  - `createColumn: (name: string, color: string, showInTracking?: boolean) => Promise<KanbanColumn>` on `WorkspaceContextValue`
  - `updateColumn: (col: KanbanColumn) => Promise<void>` preserving `showInTracking` across API + undo/redo
  - `inferDefaultShowInTracking(col: { id: string; name: string }): boolean` (or inline equivalent in `api.ts` for legacy localStorage migration)

- [ ] **Step 1: Create D1 migration `migrations/0006_kanban_column_tracking.sql`**

Add `show_in_tracking INTEGER NOT NULL DEFAULT 0` to `kanban_columns` and backfill `1` where `id IN ('col_todo', 'col_doing') OR lower(name) LIKE '%a fazer%' OR lower(name) LIKE '%em andamento%'`.

- [ ] **Step 2: Add `showInTracking: boolean` to `KanbanColumn` in `shared/types.ts`**

Update `KanbanColumn` interface in `shared/types.ts` to include `showInTracking: boolean`.

- [ ] **Step 3: Update Worker (`worker/index.ts`) for `show_in_tracking`**

- In `ensureDefaults`: include `show_in_tracking` (`1` for `col_todo` and `col_doing`, `0` for `col_review` and `col_done`) in the `INSERT OR IGNORE`.
- In `loadSnapshot`: select `id, name, color, position, show_in_tracking` from `kanban_columns` and map each row to `{ id, name, color, position, showInTracking: Boolean(r.show_in_tracking) }`.
- In `POST /api/columns`: insert `show_in_tracking` (`col.showInTracking ? 1 : 0`) and return `{ ...col, showInTracking: Boolean(col.showInTracking) }`.
- In `PUT /api/columns/:id`: update `name`, `color`, and `show_in_tracking` (when `col.showInTracking !== undefined`, use `col.showInTracking ? 1 : 0`; otherwise preserve existing value via `COALESCE(?, show_in_tracking)`).

- [ ] **Step 4: Update local seed and legacy localStorage hydration in `src/services/api.ts`**

- In `createSeedSnapshot()`: set `showInTracking: true` on `col_todo` and `col_doing`, `false` on `col_review` and `col_done`.
- In `readLocal()`: normalize `parsed.kanbanColumns` so any column missing `typeof c.showInTracking === 'boolean'` gets `c.id === 'col_todo' || c.id === 'col_doing' || /a fazer|em andamento/i.test(c.name)`.

- [ ] **Step 5: Update `createColumn` and `updateColumn` in `src/context/WorkspaceContext.tsx`**

- Update `createColumn(name: string, color: string, showInTracking = false)` signature and implementation to set `showInTracking` on the new `KanbanColumn` (and preserve it in undo/redo).
- Verify `updateColumn(col)` passes the full `KanbanColumn` (including `showInTracking`) to `api.updateColumn(col)` and undo/redo history.

- [ ] **Step 6: Verify typecheck and local D1 migration**

Run:
```powershell
npm run typecheck
npm run db:migrate:local
```
Expected: Both exit with code `0` and migration `0006_kanban_column_tracking.sql` applies cleanly.

- [ ] **Step 7: Commit**

```powershell
git add migrations/0006_kanban_column_tracking.sql shared/types.ts worker/index.ts src/services/api.ts src/context/WorkspaceContext.tsx
git commit -m "feat(kanban): persist showInTracking flag on kanban columns in D1"
```

---

### Task 2: Pure Tracking Data Helper & Unit Tests

**Files:**
- Create: `src/utils/tracking.ts`
- Create: `tests/tracking.test.ts`

**Interfaces:**
- Consumes: `TaskItem`, `KanbanColumn` from `shared/types.ts`, `isOverdue` from `src/utils/dates.ts`
- Produces:
  - `export interface TrackingColumnGroup { column: KanbanColumn; items: TaskItem[]; }`
  - `export interface TrackingData { overdueItems: TaskItem[]; columnGroups: TrackingColumnGroup[]; totalTrackedItems: number; }`
  - `export function buildTrackingData(items: TaskItem[], kanbanColumns: KanbanColumn[]): TrackingData`
  - `export function normalizeKanbanColumnTracking(col: Omit<KanbanColumn, 'showInTracking'> & { showInTracking?: boolean }): KanbanColumn`

- [ ] **Step 1: Write failing tests in `tests/tracking.test.ts`**

Cover all 5 Review Focus cases using `node:test` and `node:assert/strict`:
- `buildTrackingData` puts overdue items in `overdueItems` (sorted oldest reminder first) and excludes them from their column group even if their column has `showInTracking: true`.
- `buildTrackingData` excludes completed items from both `overdueItems` and all `columnGroups`.
- `buildTrackingData` strictly includes only `!completed && !isOverdue && item.kanbanColumnId === col.id` in each tracked column group — projects and reminder items without a tracked column do NOT appear in `columnGroups`.
- `buildTrackingData` preserves `kanbanColumns` order, reflects renamed column names/colors, sorts column items by `reminderAt` ascending → `isProject` first → `kanbanPosition` ascending, and computes `totalTrackedItems`.
- `buildTrackingData` returns `columnGroups: []` and `totalTrackedItems: 0` when no columns have `showInTracking: true`.
- `normalizeKanbanColumnTracking` defaults `col_todo`, `col_doing`, and names matching `a fazer` / `em andamento` to `true`, others to `false`, and preserves explicit `true`/`false`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/tracking.test.ts`
Expected: FAIL (`ERR_MODULE_NOT_FOUND` for `src/utils/tracking.ts`).

- [ ] **Step 3: Implement `src/utils/tracking.ts`**

Implement `normalizeKanbanColumnTracking` and `buildTrackingData` matching the exact interfaces and sorting rules. Use `.ts` relative import compatibility or import `isOverdue` from `./dates.ts` (note: `tsconfig.json` has `allowImportingTsExtensions: true`, so `./dates.ts` works in both Vite/tsc and Node 26!).

- [ ] **Step 4: Run tests and typecheck to verify pass**

Run:
```powershell
node --test tests/tracking.test.ts
npm run typecheck
```
Expected: All tests PASS and `npm run typecheck` exits with code `0`.

- [ ] **Step 5: Reuse `normalizeKanbanColumnTracking` in `src/services/api.ts`**

Replace any inline normalization in `readLocal()` with `normalizeKanbanColumnTracking`. Re-run `npm run typecheck` and `node --test tests/tracking.test.ts`.

- [ ] **Step 6: Commit**

```powershell
git add src/utils/tracking.ts tests/tracking.test.ts src/services/api.ts
git commit -m "feat(tracking): add pure tracking grouping utility with unit tests"
```

---

### Task 3: Dynamic Tracking Panel UI, Quick Column Selector & Kanban Modal Toggle

**Files:**
- Modify: `src/components/modals/SimpleListModal.tsx`
- Modify: `src/features/kanban/KanbanView.tsx:330-356`
- Modify: `src/components/layout/RightFocusPanel.tsx`
- Modify: `src/styles/app.css`

**Interfaces:**
- Consumes:
  - `buildTrackingData` from `src/utils/tracking.ts`
  - `createColumn(name, color, showInTracking)` and `updateColumn(col)` from `WorkspaceContext`
- Produces:
  - Optional checkbox support in `SimpleListModal`: `checkboxLabel?: string`, `checkboxHelp?: string`, `initialChecked?: boolean`, `onSubmit: (name: string, color: string, checked: boolean) => void`
  - Quick column selector popover in `RightFocusPanel` header (button with `SlidersHorizontal` icon, `aria-label="Configurar colunas acompanhadas"`, `aria-expanded`, closes on `Escape` or outside click)
  - Dynamic column blocks in `TrackingSectionsList`, updated collapsed summary in `PanelBody`, and updated badges/summary in `MobileHomeTrackingBlock`

- [ ] **Step 1: Add optional checkbox prop to `SimpleListModal.tsx` and wire it in `KanbanView.tsx`**

- In `SimpleListModal.tsx`: accept optional `checkboxLabel`, `checkboxHelp`, `initialChecked = false`; reset `checked` when modal opens; render a clean accessible checkbox row below the color swatches when `checkboxLabel` is provided; pass `checked` as 3rd argument to `onSubmit(name.trim(), color, checked)`. Existing callers (`LeftNavRail.tsx`) remain backwards-compatible since 3rd parameter is ignored in JS/TS.
- In `KanbanView.tsx`: pass `checkboxLabel="Mostrar no Acompanhamento"` and `initialChecked={false}` (for create) / `initialChecked={Boolean(editingCol?.showInTracking)}` (for edit), calling `createColumn(name, color, showInTracking)` and `updateColumn({ ...editingCol, name, color, showInTracking })`.

- [ ] **Step 2: Update `RightFocusPanel.tsx` to render dynamic tracked column blocks + quick selector**

- Replace hardcoded `useTrackingData()` logic with `buildTrackingData(items, kanbanColumns)`.
- Add per-column expand/collapse (`openByGroup: Record<string, boolean>`, default `true`) and show-all (`showAllByGroup: Record<string, boolean>`, default `false`) state maps in `TrackingSectionsList`.
- In `TrackingCard`: accept `showColumnTag?: boolean` (default `false`); pass `showColumnTag={true}` for **Atrasadas** and `showColumnTag={false}` for column blocks so the column name isn't duplicated inside its own block.
- Add `TrackingConfigButton` popover in `PanelBody` header (next to `Ocultar`) and in `MobileHomeTrackingBlock` header:
  - Lists all `kanbanColumns` as checkboxes with each column's color dot and name.
  - Toggling a checkbox immediately calls `updateColumn({ ...col, showInTracking: !col.showInTracking })`.
  - Closes on `Escape` or outside `mousedown`.
- When `columnGroups.length === 0`, show a subtle dashed box: *"Nenhuma coluna selecionada para acompanhar"* with a button *"Escolher colunas"* that opens the config popover (or links to `/kanban` if no columns exist).
- Update collapsed desktop summary (`PanelBody`) and `MobileHomeTrackingBlock` collapsed summary + header badges to show overdue count + each tracked column's count (with its color dot).

- [ ] **Step 3: Add popover styles in `src/styles/app.css`**

Add `.tracking-config-wrap`, `.tracking-config-popover`, `.tracking-config-title`, `.tracking-config-option` using existing CSS variables (`--bg-elevated`/`--bg`, `--border`, `--hover`, `--fg`, `--muted`, `--shadow` / elevation consistent with other popovers in `app.css`).

- [ ] **Step 4: Run full verification**

Run:
```powershell
node --test tests/tracking.test.ts
npm run build
```
Expected: All unit tests PASS, `npm run typecheck` passes, and `vite build` succeeds with exit code `0`.

- [ ] **Step 5: Commit**

```powershell
git add src/components/modals/SimpleListModal.tsx src/features/kanban/KanbanView.tsx src/components/layout/RightFocusPanel.tsx src/styles/app.css
git commit -m "feat(tracking): render dynamic tracked Kanban columns with quick selector"
```
