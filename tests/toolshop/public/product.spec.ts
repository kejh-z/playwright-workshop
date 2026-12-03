import { expect, test } from '@playwright/test';

test('product detail shows product information and safe action controls', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Search' }).fill('Thor Hammer');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('heading', { name: 'Thor Hammer', exact: true }).click();

  await expect(page).toHaveURL(/\/product\/[^/]+$/);
  await expect(page.getByRole('heading', { name: 'Thor Hammer', exact: true })).toBeVisible();
  await expect(page.getByText('ForgeFlex Tools', { exact: true })).toBeVisible();
  await expect(page.getByText('$11.14', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Specifications' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'Weight 5000g' })).toBeVisible();
  await expect(page.getByRole('spinbutton', { name: 'Quantity' })).toHaveValue('1');
  await expect(page.getByRole('button', { name: 'Add to cart' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add to favourites' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Compare' })).toBeVisible();
});
