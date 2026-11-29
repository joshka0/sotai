export interface EmailBinding {
  accountId: string;
  userId: string;
  provider: string;
  objectId: string;
  tenant: string | null;
  email: string;
  revision: string;
}

export type EmailProof = {
  accountId: string;
  userId: string;
  email: string;
  revision: string;
  checkedAt: number;
} & (
  | { source: 'pinned_invite'; inviteId: string; inviterId: string }
  | { source: 'entra_graph'; objectId: string; tenant: string; attribute: 'mail' | 'userPrincipalName'; value: string; domain: string }
);

export interface EmailTrustInput {
  binding: EmailBinding;
  proof: EmailProof | undefined;
  allowedTenants: readonly string[];
  now: number;
  hasMicrosoft: boolean;
}

export function emailTrustDecision({ binding, proof, allowedTenants, now, hasMicrosoft }: EmailTrustInput): boolean {
  if (!proof || proof.accountId !== binding.accountId || proof.userId !== binding.userId
    || proof.email.toLowerCase() !== binding.email.toLowerCase() || proof.revision !== binding.revision) return false;

  if (proof.source === 'pinned_invite') {
    return binding.provider === 'credential' && !hasMicrosoft && proof.inviteId !== '' && proof.inviterId !== '';
  }

  const age = now - proof.checkedAt;
  const domain = emailDomain(binding.email);

  return binding.provider === 'entra' && binding.tenant !== null && allowedTenants.includes(binding.tenant)
    && proof.tenant === binding.tenant && proof.objectId === binding.objectId
    && proof.value.toLowerCase() === binding.email.toLowerCase()
    && domain !== '' && proof.domain.toLowerCase() === domain
    && age >= 0 && age <= 86_400_000;
}

function emailDomain(email: string): string {
  const parts = email.toLowerCase().split('@');

  return parts.length === 2 && parts[0] !== '' ? parts[1] : '';
}

export interface GraphEmailUser { id: string; mail?: string | null; userPrincipalName?: string | null }

export interface GraphEmailDomain { id: string; isVerified: boolean }

export function graphEmailMatch(binding: EmailBinding, user: GraphEmailUser | undefined, domains: readonly GraphEmailDomain[]): { attribute: 'mail' | 'userPrincipalName'; value: string; domain: string } | undefined {
  if (!user || binding.objectId !== user.id.toLowerCase()) return undefined;
  const email = binding.email.toLowerCase();
  const domain = emailDomain(email);

  if (!domain || !domains.some(d => d.isVerified && d.id.toLowerCase() === domain)) return undefined;

  if (user.mail?.toLowerCase() === email) return { attribute: 'mail', value: user.mail, domain };

  if (user.userPrincipalName?.toLowerCase() === email) return { attribute: 'userPrincipalName', value: user.userPrincipalName, domain };

  return undefined;
}

export function mayPublishEmailProof(capturedRevision: string, currentRevision: string, capturedGeneration: string, currentGeneration: string): boolean {
  return capturedRevision === currentRevision && capturedGeneration === currentGeneration;
}

export function pinnedBackfillDecision(currentPassword: boolean, admitted: boolean, system: boolean, eventInviter: string | undefined, invite: { inviter: string; email: string; accepted: boolean } | undefined, email: string): boolean {
  return currentPassword && admitted && !system && eventInviter !== undefined && invite !== undefined
    && invite.accepted && invite.email !== '' && invite.inviter === eventInviter && invite.email.toLowerCase() === email.toLowerCase();
}
