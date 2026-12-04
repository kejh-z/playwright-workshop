import { test, expect } from '@playwright/test';
import { getTestCredentials } from '../auth.helpers';

test('test', async ({ page }) => {
  const { email, password } = getTestCredentials();

  await page.goto('https://practicesoftwaretesting.com/');
  await page.locator('[data-test="nav-sign-in"]').click();
  await page.locator('[data-test="email"]').click();
  await page.locator('[data-test="email"]').fill(email);
  await page.locator('[data-test="email"]').press('Tab');
  await page.locator('[data-test="password"]').fill(password);
  await page.locator('[data-test="password"]').press('Enter');
  await page.locator('[data-test="login-form"]').getByRole('button').filter({ hasText: /^$/ }).click();
  await page.locator('[data-test="login-submit"]').click();
  await expect(page.locator('[data-test="nav-menu"]')).toContainText('Jack Howe');
  await expect(page.locator('[data-test="page-title"]')).toContainText('My account');
});