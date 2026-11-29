// Fixed ports of the admin Activity gate. They avoid the ports of the other gates (4892-4894, 5481-5482,
// 5490-5492, 6381-6392). The runner (run.ts) starts PostgreSQL and Redis on them; the specs start the server.
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '../..');

export const FOLDER = path.join(ROOT, 'e2e/admin-activity');

export const ARTIFACTS = path.join(FOLDER, 'artifacts');

export const PORTS = { server: 4895, postgres: 5483, redis: 6393 };

export const BASE = `http://127.0.0.1:${PORTS.server}`;

export const BOOTSTRAP_EMAIL = 'bootstrap@example.com';

/** The last commit before the feature: migrations of this commit are the "existing database". */
export const BASE_REF = process.env.ACTIVITY_GATE_BASE_REF ?? 'b2f7f219';
