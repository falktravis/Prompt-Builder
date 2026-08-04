import { NextResponse } from 'next/server';
import type { PromptRow } from '@/lib/dbRows';
import { v4 as uuidv4 } from 'uuid';
import { db } from '@/lib/db';
import { parsePromptMarkdown } from '@/utils/markdownParser';

interface IngestRequestBody {
  filename?: unknown;
  content?: unknown;
}

/** Reject oversized payloads before parsing them into memory */
const MAX_BODY_BYTES = 1_000_000; // 1 MB — far above any realistic prompt file
const MAX_FILENAME_LENGTH = 255;

export async function POST(request: Request) {
  try {
    // Optional shared secret. Unset (the localhost default) skips the check;
    // set, and callers must present it.
    const expectedSecret = process.env.INGEST_SECRET;
    if (expectedSecret) {
      const provided = request.headers.get('x-ingest-secret');
      if (provided !== expectedSecret) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
    }

    const declaredLength = Number(request.headers.get('content-length') ?? '0');
    if (declaredLength > MAX_BODY_BYTES) {
      return NextResponse.json({ error: 'Request body too large' }, { status: 413 });
    }

    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) {
      // content-length can be absent or wrong; check what actually arrived
      return NextResponse.json({ error: 'Request body too large' }, { status: 413 });
    }

    const body = JSON.parse(raw) as IngestRequestBody;
    const { filename, content } = body;

    if (typeof filename !== 'string' || filename.trim().length === 0) {
      return NextResponse.json({ error: 'Filename is required' }, { status: 400 });
    }

    if (filename.length > MAX_FILENAME_LENGTH) {
      return NextResponse.json({ error: 'Filename is too long' }, { status: 400 });
    }

    if (typeof content !== 'string' || content.trim().length === 0) {
      return NextResponse.json({ error: 'Content is required' }, { status: 400 });
    }

    const { promptName, sections, variables } = parsePromptMarkdown(filename, content);

    if (!promptName) {
      return NextResponse.json({ error: 'Invalid filename for prompt name derivation' }, { status: 400 });
    }

    if (sections.length === 0) {
      return NextResponse.json({ error: 'No valid sections found in markdown' }, { status: 400 });
    }

    const now = new Date().toISOString();
    let promptId = '';
    let statusCode: 200 | 201 = 201;

    const runUpsert = db.transaction(() => {
      // ── 1. Upsert prompts table ──────────────────────────────────────────
      const existing = db
        .prepare('SELECT id FROM prompts WHERE name = ?')
        .get(promptName) as { id: string } | undefined;

      if (existing) {
        db.prepare('UPDATE prompts SET sections = ?, variables = ?, updated_at = ? WHERE id = ?').run(
          JSON.stringify(sections),
          JSON.stringify(variables),
          now,
          existing.id,
        );
        promptId = existing.id;
        statusCode = 200;
      } else {
        const nextNumRow = db.prepare('SELECT COALESCE(MAX(num), 0) + 1 AS next_num FROM prompts').get() as {
          next_num: number;
        };
        const newPromptId = uuidv4();
        db.prepare(
          'INSERT INTO prompts (id, name, sections, variables, num, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        ).run(
          newPromptId,
          promptName,
          JSON.stringify(sections),
          JSON.stringify(variables),
          nextNumRow.next_num,
          now,
          now,
        );
        promptId = newPromptId;
        statusCode = 201;
      }

      // ── 2. Upsert component_library: folder + one component per section ──
      // The UI expects a single root folder ("Components") and only renders what
      // hangs off it. Inserting with parent_id = NULL created a competing second
      // root, so ingested folders never showed up in the sidebar.
      const rootFolder = db
        .prepare(
          "SELECT id FROM component_library WHERE item_type = 'folder' AND parent_id IS NULL ORDER BY created_at ASC, id ASC LIMIT 1",
        )
        .get() as { id: string } | undefined;

      let rootId: string;
      if (rootFolder) {
        rootId = rootFolder.id;
      } else {
        // Genuinely no root yet — create the one the client would have created
        rootId = uuidv4();
        db.prepare(
          'INSERT INTO component_library (id, parent_id, name, item_type, content, component_type, is_expanded, created_at, updated_at) VALUES (?, NULL, ?, ?, NULL, NULL, 1, ?, ?)',
        ).run(rootId, 'Components', 'folder', now, now);
      }

      const existingFolder = db
        .prepare(
          "SELECT id FROM component_library WHERE name = ? AND item_type = 'folder' AND parent_id = ?",
        )
        .get(promptName, rootId) as { id: string } | undefined;

      let folderId: string;
      if (existingFolder) {
        // Remove old children so they are rebuilt fresh from the current markdown
        db.prepare('DELETE FROM component_library WHERE parent_id = ?').run(existingFolder.id);
        db.prepare('UPDATE component_library SET updated_at = ? WHERE id = ?').run(now, existingFolder.id);
        folderId = existingFolder.id;
      } else {
        folderId = uuidv4();
        db.prepare(
          'INSERT INTO component_library (id, parent_id, name, item_type, content, component_type, is_expanded, created_at, updated_at) VALUES (?, ?, ?, ?, NULL, NULL, 1, ?, ?)',
        ).run(folderId, rootId, promptName, 'folder', now, now);
      }

      const insertComponent = db.prepare(
        'INSERT INTO component_library (id, parent_id, name, item_type, content, component_type, is_expanded, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)',
      );
      for (const section of sections) {
        const componentContent = section.content
          ? `${section.name}: ${section.content}`
          : `${section.name}:`;
        insertComponent.run(
          uuidv4(),
          folderId,
          `${section.name} - ${promptName}`,
          'component',
          componentContent,
          section.type,
          now,
          now,
        );
      }
    });

    runUpsert();

    const promptRaw = db
      .prepare(`
        SELECT id, name, sections, COALESCE(variables, '{}') as variables, num, created_at, updated_at
        FROM prompts
        WHERE id = ?
      `)
      .get(promptId) as PromptRow | undefined;

    if (!promptRaw) {
      return NextResponse.json({ error: 'Failed to retrieve prompt after upsert' }, { status: 500 });
    }

    return NextResponse.json(
      {
        ...promptRaw,
        sections: promptRaw.sections ? JSON.parse(promptRaw.sections) : [],
        variables: promptRaw.variables ? JSON.parse(promptRaw.variables) : {},
      },
      { status: statusCode },
    );
  } catch (error) {
    console.error('Error ingesting prompt:', error);

    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: 'Invalid JSON format in request body' }, { status: 400 });
    }

    return NextResponse.json({ error: 'Failed to ingest prompt' }, { status: 500 });
  }
}
