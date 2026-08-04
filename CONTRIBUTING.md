# Contributing to Prompt Builder 👋

We welcome contributions from the community! Whether you're fixing bugs, proposing new features, or improving documentation, your help makes this project better for everyone.

---

## **Development Setup** 💻

### Prerequisites
- Node.js (v18 or higher)
- npm (v9 or higher)
- Google Chrome (for testing the extension)

### Installation
1. Fork and clone the repository:
   - $git clone https://github.com/falktravis/prompt-builder.git
   - $cd prompt-builder

Install dependencies:
  - $npm install

Start the development server:
  - $npm run dev

Build for production:
  - $npm run build

Run the tests:
  - $npm test          # one pass
  - $npm run test:watch

---

## Tests 🧪

Vitest with React Testing Library, in [`tests/`](tests/).

- `*.test.ts` files run in Node — use these for pure utilities, API routes and
  anything touching `better-sqlite3`.
- `*.dom.test.tsx` files render components; the default environment is `jsdom`.
  Suites that must opt out add a `// @vitest-environment node` docblock on the
  first line (see `tests/migrations.test.ts`).

Tests that need a database point `PROMPT_BUILDER_DB_PATH` at a temp file **before**
importing anything that pulls in `src/lib/db.ts` — that module opens the
connection at import time, so the import has to be dynamic
(`tests/promptsRoute.test.ts` is the worked example). Close the connection in
`afterAll`, or Windows will refuse to delete the file.

When you fix a bug, add the test that fails against the old code and say so in a
comment. Several suites are named for the backlog item they lock in.

---

## Database migrations 🗃️

The schema version lives in SQLite's own `PRAGMA user_version`. Migrations are
numbered from 1 and applied in order, each inside a transaction that also bumps
the version, so a failure leaves the database exactly where it started.

To add one:

1. Create `scripts/migrations/00N-short-slug.mjs` with the next number:

   ```js
   export default {
     version: 2,
     name: 'add-archived-column',
     sql: `ALTER TABLE prompts ADD COLUMN archived INTEGER DEFAULT 0;`,
     // or, when the change needs to read data:
     // up: (db) => { /* ... */ },
   };
   ```

2. Import it in [`scripts/migrations/index.mjs`](scripts/migrations/index.mjs)
   and append it to `MIGRATIONS`.

Rules:

- **Never edit a migration that has shipped.** Existing databases have already
  applied it and will not run it again. Add a new one instead.
- Versions must be contiguous from 1; the runner throws on a gap or a duplicate.
- Migrations are static ESM imports, not files read from disk, because the same
  runner is bundled into the Next server (`src/lib/db.ts`) as well as run by
  `npm run db:init`.

Migrations run automatically on server start and via `npm run db:init`; both are
idempotent.

---

## Coding Standards 📜
- Follow TypeScript best practices (strict typing, avoid any)
- Use SCSS modules for styling (no inline CSS)
- Prefer functional React components with hooks
- `npm run lint` must be clean. `no-explicit-any`, `no-unused-vars` and
  `react-hooks/exhaustive-deps` are all on; if an exception is genuinely
  correct, use a single-line `eslint-disable-next-line` with the reason, rather
  than turning the rule off globally.

## Submitting Changes 🔄
Create a new branch:
  - $git checkout -b feat/your-feature-name _or_ $git checkout -b fix/your-bug-fix

Commit your changes with a descriptive message:
  - $git commit -m "feat: add undo/redo functionality"

Push to your fork:
  - $git push origin your-branch-name

Open a Pull Request against the main branch:
  - Include a clear description of your changes
  - Reference related GitHub issues (e.g., "Closes #12")
  - Keep commits squashed where appropriate

## Feature Requests & Bugs 🐛
Found a bug or have an idea? Open a GitHub Issue with:
- A descriptive title
- Detailed description (include steps to reproduce for bugs)
- Expected vs actual behavior
- Screenshots/GIFs (if relevant)
- Browser/OS version
