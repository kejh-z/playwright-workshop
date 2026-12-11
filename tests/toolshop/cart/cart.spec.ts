import { expect, test } from '../browser-diagnostics';
import { addProductToCart, deleteSessionCart } from '../test-helpers';

test.afterEach(async ({ page, request }) => {
  await deleteSessionCart(page, request);
});

test('adding a product updates the cart badge', async ({ page }) => {
  await addProductToCart(page);

  await expect(page.getByTestId('cart-quantity')).toHaveText('1');
});

test('adding the same product twice increments its quantity on one cart line', async ({ page }) => {
  await addProductToCart(page, 'Pliers');
  await addProductToCart(page, 'Pliers');
  await page.goto('/checkout');

  await expect(page.getByTestId('product-title')).toHaveCount(1);
  await expect(page.getByTestId('product-quantity')).toHaveValue('2');
});

test('changing quantity updates line price and cart total', async ({ page }) => {
  await addProductToCart(page);
  await page.goto('/checkout');
  const quantity = page.getByTestId('product-quantity');
  await quantity.fill('2');
  await quantity.press('Tab');

  await expect(page.getByTestId('line-price')).toHaveText('$22.28');
  await expect(page.getByTestId('cart-total')).toHaveText('$22.28');
});

test('removing an item updates the cart total', async ({ page }) => {
  await addProductToCart(page, 'Thor Hammer');
  await addProductToCart(page, 'Pliers');
  await page.goto('/checkout');

  await page.locator('tr').filter({ hasText: 'Thor Hammer' }).locator('a').click();
  await expect(page.locator('tr').filter({ hasText: 'Thor Hammer' })).toHaveCount(0);
  await expect(page.locator('tr').filter({ hasText: 'Pliers' })).toBeVisible();
  await expect(page.getByTestId('cart-total')).toHaveText('$12.01');
});

test('removing the last item shows the empty-cart message', async ({ page }) => {
  await addProductToCart(page);
  await page.goto('/checkout');
  await page.locator('tr').filter({ hasText: 'Thor Hammer' }).locator('a').click();

  await expect(page.getByText(/your cart is empty|cart is empty|no items/i)).toBeVisible();
  await expect(page.getByTestId('product-title')).toHaveCount(0);
});

test('the cart remains available after reloading the page', async ({ page }) => {
  await addProductToCart(page);
  await page.goto('/checkout');
  await page.reload();

  await expect(page.getByTestId('product-title')).toHaveText('Thor Hammer');
  await expect(page.getByTestId('product-quantity')).toHaveValue('1');
});
