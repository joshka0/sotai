import { beforeAll, expect as expectValue, test } from 'vitest';
import i18next from 'i18next';
import { all, click, Command, expect, expectAll, given, inside, nth, role, scene, selector, text } from 'foldkit/scene';
import { CopyLink, FocusCancel, Open, RevokeLink } from './command';
import { Message } from './message';
import { REVOKE_CANCEL, update } from './update';
import { handbookLink, loadingModel, readyModel, roadmapLink, rowKey, sharedLinksScene, stamp } from './acceptance.steps';

beforeAll(async () => { await i18next.changeLanguage('en'); });

test('SL-01 each row shows the title, space, creator, created date and expiry, in the order the server sent', () => {
  scene(sharedLinksScene, given(readyModel()),
    expect(role('heading', { name: 'Shared links', level: 1 })).toExist(),
    expectAll(all.role('listitem')).toHaveCount(2),
    inside(nth(all.role('listitem'), 0),
      expect(role('link', { name: 'Quarterly roadmap' })).toExist(),
      expect(text('Engineering')).toExist(), expect(text('Ada Admin')).toExist(),
      expect(text(stamp(roadmapLink.createdAt))).toExist(), expect(text(stamp(roadmapLink.expiresAt ?? ''))).toExist(),
      expect(text('Never')).not.toExist()),
    inside(nth(all.role('listitem'), 1),
      expect(role('link', { name: 'Team handbook' })).toExist(),
      expect(text('Operations')).toExist(), expect(text('Eli Editor')).toExist(),
      expect(text(stamp(handbookLink.createdAt))).toExist()),
    Command.expectNone(),
  );
});

test('SL-01 the order of the answer is kept even when the second link is older and the first has the later expiry', () => {
  scene(sharedLinksScene, given(readyModel([handbookLink, roadmapLink])),
    inside(nth(all.role('listitem'), 0), expect(role('link', { name: 'Team handbook' })).toExist()),
    inside(nth(all.role('listitem'), 1), expect(role('link', { name: 'Quarterly roadmap' })).toExist()),
  );
});

test('SL-02 a link with no expiry says Never, and one with an expiry shows the date instead', () => {
  scene(sharedLinksScene, given(readyModel([handbookLink])),
    expect(text('Never')).toExist(), expect(text('Expires')).toExist());
  scene(sharedLinksScene, given(readyModel([roadmapLink])),
    expect(text('Never')).not.toExist(), expect(text(stamp(roadmapLink.expiresAt ?? ''))).toExist());
});

test('SL-03 the title opens the page at /s/<space>/p/<pageId>, inside the app', () => {
  scene(sharedLinksScene, given(readyModel()),
    expect(role('link', { name: 'Quarterly roadmap' })).toHaveAttr('href', '/s/eng/p/page-roadmap'),
    expect(role('link', { name: 'Team handbook' })).toHaveAttr('href', '/s/ops/p/page-handbook'),
    click(role('link', { name: 'Team handbook' })),
    Command.expectExact(Open({ url: '/s/ops/p/page-handbook' })),
    Command.resolveAllExact([Open({ url: '/s/ops/p/page-handbook' }), Message.EffectFinished()]),
    Command.expectNone(),
  );
});

test('SL-04 loading, failure and an empty list show their own text and nothing else', () => {
  scene(sharedLinksScene, given(loadingModel()),
    expect(text('Loading…')).toExist(), expect(text('Could not load the shared links.')).not.toExist(),
    expect(text('No shared links')).not.toExist(), expectAll(all.role('listitem')).toHaveCount(0));
  scene(sharedLinksScene, given({ ...loadingModel(), list: { _tag: 'Failed' } }),
    expect(text('Could not load the shared links.')).toExist(), expect(text('Loading…')).not.toExist(),
    expect(text('No shared links')).not.toExist(), expectAll(all.role('listitem')).toHaveCount(0));
  scene(sharedLinksScene, given(readyModel([])),
    expect(text('No shared links')).toExist(), expect(text('Loading…')).not.toExist(),
    expect(text('Could not load the shared links.')).not.toExist());
});

test('SL-05 a link that no longer works is marked Not working and keeps Copy and Revoke, and a working link has no mark', () => {
  scene(sharedLinksScene, given(readyModel()),
    expectAll(all.text('Not working')).toHaveCount(1),
    inside(nth(all.role('listitem'), 0),
      expect(text('Not working')).not.toExist(),
      expect(role('button', { name: 'Copy link' })).toBeEnabled(), expect(role('button', { name: 'Revoke link' })).toBeEnabled()),
    inside(nth(all.role('listitem'), 1),
      expect(text('Not working')).toExist(),
      expect(role('button', { name: 'Copy link' })).toBeEnabled(), expect(role('button', { name: 'Revoke link' })).toBeEnabled()),
  );
});

test('SL-06 Copy sends the key of that row and no address', () => {
  scene(sharedLinksScene, given(readyModel()),
    inside(nth(all.role('listitem'), 1), click(role('button', { name: 'Copy link' }))),
    Command.expectExact(CopyLink({ id: rowKey(handbookLink), locale: 'en' })),
    Command.resolveAllExact([CopyLink({ id: rowKey(handbookLink), locale: 'en' }), Message.EffectFinished()]),
    Command.expectNone(),
  );
});

test('SL-07 Revoke asks inline with focus on Cancel, and Cancel closes the question and sends nothing', () => {
  scene(sharedLinksScene, given(readyModel()),
    expectAll(all.role('alertdialog')).toHaveCount(0),
    inside(nth(all.role('listitem'), 0), click(role('button', { name: 'Revoke link' }))),
    Command.expectExact(FocusCancel({ id: REVOKE_CANCEL })),
    Command.resolveAllExact([FocusCancel({ id: REVOKE_CANCEL }), Message.EffectFinished()]),
    inside(nth(all.role('listitem'), 0),
      expect(role('alertdialog', { name: 'Revoke this link?' })).toExist(),
      expect(selector(`#${REVOKE_CANCEL}`)).toHaveText('Cancel')),
    expectAll(all.role('alertdialog')).toHaveCount(1),
    click(role('button', { name: 'Cancel' })),
    expectAll(all.role('alertdialog')).toHaveCount(0),
    expect(text('Quarterly roadmap')).toExist(), expect(text('Team handbook')).toExist(),
    Command.expectNone(),
  );
});

test('SL-08 Confirm sends one revoke for the asked link and disables Cancel, Confirm and every Revoke while it runs', () => {
  scene(sharedLinksScene, given(readyModel()),
    inside(nth(all.role('listitem'), 1), click(role('button', { name: 'Revoke link' }))),
    Command.resolveAllExact([FocusCancel({ id: REVOKE_CANCEL }), Message.EffectFinished()]),
    click(role('button', { name: 'Revoke' })),
    Command.expectExact(RevokeLink({ id: rowKey(handbookLink), locale: 'en' })),
    expect(role('button', { name: 'Cancel' })).toBeDisabled(),
    expect(role('button', { name: 'Revoke' })).toBeDisabled(),
    expectAll(all.role('button', { name: 'Revoke link', disabled: true })).toHaveCount(2),
    Command.resolveAllExact([RevokeLink({ id: rowKey(handbookLink), locale: 'en' }), Message.Revoked({ id: rowKey(handbookLink) })]),
  );
});

test('SL-08 a second Confirm, Revoke or Cancel while a revoke runs changes nothing and sends nothing', () => {
  const running = update(update(readyModel(), Message.RevokeAsked({ id: rowKey(roadmapLink) })).model, Message.RevokeConfirmed()).model;

  for (const message of [Message.RevokeConfirmed(), Message.RevokeAsked({ id: rowKey(handbookLink) }), Message.RevokeCancelled()]) {
    const next = update(running, message);
    expectValue(next.model).toEqual(running);
    expectValue(next.commands ?? []).toEqual([]);
  }
});

test('SL-09 a revoked link leaves the list, and the other row stays', () => {
  scene(sharedLinksScene, given(readyModel()),
    inside(nth(all.role('listitem'), 0), click(role('button', { name: 'Revoke link' }))),
    Command.resolveAllExact([FocusCancel({ id: REVOKE_CANCEL }), Message.EffectFinished()]),
    click(role('button', { name: 'Revoke' })),
    Command.resolveAllExact([RevokeLink({ id: rowKey(roadmapLink), locale: 'en' }), Message.Revoked({ id: rowKey(roadmapLink) })]),
    expect(text('Quarterly roadmap')).not.toExist(), expect(text('Team handbook')).toExist(),
    expectAll(all.role('alertdialog')).toHaveCount(0),
    expectAll(all.role('button', { name: 'Revoke link', disabled: true })).toHaveCount(0),
    Command.expectNone(),
  );
});

test('SL-10 a failed revoke keeps the row and the question, and enables the buttons to try again', () => {
  scene(sharedLinksScene, given(readyModel()),
    inside(nth(all.role('listitem'), 0), click(role('button', { name: 'Revoke link' }))),
    Command.resolveAllExact([FocusCancel({ id: REVOKE_CANCEL }), Message.EffectFinished()]),
    click(role('button', { name: 'Revoke' })),
    Command.resolveAllExact([RevokeLink({ id: rowKey(roadmapLink), locale: 'en' }), Message.RevokeFailed()]),
    expect(text('Quarterly roadmap')).toExist(), expectAll(all.role('listitem')).toHaveCount(2),
    expect(role('alertdialog', { name: 'Revoke this link?' })).toExist(),
    expect(role('button', { name: 'Cancel' })).toBeEnabled(), expect(role('button', { name: 'Revoke' })).toBeEnabled(),
    click(role('button', { name: 'Revoke' })),
    Command.resolveAllExact([RevokeLink({ id: rowKey(roadmapLink), locale: 'en' }), Message.Revoked({ id: rowKey(roadmapLink) })]),
    expect(text('Quarterly roadmap')).not.toExist(),
  );
});

test('SL-11 revoking the last row shows the empty state', () => {
  scene(sharedLinksScene, given(readyModel([roadmapLink])),
    click(role('button', { name: 'Revoke link' })),
    Command.resolveAllExact([FocusCancel({ id: REVOKE_CANCEL }), Message.EffectFinished()]),
    click(role('button', { name: 'Revoke' })),
    Command.resolveAllExact([RevokeLink({ id: rowKey(roadmapLink), locale: 'en' }), Message.Revoked({ id: rowKey(roadmapLink) })]),
    expect(text('No shared links')).toExist(), expectAll(all.role('listitem')).toHaveCount(0),
    Command.expectNone(),
  );
});
