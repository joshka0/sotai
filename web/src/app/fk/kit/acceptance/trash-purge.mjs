// Trash page typed-name confirmation (KP-04..KP-08) in a real browser: the field's accessible name and description, and
// Enter and clicks reaching the network. The scene test (trash/page/purge.scene.test.ts) owns the update rules.
import { TRASH, equal } from './runner.mjs';

const VIEWPORT = { width: 1280, height: 800 };

// The proof page replaces window.fetch with its fixture. Record every call before it does.
const recordFetch = (page) =>
  page.addInitScript(() => {
    let inner = window.fetch;
    window.__calls = [];
    Object.defineProperty(window, 'fetch', {
      configurable: true,
      get: () => (input, init) => {
        window.__calls.push(`${init?.method ?? 'GET'} ${String(input)}`);

        return inner(input, init);
      },
      set: (value) => {
        inner = value;
      },
    });
  });

const typeIn = async (page, locator, text) => {
  await locator.fill(text);
  await page.waitForTimeout(250);
};

const deletes = (page) => page.evaluate(() => window.__calls.filter((call) => call.startsWith('DELETE')));

const dialog = (page) => page.getByRole('dialog', { name: 'Delete forever?' });

async function openPurge(page, row = /Work plan/) {
  await page.getByText('Work plan').waitFor({ timeout: 90000 });
  await page
    .getByRole('row', { name: row })
    .getByRole('button', { name: /Delete forever/ })
    .focus();
  await page.keyboard.press('Enter');
  await dialog(page).waitFor({ timeout: 10000 });
  await page.waitForTimeout(450);
}

export async function run(check) {
  await check(
    'KP-04 Delete forever in the dialog is disabled until the typed text equals the name, in the browser',
    TRASH,
    async (page) => {
      await openPurge(page);
      const confirm = dialog(page).getByRole('button', { name: /^\s*Delete forever\s*$/ });
      const field = dialog(page).getByRole('textbox');
      equal(await confirm.isDisabled(), true, 'disabled with an empty field');
      await typeIn(page, field, 'work plan');
      equal(await confirm.isDisabled(), true, 'disabled with another case');
      await typeIn(page, field, 'Work plan ');
      equal(await confirm.isDisabled(), true, 'disabled with a trailing space');
      await typeIn(page, field, 'Work plan');
      equal(await confirm.isDisabled(), false, 'enabled with the exact name');
    },
    VIEWPORT,
    recordFetch,
  );

  await check(
    'KP-05 a click on the disabled Delete forever sends no purge',
    TRASH,
    async (page) => {
      await openPurge(page);
      await dialog(page).getByRole('textbox').fill('Work');
      await dialog(page)
        .getByRole('button', { name: /^\s*Delete forever\s*$/ })
        .click({ force: true });
      await page.waitForTimeout(400);
      equal(await deletes(page), [], 'DELETE requests after a click on the disabled button');
    },
    VIEWPORT,
    recordFetch,
  );

  await check(
    'KP-06 Enter in the field confirms only when the text matches, and only once',
    TRASH,
    async (page) => {
      await openPurge(page);
      const field = dialog(page).getByRole('textbox');
      await field.fill('Work');
      await field.press('Enter');
      await page.waitForTimeout(400);
      equal(await deletes(page), [], 'DELETE requests after Enter with a wrong text');
      await field.fill('Work plan');
      await field.press('Enter');
      await field.press('Enter');
      await page.waitForTimeout(600);
      equal(await deletes(page), ['DELETE /api/trash/plan-trash'], 'DELETE requests after two Enter presses with the matching text');
    },
    VIEWPORT,
    recordFetch,
  );

  await check(
    'KP-07 a name typed for one item does not confirm another in the browser',
    TRASH,
    async (page) => {
      await openPurge(page);
      await dialog(page).getByRole('textbox').fill('Work plan');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(450);
      await openPurge(page, /Documentation/);
      equal(await dialog(page).getByRole('textbox').inputValue(), '', 'field of the next dialog');
      equal(
        await dialog(page)
          .getByRole('button', { name: /^\s*Delete forever\s*$/ })
          .isDisabled(),
        true,
        'Delete forever for Documentation',
      );
    },
    VIEWPORT,
    recordFetch,
  );

  await check(
    'KP-08 the field has an accessible name and a description that follows the match',
    TRASH,
    async (page) => {
      await openPurge(page);
      const named = dialog(page).getByRole('textbox', { name: /Type the name to confirm/ });
      equal(await named.count(), 1, 'textboxes named Type the name to confirm');
      equal(
        await dialog(page)
          .getByRole('textbox', { name: /Type the name to confirm/, description: 'Delete forever turns on when the name matches.' })
          .count(),
        1,
        'field with the default description',
      );
      await typeIn(page, named, 'Work plan');
      equal(
        await dialog(page)
          .getByRole('textbox', { name: /Type the name to confirm/, description: 'Name matches. Delete forever is on.' })
          .count(),
        1,
        'field with the matching description',
      );
      await typeIn(page, named, 'Work plan!');
      equal(
        await dialog(page)
          .getByRole('textbox', { name: /Type the name to confirm/, description: 'Delete forever turns on when the name matches.' })
          .count(),
        1,
        'field with the default description again',
      );
    },
    VIEWPORT,
    recordFetch,
  );

  // KP-10 is three checks, as KC-13 is. The browser's composition is driven through CDP (Input.imeSetComposition); the
  // keydowns an IME sends while composing are dispatched with isComposing=true and keyCode 229. The composing text is
  // the item's exact name, so the field matches while Enter arrives.
  const composeName = async (page) => {
    await openPurge(page);
    const client = await page.context().newCDPSession(page);
    const field = dialog(page).getByRole('textbox');
    await field.focus();
    await client.send('Input.imeSetComposition', { text: 'Work plan', selectionStart: 9, selectionEnd: 9 });
    await page.waitForTimeout(300);
    equal(
      [
        await field.inputValue(),
        await dialog(page)
          .getByRole('button', { name: /^\s*Delete forever\s*$/ })
          .isDisabled(),
      ],
      ['Work plan', false],
      'precondition: the field matches while composing',
    );

    return { client, field };
  };

  const composingEnter = (field) =>
    field.evaluate((el) => {
      const event = new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, keyCode: 229, bubbles: true, cancelable: true });
      el.dispatchEvent(event);

      return event.defaultPrevented;
    });

  await check(
    'KP-10 Enter during an IME composition in the name field is not prevented',
    TRASH,
    async (page) => {
      const { field } = await composeName(page);
      equal(await composingEnter(field), false, 'defaultPrevented of Enter while composing');
    },
    VIEWPORT,
    recordFetch,
  );
  await check(
    'KP-10 Enter during an IME composition with a matching name sends no DELETE',
    TRASH,
    async (page) => {
      const { field } = await composeName(page);
      await composingEnter(field);
      await page.waitForTimeout(500);
      equal(await deletes(page), [], 'DELETE requests after Enter while composing');
    },
    VIEWPORT,
    recordFetch,
  );
  await check(
    'KP-10 after the composition ends, Enter with the matching name sends one DELETE',
    TRASH,
    async (page) => {
      const { client, field } = await composeName(page);
      await client.send('Input.insertText', { text: 'Work plan' });
      await page.waitForTimeout(300);
      await field.press('Enter');
      await page.waitForTimeout(600);
      equal(await deletes(page), ['DELETE /api/trash/plan-trash'], 'DELETE requests after Enter once the composition was committed');
    },
    VIEWPORT,
    recordFetch,
  );
}
