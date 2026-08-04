/**
 * Prompt compilation — the single source of truth for "the prompt as text".
 *
 * There used to be two divergent implementations: `getCompiledPromptText` in
 * PromptContext emitted `# type: name` headers but applied neither variables
 * nor the system prompt, while the actual Copy button in ActionBar stripped
 * headers and did apply variables. Both now call this.
 *
 * Pure — no React, no context, no DOM — so it is directly unit-testable and
 * usable from server code.
 */

import type { Prompt, Section, Settings } from "@/types";
import { getTypeLabel } from "@/lib/frameworkTypes";
import { replaceVariables } from "@/utils/variableUtils";

export interface CompileOptions {
  /**
   * Emit a `# Type: Name` heading above each section.
   *
   * Defaults to the markdown-prompting setting: that system prompt tells the
   * model "Each section begins with a level-1 markdown heading: `# [Type]:
   * [Title]`", so the headings have to be there when it is on — and must not be
   * when it is off, which is the shape the Copy button has always produced.
   */
  includeHeaders?: boolean;
  /**
   * Prepend the system prompt. Defaults to the markdown-prompting setting, and
   * is skipped anyway when the system prompt is empty.
   */
  includeSystemPrompt?: boolean;
  /** Substitute `{{variables}}`. Default true. */
  applyVariables?: boolean;
}

/**
 * Renders one section: its heading (optional) followed by its content.
 *
 * The heading is re-emitted here and nowhere else. Import strips the heading
 * line from stored content precisely so that this is the only place it can come
 * from — that is what keeps headings from doubling up (B7-1).
 */
const compileSection = (section: Section, includeHeaders: boolean): string => {
  const content = section.content ?? "";
  if (!includeHeaders) return content;

  const heading = `# ${getTypeLabel(section.type)}: ${section.name}`;
  return content.trim() ? `${heading}\n${content}` : heading;
};

/**
 * Compiles a prompt to the text that goes on the clipboard.
 *
 * @param prompt - The prompt to compile; a missing/undefined prompt yields ""
 * @param settings - Supplies the markdown-prompting flag and system prompt
 * @param variableValues - `{{name}}` -> value; unknown names are left as-is
 * @param opts - Per-call overrides for the settings-derived defaults
 */
export const compilePrompt = (
  prompt: Prompt | undefined | null,
  settings: Pick<Settings, "markdownPromptingEnabled" | "systemPrompt">,
  variableValues: Record<string, string> = {},
  opts: CompileOptions = {}
): string => {
  if (!prompt) return "";

  const markdownEnabled = Boolean(settings?.markdownPromptingEnabled);
  const includeHeaders = opts.includeHeaders ?? markdownEnabled;
  const includeSystemPrompt = opts.includeSystemPrompt ?? markdownEnabled;
  const applyVariables = opts.applyVariables ?? true;

  let text = (prompt.sections ?? [])
    .map(section => compileSection(section, includeHeaders))
    // Drop sections that would contribute nothing. With headers on, a
    // section always contributes its heading, so only the header-less case
    // can be empty.
    .filter(part => part.trim())
    .join("\n\n");

  if (applyVariables && Object.keys(variableValues).length > 0) {
    text = replaceVariables(text, variableValues);
  }

  const systemPrompt = settings?.systemPrompt ?? "";
  if (includeSystemPrompt && systemPrompt) {
    text = `${systemPrompt}\n\n${text}`;
  }

  return text;
};
