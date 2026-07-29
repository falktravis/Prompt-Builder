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

_Open items remaining: the B, C and D sections of [`BACKLOG.md`](BACKLOG.md)._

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

