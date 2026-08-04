/**
 * A2 regression at the context level.
 *
 * `moveSectionToIndex` (and every other section mutator) used to re-read
 * `promptsRef.current` after calling setPrompts. The ref is only refreshed in an
 * effect, so within the same handler it still held the pre-mutation state and
 * the *old* order was PUT to the server: the UI showed the drag, the database
 * never saw it. The assertion here is on the fetch payload, not on state.
 */

import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';
import { PromptProvider, usePromptContext } from '@/contexts/PromptContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { DEFAULT_SETTINGS } from '@/lib/defaults';
import type { Prompt } from '@/types';

const PROMPT: Prompt = {
  id: 'p1',
  num: 1,
  name: 'Test prompt',
  variables: {},
  sections: ['a', 'b', 'c'].map(id => ({
    id,
    name: id.toUpperCase(),
    content: `content ${id}`,
    type: 'instruction' as const,
    open: true,
    dirty: false,
  })),
};

// AppContext is mocked so the suite does not depend on its settings fetch
vi.mock('@/contexts/AppContext', () => ({
  useAppContext: () => ({ settings: DEFAULT_SETTINGS, appInitialized: true }),
  AppProvider: ({ children }: { children: React.ReactNode }) => children,
}));

/** Every PUT the context made, in order */
const putBodies: { url: string; body: Record<string, unknown> }[] = [];

const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);

  if (url === '/api/prompts' && (!init || init.method === undefined)) {
    return new Response(JSON.stringify([PROMPT]), { status: 200 });
  }
  if (url === '/api/settings') {
    return new Response(JSON.stringify({ settings: DEFAULT_SETTINGS, activePromptId: 'p1' }), { status: 200 });
  }
  if (init?.method === 'PUT') {
    putBodies.push({ url, body: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }
  return new Response(JSON.stringify({}), { status: 200 });
});

/** Exposes the context's mutators to the test through the DOM */
const Harness: React.FC = () => {
  const { prompts, moveSectionToIndex, updateSection, isPromptsLoading } = usePromptContext();
  const sections = prompts[0]?.sections ?? [];

  return (
    <div>
      <span data-testid="loading">{String(isPromptsLoading)}</span>
      <span data-testid="order">{sections.map(s => s.id).join(',')}</span>
      <button onClick={() => moveSectionToIndex('p1', 'c', 0)}>move c to front</button>
      <button onClick={() => updateSection('p1', 'a', { content: 'edited' })}>edit a</button>
    </div>
  );
};

const renderHarness = () => render(
  <ToastProvider>
    <PromptProvider>
      <Harness />
    </PromptProvider>
  </ToastProvider>
);

beforeEach(() => {
  putBodies.length = 0;
  mockFetch.mockClear();
  vi.stubGlobal('fetch', mockFetch);
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('PromptContext section mutations', () => {
  it('persists the reordered section list, not the pre-reorder one (A2)', async () => {
    renderHarness();
    await waitFor(() => expect(screen.getByTestId('loading')).toHaveTextContent('false'));
    expect(screen.getByTestId('order')).toHaveTextContent('a,b,c');

    act(() => { screen.getByText('move c to front').click(); });

    // The state update is what the old code got right
    expect(screen.getByTestId('order')).toHaveTextContent('c,a,b');

    // Flush the 1s save debounce
    await act(async () => { await vi.advanceTimersByTimeAsync(1500); });

    const put = putBodies.find(p => p.url === '/api/prompts/p1');
    expect(put, 'the reorder should have been PUT').toBeDefined();
    const sections = put!.body.sections as { id: string }[];
    expect(sections.map(s => s.id)).toEqual(['c', 'a', 'b']);
  });

  it('persists a content edit and strips UI-only fields from the payload', async () => {
    renderHarness();
    await waitFor(() => expect(screen.getByTestId('loading')).toHaveTextContent('false'));

    act(() => { screen.getByText('edit a').click(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(1500); });

    const put = putBodies.find(p => p.url === '/api/prompts/p1');
    expect(put).toBeDefined();
    const sections = put!.body.sections as Record<string, unknown>[];
    expect(sections.find(s => s.id === 'a')?.content).toBe('edited');
    sections.forEach(s => {
      expect(s).not.toHaveProperty('editingHeader');
      expect(s).not.toHaveProperty('editingHeaderTempName');
      expect(s).not.toHaveProperty('editingHeaderTempType');
    });
  });

  it('coalesces rapid edits into a single save', async () => {
    renderHarness();
    await waitFor(() => expect(screen.getByTestId('loading')).toHaveTextContent('false'));

    act(() => {
      screen.getByText('edit a').click();
      screen.getByText('move c to front').click();
    });
    await act(async () => { await vi.advanceTimersByTimeAsync(1500); });

    const puts = putBodies.filter(p => p.url === '/api/prompts/p1');
    expect(puts).toHaveLength(1);
    // The last call wins, and it carries both changes
    const sections = puts[0].body.sections as { id: string; content: string }[];
    expect(sections.map(s => s.id)).toEqual(['c', 'a', 'b']);
    expect(sections.find(s => s.id === 'a')?.content).toBe('edited');
  });
});
