// @vitest-environment node
/**
 * C9 — API route behaviour against a real (throwaway) SQLite file.
 *
 * `src/lib/db.ts` reads PROMPT_BUILDER_DB_PATH, so the whole route can be
 * exercised without touching the developer's data/prompt_builder.db. The env
 * var must be set before the route (and therefore db.ts) is imported, which is
 * why the imports below are dynamic.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let dir: string;
let GET: () => Promise<Response>;
let POST: (request: Request) => Promise<Response>;
let PUT: (request: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>;
let DELETE: (request: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>;

const post = (body: unknown) =>
  POST(new Request('http://localhost/api/prompts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }));

const put = (id: string, body: unknown) =>
  PUT(
    new Request(`http://localhost/api/prompts/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) }
  );

const section = (id: string, name: string) => ({
  id,
  name,
  content: `content of ${name}`,
  type: 'instruction',
  open: true,
  dirty: false,
});

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'pb-routes-'));
  process.env.PROMPT_BUILDER_DB_PATH = join(dir, 'test.db');

  const list = await import('@/app/api/prompts/route');
  const single = await import('@/app/api/prompts/[id]/route');
  GET = list.GET;
  POST = list.POST;
  PUT = single.PUT;
  DELETE = single.DELETE;
});

afterAll(async () => {
  // Windows will not unlink a file that still has an open handle, and the route
  // modules hold the connection for the life of the process
  const { db } = await import('@/lib/db');
  db.close();

  delete process.env.PROMPT_BUILDER_DB_PATH;
  rmSync(dir, { recursive: true, force: true });
});

describe('POST /api/prompts', () => {
  it('creates a prompt and echoes it back with parsed JSON columns', async () => {
    const response = await post({
      name: 'First',
      num: 1,
      sections: [section('s1', 'Alpha')],
      variables: { tone: 'formal' },
    });

    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.name).toBe('First');
    expect(body.sections).toEqual([section('s1', 'Alpha')]);
    expect(body.variables).toEqual({ tone: 'formal' });
  });

  it('rejects a missing name with 400', async () => {
    const response = await post({ num: 2 });

    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/name/i);
  });

  it('rejects a malformed section with 400 naming the field', async () => {
    const response = await post({
      name: 'Bad',
      sections: [{ id: 's1', name: 'Alpha', content: 'x', type: 'not-a-real-type', open: true, dirty: false }],
    });

    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/sections\.0\.type/);
  });

  it('rejects non-string variable values with 400', async () => {
    const response = await post({ name: 'Bad vars', variables: { tone: 42 } });

    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/variables/);
  });
});

describe('GET /api/prompts', () => {
  it('returns prompts in a stable order across calls (C9)', async () => {
    // Inserted out of order on purpose; ORDER BY num must win
    await post({ name: 'Third', num: 3, sections: [] });
    await post({ name: 'Second', num: 2, sections: [] });

    const first = await (await GET()).json();
    const second = await (await GET()).json();

    const names = first.map((p: { name: string }) => p.name);
    expect(names).toEqual(second.map((p: { name: string }) => p.name));
    expect(names).toEqual(['First', 'Second', 'Third']);
  });
});

describe('PUT /api/prompts/[id]', () => {
  it('persists a reordered section list exactly as sent (A2 regression)', async () => {
    const created = await (await post({
      name: 'Reorder me',
      num: 10,
      sections: [section('a', 'A'), section('b', 'B'), section('c', 'C')],
    })).json();

    // The A2 bug: the client read a stale ref after setPrompts and sent the
    // pre-reorder order, so a drag looked applied but was never stored.
    const reordered = [section('c', 'C'), section('a', 'A'), section('b', 'B')];
    const response = await put(created.id, { sections: reordered });

    expect(response.status).toBe(200);
    expect((await response.json()).sections.map((s: { id: string }) => s.id)).toEqual(['c', 'a', 'b']);

    const reread = (await (await GET()).json()).find((p: { id: string }) => p.id === created.id);
    expect(reread.sections.map((s: { id: string }) => s.id)).toEqual(['c', 'a', 'b']);
  });

  it('leaves omitted fields untouched', async () => {
    const created = await (await post({
      name: 'Partial',
      num: 11,
      sections: [section('a', 'A')],
      variables: { tone: 'formal' },
    })).json();

    await put(created.id, { name: 'Renamed' });

    const reread = await (await put(created.id, { name: 'Renamed' })).json();
    expect(reread.name).toBe('Renamed');
    expect(reread.sections.map((s: { id: string }) => s.id)).toEqual(['a']);
    expect(reread.variables).toEqual({ tone: 'formal' });
  });

  it('rejects an invalid update with 400 and stores nothing', async () => {
    const created = await (await post({
      name: 'Keep me',
      num: 12,
      sections: [section('a', 'A')],
    })).json();

    const response = await put(created.id, { sections: [{ id: 'x' }] });
    expect(response.status).toBe(400);

    const reread = (await (await GET()).json()).find((p: { id: string }) => p.id === created.id);
    expect(reread.sections.map((s: { id: string }) => s.id)).toEqual(['a']);
  });

  it('404s for an unknown id', async () => {
    const response = await put('does-not-exist', { name: 'x' });
    expect(response.status).toBe(404);
  });
});

describe('DELETE /api/prompts/[id]', () => {
  it('removes the prompt and 404s on a second delete', async () => {
    const created = await (await post({ name: 'Temporary', num: 20, sections: [] })).json();

    const first = await DELETE(new Request('http://localhost'), { params: Promise.resolve({ id: created.id }) });
    expect(first.status).toBe(200);

    const remaining = await (await GET()).json();
    expect(remaining.find((p: { id: string }) => p.id === created.id)).toBeUndefined();

    const second = await DELETE(new Request('http://localhost'), { params: Promise.resolve({ id: created.id }) });
    expect(second.status).toBe(404);
  });
});
