/**
 * Shared markdown section parsing
 *
 * One header-based parser used by both entry paths — the server ingest route
 * (`markdownParser.ts`) and the client import modal (`markdownImport.ts`) — so
 * the same file produces the same sections however it arrives.
 *
 * Pure: no React or MUI imports, only the pure half of the framework registry,
 * so it is safe in the server bundle.
 */

import { suggestSectionType, type SectionTypeValue } from "@/lib/frameworkTypes";

export interface ParsedHeaderSection {
  /** Display name, with any type prefix and trailing colon stripped */
  name: string;
  /** Body text, excluding the heading line itself */
  content: string;
  /** Registry type inferred from the heading, or null when nothing matched */
  suggestedType: SectionTypeValue | null;
}

const HEADER_REGEX = /^#(?!#)\s*(.+)$/;
const FENCE_REGEX = /^\s*(```|~~~)/;

/**
 * Interprets a heading line's text.
 *
 * Supports the app's own compiled `# type: Title` form, where the left side is
 * a registry type and the right side the display name. A colon that does not
 * introduce a known type is left alone, so prose headings survive intact.
 */
export const parseHeading = (
  rawHeader: string
): { name: string; suggestedType: SectionTypeValue | null } => {
  const header = rawHeader.trim();

  const colonIndex = header.indexOf(":");
  if (colonIndex > -1) {
    const left = header.slice(0, colonIndex);
    const right = header.slice(colonIndex + 1).trim();
    const leftType = suggestSectionType(left);
    if (leftType && right) {
      return { name: right.replace(/:\s*$/, "").trim(), suggestedType: leftType };
    }
  }

  return {
    // Clean a trailing colon from the display name (e.g. "# Role:" -> "Role")
    name: header.replace(/:\s*$/, "").trim(),
    suggestedType: suggestSectionType(header),
  };
};

/**
 * Splits markdown into sections at each top-level `#` header.
 * - `##`+ headers are treated as ordinary content.
 * - Headers inside fenced code blocks are ignored.
 * - Content before the first `#` header is ignored (preamble).
 * - The heading line is NOT kept in `content`; the name carries it, and
 *   compiled output re-emits its own heading (which used to double them up).
 */
export const parseMarkdownByHeaders = (content: string): ParsedHeaderSection[] => {
  const lines = content.split(/\r?\n/);
  const sections: ParsedHeaderSection[] = [];
  let current: ParsedHeaderSection | null = null;
  let inFence = false;

  const pushCurrent = () => {
    if (current) {
      current.content = current.content.trim();
      sections.push(current);
    }
  };

  for (const line of lines) {
    if (FENCE_REGEX.test(line)) {
      inFence = !inFence;
      if (current) current.content += (current.content ? "\n" : "") + line;
      continue;
    }

    const match = inFence ? null : line.match(HEADER_REGEX);
    if (match) {
      pushCurrent();
      const { name, suggestedType } = parseHeading(match[1]);
      current = { name, content: "", suggestedType };
      continue;
    }

    if (current) {
      current.content += (current.content ? "\n" : "") + line;
    }
  }

  pushCurrent();
  return sections;
};
