import { expect, test } from '@playwright/test';
import {
  addProductToCart,
  createTestCustomer,
  deleteSessionCart,
  loginTestCustomer,
  openProduct,
  registerTestCustomer,
} from '../test-helpers';

test.afterEach(async ({ page, request }) => {
  await deleteSessionCart(page, request);
});

test('product name and price match the catalog listing', async ({ page }) => {
  await page.goto('/');
  const thorCard = page.locator('a.card[data-test^="product-"]').filter({ hasText: 'Thor Hammer' });
  const listingPrice = await thorCard.innerText();
  await thorCard.getByRole('heading', { name: 'Thor Hammer', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Thor Hammer', exact: true })).toBeVisible();
  await expect(page.getByText(listingPrice.match(/\$[\d.]+/)?.[0] ?? '', { exact: true })).toBeVisible();
});

test('the plus button increases the product quantity', async ({ page }) => {
  await openProduct(page, 'Thor Hammer');
  await page.getByRole('button', { name: 'Increase quantity' }).click();

  await expect(page.getByRole('spinbutton', { name: 'Quantity' })).toHaveValue('2');
});

test('the minus button does not reduce quantity below one', async ({ page }) => {
  await openProduct(page, 'Thor Hammer');
  await page.getByRole('button', { name: 'Decrease quantity' }).click();

  await expect(page.getByRole('spinbutton', { name: 'Quantity' })).toHaveValue('1');
});

test('a typed quantity is used when adding a product to the cart', async ({ page }) => {
  await addProductToCart(page, 'Pliers', 3);
  await page.goto('/checkout');

  const row = page.getByRole('row', { name: /Pliers/ });
  await expect(row.getByRole('spinbutton')).toHaveValue('3');
});

test('an out-of-stock product cannot be added to the cart', async ({ page }) => {
  await openProduct(page, 'Long Nose Pliers');

  await expect(page.getByText('Out of stock', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add to cart' })).toBeDisabled();
});

test('adding a product to favorites while signed out asks the customer to sign in', async ({ page }) => {
  await openProduct(page, 'Thor Hammer');
  await page.getByRole('button', { name: 'Add to favourites' }).click();

  await expect(page.getByRole('alert').filter({ hasText: /sign in|login|unauthorized/i })).toBeVisible();
});

test('a signed-in customer can add a product to favorites', async ({ page }) => {
  const customer = createTestCustomer('favorite');
  await registerTestCustomer(page, customer);
  await loginTestCustomer(page, customer);
  await openProduct(page, 'Thor Hammer');
  await page.getByRole('button', { name: 'Add to favourites' }).click();

  await expect(page.getByRole('alert').filter({ hasText: /favorite|success|added/i })).toBeVisible();
  await page.goto('/account/favorites');
  await expect(page.getByRole('heading', { name: 'Thor Hammer', exact: true })).toBeVisible();
});

test('Compare adds the product to the comparison list', async ({ page }) => {
  await openProduct(page, 'Thor Hammer');
  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  await page.goto('/comparison');

  await expect(page.getByText('Thor Hammer', { exact: true })).toBeVisible();
});

test('related products open the matching product page', async ({ page }) => {
  await openProduct(page, 'Thor Hammer');
  const relatedProduct = page.getByRole('heading', { name: 'Claw Hammer with Shock Reduction Grip', exact: true });
  await relatedProduct.click();

  await expect(page).toHaveURL(/\/product\/[^/]+$/);
  await expect(page.getByRole('heading', { name: 'Claw Hammer with Shock Reduction Grip', exact: true })).toBeVisible();
});
