/**
 * Framework registry — pure data
 *
 * Section types, framework definitions and header-alias lookup, with no React
 * or MUI imports, so server code (the ingest route's markdown parser) can share
 * the same registry as the client. Icons live in `frameworks.ts`, which
 * re-exports everything here; client code should keep importing that.
 */

export const SECTION_TYPE_META = {
  // Legacy values — stored in existing DBs, must not be renamed
  instruction: { label: "Instruction", color: "#e67e22" },
  role: { label: "Role", color: "#f7e920" },
  context: { label: "Context", color: "#3498db" },
  format: { label: "Format", color: "#2ecc71" },
  style: { label: "Style", color: "#9b59b6" },
  // Framework-specific values
  task: { label: "Task", color: "#e74c3c" },
  constraints: { label: "Constraints", color: "#fd79a8" },
  output: { label: "Output", color: "#00cec9" },
  goal: { label: "Goal", color: "#f39c12" },
  source: { label: "Source", color: "#74b9ff" },
  expectations: { label: "Expectations", color: "#a29bfe" },
  input: { label: "Input", color: "#55efc4" },
  steps: { label: "Steps", color: "#fab1a0" },
  expectation: { label: "Expectation", color: "#badc58" },
  instructions: { label: "Instructions", color: "#ff9f43" },
  "end-goal": { label: "End Goal", color: "#ff7675" },
  narrowing: { label: "Narrowing", color: "#81ecec" },
} as const;

export type SectionTypeValue = keyof typeof SECTION_TYPE_META;

export interface Framework {
  id: string;
  label: string;
  /** Ordered as displayed in the Type dropdown */
  types: readonly SectionTypeValue[];
}

export const FRAMEWORKS = [
  { id: "standard", label: "Standard", types: ["instruction", "role", "context", "format", "style"] },
  { id: "rctcso", label: "R-C-T-C-S-O", types: ["role", "context", "task", "constraints", "style", "output"] },
  { id: "gcse", label: "GCSE", types: ["goal", "context", "source", "expectations"] },
  { id: "rise", label: "RISE", types: ["role", "input", "steps", "expectation"] },
  { id: "risen", label: "RISEN", types: ["role", "instructions", "steps", "end-goal", "narrowing"] },
] as const satisfies readonly Framework[];

export type FrameworkId = (typeof FRAMEWORKS)[number]["id"];

export const DEFAULT_FRAMEWORK_ID: FrameworkId = "standard";
export const DEFAULT_TYPE: SectionTypeValue = "instruction";

export const ALL_TYPE_VALUES = Object.keys(SECTION_TYPE_META) as SectionTypeValue[];

export const isValidSectionType = (value: unknown): value is SectionTypeValue =>
  typeof value === "string" && value in SECTION_TYPE_META;

/** Normalizes any stored type value to a known one, falling back to the default */
export const resolveSectionType = (value: string | undefined): SectionTypeValue =>
  isValidSectionType(value) ? value : DEFAULT_TYPE;

/**
 * Display label for a section type. Lives here rather than in `frameworks.ts`
 * so the prompt compiler — used by server code and by tests — can format
 * headings without pulling in MUI icons.
 */
export const getTypeLabel = (value: string | undefined): string =>
  SECTION_TYPE_META[resolveSectionType(value)].label;

/** Brand colour for a section type; see `getTypeLabel` for why it lives here */
export const getTypeColor = (value: string | undefined): string =>
  SECTION_TYPE_META[resolveSectionType(value)].color;

export const getFramework = (id: string): Framework =>
  FRAMEWORKS.find((framework) => framework.id === id) ?? FRAMEWORKS[0];

/** First framework containing the type; Standard is first, so legacy types resolve to Standard */
export const getFrameworkForType = (value: string | undefined): Framework =>
  FRAMEWORKS.find((framework) => (framework.types as readonly string[]).includes(value ?? "")) ?? FRAMEWORKS[0];

/**
 * Normalized header text -> section type. Built from the registry (keys +
 * labels) plus common alias phrasings, so both the import modal and the server
 * ingest route classify a heading identically.
 */
export const TYPE_LOOKUP: Record<string, SectionTypeValue> = (() => {
  const map: Record<string, SectionTypeValue> = {};
  ALL_TYPE_VALUES.forEach((key) => {
    map[key.toLowerCase()] = key;
    map[SECTION_TYPE_META[key].label.toLowerCase()] = key;
  });
  const aliases: Record<string, SectionTypeValue> = {
    "output format": "format",
    outputs: "output",
    constraint: "constraints",
    "end goal": "end-goal",
    endgoal: "end-goal",
    persona: "role",
    background: "context",
    objective: "goal",
    tone: "style",
    inputs: "input",
    sources: "source",
    step: "steps",
  };
  Object.assign(map, aliases);
  return map;
})();

export const normalizeHeader = (header: string): string =>
  header
    .trim()
    .toLowerCase()
    .replace(/[:：]\s*$/, "")
    .replace(/[*_`]/g, "")
    .trim();

/** Maps a heading to a section type, or null when nothing in the registry matches */
export const suggestSectionType = (header: string): SectionTypeValue | null =>
  TYPE_LOOKUP[normalizeHeader(header)] ?? null;
