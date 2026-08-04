# Prompt Builder — Backlog

Drafted 2026-07-06 from a full code review (frontend, backend/data layer, and the in-flight markdown-import changeset) plus the former "Feature Ideas" list in README.md.

**How to use this file.** Each item is self-contained and written to be executed cold by an AI coding model. Pick an item, read the referenced files, implement, and satisfy the acceptance criteria. Line numbers were accurate at drafting time — treat them as starting points and re-verify against the current code before editing.

**When an item is done.** Once its acceptance criteria genuinely pass, move the whole item verbatim out of this file into [`BACKLOG-completed.md`](BACKLOG-completed.md) under `## Completed`, appending a `**Completed:** <YYYY-MM-DD> · <commit SHA>` line. Keep the ID — IDs are never reused. This file should only ever contain open work.

**Tags.**
- Priority: **P0** data loss / broken behavior · **P1** correctness & robustness · **P2** quality & maintainability · **P3** new features.
- Model: **Sonnet 5** for mechanical/localized changes · **Opus 4.8** for cross-cutting design or feature work.
- Size: **S** < 1 h · **M** half-day · **L** multi-session.

---

## D — P3 New Features
*(Redrafted from the former README "Feature Ideas". Each assumes relevant P0/P1 groundwork above — noted per item.)*

### D1 — Component-level prompt variables — [P3] [Opus 4.8] [L]
*Depends on: C10 (migration), B5.*
**Spec:** Components in the library can declare variables. `{{var}}` extraction already exists at prompt level (`src/utils/variableUtils.ts`, `VariablesPane`). Add: (1) a `variables` JSON column on `component_library` via a migration — name, optional default, optional description per variable; (2) auto-extraction of `{{…}}` placeholders in the component editor (`ComponentModal`) with a small list UI to set defaults/descriptions; (3) when a component is linked into a section, merge its variables (with defaults pre-filled) into the prompt's VariablesPane, deduplicating by name; (4) compile-time substitution stays in the shared compiler (C3).
**Acceptance:** Create a component with `{{tone}}` (default "formal"); drag it into a prompt; VariablesPane shows `tone` pre-filled; Copy Prompt substitutes it; a second component reusing `{{tone}}` shares one pane entry.

### D2 — Component nesting / composition — [P3] [Opus 4.8] [L]
*Depends on: C3.*
**Spec:** A component's content may reference another component by name with `{{> Component Name}}`. Resolution happens at compile time in the shared compiler: replace each reference with the target's (recursively resolved) content; detect cycles and fail compilation with a clear message naming the cycle; unresolved names compile to a visible `[missing: name]` marker. UI: an "insert component reference" affordance in `ComponentModal` (searchable dropdown of library components); referenced components show a badge in the tree. Nested components' variables surface through D1's merge.
**Acceptance:** A→B→C nesting compiles fully expanded; A→B→A reports a cycle instead of hanging; deleting a referenced component makes the missing-marker appear in compiled output.
**Note:** **D7** has landed and reserves the `>` (and `#`, `!`) sigil — `parseVariableToken` in [src/utils/variableUtils.ts](src/utils/variableUtils.ts) returns `null` for them, so `{{> Component Name}}` is already skipped by extraction and substitution and no longer surfaces as a phantom variable. The namespace is free for D2 to claim.

### D3 — Built-in meta-prompting (AI refine) — [P3] [Opus 4.8] [L]
*Depends on: A5 (prod build), B8 (validation pattern).*
**Spec:** An "Improve with AI" action for a section or the whole prompt. Settings gains an Anthropic API key field stored in `app_config.settings_json` (server-side only — the key must never be sent to the browser after save; mask it in the settings GET). New route `POST /api/ai/refine` `{ scope: 'section'|'prompt', content, instruction? }` calls the Anthropic Messages API (model configurable, default the current Sonnet) with a fixed meta-prompt asking for an improved version. UI: button in `SectionHeader`/`ActionBar` → modal showing original vs. suggestion side-by-side → Accept replaces content (marking the section dirty), Reject discards. Handle missing key (prompt user to Settings), API errors (surface message), and never log the key or prompt bodies.
**Acceptance:** With a valid key, refining a section returns a suggestion and Accept updates content; without a key the UI directs to Settings; the key is absent from all client-visible API responses and logs.

### D4 — Automatic formatting — [P3] [Sonnet 5] [M]
*Depends on: C3.*
**Spec:** A `formatPrompt` pure function beside the shared compiler, plus a "Format" action in `ActionBar`: normalize section heading levels per the framework registry (`src/lib/frameworks.ts`), collapse 3+ consecutive blank lines to one, trim trailing whitespace per line, normalize variable spacing (`{{ x }}` → `{{x}}`), and leave fenced code blocks untouched. Offer as both an on-copy toggle in Settings and a manual action.
**Acceptance:** Unit tests cover each rule incl. the fenced-code exemption; formatting is idempotent (`format(format(x)) === format(x)`).
**Note:** **D7** has landed, so the variable-spacing rule must be widened rather than left as-is: normalize choice tokens to D7's canonical form (`{{a/b/c}}` and `{{label: a/b/c}}` — no spaces around `/`, exactly one after `:`) so that `{{ mail / teams }}` normalizes without changing which variable it refers to. Reuse `parseVariableToken` from [src/utils/variableUtils.ts](src/utils/variableUtils.ts) rather than writing a second grammar.

### D5 — Compiled prompt libraries (export / import bundles) — [P3] [Opus 4.8] [M]
*Depends on: B6, B7.*
**Spec:** Export a prompt (with its linked components) or a component folder as a portable single-file bundle (JSON envelope: version, prompts[], components[] with tree structure, variables). Import merges a bundle through the existing `ImportPromptModal` review flow (reusing its type-mapping UI), generating fresh ids and inserting under the root; name collisions get a ` (imported)` suffix. Round-trip must preserve section types, component links, and variables. Export via a download button in the prompt tab context menu and folder context menu.
**Acceptance:** Export a prompt with 3 linked components on machine A; import on a clean DB: identical sections/types/links/variables; importing the same bundle twice produces suffixed copies, not corruption.

### D6 — Style / design refresh — [P3] [Sonnet 5 → Opus 4.8] [L]
*Depends on: B7-3.*
**Spec:** Three workstreams: (1) **Finish the color-system migration** started in the import changeset — the `frameworkTypes.ts` registry is the single source of type colors; remove the legacy per-type SCSS fallbacks in `src/styles/variables/_colors.scss:19-24` once every consumer (drag preview, icons, sections) reads the registry. (2) **Theme toggle UI** — theme state already exists (`page.tsx`, applied as `data-theme` on `<html>`) and `settings.theme` is persisted but has no control; add one in `SettingsModal` (C2 removed the inert `theme` field from its form state, so add it back deliberately alongside a real switch) and audit both themes for contrast. (3) **Token normalization** — consolidate spacing/typography into SCSS variables/mixins (extend `src/styles/variables/`), replacing magic numbers in component SCSS.
**Note:** `src/app/globals.scss` landed with C5 and holds the route-level loading/error chrome and skeleton tokens; fold it into whatever token structure this item settles on rather than leaving two conventions.
**Acceptance:** No hard-coded type colors outside `frameworks.ts`; theme switchable from Settings and persists across reloads; both themes pass a contrast spot-check on Sidebar, editor, and modals.

---

## Suggested sequencing

*The P0, P1 and P2 blocks are all complete and live in [`BACKLOG-completed.md`](BACKLOG-completed.md) — no item appears in both files. Only P3 features remain, and every prerequisite they named now exists:*

- **C3** gave them a shared compiler (`src/utils/compilePrompt.ts`) — the seam D2 expands component references in and D4 formats through.
- **C10** gave them migrations (`scripts/migrations/`), so D1's `variables` column on `component_library` is an ordinary change rather than a schema break for self-hosters.
- **C12** gave them a test runner (`npm test`, suites in `tests/`). New behaviour should arrive with tests; the compiler, parser and variable suites are the models to follow.

Suggested order:

1. **D1** (component-level variables) — smallest step that exercises the new migration path, and D2 builds on its variable merge.
2. **D2** (component nesting), then **D4** (formatting) — both are compiler work and share the `parseVariableToken` grammar.
3. **D5** (export/import bundles) and **D3** (AI refine) are independent of the above and of each other.
4. **D6** (design refresh) last, or in parallel — it touches styling only.
