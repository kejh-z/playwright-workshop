import { expect, test } from '@playwright/test';

test('guest can open the Toolshop home page and product listing', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveTitle('Practice Software Testing - Toolshop - v5.0');
  await expect(
    page.getByRole('heading', { name: 'Practice Software Testing - Toolshop', exact: true }),
  ).toBeVisible();
  await expect(page.locator('a.card[data-test^="product-"]')).toHaveCount(9);
});

test('guest can open the sign-in form', async ({ page }) => {
  await page.goto('/auth/login');

  await expect(page.getByRole('heading', { name: 'Login', exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Email address *' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Password *' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Login', exact: true })).toBeVisible();
});
