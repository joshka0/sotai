// Fixture addresses and identities. All values are local and disposable.
export const serverPort = 4890;

export const controlPort = 4891;

export const base = `http://127.0.0.1:${serverPort}`;

export const control = `http://127.0.0.1:${controlPort}`;

export const bootstrapEmail = 'offline-admin@example.com';

export const password = 'Offline-gate-password-381!';

/** Failure list: every outcome must hold within 30 seconds of going online. */
export const settleMs = 30_000;
