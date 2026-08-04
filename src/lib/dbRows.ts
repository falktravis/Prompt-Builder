/**
 * Row shapes as they come back from SQLite.
 *
 * better-sqlite3's `.get()`/`.all()` return `unknown`, so every call site used
 * to cast to `any` and lose all checking on the JSON columns that follow. These
 * types describe the *stored* form — JSON columns are still strings here, and
 * booleans are still 0/1 — which is exactly the distinction the casts hid.
 */

export interface PromptRow {
  id: string;
  name: string;
  /** JSON-encoded Section[] */
  sections: string | null;
  /** JSON-encoded Record<string, string> */
  variables: string | null;
  num: number | null;
  created_at: string;
  updated_at: string;
}

export interface ComponentLibraryRow {
  id: string;
  parent_id: string | null;
  name: string;
  item_type: 'folder' | 'component';
  content: string | null;
  component_type: string | null;
  /** SQLite has no boolean: 1/0 for folders, null for components */
  is_expanded: number | null;
  created_at: string;
  updated_at: string;
}

export interface AppConfigRow {
  settings_json: string | null;
  active_prompt_id: string | null;
  updated_at: string;
}

/** Anything acceptable as a bound statement parameter */
export type SqlParam = string | number | bigint | Buffer | null;
