import { expect, test } from '@playwright/test';
import { assertLoginSucceeded, getTestCredentials } from '../../auth.helpers';
import { apiBaseUrl, createInvoiceViaApi } from '../test-helpers';

interface Product {
  id: string;
  name: string;
  price?: number;
  category?: { id: string };
  brand?: { id: string };
}

test('GET /products/search?q=thor returns Thor Hammer', async ({ request }) => {
  const response = await request.get(`${apiBaseUrl}/products/search?q=thor`);
  expect(response.ok()).toBeTruthy();

  const payload = await response.json() as { data: Product[] };
  expect(payload.data).toHaveLength(1);
  expect(payload.data[0]).toMatchObject({ name: 'Thor Hammer', price: 11.14 });
});

test('product API category and brand filters return matching products', async ({ request }) => {
  const searchResponse = await request.get(`${apiBaseUrl}/products/search?q=thor`);
  expect(searchResponse.ok()).toBeTruthy();
  const searchPayload = await searchResponse.json() as { data: Product[] };
  const thorHammer = searchPayload.data.find(product => product.name === 'Thor Hammer');
  if (!thorHammer?.category?.id || !thorHammer.brand?.id) {
    throw new Error('Thor Hammer search result is missing its category or brand ID.');
  }

  const categoryResponse = await request.get(
    `${apiBaseUrl}/products?by_category=${encodeURIComponent(thorHammer.category.id)}`,
  );
  expect(categoryResponse.ok()).toBeTruthy();
  const categoryPayload = await categoryResponse.json() as { data: Product[] };
  expect(categoryPayload.data.length).toBeGreaterThan(0);
  expect(categoryPayload.data.every(product => product.category?.id === thorHammer.category?.id)).toBe(true);

  const brandResponse = await request.get(
    `${apiBaseUrl}/products?by_brand=${encodeURIComponent(thorHammer.brand.id)}`,
  );
  expect(brandResponse.ok()).toBeTruthy();
  const brandPayload = await brandResponse.json() as { data: Product[] };
  expect(brandPayload.data.length).toBeGreaterThan(0);
  expect(brandPayload.data.every(product => product.brand?.id === thorHammer.brand?.id)).toBe(true);
});

test('POST /users/login returns an access token', async ({ request }) => {
  const response = await request.post(`${apiBaseUrl}/users/login`, { data: getTestCredentials() });
  await assertLoginSucceeded(response);

  const payload = await response.json() as { access_token?: string };
  expect(payload.access_token).toBeTruthy();
});

test('creating a cart and adding Thor Hammer succeeds', async ({ request }) => {
  const productResponse = await request.get(`${apiBaseUrl}/products/search?q=thor`);
  expect(productResponse.ok()).toBeTruthy();
  const productPayload = await productResponse.json() as { data: Product[] };
  const thorHammer = productPayload.data.find(product => product.name === 'Thor Hammer');
  if (!thorHammer) throw new Error('Thor Hammer should be available in the product search.');

  const cartResponse = await request.post(`${apiBaseUrl}/carts`, { data: {} });
  expect(cartResponse.ok()).toBeTruthy();
  const cart = await cartResponse.json() as { id?: string };
  if (!cart.id) throw new Error('Creating a cart did not return a cart ID.');

  try {
    const addItemResponse = await request.post(`${apiBaseUrl}/carts/${encodeURIComponent(cart.id)}`, {
      data: { product_id: thorHammer.id, quantity: 1 },
    });
    expect(addItemResponse.ok()).toBeTruthy();
    const addItemPayload = await addItemResponse.json() as { result?: string };
    expect(addItemPayload.result).toBe('item added or updated');
  } finally {
    const cleanupResponse = await request.delete(`${apiBaseUrl}/carts/${encodeURIComponent(cart.id)}`);
    expect([204, 404]).toContain(cleanupResponse.status());
  }
});

test('creating an invoice with an access token succeeds', async ({ request }) => {
  const credentials = getTestCredentials();
  const { invoiceId, accessToken } = await createInvoiceViaApi(request, credentials);

  expect(invoiceId).not.toBe('');
  expect(accessToken).not.toBe('');
});
