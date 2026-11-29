// Fixture addresses. All values are local and disposable.
export const serverPort = Number(process.env.VF_SERVER_PORT ?? 4896);

export const postgresPort = Number(process.env.VF_PG_PORT ?? 5496);

export const redisPort = Number(process.env.VF_REDIS_PORT ?? 6396);

export const base = `http://127.0.0.1:${serverPort}`;

export const bootstrapEmail = 'bootstrap@example.com';

export const password = 'Refusal-gate-password-381!';
