// @vitest-environment node
/**
 * C10 — the migration runner.
 *
 * The acceptance criteria: a fresh database and one created by the old
 * `CREATE TABLE IF NOT EXISTS` script end at the same user_version with an
 * identical schema, and a migration applies exactly once.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runMigrations, validateMigrations, MIGRATIONS } from '../scripts/migrations/index.mjs';

let dir: string;
const open = (name: string) => new Database(join(dir, name));

/** The schema exactly as the pre-migration init-db.mjs created it */
const LEGACY_SCHEMA = `
CREATE TABLE IF NOT EXISTS component_library (
    id TEXT PRIMARY KEY,
    parent_id TEXT,
    name TEXT NOT NULL,
    item_type TEXT NOT NULL CHECK(item_type IN ('folder', 'component')),
    content TEXT,
    component_type TEXT,
    is_expanded INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (STRFTIME('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT DEFAULT (STRFTIME('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (parent_id) REFERENCES component_library(id) ON DELETE CASCADE,
    CONSTRAINT check_item_specific_fields CHECK (
        (item_type = 'folder' AND content IS NULL AND component_type IS NULL) OR
        (item_type = 'component' AND content IS NOT NULL AND component_type IS NOT NULL)
    )
);
CREATE TABLE IF NOT EXISTS prompts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    sections TEXT,
    variables TEXT,
    num INTEGER,
    created_at TEXT DEFAULT (STRFTIME('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT DEFAULT (STRFTIME('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE IF NOT EXISTS app_config (
    id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    settings_json TEXT,
    active_prompt_id TEXT,
    updated_at TEXT DEFAULT (STRFTIME('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (active_prompt_id) REFERENCES prompts(id) ON DELETE SET NULL
);
`;

const schemaOf = (db: Database.Database): string[] =>
  db.prepare("SELECT sql FROM sqlite_master WHERE type IN ('table','index') AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all()
    .map((row) => (row as { sql: string | null }).sql ?? '')
    .filter(Boolean);

const versionOf = (db: Database.Database): number => db.pragma('user_version', { simple: true }) as number;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'pb-migrations-'));
});

afterEach(() => {
  // Every test closes its own handles; force is belt-and-braces for Windows,
  // where an unlink of a still-open file throws EPERM
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
});

describe('runMigrations', () => {
  it('brings a fresh database to the latest version', () => {
    const db = open('fresh.db');
    expect(versionOf(db)).toBe(0);

    const result = runMigrations(db);

    expect(result.from).toBe(0);
    expect(result.to).toBe(MIGRATIONS.length);
    expect(result.applied).toHaveLength(MIGRATIONS.length);
    db.close();
  });

  it('leaves a pre-migration database at the same version and schema as a fresh one', () => {
    const legacy = open('legacy.db');
    legacy.exec(LEGACY_SCHEMA);
    // Data written before migrations existed must survive
    legacy.prepare('INSERT INTO prompts (id, name, sections) VALUES (?, ?, ?)')
      .run('p1', 'Existing prompt', '[]');
    expect(versionOf(legacy)).toBe(0);

    runMigrations(legacy);

    const fresh = open('fresh.db');
    runMigrations(fresh);

    expect(versionOf(legacy)).toBe(versionOf(fresh));
    expect(schemaOf(legacy)).toEqual(schemaOf(fresh));
    expect(legacy.prepare('SELECT name FROM prompts WHERE id = ?').get('p1'))
      .toEqual({ name: 'Existing prompt' });

    legacy.close();
    fresh.close();
  });

  it('is a no-op on a second run', () => {
    const db = open('twice.db');
    runMigrations(db);

    const second = runMigrations(db);

    expect(second.applied).toEqual([]);
    expect(second.from).toBe(second.to);
    db.close();
  });

  it('applies a new migration exactly once', () => {
    const db = open('extra.db');
    let upCalls = 0;

    const withExtra = [
      ...MIGRATIONS,
      {
        version: MIGRATIONS.length + 1,
        name: 'add-archived-column',
        up: (database: Database.Database) => {
          upCalls++;
          database.exec('ALTER TABLE prompts ADD COLUMN archived INTEGER DEFAULT 0');
        },
      },
    ];

    runMigrations(db, withExtra);
    runMigrations(db, withExtra);

    expect(upCalls).toBe(1);
    expect(versionOf(db)).toBe(withExtra.length);
    const columns = db.prepare('PRAGMA table_info(prompts)').all() as { name: string }[];
    expect(columns.map(c => c.name)).toContain('archived');
    db.close();
  });

  it('rolls the whole migration back when it fails, leaving user_version untouched', () => {
    const db = open('bad.db');
    runMigrations(db);
    const before = versionOf(db);

    const broken = [
      ...MIGRATIONS,
      {
        version: MIGRATIONS.length + 1,
        name: 'broken',
        sql: 'ALTER TABLE prompts ADD COLUMN ok INTEGER; THIS IS NOT SQL;',
      },
    ];

    expect(() => runMigrations(db, broken)).toThrow();
    expect(versionOf(db)).toBe(before);
    const columns = db.prepare('PRAGMA table_info(prompts)').all() as { name: string }[];
    expect(columns.map(c => c.name)).not.toContain('ok');
    db.close();
  });
});

describe('validateMigrations', () => {
  it('rejects a duplicated version', () => {
    expect(() => validateMigrations([
      { version: 1, name: 'a', sql: 'SELECT 1' },
      { version: 1, name: 'b', sql: 'SELECT 1' },
    ])).toThrow(/contiguous/);
  });

  it('rejects a gap in the sequence', () => {
    expect(() => validateMigrations([
      { version: 1, name: 'a', sql: 'SELECT 1' },
      { version: 3, name: 'c', sql: 'SELECT 1' },
    ])).toThrow(/contiguous/);
  });

  it('rejects a migration with neither sql nor up()', () => {
    expect(() => validateMigrations([{ version: 1, name: 'empty' }])).toThrow(/neither sql nor up/);
  });

  it('sorts by version', () => {
    const sorted = validateMigrations([
      { version: 2, name: 'b', sql: 'SELECT 1' },
      { version: 1, name: 'a', sql: 'SELECT 1' },
    ]);
    expect(sorted.map((m) => m.name)).toEqual(['a', 'b']);
  });

  it("accepts this project's own migration list", () => {
    expect(() => validateMigrations(MIGRATIONS)).not.toThrow();
  });
});
