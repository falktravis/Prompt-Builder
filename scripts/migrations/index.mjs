/**
 * Migration runner
 *
 * Schema version lives in SQLite's own `PRAGMA user_version`, so no bookkeeping
 * table is needed and the version travels with the database file. Migrations
 * are numbered from 1 and applied in order; each runs inside a transaction that
 * also bumps `user_version`, so a failing migration leaves the database exactly
 * where it started.
 *
 * Migrations are static imports rather than files read off disk: the runner is
 * imported by the Next server bundle as well as by `scripts/init-db.mjs`, and a
 * static graph is the only form that survives bundling into `.next/standalone`.
 *
 * To add a migration, see CONTRIBUTING.md.
 */

import initialSchema from './001-initial-schema.mjs';

/**
 * @typedef {object} Migration
 * @property {number} version  1-based, contiguous, never reused
 * @property {string} name     Short slug, used in log output only
 * @property {string} [sql]    Statements to execute
 * @property {(db: import('better-sqlite3').Database) => void} [up]
 *   Programmatic alternative to `sql`, for migrations that need to read data
 */

/** @type {Migration[]} */
export const MIGRATIONS = [initialSchema];

/**
 * Rejects a migration list that would apply in a surprising order — a duplicate
 * or missing version silently skips or double-applies schema changes, and that
 * is much cheaper to catch here than in a half-migrated production database.
 *
 * @param {Migration[]} migrations
 * @returns {Migration[]} The same migrations, sorted ascending by version
 */
export const validateMigrations = (migrations) => {
  const sorted = [...migrations].sort((a, b) => a.version - b.version);

  sorted.forEach((migration, index) => {
    const expected = index + 1;
    if (migration.version !== expected) {
      throw new Error(
        `Migration versions must be contiguous starting at 1; expected ${expected} but found ${migration.version} (${migration.name})`
      );
    }
    if (!migration.sql && !migration.up) {
      throw new Error(`Migration ${migration.version} (${migration.name}) has neither sql nor up()`);
    }
  });

  return sorted;
};

/**
 * Brings a database up to the latest schema version.
 *
 * Safe to call on every startup: migrations at or below the database's current
 * `user_version` are skipped, so this is a no-op once the schema is current.
 *
 * @param {import('better-sqlite3').Database} db
 * @param {Migration[]} [migrations] Defaults to this project's migrations
 * @param {{ log?: (message: string) => void }} [options]
 * @returns {{ from: number, to: number, applied: string[] }}
 */
export const runMigrations = (db, migrations = MIGRATIONS, options = {}) => {
  const log = options.log ?? (() => {});
  const sorted = validateMigrations(migrations);

  const startVersion = db.pragma('user_version', { simple: true });
  const applied = [];

  for (const migration of sorted) {
    if (migration.version <= startVersion) continue;

    // user_version is set inside the same transaction as the schema change, so
    // the two can never disagree after a crash mid-migration.
    const apply = db.transaction(() => {
      if (migration.sql) db.exec(migration.sql);
      if (migration.up) migration.up(db);
      db.pragma(`user_version = ${migration.version}`);
    });

    apply();
    applied.push(`${migration.version}-${migration.name}`);
    log(`Applied migration ${migration.version} (${migration.name}).`);
  }

  const endVersion = db.pragma('user_version', { simple: true });
  if (applied.length === 0) {
    log(`Schema already at version ${endVersion}; nothing to do.`);
  }

  return { from: startVersion, to: endVersion, applied };
};
