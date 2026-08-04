// src/lib/db.ts
/**
 * SQLite Database Connection
 * Initializes and exports the better-sqlite3 database instance.
 */
import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
// Plain-ESM module, shared with scripts/init-db.mjs (which cannot import
// TypeScript). Its types come from the JSDoc annotations on that module.
import { runMigrations } from '../../scripts/migrations/index.mjs';

/**
 * Where the database file lives. The override exists so tests (and anyone
 * running two instances) can point at a throwaway file instead of the real
 * `data/prompt_builder.db`.
 */
const dbPath = process.env.PROMPT_BUILDER_DB_PATH
  ? path.resolve(process.env.PROMPT_BUILDER_DB_PATH)
  : path.join(path.resolve(process.cwd(), 'data'), 'prompt_builder.db');
const dbDirectory = path.dirname(dbPath);

// Ensure the data directory exists
// The init-db.mjs script should handle this, but it's good for robustness
if (!fs.existsSync(dbDirectory)) {
  fs.mkdirSync(dbDirectory, { recursive: true });
}

let dbInstance: Database.Database;

try {
  dbInstance = new Database(dbPath);
  // Optional: Enable WAL mode for better concurrency
  dbInstance.pragma('journal_mode = WAL');
  // better-sqlite3 leaves foreign keys OFF by default, which made every
  // ON DELETE CASCADE / SET NULL in the schema dead. Folder deletes relied on a
  // cascade that never fired.
  dbInstance.pragma('foreign_keys = ON');
  // Bring the schema up to date. `db:init` normally does this before the server
  // starts, but doing it here too means a developer who forgets, or a database
  // restored from an older backup, still gets a correct schema rather than
  // 500s from a missing column.
  runMigrations(dbInstance);
} catch (error) {
  console.error("Failed to connect to SQLite database:", error);
  // Handle error appropriately, perhaps by exiting or using a fallback
  // For now, we'll rethrow, but in a real app, you might have more sophisticated error handling
  throw error;
}

export const db = dbInstance;
