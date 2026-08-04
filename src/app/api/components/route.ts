// c:\Users\falkt\Documents\Prompt-Builder\src\app\api\components\route.ts
/**
 * API Route for Component Library (List and Create)
 * Handles fetching all component/folder items and creating new ones.
 */
import { NextResponse } from 'next/server';
import { db } from '@/lib/db'; // SQLite database instance
import { v4 as uuidv4 } from 'uuid';
import { FolderType, TreeNode } from '@/types'; // Added TreeNode
import { treeNodeSchema, describeIssues } from '@/types/schemas';
import type { ComponentLibraryRow } from '@/lib/dbRows';
import { z } from 'zod';

/**
 * GET /api/components
 * Fetches all items from the component_library table.
 */
export async function GET() {
    try {
        const stmt = db.prepare('SELECT id, parent_id, name, item_type, content, component_type, is_expanded, created_at, updated_at FROM component_library');
        const components = stmt.all() as ComponentLibraryRow[];
        return NextResponse.json(components);
    } catch (error) {
        console.error('Error fetching components:', error);
        return NextResponse.json({ error: 'Failed to fetch components' }, { status: 500 });
    }
}

/**
 * POST /api/components
 * Merges the client's component library tree into the database.
 *
 * Body: `{ tree: FolderType[], knownIds: string[] }` — `tree` is the client's
 * current state, `knownIds` is every id the client has ever seen or created.
 * A bare `FolderType[]` is still accepted for older clients, but without
 * `knownIds` no deletions are performed.
 *
 * This used to `DELETE FROM component_library` and re-insert only what the
 * client sent, which destroyed anything the ingest API had created since the
 * client last fetched. Rows the client never knew about now survive: deletions
 * are limited to ids the client knew about but did not send back.
 */
export async function POST(request: Request) {
    try {
        const body = await request.json();

        const treeData: FolderType[] | undefined = Array.isArray(body)
            ? body as FolderType[]
            : (Array.isArray(body?.tree) ? body.tree as FolderType[] : undefined);

        if (!treeData) {
            return NextResponse.json(
                { error: 'Request body must be an array of FolderType, or { tree, knownIds }' },
                { status: 400 }
            );
        }

        // Validate every node up front. The schema mirrors the table's CHECK
        // constraint, so a bad node is reported by name here instead of aborting
        // the transaction halfway through with an opaque SQLite error.
        const validation = z.array(treeNodeSchema).safeParse(treeData);
        if (!validation.success) {
            const firstIndexPath = validation.error.issues[0]?.path ?? [];
            const offendingNode = firstIndexPath.reduce<unknown>(
                (node, key) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[String(key)] : undefined),
                treeData as unknown
            );
            const offendingName =
                offendingNode && typeof offendingNode === 'object' && 'name' in (offendingNode as object)
                    ? String((offendingNode as { name: unknown }).name)
                    : undefined;

            return NextResponse.json(
                {
                    error: `Invalid component library${offendingName ? ` at "${offendingName}"` : ''}: ${describeIssues(validation.error)}`,
                },
                { status: 400 }
            );
        }

        const knownIds: string[] | null = Array.isArray(body?.knownIds)
            ? body.knownIds.filter((id: unknown): id is string => typeof id === 'string')
            : null;

        if (!knownIds) {
            console.warn('[api/components] No knownIds supplied; skipping deletions for this save.');
        }

        // Same columns as the table, in the stored form (0/1 rather than boolean)
        const itemsToUpsert: ComponentLibraryRow[] = [];
        const currentTimestamp = new Date().toISOString();

        // Recursive function to flatten the tree and prepare items for upsert.
        // Depth-first, parents pushed before their children, so inserts stay
        // valid once foreign keys are enforced.
        const flattenTree = (nodes: TreeNode[], parentId: string | null) => {
            nodes.forEach(node => {
                const base = {
                    id: node.id || uuidv4(), // Ensure ID exists, generate if not (should be provided by client)
                    parent_id: parentId,
                    name: node.name,
                    created_at: currentTimestamp, // Only applied on insert; existing rows keep theirs
                    updated_at: currentTimestamp,
                };

                if (node.type === 'folder') {
                    itemsToUpsert.push({
                        ...base,
                        item_type: 'folder',
                        content: null,
                        component_type: null,
                        is_expanded: node.expanded ? 1 : 0, // SQLite stores boolean as 0 or 1
                    });
                    if (node.children && node.children.length > 0) {
                        flattenTree(node.children, base.id);
                    }
                } else if (node.type === 'component') {
                    itemsToUpsert.push({
                        ...base,
                        item_type: 'component',
                        content: node.content,
                        component_type: node.componentType,
                        is_expanded: null, // Components are not expandable
                    });
                }
            });
        };

        // The treeData is an array of root folders (usually just one: "Components")
        treeData.forEach(rootNode => {
            if (rootNode.type === 'folder') {
                flattenTree([rootNode], null); // Root nodes have no parent_id
            }
        });

        const sentIds = new Set<string>(itemsToUpsert.map(item => item.id));
        // Anything the client knew about but did not send back was deleted in the
        // UI. Anything it never knew about (e.g. a folder the ingest API created
        // after the client's last fetch) is left alone.
        const idsToDelete = knownIds ? knownIds.filter(id => !sentIds.has(id)) : [];

        const upsertStmt = db.prepare(`
            INSERT INTO component_library
                (id, parent_id, name, item_type, content, component_type, is_expanded, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                parent_id = excluded.parent_id,
                name = excluded.name,
                item_type = excluded.item_type,
                content = excluded.content,
                component_type = excluded.component_type,
                is_expanded = excluded.is_expanded,
                updated_at = excluded.updated_at
        `);
        const deleteStmt = db.prepare('DELETE FROM component_library WHERE id = ?');

        const applyChanges = db.transaction(() => {
            itemsToUpsert.forEach(item => {
                upsertStmt.run(
                    item.id,
                    item.parent_id,
                    item.name,
                    item.item_type,
                    item.content,
                    item.component_type,
                    item.is_expanded,
                    item.created_at,
                    item.updated_at
                );
            });

            idsToDelete.forEach(id => deleteStmt.run(id));
        });

        try {
            applyChanges();
        } catch (dbError) {
            console.error('Database error during component/folder tree update:', dbError);
            return NextResponse.json({ error: 'Failed to update component/folder tree in database' }, { status: 500 });
        }

        // Return the full library so the client can reconcile with rows it did
        // not know about (e.g. freshly ingested folders).
        const newItemsStmt = db.prepare('SELECT id, parent_id, name, item_type, content, component_type, is_expanded, created_at, updated_at FROM component_library');
        const newLibrary = newItemsStmt.all();

        return NextResponse.json(newLibrary, { status: 200 });

    } catch (error) {
        console.error('Error processing request for component/folder tree update:', error);
        if (error instanceof SyntaxError) {
            return NextResponse.json({ error: 'Invalid JSON format in request body' }, { status: 400 });
        }
        return NextResponse.json({ error: 'Failed to update component/folder tree' }, { status: 500 });
    }
}
