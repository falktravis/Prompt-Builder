/**
 * Server-side markdown ingest
 *
 * Wraps the shared header-based parser in `markdownSections.ts` so a file
 * POSTed to /api/prompts/ingest yields the same sections as the same file
 * imported through the UI.
 */

import { v4 as uuidv4 } from 'uuid';
import { Section } from '@/types';
import { extractVariablesFromSections } from '@/utils/variableUtils';
import { parseMarkdownByHeaders } from '@/utils/markdownSections';
import { DEFAULT_TYPE, suggestSectionType } from '@/lib/frameworkTypes';

export const derivePromptName = (filename: string): string => {
  return filename
    .replace(/^Prompt - /i, '')
    .replace(/\.md$/i, '')
    .trim();
};

/**
 * Legacy `Heading: text` line format.
 *
 * Superseded by `#` headers, but kept as a fallback so prompt files already
 * sitting in the n8n watch folder keep ingesting. Only used when a file
 * contains no top-level `#` headers at all — this is the format whose loose
 * regex treats prose like "Note: see below" as a section heading, so it must
 * never take priority over a properly headed file.
 */
const LEGACY_HEADING_REGEX = /^([A-Za-z][A-Za-z ]{0,30}):\s*(.*)$/;

const parseLegacyHeadingLines = (content: string): Section[] => {
  const lines = content.split(/\r?\n/);
  const sections: Section[] = [];
  let current: Section | null = null;

  for (const line of lines) {
    const match = line.match(LEGACY_HEADING_REGEX);

    if (match) {
      if (current) {
        current.content = current.content.trim();
        sections.push(current);
      }

      const heading = match[1].trim();
      current = {
        id: uuidv4(),
        name: heading,
        content: match[2].trim(),
        type: suggestSectionType(heading) ?? DEFAULT_TYPE,
        open: true,
        dirty: false,
      };
      continue;
    }

    if (current) {
      current.content = current.content ? `${current.content}\n${line}` : line;
    }
  }

  if (current) {
    current.content = current.content.trim();
    sections.push(current);
  }

  return sections;
};

export const parseMarkdownSections = (content: string): Section[] => {
  const parsed = parseMarkdownByHeaders(content);

  if (parsed.length > 0) {
    return parsed.map(section => ({
      id: uuidv4(),
      name: section.name,
      content: section.content,
      type: section.suggestedType ?? DEFAULT_TYPE,
      open: true,
      dirty: false,
    }));
  }

  return parseLegacyHeadingLines(content);
};

export const buildVariablesObject = (sections: Section[]): Record<string, string> => {
  const variables = extractVariablesFromSections(sections);
  return variables.reduce<Record<string, string>>((acc, key) => {
    acc[key] = '';
    return acc;
  }, {});
};

export const parsePromptMarkdown = (filename: string, content: string) => {
  const promptName = derivePromptName(filename);
  const sections = parseMarkdownSections(content);
  const variables = buildVariablesObject(sections);

  return { promptName, sections, variables };
};
