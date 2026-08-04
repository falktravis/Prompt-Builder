/**
 * C13 — the Variables pane must not silently discard what has been typed.
 *
 * Before the fix it mirrored `prompt.variables` into local state, persisted only
 * on an explicit Save, and reset that local state whenever the active prompt
 * changed — so switching tabs threw the edit away without warning.
 */

import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import VariablesPane from '@/components/VariablesPane';
import { usePromptContext } from '@/contexts/PromptContext';
import type { Prompt } from '@/types';
import { extractVariableSpecsFromSections } from '@/utils/variableUtils';

/**
 * A stand-in PromptContext whose store the test can inspect. Real enough to
 * exercise the pane's flush-and-reseed logic without a server.
 */
const store: { prompts: Prompt[]; activePromptId: string | null } = {
  prompts: [],
  activePromptId: null,
};
const updateSpy = vi.fn();

vi.mock('@/contexts/PromptContext', () => ({
  usePromptContext: vi.fn(),
}));

const wireContext = () => {
  vi.mocked(usePromptContext).mockImplementation(() => ({
    activePromptId: store.activePromptId,
    prompts: store.prompts,
    getPromptVariableSpecs: (id: string) =>
      extractVariableSpecsFromSections(store.prompts.find(p => p.id === id)?.sections),
    getPromptVariables: (id: string) => store.prompts.find(p => p.id === id)?.variables ?? {},
    updatePromptVariables: (id: string, variables: Record<string, string>) => {
      updateSpy(id, variables);
      store.prompts = store.prompts.map(p =>
        p.id === id ? { ...p, variables: { ...p.variables, ...variables } } : p
      );
    },
    // Unused by this component, but part of the context's shape
  } as unknown as ReturnType<typeof usePromptContext>));
};

const promptWith = (id: string, content: string, variables: Record<string, string> = {}): Prompt => ({
  id,
  num: 1,
  name: id,
  variables,
  sections: [{ id: `${id}-s1`, name: 'Task', content, type: 'instruction', open: true, dirty: false }],
});

beforeEach(() => {
  updateSpy.mockClear();
  store.prompts = [
    promptWith('p1', 'Write in a {{tone}} tone about {{topic}}.'),
    promptWith('p2', 'Send via {{channel}}.'),
  ];
  store.activePromptId = 'p1';
  wireContext();
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
});

const typeInto = (label: string, value: string) => {
  const field = screen.getByLabelText(label) as HTMLTextAreaElement;
  act(() => {
    // React's onChange listens to the native input event
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
    setter.call(field, value);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

describe('VariablesPane', () => {
  it('lists one field per variable found in the prompt', () => {
    render(<VariablesPane />);

    expect(screen.getByLabelText('tone')).toBeInTheDocument();
    expect(screen.getByLabelText('topic')).toBeInTheDocument();
  });

  it('persists a typed value after the debounce, with no Save button to press', async () => {
    render(<VariablesPane />);
    expect(screen.queryByRole('button', { name: /save/i })).not.toBeInTheDocument();

    typeInto('tone', 'formal');
    await act(async () => { await vi.advanceTimersByTimeAsync(800); });

    expect(updateSpy).toHaveBeenCalledWith('p1', expect.objectContaining({ tone: 'formal' }));
    expect(store.prompts[0].variables).toEqual(expect.objectContaining({ tone: 'formal' }));
  });

  it('persists immediately on blur rather than waiting out the debounce', () => {
    render(<VariablesPane />);

    const field = screen.getByLabelText('tone') as HTMLTextAreaElement;
    act(() => { field.focus(); });
    typeInto('tone', 'playful');
    act(() => { field.blur(); });

    expect(updateSpy).toHaveBeenCalledWith('p1', expect.objectContaining({ tone: 'playful' }));
  });

  it('keeps the value when switching prompts and back (the C13 acceptance)', async () => {
    const { rerender } = render(<VariablesPane />);

    typeInto('tone', 'urgent');

    // Switch away before the debounce elapses: the pending edit must be flushed,
    // not dropped
    store.activePromptId = 'p2';
    wireContext();
    rerender(<VariablesPane />);
    await act(async () => { await vi.advanceTimersByTimeAsync(800); });

    expect(store.prompts[0].variables).toEqual(expect.objectContaining({ tone: 'urgent' }));
    expect(screen.queryByLabelText('tone')).not.toBeInTheDocument();
    expect(screen.getByLabelText('channel')).toBeInTheDocument();

    // ...and back
    store.activePromptId = 'p1';
    wireContext();
    rerender(<VariablesPane />);

    expect((screen.getByLabelText('tone') as HTMLTextAreaElement).value).toBe('urgent');
  });

  it('does not leak one prompt\'s values into another', async () => {
    const { rerender } = render(<VariablesPane />);

    typeInto('tone', 'formal');
    await act(async () => { await vi.advanceTimersByTimeAsync(800); });

    store.activePromptId = 'p2';
    wireContext();
    rerender(<VariablesPane />);

    expect((screen.getByLabelText('channel') as HTMLTextAreaElement).value).toBe('');
  });

  it('keeps typed values when a new variable appears in the prompt', async () => {
    const { rerender } = render(<VariablesPane />);

    typeInto('tone', 'formal');

    // Simulate the user adding {{urgency}} to a section while the pane is open
    store.prompts = store.prompts.map(p =>
      p.id === 'p1'
        ? { ...p, sections: [{ ...p.sections[0], content: `${p.sections[0].content} {{urgency}}` }] }
        : p
    );
    wireContext();
    rerender(<VariablesPane />);

    expect((screen.getByLabelText('tone') as HTMLTextAreaElement).value).toBe('formal');
    expect(screen.getByLabelText('urgency')).toBeInTheDocument();
  });

  it('shows an empty state when the prompt has no variables', () => {
    store.prompts = [promptWith('p1', 'No variables here.')];
    wireContext();
    render(<VariablesPane />);

    expect(screen.getByText(/No variables found/i)).toBeInTheDocument();
  });
});
