import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setUpTestSchema } from '../db/testSchema.js';
import * as storage from '../fixture.js';
import * as store from '../fixture.js';

describe('auth/store (real PG)', () => {
  let teardownSchema: () => Promise<void>;

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
  });

  afterAll(async () => {
    await teardownSchema();
  });

  it('creates a user and rejects a duplicate email as a conflict', async () => {
    const user = await store.createUser({ email: 'dup@store-test.local', name: 'One', isAdmin: false });
    expect(user.email).toBe('dup@store-test.local');
    await expect(store.createUser({ email: 'DUP@store-test.local', name: 'Two', isAdmin: false })).rejects.toThrow();
  });

  it('wouldRemoveLastActiveAdmin: true only when the patch would leave zero active admins', async () => {
    const solo = await store.createUser({ email: 'solo@store-test.local', name: 'Solo', isAdmin: true });
    expect(await store.wouldRemoveLastActiveAdmin(solo.id, { isAdmin: false })).toBe(true);
    expect(await store.wouldRemoveLastActiveAdmin(solo.id, { disabled: true })).toBe(true);
    expect(await store.wouldRemoveLastActiveAdmin(solo.id, { name: 'Renamed' })).toBe(false);

    const second = await store.createUser({ email: 'second-admin@store-test.local', name: 'Second', isAdmin: true });
    expect(await store.wouldRemoveLastActiveAdmin(solo.id, { isAdmin: false })).toBe(false);
    // a non-admin target never trips the guard, regardless of the patch
    expect(await store.wouldRemoveLastActiveAdmin(second.id, {})).toBe(false);
  });

  it('stars round-trip and are isolated per user', async () => {
    const u1 = await store.createUser({ email: 'stars-1@store-test.local', name: 'U1', isAdmin: false });
    const u2 = await store.createUser({ email: 'stars-2@store-test.local', name: 'U2', isAdmin: false });
    await store.setSpaceStar(u1.id, 'some-space', true);
    expect((await store.getStars(u1.id)).spaces).toEqual(['some-space']);
    expect((await store.getStars(u2.id)).spaces).toEqual([]);
    await store.setSpaceStar(u1.id, 'some-space', false);
    expect((await store.getStars(u1.id)).spaces).toEqual([]);
  });

  it('emoji favorites: toggle on/off, insertion order preserved, multi-codepoint sequences round-trip byte-identical', async () => {
    const user = await store.createUser({ email: 'emoji-star@store-test.local', name: 'Emoji', isAdmin: false });

    // 🛠️ = U+1F6E0 WRENCH + U+FE0F VARIATION SELECTOR-16 (2 codepoints, 3 UTF-16 units)
    // 👨‍👩‍👧 = U+1F468 MAN + ZWJ + U+1F469 WOMAN + ZWJ + U+1F467 GIRL (5 codepoints, 8 UTF-16 units)
    const wrench = '\u{1F6E0}\u{FE0F}';
    const family = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}';
    const star = '\u2B50';

    // toggle on
    await store.setEmojiStar(user.id, star, true);
    expect((await store.getStars(user.id)).emojis).toEqual([star]);

    // order preserved across several additions
    await store.setEmojiStar(user.id, wrench, true);
    await store.setEmojiStar(user.id, family, true);
    expect((await store.getStars(user.id)).emojis).toEqual([star, wrench, family]);

    // byte-identical round-trip for the multi-codepoint ones specifically
    const stars = await store.getStars(user.id);
    expect(stars.emojis![1]).toBe(wrench);
    expect(stars.emojis![1].length).toBe(3); // UTF-16 code units: surrogate pair + VS16
    expect(stars.emojis![2]).toBe(family);
    expect(stars.emojis![2].length).toBe(8); // 3 surrogate-pair emoji + 2 ZWJ

    // toggle off removes just that one, preserving the rest's relative order
    await store.setEmojiStar(user.id, wrench, false);
    expect((await store.getStars(user.id)).emojis).toEqual([star, family]);

    // re-adding an already-favorited emoji is a no-op (ON CONFLICT DO NOTHING),
    // not a duplicate or a reorder to the end
    await store.setEmojiStar(user.id, star, true);
    expect((await store.getStars(user.id)).emojis).toEqual([star, family]);

    // isolated from spaces/pages and from other users, same as the existing kinds
    expect((await store.getStars(user.id)).spaces).toEqual([]);
    const other = await store.createUser({ email: 'emoji-star-2@store-test.local', name: 'Other', isAdmin: false });
    expect((await store.getStars(other.id)).emojis).toEqual([]);
  });
});
