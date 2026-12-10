import { expect, type APIResponse, type BrowserContext, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

export const customerAuthStateFile = path.resolve(__dirname, '../.auth/customer02.json');

export function getTestCredentials() {
  const { TOOLSHOP_TEST_EMAIL: email, TOOLSHOP_TEST_PASSWORD: password } = process.env;
  if (!email || !password) {
    throw new Error('Set TOOLSHOP_TEST_EMAIL and TOOLSHOP_TEST_PASSWORD in .env to run authenticated tests.');
  }

  return { email, password };
}

export async function assertLoginSucceeded(response: Pick<APIResponse, 'ok' | 'status' | 'text'>) {
  if (response.ok()) return;

  const body = await response.text();
  const reason = response.status() === 423 || /locked|too many failed attempts/i.test(body)
    ? 'account locked'
    : response.status() === 401
      ? 'authentication rejected'
      : 'login request failed';
  throw new Error(`Login rejected (HTTP ${response.status()}): ${reason}.`);
}

export async function loginCustomer(page: Page, credentials: { email: string; password: string }) {
  await page.goto('/auth/login');
  await expect(page.getByTestId('email'), 'The login form should be ready before entering credentials.').toBeVisible();
  await page.getByTestId('email').fill(credentials.email);
  await page.getByTestId('password').fill(credentials.password);
  const [response] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === '/users/login'
      && response.request().method() === 'POST'),
    page.getByTestId('login-submit').click(),
  ]);
  await assertLoginSucceeded(response);

  await expect(
    page.getByRole('heading', { name: 'My account', exact: true }),
    'Login succeeded but the My account page did not become ready.',
  ).toBeVisible();
}

export async function loginAsCustomer02(page: Page, context: BrowserContext) {
  await loginCustomer(page, getTestCredentials());
  fs.mkdirSync(path.dirname(customerAuthStateFile), { recursive: true });
  await context.storageState({ path: customerAuthStateFile });
}

export async function ensureCustomer02Authenticated(page: Page, context: BrowserContext) {
  await page.goto('/account');
  if (await page.getByRole('heading', { name: 'My account', exact: true }).isVisible()) {
    return;
  }

  await loginAsCustomer02(page, context);
}
