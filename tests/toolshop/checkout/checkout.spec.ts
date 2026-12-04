import { expect, test } from '@playwright/test';
import {
  addProductToCart,
  beginGuestCheckout,
  completeOrder,
  createTestCustomer,
  deleteSessionCart,
  loginTestCustomer,
  registerTestCustomer,
} from '../test-helpers';

test.afterEach(async ({ page, request }) => {
  await deleteSessionCart(page, request);
});

test('a signed-in customer can purchase Thor Hammer and find the order in invoices', async ({ page }) => {
  const customer = createTestCustomer('signed-in-order');
  await registerTestCustomer(page, customer);
  await loginTestCustomer(page, customer);
  await addProductToCart(page);
  await page.goto('/checkout');

  await expect(page.getByRole('row', { name: /Thor Hammer/ })).toBeVisible();
  await page.getByTestId('proceed-1').click();
  await page.getByTestId('proceed-2').click();
  await expect(page.getByTestId('country')).toBeVisible();
  await page.getByTestId('country').selectOption('US');
  await page.getByTestId('postal_code').fill('10001');
  await page.getByTestId('house_number').fill('1');
  await expect(page.getByTestId('street')).not.toHaveValue('');
  await page.getByTestId('proceed-3').click();
  const invoiceNumber = await completeOrder(page, 'cash-on-delivery');

  await page.goto('/account/invoices');
  await expect(page.getByText(invoiceNumber, { exact: false })).toBeVisible();
});

test('guest checkout completes the purchase flow', async ({ page }) => {
  const customer = createTestCustomer('guest-order');
  await addProductToCart(page);
  await beginGuestCheckout(page, customer);
  await completeOrder(page, 'cash-on-delivery');
});

test('Cash on Delivery payment completes a guest order', async ({ page }) => {
  await addProductToCart(page);
  await beginGuestCheckout(page, createTestCustomer('cash-on-delivery'));
  await page.getByTestId('payment-method').selectOption('cash-on-delivery');

  await expect(page.getByTestId('payment-method')).toHaveValue('cash-on-delivery');
  await completeOrder(page, 'cash-on-delivery');
});

test('guest checkout completes an order with Bank Transfer', async ({ page }) => {
  await addProductToCart(page);
  await beginGuestCheckout(page, createTestCustomer('bank-transfer'));
  await completeOrder(page, 'bank-transfer', {
    bank_name: 'Example Bank',
    account_name: 'Taylor Tester',
    account_number: '1234567890',
  });
});

test('guest checkout completes an order with Credit Card test details', async ({ page }) => {
  await addProductToCart(page);
  await beginGuestCheckout(page, createTestCustomer('credit-card'));
  await completeOrder(page, 'credit-card', {
    credit_card_number: '4111-1111-1111-1111',
    expiration_date: '12/2030',
    cvv: '123',
    card_holder_name: 'Taylor Tester',
  });
});

test('guest checkout completes an order with Buy Now Pay Later', async ({ page }) => {
  await addProductToCart(page);
  await beginGuestCheckout(page, createTestCustomer('buy-now-pay-later'));
  await completeOrder(page, 'buy-now-pay-later', { monthly_installments: '3 Monthly Installments' });
});

test('guest checkout completes an order with a synthetic Gift Card', async ({ page }) => {
  await addProductToCart(page);
  await beginGuestCheckout(page, createTestCustomer('gift-card'));
  await completeOrder(page, 'gift-card', {
    gift_card_number: 'A1B2C3D4E5F6G7H8',
    validation_code: 'A1B2',
  });
});

test('missing billing address fields block checkout from proceeding', async ({ page }) => {
  await addProductToCart(page);
  await page.goto('/checkout');
  await page.getByTestId('proceed-1').click();
  await page.getByRole('tab', { name: /guest/i }).click();
  const customer = createTestCustomer('missing-billing');
  await page.getByTestId('guest-email').fill(customer.email);
  await page.getByTestId('guest-first-name').fill(customer.firstName);
  await page.getByTestId('guest-last-name').fill(customer.lastName);
  await page.getByTestId('guest-submit').click();
  await page.getByTestId('proceed-2-guest').click();

  await expect(page.getByTestId('proceed-3')).toBeDisabled();
});

test('an invalid credit card number is rejected before payment', async ({ page }) => {
  await addProductToCart(page);
  await beginGuestCheckout(page, createTestCustomer('invalid-card'));
  await page.getByTestId('payment-method').selectOption('credit-card');
  await page.getByTestId('credit_card_number').fill('1234');
  await page.getByTestId('expiration_date').fill('12/2030');
  await page.getByTestId('cvv').fill('123');
  await page.getByTestId('card_holder_name').fill('Taylor Tester');

  await expect(page.getByTestId('finish')).toBeDisabled();
});

test('an expired or invalid card expiry date is rejected before payment', async ({ page }) => {
  await addProductToCart(page);
  await beginGuestCheckout(page, createTestCustomer('expired-card'));
  await page.getByTestId('payment-method').selectOption('credit-card');
  await page.getByTestId('credit_card_number').fill('4111-1111-1111-1111');
  await page.getByTestId('expiration_date').fill('01/2020');
  await page.getByTestId('cvv').fill('123');
  await page.getByTestId('card_holder_name').fill('Taylor Tester');

  await expect(page.getByTestId('finish')).toBeDisabled();
});
