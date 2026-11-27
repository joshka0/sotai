/**
 * PUT /api/admin/instance-language: an instance administrator sets the interface language for people who have not
 * chosen their own, or clears it. Cookie session only, like every administrative operation. The reader of the
 * language is GET /api/auth/state (`instanceLanguage`).
 */
import type { FastifyInstance } from 'fastify';
import { instanceLanguageBodySchema, type InstanceLanguageBody } from '../shared/uiLanguage.js';
import { recordAudit } from './audit.js';
import * as session from './auth/session.js';
import { assertNotDemo } from './demo.js';
import { setInstanceLanguage } from './instanceLanguage.js';
import { parseBody } from './validate.js';

export function registerInstanceLanguageRoutes(app: FastifyInstance): void {
  app.put('/api/admin/instance-language', async (request): Promise<InstanceLanguageBody> => {
    assertNotDemo('Changing the default interface language');
    session.requireCookieAuth(request);
    const user = session.requireInstanceAdmin(request);
    const body = parseBody(instanceLanguageBodySchema, request.body);
    const lang = await setInstanceLanguage(body.lang);
    recordAudit(user.id, 'instance.language', 'instance', { lang });

    return { lang };
  });
}
