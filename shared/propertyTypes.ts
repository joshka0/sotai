import { z } from 'zod';

// --- properties (front matter) and their types ---
export const propertyTypeSchema = z.enum(['text', 'number', 'checkbox', 'date', 'datetime', 'list', 'tags', 'aliases', 'person']);

export type PropertyType = z.infer<typeof propertyTypeSchema>;

/** `.folio/properties.json` */
export const propertyTypesFileSchema = z.object({
  v: z.literal(1).default(1),
  types: z.record(z.string().min(1).max(100), propertyTypeSchema).default({}),
}).passthrough();

export type PropertyTypesFile = z.infer<typeof propertyTypesFileSchema>;

/** GET /api/spaces/:space/property-types (viewer+) — merged view; PUT (space admin) writes `.folio/properties.json` (one commit). */
export interface SpacePropertyTypesResponse {
  types: Record<string, PropertyType>;
  /** Where the types came from: Sotai's own file, Obsidian's `.obsidian/types.json`, or nothing. */
  source: 'sotai' | 'obsidian' | 'none';
  /** Keys seen in the space's front matter with their inferred type and page count (for the picker). */
  known: { key: string; inferred: PropertyType; pages: number }[];
}

export const updatePropertyTypesBodySchema = z.object({ types: z.record(z.string().min(1).max(100), propertyTypeSchema) });

export type UpdatePropertyTypesBody = z.infer<typeof updatePropertyTypesBodySchema>;
