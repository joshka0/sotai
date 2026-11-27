import { expect, test } from 'vitest';
import { principalRefusal, type WritePrincipal } from './expectedPrincipal';

// Fixed seed makes every generated counterexample repeatable without a new dependency.
function principals(seed = 0x51a7e) {
  let state = seed;
  const next = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state.toString(36); };
  return Array.from({ length: 400 }, () => [`p-${next()}-${next()}`, `q-${next()}-${next()}`] as const);
}

test('EP-41/42 generated principal and credential pairs preserve intent without granting authority', () => {
  for (const [a, b] of principals()) {
    for (const kind of ['session', 'credential'] as const) {
      const actual: WritePrincipal = { kind, userId: b };
      expect(principalRefusal(`user:${a}`, actual), `${kind}: ${a} versus ${b}`).toBe('mismatch');
      expect(principalRefusal(`user:${b}`, actual)).toBeUndefined();
      expect(principalRefusal('anonymous', actual)).toBe('mismatch');
      expect(principalRefusal(undefined, actual)).toBe(kind === 'session' ? 'missing' : undefined);
      for (const declaration of [` user:${b}`, `user:${b} `, `user:${b},user:${a}`, [`user:${b}`], { userId: b }]) {
        expect(principalRefusal(declaration, actual)).toBe('invalid');
      }
    }
    expect(principalRefusal(`user:${a}`, { kind: 'anonymous' })).toBe('mismatch');
    expect(principalRefusal('anonymous', { kind: 'anonymous' })).toBeUndefined();
    expect(principalRefusal(undefined, { kind: 'anonymous' })).toBeUndefined();
  }
});

test.each(['', 'user:', 'User:a', 'anonymous ', 'user:a\u0000', 'user:a\u007f', 'user:a\nb', 'user:' + 'a'.repeat(257)])('EP-04/41 malformed declaration %j is invalid for every credential kind', declaration => {
  for (const actual of [{ kind: 'anonymous' }, { kind: 'session', userId: 'a' }, { kind: 'credential', userId: 'a' }] satisfies WritePrincipal[]) {
    expect(principalRefusal(declaration, actual)).toBe('invalid');
  }
});
