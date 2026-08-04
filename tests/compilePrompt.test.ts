/**
 * C3 — the shared prompt compiler.
 *
 * Also the A6 regression: the system prompt separator used to be the
 * double-escaped "\\n\\n", which put literal backslash-n characters on the
 * clipboard instead of a blank line.
 */

import { describe, it, expect } from 'vitest';
import { compilePrompt } from '@/utils/compilePrompt';
import type { Prompt, Section, Settings } from '@/types';

const section = (overrides: Partial<Section> & Pick<Section, 'name' | 'content'>): Section => ({
  id: `s-${overrides.name}`,
  type: 'instruction',
  open: true,
  dirty: false,
  ...overrides,
});

const prompt = (sections: Section[], variables: Record<string, string> = {}): Prompt => ({
  id: 'p1',
  num: 1,
  name: 'Test prompt',
  sections,
  variables,
});

const settings = (overrides: Partial<Settings> = {}): Pick<Settings, 'markdownPromptingEnabled' | 'systemPrompt'> => ({
  markdownPromptingEnabled: false,
  systemPrompt: 'SYSTEM',
  ...overrides,
});

describe('compilePrompt', () => {
  it('joins section content with a blank line and no headers by default', () => {
    const result = compilePrompt(
      prompt([
        section({ name: 'Role', content: 'You are a helpful assistant.', type: 'role' }),
        section({ name: 'Task', content: 'Summarise the text.', type: 'task' }),
      ]),
      settings()
    );

    expect(result).toBe('You are a helpful assistant.\n\nSummarise the text.');
  });

  it('drops sections whose content is empty or whitespace', () => {
    const result = compilePrompt(
      prompt([
        section({ name: 'Role', content: 'Keep me.' }),
        section({ name: 'Blank', content: '   \n  ' }),
        section({ name: 'Task', content: 'Keep me too.' }),
      ]),
      settings()
    );

    expect(result).toBe('Keep me.\n\nKeep me too.');
  });

  it('emits one `# Type: Name` heading per section when markdown prompting is on', () => {
    const result = compilePrompt(
      prompt([
        section({ name: 'Persona', content: 'Be terse.', type: 'role' }),
        section({ name: 'Job', content: 'Write a haiku.', type: 'task' }),
      ]),
      settings({ markdownPromptingEnabled: true, systemPrompt: '' })
    );

    expect(result).toBe('# Role: Persona\nBe terse.\n\n# Task: Job\nWrite a haiku.');
    // B7-1: exactly one heading per section, never doubled
    expect(result.match(/^# /gm)).toHaveLength(2);
  });

  it('honours an explicit includeHeaders override in both directions', () => {
    const sections = [section({ name: 'Persona', content: 'Be terse.', type: 'role' })];

    expect(compilePrompt(prompt(sections), settings(), {}, { includeHeaders: true }))
      .toBe('# Role: Persona\nBe terse.');
    expect(compilePrompt(
      prompt(sections),
      settings({ markdownPromptingEnabled: true }),
      {},
      { includeHeaders: false, includeSystemPrompt: false }
    )).toBe('Be terse.');
  });

  it('substitutes variables, leaves unknown ones alone, and drops empty ones', () => {
    const result = compilePrompt(
      prompt([section({ name: 'Task', content: 'Send via {{channel}} to {{name}}. Skip {{blank}}.' })]),
      settings(),
      { channel: 'email', blank: '' }
    );

    expect(result).toBe('Send via email to {{name}}. Skip .');
  });

  it('substitutes labelled choice tokens by their label key', () => {
    const result = compilePrompt(
      prompt([section({ name: 'Task', content: 'Use {{channel: mail/teams/calendar}}.' })]),
      settings(),
      { channel: 'teams' }
    );

    expect(result).toBe('Use teams.');
  });

  it('prepends the system prompt separated by a real blank line (A6)', () => {
    const result = compilePrompt(
      prompt([section({ name: 'Task', content: 'Body.' })]),
      settings({ markdownPromptingEnabled: true, systemPrompt: 'SYSTEM' }),
      {},
      { includeHeaders: false }
    );

    expect(result).toBe('SYSTEM\n\nBody.');
    // The bug being locked out: literal backslash-n on the clipboard
    expect(result).not.toContain('\\n');
  });

  it('omits the system prompt when markdown prompting is off', () => {
    const result = compilePrompt(
      prompt([section({ name: 'Task', content: 'Body.' })]),
      settings({ markdownPromptingEnabled: false, systemPrompt: 'SYSTEM' })
    );

    expect(result).toBe('Body.');
  });

  it('omits the system prompt when it is empty, even with markdown prompting on', () => {
    const result = compilePrompt(
      prompt([section({ name: 'Task', content: 'Body.' })]),
      settings({ markdownPromptingEnabled: true, systemPrompt: '' }),
      {},
      { includeHeaders: false }
    );

    expect(result).toBe('Body.');
  });

  it('returns an empty string for a missing prompt', () => {
    expect(compilePrompt(undefined, settings())).toBe('');
    expect(compilePrompt(null, settings())).toBe('');
  });

  it('falls back to the default type label for an unknown stored type', () => {
    const result = compilePrompt(
      // A type value from a future (or removed) framework
      prompt([{ ...section({ name: 'Odd', content: 'Body.' }), type: 'not-a-type' as Section['type'] }]),
      settings({ markdownPromptingEnabled: true, systemPrompt: '' })
    );

    expect(result).toBe('# Instruction: Odd\nBody.');
  });
});
