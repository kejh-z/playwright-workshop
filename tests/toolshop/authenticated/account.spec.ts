import { expect, test } from '@playwright/test';
import { ensureCustomer02Authenticated } from '../../auth.helpers';

test.beforeEach(async ({ page, context }) => {
  await ensureCustomer02Authenticated(page, context);
});

test('signed-in account overview exposes account sections', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'My account', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Favorites', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Profile', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Invoices', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Messages', exact: true })).toBeVisible();
});

test('signed-in account can view favorites', async ({ page }) => {
  await page.goto('/account/favorites');

  await expect(page.getByRole('heading', { name: 'Favorites', exact: true })).toBeVisible();
  const favoriteProducts = page.getByRole('heading', { level: 5 });
  const emptyState = page.getByText('There are no favorites yet.', { exact: false });
  await expect.poll(async () => {
    return (await favoriteProducts.count()) > 0 || await emptyState.isVisible();
  }).toBe(true);
});

test('signed-in account can view invoices', async ({ page }) => {
  await page.goto('/account/invoices');

  await expect(page.getByRole('heading', { name: 'Invoices', exact: true })).toBeVisible();
});

test('signed-in account can view messages', async ({ page }) => {
  await page.goto('/account/messages');

  await expect(page.getByRole('heading', { name: 'Messages', exact: true })).toBeVisible();
});
