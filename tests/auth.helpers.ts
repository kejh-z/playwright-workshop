import { expect, type BrowserContext, type Page } from '@playwright/test';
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

export async function loginAsCustomer02(page: Page, context: BrowserContext) {
  const { email, password } = getTestCredentials();

  await page.goto('/auth/login');
  await page.getByTestId('email').fill(email);
  await page.getByTestId('password').fill(password);
  await page.getByTestId('login-submit').click();

  await expect(
    page.getByRole('heading', { name: 'My account', exact: true }),
    'Login failed; verify the demo account credentials are still valid.',
  ).toBeVisible();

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
