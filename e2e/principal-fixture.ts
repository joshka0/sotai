// Test clients retain the principal observed when each session was created.
const owners = new Map<string, string>();

function sessionKey(cookie: string): string | undefined {
  return cookie.split(';').map(pair => pair.trim()).find(pair => {
    const separator = pair.indexOf('=');

    return separator > 0 && /(?:^|\.)session_token$/.test(pair.slice(0, separator));
  });
}

export function captureSessionOwner(cookie: string, userId: unknown): void {
  const key = sessionKey(cookie);

  if (!key || typeof userId !== 'string' || !userId) return;
  const previous = owners.get(key);

  if (previous && previous !== userId) throw new Error('A fixture session cannot change its captured owner');
  owners.set(key, userId);
}

export function sessionDeclaration(cookie: string): string | undefined {
  const key = sessionKey(cookie), owner = key && owners.get(key);

  return owner ? `user:${owner}` : undefined;
}

export function cookieWriteHeaders(cookie: string, method: string, bearer = false): Record<string, string> {
  const declaration = sessionDeclaration(cookie);

  return !bearer && declaration && !['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase())
    ? { 'x-sotai-expected-principal': declaration } : {};
}
