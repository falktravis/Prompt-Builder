/**
 * B5 regression plus the choice-token grammar (D7).
 *
 * B5: `replaceVariables` used to build a RegExp from each variable name, so a
 * name containing regex metacharacters matched the wrong thing (or threw), and
 * `{{ tone }}` did not match the variable stored as `tone`.
 */

import { describe, it, expect } from 'vitest';
import {
  extractVariables,
  extractVariableSpecs,
  extractVariablesFromSections,
  parseVariableToken,
  replaceVariables,
} from '@/utils/variableUtils';

describe('parseVariableToken', () => {
  it('reads a bare name as free text', () => {
    expect(parseVariableToken('tone')).toEqual({ key: 'tone', label: 'tone', options: [] });
  });

  it('reads a slash list as a choice list keyed on its canonical join', () => {
    expect(parseVariableToken(' mail / teams / calendar ')).toEqual({
      key: 'mail/teams/calendar',
      label: 'mail / teams / calendar',
      options: ['mail', 'teams', 'calendar'],
    });
  });

  it('reads a labelled choice list keyed on the label', () => {
    expect(parseVariableToken('channel: mail/teams')).toEqual({
      key: 'channel',
      label: 'channel',
      options: ['mail', 'teams'],
    });
  });

  it('does not treat a URL as a labelled choice list', () => {
    const spec = parseVariableToken('https://example.com');
    expect(spec).toEqual({ key: 'https://example.com', label: 'https://example.com', options: [] });
  });

  it('falls back to free text when the "choices" are all the same', () => {
    expect(parseVariableToken('a/a')).toEqual({ key: 'a/a', label: 'a/a', options: [] });
  });

  it('returns null for reserved sigils, so they are neither extracted nor substituted', () => {
    expect(parseVariableToken('> Component Name')).toBeNull();
    expect(parseVariableToken('# comment')).toBeNull();
    expect(parseVariableToken('! directive')).toBeNull();
    expect(parseVariableToken('   ')).toBeNull();
  });
});

describe('extractVariables', () => {
  it('returns unique keys in order of first appearance', () => {
    expect(extractVariables('{{a}} then {{b}} then {{a}}')).toEqual(['a', 'b']);
  });

  it('treats spacing as irrelevant to identity', () => {
    expect(extractVariables('{{ tone }} and {{tone}}')).toEqual(['tone']);
  });

  it('merges a bare name with a labelled choice list under one key', () => {
    const specs = extractVariableSpecs('{{channel}} and {{channel: mail/teams}}');
    expect(specs).toHaveLength(1);
    expect(specs[0]).toEqual({ key: 'channel', label: 'channel', options: ['mail', 'teams'] });
  });

  it('unions options across sections in first-appearance order', () => {
    const specs = extractVariablesFromSections([
      { content: '{{channel: mail/teams}}' },
      { content: '{{channel: teams/calendar}}' },
    ]);
    expect(specs).toEqual(['channel']);
  });

  it('ignores reserved tokens', () => {
    expect(extractVariables('{{> Some Component}} and {{tone}}')).toEqual(['tone']);
  });
});

describe('replaceVariables (B5 regression)', () => {
  it('substitutes a name containing regex metacharacters literally', () => {
    // Pre-fix this built `new RegExp("{{a.b(c)+}}")` and matched nothing (or threw)
    const text = 'Value: {{a.b(c)+}}';
    expect(replaceVariables(text, { 'a.b(c)+': 'OK' })).toBe('Value: OK');
  });

  it('does not let one variable name match another by regex accident', () => {
    // `a.c` as a pattern would match the literal text `abc`
    expect(replaceVariables('{{abc}}', { 'a.c': 'WRONG' })).toBe('{{abc}}');
  });

  it('substitutes regardless of whitespace inside the braces', () => {
    expect(replaceVariables('{{ tone }}', { tone: 'formal' })).toBe('formal');
  });

  it('leaves unknown variables as-is and blanks known-but-empty ones', () => {
    expect(replaceVariables('{{known}}/{{unknown}}', { known: '', other: 'x' }))
      .toBe('/{{unknown}}');
  });

  it('leaves reserved tokens untouched', () => {
    expect(replaceVariables('{{> Component}}', { '> Component': 'NO' })).toBe('{{> Component}}');
  });

  it('substitutes every occurrence, not just the first', () => {
    expect(replaceVariables('{{x}} {{x}} {{x}}', { x: 'y' })).toBe('y y y');
  });
});
