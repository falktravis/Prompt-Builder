/**
 * Runtime shapes for everything the API persists as JSON.
 *
 * TypeScript types vanish at the boundary, so `sections`, `variables` and
 * `settings_json` used to be stringified and written with no validation at all
 * — a malformed body was only discovered when a later read failed to parse.
 * These schemas are the runtime half of `src/types/index.ts`.
 */

import { z } from 'zod';
import { ALL_TYPE_VALUES } from '@/lib/frameworkTypes';

export const sectionTypeSchema = z.enum(ALL_TYPE_VALUES as [string, ...string[]]);

export const sectionSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  content: z.string(),
  type: sectionTypeSchema,
  linkedComponentId: z.string().optional(),
  originalContent: z.string().optional(),
  open: z.boolean(),
  dirty: z.boolean(),
  // UI-only fields; the client strips them before saving but older clients may not
  editingHeader: z.boolean().optional(),
  editingHeaderTempName: z.string().optional(),
  editingHeaderTempType: sectionTypeSchema.optional(),
});

export const sectionsSchema = z.array(sectionSchema);

/** Variable name -> chosen value. Values are always strings, including "". */
export const variablesSchema = z.record(z.string(), z.string());

export const settingsSchema = z.object({
  autoSave: z.boolean(),
  defaultPromptName: z.string(),
  defaultSectionType: sectionTypeSchema,
  theme: z.enum(['dark', 'light']),
  markdownPromptingEnabled: z.boolean(),
  systemPrompt: z.string(),
});

export const promptCreateSchema = z.object({
  name: z.string().min(1, 'Prompt name is required'),
  sections: sectionsSchema.optional(),
  variables: variablesSchema.optional(),
  num: z.number().int().nullable().optional(),
});

/** Every field optional — PUT merges into the stored row */
export const promptUpdateSchema = z.object({
  name: z.string().min(1).optional(),
  sections: sectionsSchema.optional(),
  variables: variablesSchema.optional(),
  num: z.number().int().nullable().optional(),
});

/**
 * One node of the component library tree.
 *
 * Recursive, so it needs an explicit type annotation — folders contain nodes.
 * The folder/component split mirrors the CHECK constraint in the schema, so a
 * body that would violate it is rejected before any row is touched.
 */
export type TreeNodeInput =
  | { id: string; name: string; type: 'folder'; expanded?: boolean; children?: TreeNodeInput[] }
  | { id: string; name: string; type: 'component'; content: string; componentType: string };

export const treeNodeSchema: z.ZodType<TreeNodeInput> = z.lazy(() =>
  z.discriminatedUnion('type', [
    z.object({
      id: z.string().min(1),
      name: z.string(),
      type: z.literal('folder'),
      expanded: z.boolean().optional(),
      children: z.array(treeNodeSchema).optional(),
    }),
    z.object({
      id: z.string().min(1),
      name: z.string(),
      type: z.literal('component'),
      content: z.string(),
      componentType: sectionTypeSchema,
    }),
  ])
);

/**
 * Turns a Zod error into a message that names the offending field.
 *
 * The bulk tree save in particular needs this: one bad node used to abort the
 * whole transaction with an opaque CHECK-constraint error and no clue which
 * node it was.
 */
export const describeIssues = (error: z.ZodError): string =>
  error.issues
    .slice(0, 5)
    .map(issue => {
      const path = issue.path.join('.');
      return path ? `${path}: ${issue.message}` : issue.message;
    })
    .join('; ');
