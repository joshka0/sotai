import { z } from 'zod';

export const HTML_ARTIFACT_MAX_BYTES = 1024 * 1024;

export const htmlArtifactSettingsSchema = z.object({ enabled: z.boolean() }).strict();

export type HtmlArtifactSettings = z.infer<typeof htmlArtifactSettingsSchema>;

export const artifactBridgeMessageSchema = z.discriminatedUnion('method', [
  z.object({ id: z.string().max(128), method: z.literal('ready'), params: z.object({}) }),
  z.object({ id: z.string().max(128), method: z.literal('resize'), params: z.object({ height: z.number().finite().min(48).max(1600) }) }),
  z.object({ id: z.string().max(128), method: z.literal('openLink'), params: z.object({ url: z.string().max(2048) }) }),
]);
