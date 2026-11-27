import { expect, type Page } from '@playwright/test';
import { PASSWORD } from './api.ts';

/** The sign-in screen: its page heading, "Sign in to <product>". It shows with or without the Microsoft button. */
export const signInScreen = (page: Page) => page.getByRole('heading', { level: 1, name: /^Sign in to / });

/**
 * Sign in with email and password through the screen a signed-out person sees. When Microsoft sign-in is on, the
 * password form waits behind "Sign in with email and password": open it first.
 */
export async function fillSignIn(page: Page, email: string, password = PASSWORD) {
  const emailField = page.getByLabel('Email', { exact: true });
  const toggle = page.getByRole('button', { name: 'Sign in with email and password', exact: true });
  await expect(emailField.or(toggle)).toBeVisible();

  if (await toggle.isVisible()) await toggle.click();
  await emailField.fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
}

export const submitSignIn = (page: Page) => page.getByRole('button', { name: 'Sign in', exact: true }).click();

export async function signInWithEmail(page: Page, email: string, password = PASSWORD) { await fillSignIn(page, email, password); await submitSignIn(page); }

/** A corner toast (HeroUI Toast, React Aria): an `alertdialog` named by its message. It closes itself after 4.5 s, 9 s when it carries an action. */
export const toast = (page: Page) => page.getByRole('alertdialog');
