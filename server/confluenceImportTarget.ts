import * as storage from './storage.js';
import * as users from './auth/store.js';
import * as resources from './authorization/resources.js';
import { actorFor } from './authorization/identity.js';
import { translitSlug } from './translit.js';
import { notFound } from './errors.js';

export interface ResolvedTargetSpace {
    slug: string;
    isNew: boolean;
}

export async function resolveOrCreateTargetSpace(input: string, userId: string): Promise<ResolvedTargetSpace> {
    if (await storage.spaceExists(input))
        return { slug: input, isNew: false };
    const slug = translitSlug(input);

    if (slug !== input && await storage.spaceExists(slug))
        return { slug, isNew: false };
    const user = await users.findUserById(userId);

    if (!user)
        throw notFound('user');
    const created = await resources.createSpace(await actorFor(user), user, input);

    return { slug: created.slug, isNew: true };
}
