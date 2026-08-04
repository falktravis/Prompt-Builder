// c:\Users\falkt\Documents\Prompt-Builder\src\app\api\prompts\route.ts
/**
 * API Route for Prompts (List and Create)
 * Handles fetching all prompts and creating new prompts.
 */
import { NextResponse } from 'next/server';
import { db } from '@/lib/db'; // SQLite database instance
import { v4 as uuidv4 } from 'uuid';
import { promptCreateSchema, describeIssues } from '@/types/schemas';
import type { PromptRow } from '@/lib/dbRows';

/**
 * GET /api/prompts
 * Fetches all prompts from the database.
 */
export async function GET() {
    try {
        // Use COALESCE to handle NULL values for variables column (for backward compatibility with existing records)
        // ORDER BY is not optional: without it SQLite returns rows in whatever
        // order it likes, so the prompt tabs reshuffled between reloads.
        const stmt = db.prepare(`
            SELECT id, name, sections, COALESCE(variables, '{}') as variables, num, created_at, updated_at
            FROM prompts
            ORDER BY num IS NULL, num, created_at, id
        `);
        const promptsRaw = stmt.all() as PromptRow[];

        const prompts = promptsRaw.map(prompt => ({
            ...prompt,
            sections: prompt.sections ? JSON.parse(prompt.sections) : [],
            variables: prompt.variables ? JSON.parse(prompt.variables) : {},
        }));

        return NextResponse.json(prompts);
    } catch (error) {
        console.error('Error fetching prompts:', error);
        return NextResponse.json({ error: 'Failed to fetch prompts' }, { status: 500 });
    }
}

/**
 * POST /api/prompts
 * Creates a new prompt.
 */
export async function POST(request: Request) {
    try {
        const body = await request.json();

        // Validated before anything is written: `sections` and `variables` are
        // stored as opaque JSON, so a malformed body would otherwise only be
        // discovered on a later read
        const parsed = promptCreateSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json(
                { error: `Invalid prompt: ${describeIssues(parsed.error)}` },
                { status: 400 }
            );
        }
        const { name, sections, variables, num } = parsed.data;

        const newPromptId = uuidv4();
        const sectionsJson = JSON.stringify(sections || []); // Default to empty array if sections are not provided
        const variablesJson = JSON.stringify(variables || {}); // Default to empty object if variables are not provided
        const currentTimestamp = new Date().toISOString();

        const stmt = db.prepare(
            'INSERT INTO prompts (id, name, sections, variables, num, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
        );
        stmt.run(newPromptId, name, sectionsJson, variablesJson, num ?? null, currentTimestamp, currentTimestamp);

        // Retrieve the newly created prompt to return it in the response
        const newPromptStmt = db.prepare(`
            SELECT id, name, sections, COALESCE(variables, '{}') as variables, num, created_at, updated_at 
            FROM prompts WHERE id = ?
        `);
        const newPrompt = newPromptStmt.get(newPromptId) as PromptRow | undefined;

        if (newPrompt) {
            return NextResponse.json({ 
                ...newPrompt, 
                sections: newPrompt.sections ? JSON.parse(newPrompt.sections) : [],
                variables: newPrompt.variables ? JSON.parse(newPrompt.variables) : {},
            }, { status: 201 });
        } else {
            // Should not happen if insert was successful
            return NextResponse.json({ error: 'Failed to create prompt or retrieve it after creation' }, { status: 500 });
        }

    } catch (error) {
        console.error('Error creating prompt:', error);
        if (error instanceof SyntaxError) {
            return NextResponse.json({ error: 'Invalid JSON format in request body' }, { status: 400 });
        }
        return NextResponse.json({ error: 'Failed to create prompt' }, { status: 500 });
    }
}
