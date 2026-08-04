# Prompt Builder — Completed Backlog

Archive for items retired from [`BACKLOG.md`](BACKLOG.md). Kept as a record of what changed and why, and so that IDs referenced from other items (`*Depends on: C10*`) stay resolvable after the work is done.

**How to use this file.** When an item's acceptance criteria genuinely pass, cut the whole item from `BACKLOG.md` — heading, tags, and body verbatim — and paste it under `## Completed` below, appending a line:

```
**Completed:** 2026-07-28 · `a1b2c3d`
```

Keep the original ID. IDs are never reused, and an item that is only partly addressed stays in `BACKLOG.md` with its remaining scope narrowed rather than being moved here.

**Tags.** (unchanged from `BACKLOG.md`, repeated here so archived items stay readable on their own)
- Priority: **P0** data loss / broken behavior · **P1** correctness & robustness · **P2** quality & maintainability · **P3** new features.
- Model: **Sonnet 5** for mechanical/localized changes · **Opus 4.8** for cross-cutting design or feature work.
- Size: **S** < 1 h · **M** half-day · **L** multi-session.

---

## Completed

_Open items remaining: the D section of [`BACKLOG.md`](BACKLOG.md)._

---

### A1 — Untrack committed SQLite database files — [P0] [Sonnet 5] [S]
**Problem:** `data/prompt_builder.db`, `data/prompt_builder.db-shm`, and `data/prompt_builder.db-wal` are tracked in git (`git ls-files data/` confirms) and show as modified on every run. `.gitignore` contains `/data` (added in commit `dc088d9`) but that does not untrack already-committed files. Committing a WAL/SHM pair snapshotted at a different point than the main DB can produce a corrupt database on checkout, and every merge risks binary conflicts.
**Action:** Run `git rm --cached data/prompt_builder.db data/prompt_builder.db-shm data/prompt_builder.db-wal` and commit. Confirm `/data` remains in `.gitignore`.
**Acceptance:** `git ls-files data/` returns nothing; running the app no longer dirties `git status`; the local `data/` files still exist on disk and the app still boots against them.

**Completed:** 2026-07-29 · `dc32952`

---

### A2 — Fix stale-ref persistence in PromptContext (reorders/inserts lost on reload) — [P0] [Sonnet 5] [M]
**Problem:** `promptsRef.current` is only refreshed in a `useEffect` ([src/contexts/PromptContext.tsx:92-94](src/contexts/PromptContext.tsx#L92-L94)), so inside the same handler it still holds the **pre-mutation** state. `moveSection` ([PromptContext.tsx:436-439](src/contexts/PromptContext.tsx#L436-L439)), `moveSectionToIndex` ([:465-467](src/contexts/PromptContext.tsx#L465-L467)), and `addSectionAtIndex` (~`:545-547`) all call `updatePromptInApi(promptsRef.current.find(...))`, persisting the old section order — the reorder/insert is silently lost on reload.
**Action:** Follow the pattern already used correctly in `updateSection`/`deleteSection` ([:396-402](src/contexts/PromptContext.tsx#L396-L402), `:413-417`): compute the updated prompt object inline (the same transformation applied in the `setPrompts` updater) and pass **that** to `updatePromptInApi`. Audit every other caller of `promptsRef.current` in the same tick for the same bug.
**Acceptance:** Reorder sections via the up/down controls and drag-to-index, add a section mid-list, then hard-reload: the new order and new section persist. No other handler persists pre-mutation state.

**Completed:** 2026-07-29 · `dc32952`

---

### A3 — Active prompt never restored: phantom `/api/app-config` endpoint — [P0] [Sonnet 5] [M]
**Problem:** `PromptContext` fetches `GET /api/app-config/activePromptId` ([src/contexts/PromptContext.tsx:113](src/contexts/PromptContext.tsx#L113)) and `PUT`s the same path ([:148](src/contexts/PromptContext.tsx#L148)), but no such route exists (`src/app/api/` contains only `components`, `prompts`, `settings`, `prompts/ingest`). Every call 404s: the active tab is never restored across reloads and saves silently fail. Meanwhile `GET /api/settings` already returns `activePromptId` ([src/app/api/settings/route.ts:31](src/app/api/settings/route.ts#L31)), but `AppContext` discards it ([src/contexts/AppContext.tsx:74-75](src/contexts/AppContext.tsx#L74-L75)) and its save sends only `{ settings }` ([:114](src/contexts/AppContext.tsx#L114)).
**Action:** Route active-prompt persistence through the existing `/api/settings` endpoints: read `activePromptId` from the settings response on load, and include it in the settings `POST` body (the settings route already persists `active_prompt_id` on the `app_config` row). Delete the two dead `/api/app-config/...` fetches. Alternative (only if cleaner separation is wanted): add the missing route — but prefer reusing settings.
**Acceptance:** Open prompt B, reload the app: prompt B is the active tab. Network tab shows no 404s during load or tab switching.

**Completed:** 2026-07-29 · `dc32952`

---

### A4 — Stop `POST /api/components` wiping ingested data; fix ingest tree placement — [P0] [Opus 4.8] [L]
**Problem:** Two conflicting write paths into `component_library`:
1. The client's bulk tree save does `DELETE FROM component_library` then re-inserts only what the client sent ([src/app/api/components/route.ts:45](src/app/api/components/route.ts#L45) onward). Anything the ingest API created since the client last fetched is destroyed on the next autosave — a data-loss race.
2. The ingest route inserts its folder with `parent_id = NULL` ([src/app/api/prompts/ingest/route.ts:76](src/app/api/prompts/ingest/route.ts#L76), `:89`), creating a second root that competes with the single "Components" root the UI expects, so ingested folders generally never appear in the sidebar. (The client-side import in `ImportPromptModal.tsx:167` correctly inserts under `treeData[0]`.)
**Action:**
- Change the ingest route to locate the existing root folder (the sole `parent_id IS NULL` node of `item_type='folder'`) and insert the ingest folder **under** it; create the root only if the table is genuinely empty.
- Replace the wipe-and-rewrite bulk save with a merge: upsert every node the client sent (`INSERT ... ON CONFLICT(id) DO UPDATE` preserving `created_at`), and delete only rows whose ids the client knew about but omitted — e.g. have the client send the set of ids it loaded, or compute deletions as `existing ids − sent ids` restricted to subtrees the client owns. Ingest-created rows the client has never seen must survive.
- Use `db.transaction()` (as the ingest route already does) instead of manual `BEGIN`/`COMMIT` ([components/route.ts:40](src/app/api/components/route.ts#L40)).
- Have the client refresh the tree (or merge new nodes) after ingest — at minimum document that a reload shows ingested folders.
**Acceptance:** With the app open, POST a file to `/api/prompts/ingest`; then edit the tree in the UI (triggering autosave); reload — the ingested folder exists, appears under the root in the sidebar, and `created_at` values of untouched nodes are unchanged.

**Completed:** 2026-07-29 · `dc32952`

---

### A5 — Production Docker build; unsilence DB init; vet the better-sqlite3 bump — [P0] [Opus 4.8] [M]
**Problem:** `Dockerfile:1` is `FROM node:26.4.0` — an unvetted bump off `-slim` made only to satisfy the `better-sqlite3` `^11→^12` engines constraint (`package.json`, lockfile `engines: 20.x…26.x`). `Dockerfile:13` and `docker-compose.yml:24` run the **dev** server (`npm run dev -- --port 3000`, `NODE_ENV=development`) as the deployment, and prefix it with `npm run db:init || true` — while `scripts/init-db.mjs:83-88` catches errors without setting a non-zero exit code. A failed schema init is therefore doubly silenced and the app 500s on every query against a table-less DB.
**Action:**
- Convert to a multi-stage Dockerfile: build stage (`npm ci`, `next build` with `output: 'standalone'` in `next.config.ts`), runtime stage on a pinned current-LTS `-slim` image with the packages better-sqlite3 needs (or rely on its prebuilt binaries), running `node server.js` / `next start`.
- Make `init-db.mjs` exit `1` on any error; remove `|| true` from Dockerfile and compose so a failed init stops the container with a visible error.
- Decide the `better-sqlite3` version deliberately: either keep `^12` (verify it installs and runs on the chosen Node LTS) or revert to `^11`; run `npm install` and boot to verify either way.
**Acceptance:** `docker compose up --build` from scratch serves the app via a production `next start` (no Turbopack dev banner); breaking the schema intentionally (e.g. bad SQL in init) causes the container to exit non-zero with the error visible in logs; image is based on a real, pinned `-slim` tag.

**Completed:** 2026-07-29 · `dc32952`

---

### A6 — Clipboard copy emits literal `\n\n` characters — [P0] [Sonnet 5] [S]
**Problem:** [src/components/PromptEditor/ActionBar.tsx:53](src/components/PromptEditor/ActionBar.tsx#L53) concatenates `systemPrompt + "\\n\\n" + promptText`. The double-escaped string puts the literal characters backslash-n twice into the clipboard instead of a blank line whenever markdown prompting is enabled.
**Action:** Change to `"\n\n"`.
**Acceptance:** With markdown prompting on, Copy Prompt produces a system prompt separated from the body by one blank line; no backslashes appear.

**Completed:** 2026-07-29 · `dc32952`

---

### A7 — Per-prompt debounce: rapid cross-prompt edits lose saves — [P0] [Opus 4.8] [M]
**Problem:** `updatePromptInApi` is a single debounced closure created once ([src/contexts/PromptContext.tsx:144-181](src/contexts/PromptContext.tsx#L144-L181)); one internal timer serves all prompts. Editing prompt A then prompt B within the debounce window cancels A's pending save — A's changes are lost. `saveActivePromptIdToApi` shares the pattern.
**Action:** Replace with a keyed debounce (map of prompt-id → timer, or a small `debounceByKey(fn, ms)` utility in `src/utils/`), so each prompt's save is debounced independently. Flush pending saves on unload (`beforeunload`) if straightforward. Apply the audit to `saveActivePromptIdToApi` (single-key, likely fine once A3 reroutes it).
**Acceptance:** Edit prompt A, switch tabs and edit prompt B within 1 s, reload after 2 s: both edits persisted. Existing single-prompt debounce behavior (no request per keystroke) still holds.

**Completed:** 2026-07-29 · `dc32952`

---

### B2 — Standardize Next 15 async `params` in dynamic API routes — [P1] [Sonnet 5] [S]
**Problem:** `[id]` route handlers type `params` as a plain object though Next 15 supplies a Promise. [src/app/api/prompts/[id]/route.ts:10-14](src/app/api/prompts/[id]/route.ts#L10-L14) awaits it in the body but the catch blocks read `params.id` synchronously (`:41`, `:108`, `:151`) — logging `undefined`. [src/app/api/components/[id]/route.ts:22](src/app/api/components/[id]/route.ts#L22) never awaits at all, which Next flags and will break in a future release.
**Action:** In every dynamic route: type `params: Promise<{ id: string }>`, `const { id } = await params;` once at the top, and use `id` everywhere including catch blocks.
**Acceptance:** `npm run build` passes with no `params` warnings; forcing an error in a handler logs the real id.
**Notes on delivery.** ✅ **Done in `dc32952`**, pulled forward because A5 could not be verified without it — `next build` failed on this type error, so the production image was unbuildable. Both `[id]` routes now type `params` as a Promise, await it once at the top, and use `id` in their catch blocks.

**Completed:** 2026-07-29 · `dc32952`

---

### B5 — Escape variable names in regex substitution — [P1] [Sonnet 5] [S]
**Problem:** `replaceVariables` builds `new RegExp("\\{\\{" + variableName + "\\}\\}")` ([src/utils/variableUtils.ts:68](src/utils/variableUtils.ts#L68)); a name containing regex metacharacters (`.`, `(`, `+`, …) breaks or mis-substitutes.
**Action:** Escape the name (standard `escapeRegExp` helper) or replace via `split("{{" + name + "}}").join(value)`.
**Acceptance:** A variable named `price ($usd)` substitutes correctly everywhere it appears.
**Notes on delivery.** ✅ **Done as part of D7** (see [`BACKLOG-completed.md`](BACKLOG-completed.md)), whose token-scanning rewrite of `replaceVariables` removed the dynamic `RegExp` entirely. Acceptance re-checked against the shipped code: `replaceVariables('Costs {{price ($usd)}} today, {{price ($usd)}} tomorrow.', { 'price ($usd)': '£4' })` substitutes both occurrences.

**Completed:** 2026-07-29 · `1688707`

---

### B9 — Compose volume fails on fresh checkout — [P1] [Sonnet 5] [S]
**Problem:** `docker-compose.yml:29` declares `prompt_builder_data` with `external: true`; a fresh `docker compose up` errors until the operator manually runs `docker volume create prompt_builder_data`. Undocumented.
**Action:** Make the volume non-external (compose-managed), or keep external and document the create step in README. Prefer non-external unless there's a reason to share the volume.
**Acceptance:** `docker compose up` succeeds on a machine that has never created the volume; data persists across `down`/`up`.
**Notes on delivery.** ✅ **Done in `dc32952`** as part of A5, whose acceptance required a from-scratch `docker compose up --build`. The volume is now compose-managed. Verified with no pre-existing volume (`docker volume ls` was empty, which is exactly why `external: true` failed) and across a full `down`/`up` cycle.

---

**Completed:** 2026-07-29 · `dc32952`

---

### B1 — Linked-component sync loop: `originalContent` never updated — [P1] [Sonnet 5] [S]
**Problem:** `updateSectionFromLinkedComponent` updates a section's `content`/`type`/`name` but not `originalContent` ([src/contexts/PromptContext.tsx:494-508](src/contexts/PromptContext.tsx#L494-L508)). The Section effect re-syncs whenever `linkedComponent.content !== section.originalContent` ([src/components/PromptEditor/Section/index.tsx:58-63](src/components/PromptEditor/Section/index.tsx#L58-L63)), so after one sync the comparison stays true forever — redundant updates and a perpetually `dirty` section on every `treeData` change.
**Action:** Set `originalContent` to the linked component's content inside `updateSectionFromLinkedComponent`.
**Acceptance:** Edit a linked component; the section syncs once, is not re-marked dirty on unrelated tree changes, and React DevTools shows no repeated update loop.


**Completed:** 2026-07-29 · `34f3a78`

---

### B3 — Enable SQLite foreign-key enforcement — [P1] [Sonnet 5] [S]
**Problem:** `src/lib/db.ts` never runs `PRAGMA foreign_keys = ON` (better-sqlite3 defaults OFF), so every `ON DELETE CASCADE` / `SET NULL` in `scripts/init-db.mjs` is dead. Folder deletes rely on a cascade that never fires; the prompts DELETE route compensates manually.
**Action:** Add `db.pragma('foreign_keys = ON');` at connection open in `src/lib/db.ts` (next to the existing WAL pragma, ~`:24`). Re-test: deleting a folder cascades to children; deleting the active prompt nulls `app_config.active_prompt_id`.
**Acceptance:** Delete a folder with children via the API — child rows are gone; existing routes still pass manual smoke tests (no new FK violations on normal flows, e.g. bulk save inserting children before parents must still work — verify insert order or use deferred approach).


**Notes on delivery.** The premise was wrong: better-sqlite3 enables foreign keys by default, so a fresh connection already reports `foreign_keys=1` and the cascades were never dead. Verified by running the same parent/child delete three ways — driver default and explicit `ON` both cascade; only an explicit `OFF` orphans the child. The pragma was still added to `src/lib/db.ts` so the requirement is stated rather than inherited from a driver default. Acceptance re-checked against the live API: deleting a folder removes its children (the route issues a single `DELETE` by id, so this is the cascade), and deleting the active prompt nulls `app_config.active_prompt_id`.

**Completed:** 2026-07-29 · `34f3a78`

---

### B4 — Folder expansion state never restored — [P1] [Sonnet 5] [S]
*Scope narrowed 2026-07-29: the SELECT half landed in `dc32952` as a side effect of A4. The mapping half is still open, so the symptom is unchanged.*
**Problem:** `GET /api/components` now returns `is_expanded`, but `buildTreeFromApiData` mis-maps it for every non-root folder: [src/contexts/TreeContext.tsx:172](src/contexts/TreeContext.tsx#L172) tests `item.is_expanded === true`, while SQLite yields the number `1` — so the comparison is always false and every folder below the root still loads collapsed. The root folder is handled separately and correctly (`:148` tests `=== 1`).
**Action:** Map the integer to a boolean at `:172` the way `:148` already does (`=== 1`), or normalize `is_expanded` to a boolean once when the API response is parsed so both call sites agree.
**Acceptance:** Expand some nested folders, reload: expansion state is restored. Verified against the live API, which returns `is_expanded` as a number (`1`/`0`), not a boolean.


**Completed:** 2026-07-29 · `34f3a78`

---

### B6 — Unify the two markdown parsers — [P1] [Opus 4.8] [L]
**Problem:** The same markdown file parses differently depending on entry path. Server ingest uses a `Heading:` line regex `^([A-Za-z][A-Za-z ]{0,30}):\s*(.*)$` ([src/utils/markdownParser.ts:27](src/utils/markdownParser.ts#L27)) — prose like `Note: see below` starts a bogus section, and headings > 31 chars or containing digits are silently dropped into body text. The client importer splits on `#` ATX headers with fenced-code awareness ([src/utils/markdownImport.ts:63](src/utils/markdownImport.ts#L63)).
**Action:** Extract one shared, header-based parsing core (pure, no MUI/React imports — respect the client/server split documented at [markdownImport.ts:4-7](src/utils/markdownImport.ts#L4-L7)) used by both `parsePromptMarkdown` (ingest) and `parseMarkdownByHeaders` (import modal). Align section-type mapping with the registry in `src/lib/frameworks.ts` (aliases, framework detection). Keep any `# type: Title` special-casing in one place.
**Acceptance:** The same sample file POSTed to `/api/prompts/ingest` and imported via the UI produces identical section names, types, and content. Unit tests cover: prose colons, long headings, fenced code containing `#`, and the `# type: Title` form.


**Notes on delivery.** Sharing the registry with server code required splitting `frameworks.ts`: the pure data moved to `src/lib/frameworkTypes.ts` and `frameworks.ts` now re-exports it plus the MUI icons, so its twelve existing importers were unchanged. The legacy `Heading: text` line format is retained as a fallback, used only when a file has no top-level `#` headers, so prompt files already in the n8n watch folder keep ingesting — a straight cut-over would have broken them.

**Completed:** 2026-07-29 · `34f3a78`

---

### B7 — Finish the markdown-import feature loose ends — [P1] [Opus 4.8] [M]
*(Assumes the current import/frameworks changeset is committed.)*
**Problem/Action — four items:**
1. **Duplicated headings:** `parseMarkdownByHeaders` keeps the `# Header` line as the first line of `content` ([src/utils/markdownImport.ts:119](src/utils/markdownImport.ts#L119)) and `ImportPromptModal` stores it verbatim ([src/components/Modal/ImportPromptModal.tsx:149](src/components/Modal/ImportPromptModal.tsx#L149), `:182`); compiled prompts re-emit their own per-section header, doubling it. Strip the heading line from stored content (the name already carries it).
2. **Empty-tree dangling links:** `handleImport` only inserts components into the tree `if (root)` ([ImportPromptModal.tsx:167](src/components/Modal/ImportPromptModal.tsx#L167)) but always creates the prompt with `linkedComponentId`s (`:180-189`). On an empty tree this yields sections linked to nonexistent components. Create the root folder when missing (or import unlinked in that case).
3. **Missing drag colors for new types:** `TreeNode.tsx:98` builds `dragging-component-${type}` but `App.scss:42-60` styles only the legacy five types. Drive the drag-preview border color from the `frameworks.ts` registry (inline CSS var, like Section's `--section-color`) instead of per-type SCSS classes.
4. **Lint check:** an `eslint-disable-next-line react-hooks/exhaustive-deps` was removed at [src/components/PromptEditor/Section/index.tsx:65](src/components/PromptEditor/Section/index.tsx#L65) without changing the dep array — run `npm run lint` and resolve whatever surfaces.
**Acceptance:** Importing a markdown file then copying the compiled prompt shows each heading once; import into a brand-new empty library works with functional links; dragging a component of a new type (e.g. `goal`) shows its registry color; `npm run lint` is clean.


**Completed:** 2026-07-29 · `34f3a78`

---

### B8 — Define and enforce the API trust model — [P1] [Opus 4.8] [M]
**Problem:** Every route is unauthenticated, including destructive `POST /api/components` (full library replace) and `POST /api/prompts/ingest` (arbitrary writes, no body-size cap). Fine for localhost-only, but the compose/n8n setup reaches across containers and can expose port 3000 to the LAN.
**Action:**
- Bind the published port to loopback in `docker-compose.yml` (`127.0.0.1:3000:3000`) as the default; document how to widen it deliberately.
- Add an optional shared-secret header check to `/api/prompts/ingest` (secret via env var; skip check when unset), and set the header in the n8n workflow (`scripts/n8n-workflow-prompt-ingest.json`).
- Add a request body-size limit and shape validation (e.g. zod) to `ingest` and `settings` POST bodies.
- Document the trust model (localhost, single user) in README.
**Acceptance:** Default compose is unreachable from other LAN hosts; ingest rejects wrong/missing secret when configured and oversized bodies with 4xx; README states the model.

---


**Completed:** 2026-07-29 · `34f3a78`

---

### D7 — Variable choice lists (`{{a/b/c}}` dropdowns) — [P3] [Opus 4.8] [M]
*Depends on: nothing. **Absorbs B5.** Self-contained — can land before the C-block.*

**Problem:** Every `{{token}}` becomes one free-text `<textarea>` in the Variables pane ([src/components/VariablesPane/index.tsx:104-117](src/components/VariablesPane/index.tsx#L104-L117)). That is right for open-ended values (`{{tone}}`) but wrong when a variable has a small, known set of valid values — the user retypes `teams` every time and typos ship silently into the copied prompt.

**Spec:** A `/` inside the braces means "these are the choices". `{{mail/teams/calendar}}` renders as a dropdown; a `Custom…` entry falls back to today's textarea so free text is never locked out. An optional label form `{{channel: mail/teams/calendar}}` gives long lists a readable name. **No DB migration and no type changes** — `prompt.variables` stays `Record<string, string>`; only *what variables exist* and *how one renders* change.

1. **Grammar** — in `src/utils/variableUtils.ts`, applied to the trimmed inner text of each token:
   - **Reserved sigils.** Inner text starting with `>`, `#`, or `!` is not a variable: skip it in both extraction and substitution (reserves D2's `{{> Component Name}}`).
   - **Label split.** Match `^([^:/]+):\s*(.+)$` → `label` = group 1 trimmed, `rest` = group 2. The label part may not contain `/`; that is what stops `https://example.com` parsing as a label.
   - **Options.** Split `rest` (or the whole inner text if unlabelled) on `/`. Options exist only if there are **≥2 parts and every part is non-empty after trimming**. Repeated choices are collapsed (first-appearance order); if dedupe leaves fewer than two distinct choices — `{{a/a}}` — it is not a list and falls back to free text.
   - **No options ⇒ no behavior change.** The token is a free-text variable keyed on the whole trimmed inner text, byte-identical to today. A label only activates alongside a real option list, so `{{Note: see below}}` and `{{tone: formal}}` keep working exactly as they do now.
   - **Key (storage identity):** labelled options → the label; unlabelled options → `options.join('/')` (so spacing is irrelevant); free text → the trimmed inner text.
   - **Display label:** the label / `options.join(' / ')` / the inner text respectively.
   - **Merging:** same key twice ⇒ one pane entry, option lists unioned in first-appearance order. `{{channel: mail/teams}}` and a bare `{{channel}}` elsewhere share one value.
   - Consequence: `/` (and `:` before an option list) become reserved in variable names, with no escape hatch. The all-parts-non-empty guard already lets URLs and `a//b` typos fall through to free text.

   Cases the parser must satisfy, in order:

   | Token | Key | Options |
   |---|---|---|
   | `{{tone}}` | `tone` | — |
   | `{{mail/teams/calendar}}` | `mail/teams/calendar` | mail, teams, calendar |
   | `{{ mail / teams }}` | `mail/teams` | mail, teams |
   | `{{channel: mail/teams/calendar}}` | `channel` | mail, teams, calendar |
   | `{{Note: see below}}` | `Note: see below` | — |
   | `{{tone: formal}}` | `tone: formal` | — |
   | `{{https://example.com}}` | `https://example.com` | — |
   | `{{a//b}}` | `a//b` | — |
   | `{{> Component Name}}` | *(skipped)* | — |

2. **Parser API** — add to [src/utils/variableUtils.ts](src/utils/variableUtils.ts):
   ```ts
   export type VariableSpec = { key: string; label: string; options: string[] }; // options: [] = free text
   export const parseVariableToken = (inner: string): VariableSpec | null;       // null = reserved sigil
   export const extractVariableSpecs = (text: string): VariableSpec[];
   export const extractVariableSpecsFromSections = (sections): VariableSpec[];   // merges, unions options
   ```
   Export one shared `VARIABLE_TOKEN_RE` and use it everywhere, replacing the three duplicated copies of the pattern ([variableUtils.ts:16](src/utils/variableUtils.ts#L16), `:68`, [HighlightedTextarea/index.tsx:144](src/components/HighlightedTextarea/index.tsx#L144)). Keep `extractVariables`/`extractVariablesFromSections` returning `string[]`, reimplemented as `…Specs(…).map(s => s.key)`, so `buildVariablesObject` ([src/utils/markdownParser.ts:65-71](src/utils/markdownParser.ts#L65-L71)) and the ingest path need no edit.

3. **Substitution** — rewrite `replaceVariables` ([variableUtils.ts:61-73](src/utils/variableUtils.ts#L61-L73)) to scan tokens instead of rebuilding them, which is the entire B5 fix plus the trim-asymmetry fix and removes the dynamic `RegExp`:
   ```ts
   text.replace(VARIABLE_TOKEN_RE, (match, inner) => {
     const spec = parseVariableToken(inner);
     if (!spec) return match;                                    // reserved sigil
     return spec.key in variables ? (variables[spec.key] ?? '') : match;
   });
   ```
   Preserved: unknown keys stay as literal `{{…}}`; an empty value removes the token. Fixed: `{{ tone }}` now substitutes (today it is listed in the pane and then never replaced, because extraction trims but substitution rebuilds the literal token), and regex metacharacters in names are inert.

4. **Context** — add `getPromptVariableSpecs(promptId): VariableSpec[]` beside `getPromptVariableNames` ([src/contexts/PromptContext.tsx:598-603](src/contexts/PromptContext.tsx#L598-L603)), reading the fresh `prompts` array, and expose it on the context value + type.

5. **UI** — new `src/components/VariablesPane/VariableField.tsx`, props `{ spec, value, onChange }`:
   - `spec.options.length === 0` → render today's `<textarea>` verbatim including its placeholder. Free-text variables must look and behave exactly as they do now.
   - Otherwise a `<select>`: disabled placeholder `Select an option…` (selected while `value === ''`), one option per entry, separator, then `Custom…`.
   - **Mode is derived, not persisted:** `isCustom = forceCustom || (value !== '' && !spec.options.includes(value))`, where `forceCustom` is local state set only by picking `Custom…`, cleared when a real option is picked or `spec.key` changes. This makes values stored before the token grew an option list — or typed then removed from the list — reopen correctly in custom mode.
   - In custom mode the select reads `Custom…` and the textarea renders beneath it, autofocused.
   - An unset choice variable stays empty and substitutes to nothing on Copy, matching how unfilled free-text variables behave today.
   - [VariablesPane/index.tsx](src/components/VariablesPane/index.tsx): swap `variableNames: string[]` for specs, key local state and the add/prune effect (`:23-51`) on `spec.key`, render `<VariableField>` per spec with `spec.label` as the label. Leave the Save/Reset flow alone — that is **C13**.

6. **Styling & highlighting** — style `.variable-select` to match `.variable-input` ([VariablesPane.scss:89-111](src/components/VariablesPane/VariablesPane.scss#L89-L111)) plus a custom chevron, since native select arrows ignore the dark theme; the `.variable-label::before/::after` braces (`:74-86`) still work for labels. In [HighlightedTextarea/index.tsx:142-147](src/components/HighlightedTextarea/index.tsx#L142-L147) swap the plain string replace for a replacer that parses the token and adds a `highlighted-variable--choice` modifier when it has options, with a style beside [HighlightedTextarea.scss:47-52](src/components/HighlightedTextarea/HighlightedTextarea.scss#L47-L52). Note the highlighter runs on HTML-escaped text, but only `& < >` are escaped, so `/` and `:` survive and the parser works unchanged. Document the three token forms in README.

**Acceptance:** `Send this via {{mail/teams/calendar}} and use a {{channel: formal/casual}} tone.` yields two dropdowns in the pane and choice-styled tokens in the editor. Picking `teams` and copying produces `Send this via teams`. Picking `Custom…`, typing `slack`, saving and reloading reopens the field in custom mode with `slack`, and Copy substitutes it. Leaving the second unset emits nothing in its place with no stray braces. Adding a bare `{{channel}}` in another section still shows one pane entry and substitutes both tokens. `{{tone}}` behaves exactly as before. Regression checks that fail on pre-D7 code: `replaceVariables('{{ tone }}', { tone: 'x' }) === 'x'` and `replaceVariables('{{v1.0/v2.0}}', { 'v1.0/v2.0': 'v2.0' }) === 'v2.0'` (B5). `npm run lint` and `npm run build` clean.

**Completed:** 2026-07-28 · `1688707` (follow-up fixes in `dc32952`)

**Post-release fix (2026-07-29).** A token repeating a choice — `{{VariableOne/VariableOne}}` — produced duplicate `<option>` React keys and threw "Encountered two children with the same key" in the browser. Fixed in `parseOptions` rather than in the component, so extraction, merging and substitution all agree: duplicates collapse, and a token left with fewer than two distinct choices degrades to free text.

**Notes on delivery.** Implemented as specified, with one deviation: `HighlightedTextarea` escaped `>` to `&gt;` *before* matching tokens, which hid the reserved sigil from the parser, so escaping was moved to run per segment inside the match loop instead of up front. Verified by 25 parser/substitution assertions (including the two pre-D7 regression cases), `npm run lint` clean, and `npx tsc --noEmit` clean across `src/`. `npm run build` still fails, but identically on the pre-change tree — that failure is **B2**, in dynamic API route files this item did not touch.

### C1 — Re-enable disabled lint rules and fix violations — [P2] [Sonnet 5] [M]
**Problem:** `eslint.config.mjs:15-24` disables `react-hooks/exhaustive-deps`, `@typescript-eslint/no-unused-vars`, and `no-explicit-any` — the safety nets that would have caught several bugs above. `as any` casts at `TreeContext.tsx:129,148,180` among others.
**Action:** Re-enable the three rules; fix resulting violations (do C2's dead-code removal first — it eliminates many). Where a dep-array exclusion is genuinely intended, keep a targeted `eslint-disable-next-line` with a one-line reason.
**Acceptance:** `npm run lint` passes with the rules on; no blanket rule-offs remain in the config.

**Completed:** 2026-08-04 · `d86f82d`

---

### C2 — Remove dead dependencies and dead code — [P2] [Sonnet 5] [M]
**Problem:** Leftovers from the pre-SQLite hosted era. Dependencies unused anywhere: `@supabase/*`, `mysql2`, `bcryptjs`, `tunnel-ssh`, `posthog-*`, `dotenv`, `ts-node`. Dead code: `src/hooks/useDragDrop.ts` and `src/hooks/useAutosizeTextArea.ts` (never imported); `getNodePath` (useTreeData), `copyPromptToClipboard` and `createSectionFromComponent` (usePrompts); unused React imports at `MenuBar/index.tsx:5`; dead `formData` fields `autoSave/defaultPromptName/defaultSectionType/theme` in [SettingsModal.tsx:22-29](src/components/Modal/SettingsModal.tsx#L22-L29); misleading "placeholder and not fully implemented" warning in `duplicatePrompt` ([PromptContext.tsx:263](src/contexts/PromptContext.tsx#L263) — it is implemented); inert `useImperativeHandle` fake-textarea in `HighlightedTextarea` (`index.tsx:37-46`) and its dead `autosize` prop; no-op `library-options` button ([Sidebar/index.tsx:125-129](src/components/Sidebar/index.tsx#L125-L129)) — wire it to something or remove it.
**Action:** Delete the deps (`npm uninstall …`), delete the dead files/functions/fields, re-verify each with a grep for imports before removal. Keep `dotenv` only if any script actually loads it.
**Acceptance:** `npm run build` and the app's main flows work; `package.json` lists no unused runtime deps; grep finds no references to removed symbols.

**Completed:** 2026-08-04 · `d86f82d`

---

### C3 — Single source of truth for compiled prompt text — [P2] [Opus 4.8] [M]
**Problem:** Two divergent implementations of "the prompt as text": `getCompiledPromptText` emits `# type: name` headers and applies neither variables nor the system prompt ([PromptContext.tsx:527-532](src/contexts/PromptContext.tsx#L527-L532)), while the real copy path in [ActionBar.tsx:40-54](src/components/PromptEditor/ActionBar.tsx#L40-L54) strips headers and applies variables.
**Action:** Create `src/utils/compilePrompt.ts`: `compilePrompt(prompt, settings, variableValues, opts)` handling headers (per markdown-prompting setting), variable substitution (via B5-fixed util), and system-prompt prepending. Use it from both ActionBar and `getCompiledPromptText`; delete the duplicated logic. This is also where B7-1's "headings once" rule becomes testable, and the seam for D4 formatting.
**Acceptance:** Copy output is byte-identical to before (modulo the A6 fix); both call sites use the shared function; unit tests cover header on/off, variables, system prompt.

**Completed:** 2026-08-04 · `d86f82d`

---

### C4 — Deduplicate the default system prompt — [P2] [Sonnet 5] [S]
**Problem:** Three divergent copies: `AppContext.tsx:18`, `SettingsModal.tsx:42`, and `settings/route.ts:17` (truncated server-side, so DB defaults differ from client defaults).
**Action:** Move the full text to one shared constant (e.g. `src/lib/defaults.ts`, importable by both client and server code) and import it in all three places.
**Acceptance:** Grep shows a single definition; a fresh DB's default matches the client's.

**Completed:** 2026-08-04 · `d86f82d`

---

### C5 — Real loading, error, and failure states — [P2] [Sonnet 5] [M]
**Problem:** `isPromptsLoading`/`isTreeLoading` exist but nothing renders them; `src/app/loading.tsx` is `<div>loading...</div>` and `error.tsx` is the default stub; failed optimistic deletes are swallowed ([PromptContext.tsx:342-347](src/contexts/PromptContext.tsx#L342-L347)) leaving UI and DB out of sync; most fetch failures are console-only.
**Action:** Render lightweight skeleton/loading states in Sidebar and PromptEditor while loading; style `loading.tsx`/`error.tsx` properly; on failed mutations, revert the optimistic update and surface a toast/banner (a minimal toast utility is enough — no new dependency required).
**Acceptance:** Throttled network shows loading states; killing the server mid-delete restores the prompt in the UI with a visible error message.

**Completed:** 2026-08-04 · `d86f82d`

---

### C6 — Consistent destructive-action confirmation — [P2] [Sonnet 5] [S]
**Problem:** Deleting a component/folder asks via `window.confirm` ([TreeNode.tsx:188-198](src/components/Sidebar/TreeView/TreeNode.tsx#L188-L198)); deleting a prompt tab deletes instantly with no confirmation ([PromptTabs.tsx:48-52](src/components/PromptEditor/PromptTabs.tsx#L48-L52)); `window.alert` is used elsewhere. Blocking native dialogs clash with the app's modal system.
**Action:** Add a small reusable `ConfirmModal` on `ModalBase`; use it for tree deletes and prompt-tab deletes; remove `window.confirm`/`alert` usages.
**Acceptance:** Both delete flows show the same styled confirmation; no `window.confirm`/`window.alert` remain in `src/`.

**Completed:** 2026-08-04 · `d86f82d`

---

### C7 — Modal and landmark accessibility — [P2] [Sonnet 5] [M]
**Problem:** `ModalBase` has no `role="dialog"`/`aria-modal`, no focus trap, no Escape handling, and closes on any document `mousedown` outside ([ModalBase.tsx:43-54](src/components/Modal/ModalBase.tsx#L43-L54)) — which fires mid-text-selection. `layout.tsx:21-23` wraps children in `<main>` and `page.tsx:49` renders another `<main>` (duplicate landmark).
**Action:** Add dialog semantics, focus trap (focus first element on open, restore on close), Escape-to-close; close on `click` outside rather than `mousedown`. Remove one of the nested `<main>`s (keep the one in `page.tsx`; make layout's wrapper a `<div>`).
**Acceptance:** Keyboard-only: open modal → focus lands inside, Tab cycles within, Escape closes, focus returns to trigger. Selecting text inside a modal and releasing outside does not close it. One `<main>` in the DOM.

**Completed:** 2026-08-04 · `d86f82d`

---

### C8 — Consume TreeContext directly in the tree (remove prop drilling) — [P2] [Sonnet 5] [M]
**Problem:** `Sidebar → TreeView → TreeNode` threads ~14 props through each level and recursively ([TreeView.tsx:32-49](src/components/Sidebar/TreeView/TreeView.tsx#L32-L49), [TreeNode.tsx:319-339](src/components/Sidebar/TreeView/TreeNode.tsx#L319-L339)) although everything lives in `TreeContext`.
**Action:** Have `TreeNode`/`TreeView` call `useTreeContext()` for handlers and shared state; keep only per-node data (`node`, `depth`) as props. Memoize `TreeNode` if re-render breadth becomes visible.
**Acceptance:** Prop lists shrink to node-local data; all tree interactions (rename, delete, drag, expand) still work.

**Completed:** 2026-08-04 · `d86f82d`

---

### C9 — Server-side validation and deterministic ordering — [P2] [Sonnet 5] [S]
**Problem:** `GET /api/prompts` has no `ORDER BY` ([prompts/route.ts:18](src/app/api/prompts/route.ts#L18)) — tab order is arbitrary SQLite order. `sections`/`variables`/`settings_json` are persisted without shape validation; one malformed node aborts the entire bulk tree save via the CHECK constraint (`init-db.mjs:42`) with no per-node validation before the loop.
**Action:** Add `ORDER BY num, created_at` to the prompts list. Validate JSON shapes on write (zod schemas shared from `src/types/`); in the bulk components save, validate all nodes first and return a 400 naming the offending node before touching the DB.
**Acceptance:** Tab order is stable across reloads; posting a malformed node returns 400 with a useful message and leaves the library untouched.

**Completed:** 2026-08-04 · `d86f82d`

---

### C10 — Versioned DB migrations — [P2] [Opus 4.8] [M]
**Problem:** `scripts/init-db.mjs` is `CREATE TABLE IF NOT EXISTS` only; schema evolution (e.g. the retrofitted `variables` column that routes defensively `COALESCE`) is ad hoc. Any future column addition breaks existing self-hosted DBs.
**Action:** Add a tiny migration runner keyed on `PRAGMA user_version`: numbered migration files (SQL or JS) applied in order inside a transaction at startup (from `src/lib/db.ts`) or via `db:init`. Migration 1 = current schema. Document adding a migration in CONTRIBUTING.md.
**Acceptance:** Fresh DB and existing DB both end at the same `user_version` with identical schema (`sqlite3 .schema` diff empty); a sample migration adding a column applies exactly once.

**Completed:** 2026-08-04 · `d86f82d`

---

### C11 — Watcher resilience: periodic rescan — [P2] [Sonnet 5] [S]
**Problem:** `scripts/n8n-prompt-watcher.ps1` sweeps existing files only at startup (`:158`); if the webhook is down when a file arrives, the file is never retried until the watcher restarts (rename-on-success at `:118` means unprocessed files keep their `Prompt - *.md` name).
**Action:** In the main loop, every N minutes (e.g. 5) re-enumerate the watch dir for `Prompt - *.md` files older than the debounce window and enqueue any not already queued. The idempotent upsert on the server makes duplicate delivery safe.
**Acceptance:** Stop n8n, drop a file, restart n8n: within the rescan interval the file is ingested and renamed `Uploaded - …` with no watcher restart.

**Completed:** 2026-08-04 · `d86f82d`

---

### C12 — Test infrastructure and first test suite — [P2] [Opus 4.8] [L]
**Problem:** Zero tests, no runner, no `test` script (`package.json` has only `dev/build/start/lint/db:init`).
**Action:** Add Vitest + React Testing Library (+ `@vitejs/plugin-react`, jsdom). First suites, in value order: the shared compile utility (C3); the unified markdown parser (B6) edge cases; `variableUtils` incl. B5 regression; PromptContext reorder persistence (A2 regression — assert the payload passed to fetch); one API route test against a temp SQLite file (better-sqlite3 in-memory or tmp path via env override in `src/lib/db.ts`). Add `"test": "vitest run"` and mention it in CONTRIBUTING.md.
**Acceptance:** `npm test` runs green locally; A2/A6/B5 each have a test that fails on the pre-fix code.

**Completed:** 2026-08-04 · `d86f82d`

---

### C13 — VariablesPane: stop silently discarding unsaved values — [P2] [Sonnet 5] [S]
**Problem:** The pane mirrors `prompt.variables` into local `variableValues` ([VariablesPane/index.tsx:15-17](src/components/VariablesPane/index.tsx#L15-L17)) and persists only on explicit Save (`:61-66`); the sync effect (`:51`) resets local state when switching prompts, discarding unsaved edits without warning. Also `getPromptVariables` reads the stale `promptsRef` while `getPromptVariableNames` reads fresh `prompts` (`PromptContext.tsx:591-603`) — inconsistent sources.
**Action:** Persist variable values on blur or a short debounce (drop the explicit Save, or keep it as a no-op affordance); make both getters read the same fresh source.
**Acceptance:** Type a variable value, switch prompt tabs and back: the value survives without pressing Save.

**Completed:** 2026-08-04 · `d86f82d`

**Note.** Half of this item was already fixed: both `getPromptVariables` and `getPromptVariableNames` were reading the fresh `prompts` array by the time the work started, so only the discard-on-switch half remained.

---

## Notes on delivering the C block

**Two latent defects surfaced while writing C12's tests and were fixed alongside them.** Both were the same root cause as A2 — `promptsRef` in `PromptContext` was refreshed from an effect, so it lagged one render behind the state it mirrored:

1. A mutation dispatched on the same tick as the initial load silently did nothing, because the ref was still `[]` when `applyToPromptSections` looked for the prompt. Intermittent in practice, and the reason the A2 regression test failed only under parallel test load.
2. Two mutations from one handler (say an edit and a reorder) both read the pre-mutation state, so the second overwrote the first — on screen *and* in the payload.

`setPrompts` and `setActivePromptId` are now wrappers that write the ref synchronously before calling the underlying setter, so no read can see stale data. This is what A2's fix should have been; routing the mutators through `applyToPromptSections` narrowed the window rather than closing it.

**Order of work.** C12 first as the backlog suggested, which paid for itself immediately (above). Then C2 → C1, since dead-code removal eliminated a good share of the lint violations. C1's `no-explicit-any` cleanup produced two small shared modules worth knowing about: `src/lib/dbRows.ts` (row shapes as SQLite actually returns them — JSON columns still strings, booleans still 0/1) and `src/types/events.ts` (typed `WindowEventMap` entry for the `node-dropped` custom event).

**C3 deviation.** "Copy output is byte-identical to before" holds for the default settings, where headers stay off. With markdown prompting *on*, the compiler now emits one `# Type: Name` heading per section — which the shipped system prompt has always promised the model ("Each section begins with a level-1 markdown heading") and which B7-1 explicitly anticipated. Headings use the registry label, so they round-trip back through `parseHeading` on import.

**C2 deviation.** `typed.js` was also unused and was removed, though the item did not list it; the acceptance criterion asked for no unused runtime dependencies. The `library-options` button was removed rather than wired to anything, since nothing in the current UI belongs behind it.
