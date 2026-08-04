/**
 * B6 — the unified markdown parser.
 *
 * The point of B6 was that the server ingest route and the client import modal
 * must produce identical sections from identical input; both now go through
 * `parseMarkdownByHeaders`. B7-1 is the "heading line is not kept in content"
 * rule, without which compiled prompts show every heading twice.
 */

import { describe, it, expect } from 'vitest';
import { parseMarkdownByHeaders, parseHeading } from '@/utils/markdownSections';
import { parseMarkdownSections, derivePromptName } from '@/utils/markdownParser';
import { detectFramework, resolveTypeForFramework } from '@/utils/markdownImport';
import { getFramework } from '@/lib/frameworkTypes';

describe('parseHeading', () => {
  it('splits a `# Type: Title` heading into a registry type and a name', () => {
    expect(parseHeading('Role: Senior Editor')).toEqual({
      name: 'Senior Editor',
      suggestedType: 'role',
    });
  });

  it('leaves a colon alone when the left side is not a known type', () => {
    expect(parseHeading('Note: see below')).toEqual({
      name: 'Note: see below',
      suggestedType: null,
    });
  });

  it('strips a trailing colon from a bare type heading', () => {
    expect(parseHeading('Role:')).toEqual({ name: 'Role', suggestedType: 'role' });
  });

  it('resolves aliases through the registry', () => {
    expect(parseHeading('Persona').suggestedType).toBe('role');
    expect(parseHeading('Background').suggestedType).toBe('context');
    expect(parseHeading('Output Format').suggestedType).toBe('format');
  });

  it('reports no type for an unrecognised heading', () => {
    expect(parseHeading('Anything Else').suggestedType).toBeNull();
  });
});

describe('parseMarkdownByHeaders', () => {
  it('splits at each top-level header and excludes the heading line from content (B7-1)', () => {
    const sections = parseMarkdownByHeaders('# Role\nBe terse.\n\n# Task\nWrite a haiku.');

    expect(sections).toEqual([
      { name: 'Role', content: 'Be terse.', suggestedType: 'role' },
      { name: 'Task', content: 'Write a haiku.', suggestedType: 'task' },
    ]);
    sections.forEach(s => expect(s.content).not.toMatch(/^#/));
  });

  it('treats ## and deeper headers as ordinary content', () => {
    const sections = parseMarkdownByHeaders('# Role\nIntro\n## Sub\nDetail');

    expect(sections).toHaveLength(1);
    expect(sections[0].content).toBe('Intro\n## Sub\nDetail');
  });

  it('ignores headers inside fenced code blocks', () => {
    const sections = parseMarkdownByHeaders(
      '# Task\nRun this:\n```sh\n# not a heading\necho hi\n```\nDone.'
    );

    expect(sections).toHaveLength(1);
    expect(sections[0].content).toContain('# not a heading');
  });

  it('ignores preamble before the first header', () => {
    const sections = parseMarkdownByHeaders('Some intro prose.\n\n# Role\nBe terse.');

    expect(sections).toHaveLength(1);
    expect(sections[0].name).toBe('Role');
  });

  it('returns no sections for a file with no top-level headers', () => {
    expect(parseMarkdownByHeaders('Just prose.\n## Only a subheading')).toEqual([]);
  });

  it('handles CRLF line endings', () => {
    const sections = parseMarkdownByHeaders('# Role\r\nBe terse.\r\n\r\n# Task\r\nGo.');

    expect(sections.map(s => s.name)).toEqual(['Role', 'Task']);
    expect(sections[0].content).toBe('Be terse.');
  });
});

describe('parser equivalence between ingest and import (B6)', () => {
  const markdown = [
    '# Role: Senior Editor',
    'Be terse.',
    '',
    '# Context',
    'The user is drafting an email.',
    '',
    '# Task',
    'Rewrite it. Send via {{channel: mail/teams}}.',
  ].join('\n');

  it('produces the same names, content and suggested types on both paths', () => {
    // Server ingest goes through markdownParser; the import modal calls
    // parseMarkdownByHeaders directly and then maps types onto a framework
    const fromServer = parseMarkdownSections(markdown);
    const parsed = parseMarkdownByHeaders(markdown);

    expect(fromServer.map(s => ({ name: s.name, content: s.content })))
      .toEqual(parsed.map(s => ({ name: s.name, content: s.content })));

    expect(fromServer.map(s => ({ name: s.name, content: s.content, type: s.type }))).toEqual([
      { name: 'Senior Editor', content: 'Be terse.', type: 'role' },
      { name: 'Context', content: 'The user is drafting an email.', type: 'context' },
      { name: 'Task', content: 'Rewrite it. Send via {{channel: mail/teams}}.', type: 'task' },
    ]);
  });

  it('detects a framework covering the parsed headers, and maps each type into it', () => {
    const parsed = parseMarkdownByHeaders(markdown);
    const framework = getFramework(detectFramework(parsed));

    const resolved = parsed.map(section => resolveTypeForFramework(section.suggestedType, framework));

    expect(resolved.every(r => r.matched)).toBe(true);
    expect(framework.types).toContain(resolved[0].type);
  });

  it('gives every section a distinct id on both paths', () => {
    const ids = parseMarkdownSections(markdown).map(s => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('legacy `Heading: text` fallback', () => {
  it('is used only when the file has no top-level headers', () => {
    const sections = parseMarkdownSections('Role: Senior Editor\nContext: An email.');

    expect(sections.map(s => ({ name: s.name, type: s.type }))).toEqual([
      { name: 'Role', type: 'role' },
      { name: 'Context', type: 'context' },
    ]);
  });

  it('never takes priority over a properly headed file', () => {
    // "Note: see below" would be a heading under the legacy regex
    const sections = parseMarkdownSections('# Task\nNote: see below\nMore text.');

    expect(sections).toHaveLength(1);
    expect(sections[0].content).toBe('Note: see below\nMore text.');
  });
});

describe('derivePromptName', () => {
  it('strips the watcher prefix and the extension', () => {
    expect(derivePromptName('Prompt - Weekly Digest.md')).toBe('Weekly Digest');
  });

  it('leaves a plain filename alone apart from the extension', () => {
    expect(derivePromptName('notes.md')).toBe('notes');
  });
});
