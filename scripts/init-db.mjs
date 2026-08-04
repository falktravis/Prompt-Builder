/**
 * Database Initialization Script
 *
 * Creates the SQLite database file if it is missing and brings its schema up to
 * the latest migration. Idempotent — running it against a current database does
 * nothing. Runs as part of container start (see Dockerfile) and via `npm run
 * db:init`.
 */
import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { runMigrations } from './migrations/index.mjs';

// Kept in step with src/lib/db.ts so both agree on which file to open
const dbPath = process.env.PROMPT_BUILDER_DB_PATH
  ? path.resolve(process.env.PROMPT_BUILDER_DB_PATH)
  : path.join(path.resolve(process.cwd(), 'data'), 'prompt_builder.db');
const dbDirectory = path.dirname(dbPath);

if (!fs.existsSync(dbDirectory)) {
  fs.mkdirSync(dbDirectory, { recursive: true });
  console.log(`Created directory: ${dbDirectory}`);
} else {
  console.log(`Directory already exists: ${dbDirectory}`);
}

console.log(`Database path: ${dbPath}`);
const db = new Database(dbPath);

// WAL mode for better concurrency
db.pragma('journal_mode = WAL');
console.log('WAL mode enabled.');

try {
  const result = runMigrations(db, undefined, { log: (message) => console.log(message) });
  console.log(`Database schema at version ${result.to}. Initialization complete.`);
} catch (error) {
  console.error('Error initializing database:', error);
  db.close();
  // Exit non-zero so a failed schema init stops the container instead of
  // leaving the app to 500 on every query against a table-less database
  process.exit(1);
}

db.close();
console.log('Database connection closed.');
