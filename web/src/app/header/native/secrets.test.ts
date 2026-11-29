// @vitest-environment jsdom
// FD-30 (docs/foldkit/shell-parity-failures-5.md), the header half: no share URL and no invite URL enters a Model, Message or Command argument.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { api } from '../../api';
import { invitesApi } from '../../invites/api';
import { useEnglish } from '../../sidebar/page/dialogs.steps';
import { drive, recordedJson, start } from './actions.steps';
import { clearInviteLink, heldInviteLink } from './inviteLink';
import { heldLink } from './shareLinks';
import { Message } from './message';

beforeAll(useEnglish);

afterEach(() => { vi.restoreAllMocks(); clearInviteLink(); });

const SHARE_URL = 'https://wiki.example.com/s/Xk3pQ9vL7mTz2c';

const SHARE_MD_URL = 'https://wiki.example.com/s/Xk3pQ9vL7mTz2c.md';

const INVITE_URL = 'https://wiki.example.com/invite/Zk4pQ7vLm2Rt9w';

const NODE = { id: 'one', type: 'space', role: 'manager', can: { manage: true }, space: { id: 'one', name: 'Demo Wiki', people: 12, editors: 4 } } as never;

const TOKEN = 'Xk3pQ9vL7mTz2cRw8Nd5Ya1HbEu0Fj4Gs6IoPq3VtMx';

describe('FD-30 the share id is the token', () => {
  it('the server sends the token as the link id and the address is made of it, and no recording holds it', async () => {
    const url = `https://wiki.example.com/share/${TOKEN}`;
    vi.spyOn(api, 'getPageShares').mockResolvedValue({ shares: [{ id: TOKEN, url, mdUrl: `${url}.md`, createdAt: '2026-11-01T09:00:00.000Z' }] } as never);
    vi.spyOn(api, 'createShareLink').mockResolvedValue({ id: TOKEN } as never);
    const revoke = vi.spyOn(api, 'revokeShareLink').mockResolvedValue(undefined as never);
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    const everything = ['HeaderLoadShares', 'HeaderCreateShare', 'HeaderCopyShare', 'HeaderRevokeShare'];

    const created = await drive(start({ viewer: { subject: 'user-ivan', isAdmin: true } }), [Message.ShareToggled({ placement: 'desktop' }), Message.ShareCreateRequested()], everything);
    const [key] = created.model.actions.share.links ?? [];
    expect(key).toBeDefined();
    const copied = await drive(created.model, [Message.ShareCopyRequested({ id: key! })], everything);
    expect(writeText).toHaveBeenCalledWith(url);
    const revoked = await drive(copied.model, [Message.ShareRevokeAsked({ id: key! }), Message.ShareRevokeConfirmed()], everything);
    expect(revoke).toHaveBeenCalledExactlyOnceWith(TOKEN);

    for (const recorded of [created.recorded, copied.recorded, revoked.recorded]) {
      for (const secret of [TOKEN, 'https://', '/share/']) expect(recordedJson(recorded)).not.toContain(secret);
    }

    expect([...created.recorded.commands, ...copied.recorded.commands, ...revoked.recorded.commands].map(command => command.name))
      .toEqual(expect.arrayContaining(['HeaderCreateShare', 'HeaderCopyShare', 'HeaderRevokeShare']));
  });
});

describe('FD-30 the header holds no link secret', () => {
  it('a share address and an invitation link stay out of everything a recording keeps', async () => {
    vi.spyOn(api, 'getPageShares').mockResolvedValue({ shares: [{ id: 'sh-1', url: SHARE_URL, mdUrl: SHARE_MD_URL, createdAt: '2026-11-01T09:00:00.000Z' }] } as never);
    vi.spyOn(api, 'createShareLink').mockResolvedValue({ id: 'sh-1' } as never);
    vi.spyOn(invitesApi, 'createInvite').mockResolvedValue({ url: INVITE_URL } as never);
    vi.spyOn(invitesApi, 'listInvites').mockResolvedValue({ invites: [] } as never);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn(async () => {}) } });
    const everything = ['HeaderLoadShares', 'HeaderCreateShare', 'HeaderCopyShare', 'HeaderCreateInvite', 'HeaderLoadInvites', 'HeaderCopyInviteLink'];

    const created = await drive(start({ viewer: { subject: 'user-ivan', isAdmin: true } }), [Message.ShareToggled({ placement: 'desktop' }), Message.ShareCreateRequested()], everything);
    const [row] = created.model.actions.share.links ?? [];
    const copied = await drive(created.model, [Message.ShareCopyRequested({ id: row! })], everything);
    const sharing = { model: copied.model, recorded: { models: [...created.recorded.models, ...copied.recorded.models], messages: [...created.recorded.messages, ...copied.recorded.messages], commands: [...created.recorded.commands, ...copied.recorded.commands] } };
    expect(heldLink(row!)?.url).toBe(SHARE_URL);

    const inviting = await drive(sharing.model, [
      Message.AccessOpened({ id: 'one', title: null }), Message.GotNode({ id: 'one', status: 'ready', node: NODE }), Message.GotGrants({ id: 'one', status: 'ready', grants: [] }),
      Message.AccessQuery({ value: 'new.hire@example.com' }), Message.AccessSubmitted(), Message.InviteFormOpened(), Message.InviteEmail({ value: 'new.hire@example.com' }), Message.InviteSubmitted(), Message.InviteCopyRequested(),
    ], everything);

    expect(heldInviteLink()).toBe(INVITE_URL);

    for (const recorded of [sharing.recorded, inviting.recorded]) {
      for (const secret of [SHARE_URL, SHARE_MD_URL, 'Xk3pQ9vL7mTz2c', INVITE_URL, 'Zk4pQ7vLm2Rt9w']) expect(recordedJson(recorded)).not.toContain(secret);
    }

    expect([...sharing.recorded.commands, ...inviting.recorded.commands].map(command => command.name)).toEqual(expect.arrayContaining(['HeaderCreateShare', 'HeaderCopyShare', 'HeaderCreateInvite', 'HeaderCopyInviteLink']));
  });
});
