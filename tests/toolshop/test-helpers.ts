import { randomUUID } from 'node:crypto';
import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { assertLoginSucceeded, loginCustomer } from '../auth.helpers';

export const apiBaseUrl = process.env.TOOLSHOP_API_BASE_URL ?? 'https://api.practicesoftwaretesting.com';

export interface TestCustomer {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  email: string;
  password: string;
  phone: string;
}

export function createTestCustomer(prefix = 'playwright'): TestCustomer {
  const suffix = randomUUID().replaceAll('-', '').slice(0, 16);
  return {
    firstName: 'Taylor',
    lastName: 'Tester',
    dateOfBirth: '1990-01-01',
    email: `${prefix}-${suffix}@example.com`,
    password: 'Test-only-Pw4!',
    phone: '5550101000',
  };
}

export function dateOfBirthYearsAgo(years: number): string {
  const date = new Date();
  date.setFullYear(date.getFullYear() - years);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

export async function fillRegistrationForm(
  page: Page,
  customer: TestCustomer,
  overrides: Partial<Pick<TestCustomer, 'dateOfBirth' | 'password'>> = {},
) {
  await page.goto('/auth/register');
  await page.getByRole('textbox', { name: 'First name' }).fill(customer.firstName);
  await page.getByRole('textbox', { name: 'Last name' }).fill(customer.lastName);
  await page.getByRole('textbox', { name: 'Date of Birth *' }).fill(overrides.dateOfBirth ?? customer.dateOfBirth);
  await page.getByRole('combobox', { name: 'Country' }).selectOption('US');
  await page.getByRole('textbox', { name: 'Postal code' }).fill('10001');
  await page.getByRole('textbox', { name: 'House number' }).fill('1');
  await expect(page.getByRole('textbox', { name: 'Street' })).not.toHaveValue('');
  await expect(page.getByRole('textbox', { name: 'City' })).not.toHaveValue('');
  await expect(page.getByRole('textbox', { name: 'State' })).not.toHaveValue('');
  await page.getByRole('textbox', { name: 'Phone' }).fill(customer.phone);
  await page.getByRole('textbox', { name: 'Email address' }).fill(customer.email);
  await page.getByRole('textbox', { name: 'Password' }).fill(overrides.password ?? customer.password);
}

export async function registerTestCustomer(page: Page, customer: TestCustomer) {
  await fillRegistrationForm(page, customer);
  await page.getByTestId('register-submit').click();
  await expect(page).toHaveURL(/\/auth\/login$/);
  await expect(page.getByTestId('email')).toBeVisible();
}

export async function loginTestCustomer(page: Page, customer: Pick<TestCustomer, 'email' | 'password'>) {
  await loginCustomer(page, customer);
}

export async function openProduct(page: Page, productName: string) {
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Search' }).fill(productName);
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('heading', { name: productName, exact: true }).click();
  await expect(page.getByRole('heading', { name: productName, exact: true })).toBeVisible();
}

export async function addProductToCart(page: Page, productName = 'Thor Hammer', quantity = 1) {
  await openProduct(page, productName);
  const cartQuantity = page.getByTestId('cart-quantity');
  if (quantity !== 1) {
    await page.getByRole('spinbutton', { name: 'Quantity' }).fill(String(quantity));
  }
  const addToCartResponse = page.waitForResponse(response => {
    const path = new URL(response.url()).pathname;
    return path.includes('/carts/')
      && ['POST', 'PUT', 'PATCH'].includes(response.request().method());
  });
  await page.getByRole('button', { name: 'Add to cart' }).click();
  const response = await addToCartResponse;
  if (!response.ok()) {
    throw new Error(`Adding a product to the cart returned HTTP ${response.status()}.`);
  }
  const cartId = new URL(response.url()).pathname.split('/').at(-1);
  await expect.poll(
    () => page.evaluate(() => sessionStorage.getItem('cart_id')),
    { message: 'The cart ID should be saved before navigating away from the product.' },
  ).toBe(cartId);
  await expect(cartQuantity).toBeVisible();
}

export async function fillGuestBillingAddress(page: Page) {
  await page.getByTestId('country').selectOption('US');
  await page.getByTestId('postal_code').fill('10001');
  await page.getByTestId('house_number').fill('1');
  await expect(page.getByTestId('street')).not.toHaveValue('');
  await expect(page.getByTestId('city')).not.toHaveValue('');
  await expect(page.getByTestId('state')).not.toHaveValue('');
}

export async function beginGuestCheckout(page: Page, customer: TestCustomer, productName = 'Thor Hammer') {
  await page.goto('/checkout');
  await expect(page.getByRole('row', { name: new RegExp(productName) })).toBeVisible();
  await page.getByRole('button', { name: 'Proceed to checkout' }).click();
  await page.getByRole('tab', { name: /guest/i }).click();
  await page.getByTestId('guest-email').fill(customer.email);
  await page.getByTestId('guest-first-name').fill(customer.firstName);
  await page.getByTestId('guest-last-name').fill(customer.lastName);
  await page.getByTestId('guest-submit').click();
  await page.getByTestId('proceed-2-guest').click();
  await fillGuestBillingAddress(page);
  await page.getByTestId('proceed-3').click();
  await expect(page.getByTestId('payment-method')).toBeVisible();
}

export async function selectPaymentMethod(
  page: Page,
  method: string,
  details: Record<string, string> = {},
) {
  await page.getByTestId('payment-method').selectOption(method);
  for (const [field, value] of Object.entries(details)) {
    if (field === 'monthly_installments') {
      await page.getByTestId(field).selectOption({ label: value });
    } else {
      await page.getByTestId(field).fill(value);
    }
  }
}

export async function completeOrder(
  page: Page,
  method: string,
  details: Record<string, string> = {},
): Promise<string> {
  await selectPaymentMethod(page, method, details);
  const finish = page.getByTestId('finish');
  await finish.click();
  await expect(page.getByTestId('payment-success-message')).toHaveText('Payment was successful');
  await finish.click();
  const confirmation = page.locator('#order-confirmation');
  await expect(confirmation).toContainText('Thanks for your order!');
  const invoiceNumber = (await confirmation.innerText()).match(/\binvoice number is\s+(INV-\d+)/i)?.[1];
  if (!invoiceNumber) throw new Error('Order confirmation should include an invoice number.');
  return invoiceNumber;
}

export async function deleteSessionCart(page: Page, request: APIRequestContext) {
  const cartId = await page.evaluate(() => sessionStorage.getItem('cart_id'));
  if (!cartId) return;

  const response = await request.delete(`${apiBaseUrl}/carts/${encodeURIComponent(cartId)}`);
  if (response.status() !== 204 && response.status() !== 404) {
    throw new Error(`Failed to delete test cart (${response.status()}).`);
  }
  await page.evaluate(() => {
    sessionStorage.removeItem('cart_id');
    sessionStorage.removeItem('cart_quantity');
  });
}

export async function createInvoiceViaApi(
  request: APIRequestContext,
  credentials: Pick<TestCustomer, 'email' | 'password'>,
) {
  const loginResponse = await request.post(`${apiBaseUrl}/users/login`, { data: credentials });
  await assertLoginSucceeded(loginResponse);
  const { access_token: accessToken } = await loginResponse.json() as { access_token: string };
  expect(accessToken).toBeTruthy();

  const productsResponse = await request.get(`${apiBaseUrl}/products/search?q=thor`);
  expect(productsResponse.ok()).toBeTruthy();
  const productsPayload = await productsResponse.json() as { data?: Array<{ id: string; name: string }> };
  const thorHammer = productsPayload.data?.find(product => product.name === 'Thor Hammer');
  if (!thorHammer) throw new Error('Thor Hammer should be available in the product search.');

  const cartResponse = await request.post(`${apiBaseUrl}/carts`, { data: {} });
  expect(cartResponse.ok()).toBeTruthy();
  const { id: cartId } = await cartResponse.json() as { id: string };
  expect(cartId).toBeTruthy();

  try {
    const addItemResponse = await request.post(`${apiBaseUrl}/carts/${encodeURIComponent(cartId)}`, {
      data: { product_id: thorHammer.id, quantity: 1 },
    });
    expect(addItemResponse.ok()).toBeTruthy();

    const invoiceResponse = await request.post(`${apiBaseUrl}/invoices`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: {
        payment_method: 'cash-on-delivery',
        payment_details: {},
        billing_street: '1 Broadway',
        billing_city: 'New York',
        billing_country: 'United States',
        cart_id: cartId,
      },
    });
    expect(invoiceResponse.ok(), 'Authenticated invoice creation should succeed').toBeTruthy();
    const invoice = await invoiceResponse.json() as { id?: string | number; invoice_number?: string };
    const invoiceId = invoice.id ?? invoice.invoice_number;
    expect(invoiceId).toBeTruthy();
    return { invoiceId: String(invoiceId), accessToken };
  } catch (error) {
    const cleanupResponse = await request.delete(`${apiBaseUrl}/carts/${encodeURIComponent(cartId)}`);
    if (cleanupResponse.status() !== 204 && cleanupResponse.status() !== 404) {
      throw new Error(`Invoice setup failed and test cart cleanup returned ${cleanupResponse.status()}.`, { cause: error });
    }
    throw error;
  }
}
