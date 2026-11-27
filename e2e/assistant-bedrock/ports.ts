import { z } from 'zod';

const offset = z.coerce.number().int().min(0).max(40000).parse(process.env.BEDROCK_GATE_PORT_OFFSET ?? 0);

export const ports = { app: 5320 + offset, db: 5820 + offset, redis: 6720 + offset, bedrock: 8320 + offset, credentials: 8321 + offset };
