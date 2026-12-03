import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('search returns the matching product and clearing search restores the catalog', async ({ page }) => {
  const productCards = page.locator('a.card[data-test^="product-"]');
  const search = page.getByRole('textbox', { name: 'Search' });

  await search.fill('Thor Hammer');
  await page.getByRole('button', { name: 'Search', exact: true }).click();

  await expect(productCards).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Thor Hammer', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'X', exact: true }).click();
  await expect(productCards).toHaveCount(9);
});

test('search with no matching product shows no product cards', async ({ page }) => {
  await page.getByRole('textbox', { name: 'Search' }).fill('no-such-tool-987654');
  await page.getByRole('button', { name: 'Search', exact: true }).click();

  await expect(page.locator('a.card[data-test^="product-"]')).toHaveCount(0);
});

test('Hammer category filter returns matching products', async ({ page }) => {
  await page.getByRole('checkbox', { name: 'Hammer', exact: true }).check();

  await expect(page.getByRole('heading', { name: 'Thor Hammer', exact: true })).toBeVisible();
  await expect(page.locator('a.card[data-test^="product-"]')).not.toHaveCount(0);
});

test('pagination changes the products shown', async ({ page }) => {
  const firstProduct = page.locator('a.card[data-test^="product-"]').first();
  const firstPageProduct = await firstProduct.innerText();

  await page.getByRole('button', { name: 'Page-2', exact: true }).click();

  await expect(page.locator('a.card[data-test^="product-"]').first()).not.toHaveText(firstPageProduct);
});
