import { principalDeclaration, principalRefusal } from '@shared/expectedPrincipal';
import { captureUserId, documentUserId, ExpectedPrincipalError } from '../expectedPrincipal';

export interface OfflineOwner { ownerId?: string }

export function isOwnerId(value: unknown): value is string {
  return typeof value === 'string'
    && principalRefusal(principalDeclaration(value), { kind: 'session', userId: value }) === undefined;
}

export function ownedByDocument(record: OfflineOwner): boolean {
  return isOwnerId(record.ownerId) && record.ownerId === documentUserId();
}

export function ownerKey(ownerId: unknown, pageId: string): string {
  return JSON.stringify([isOwnerId(ownerId) ? ownerId : null, pageId]);
}

export function assertDocumentOwner(ownerId: string): void {
  if (!isOwnerId(ownerId)) throw new ExpectedPrincipalError('invalid');

  if (ownerId !== documentUserId()) throw new ExpectedPrincipalError('mismatch');
}

export function retainedOwnerId(): string {
  const ownerId = documentUserId();

  if (!isOwnerId(ownerId)) throw new ExpectedPrincipalError('invalid');

  return ownerId;
}

export function requireRecordOwner(record: OfflineOwner): string {
  if (!isOwnerId(record.ownerId)) throw new ExpectedPrincipalError('invalid');

  if (record.ownerId !== captureUserId()) throw new ExpectedPrincipalError('mismatch');

  return record.ownerId;
}
