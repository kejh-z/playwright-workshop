import { expect, type BrowserContext, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

export const customerAuthStateFile = path.resolve(__dirname, '../.auth/customer02.json');

export async function loginAsCustomer02(page: Page, context: BrowserContext) {
  const email = process.env.TOOLSHOP_TEST_EMAIL ?? 'customer2@practicesoftwaretesting.com';
  const password = process.env.TOOLSHOP_TEST_PASSWORD ?? 'welcome01';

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
