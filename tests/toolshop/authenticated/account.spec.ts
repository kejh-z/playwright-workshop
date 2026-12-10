import { expect, test } from '@playwright/test';
import { loginAsCustomer02 } from '../../auth.helpers';
import {
  createInvoiceViaApi,
  createTestCustomer,
  loginTestCustomer,
  openProduct,
  registerTestCustomer,
} from '../test-helpers';

test('valid sign-in lands on My Account', async ({ page, context }) => {
  await loginAsCustomer02(page, context);

  await expect(page.getByRole('heading', { name: 'My account', exact: true })).toBeVisible();
});

test('wrong password shows an authentication error', async ({ page }) => {
  const customer = createTestCustomer('wrong-password');
  await registerTestCustomer(page, customer);
  await page.getByTestId('email').fill(customer.email);
  await page.getByTestId('password').fill('Wrong-password-123!');
  await page.getByTestId('login-submit').click();

  await expect(page.getByTestId('login-error')).toContainText(/invalid email or password/i);
});

test('unknown email shows an authentication error', async ({ page }) => {
  await page.goto('/auth/login');
  await page.getByTestId('email').fill(createTestCustomer('unknown').email);
  await page.getByTestId('password').fill('Test-only-Pw4!');
  await page.getByTestId('login-submit').click();

  await expect(page.getByTestId('login-error')).toContainText(/invalid email or password/i);
});

test('empty email and password show required-field errors', async ({ page }) => {
  await page.goto('/auth/login');
  await page.getByTestId('login-submit').click();

  await expect(page.getByTestId('email-error')).toContainText(/required/i);
  await expect(page.getByTestId('password-error')).toContainText(/required/i);
});

test('an account locks after repeated failed sign-in attempts', async ({ page }) => {
  const customer = createTestCustomer('lockout');
  await registerTestCustomer(page, customer);
  await page.goto('/auth/login');

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    await page.getByTestId('email').fill(customer.email);
    await page.getByTestId('password').fill(`Wrong-password-${attempt}!`);
    await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === '/users/login'
        && response.request().method() === 'POST'),
      page.getByTestId('login-submit').click(),
    ]);
  }

  await expect(page.getByTestId('login-error')).toContainText(/locked|too many failed attempts/i);
});

test('forgot password submission shows a confirmation', async ({ page }) => {
  await page.goto('/auth/forgot-password');
  await page.getByRole('textbox', { name: 'Email address *' }).fill(createTestCustomer('forgot-password').email);
  await page.getByRole('button', { name: 'Set New Password', exact: true }).click();

  await expect(page.getByRole('alert')).toContainText(/email|sent|reset|instructions/i);
});

test('logout returns the customer to the signed-out state', async ({ page }) => {
  const customer = createTestCustomer('logout');
  await registerTestCustomer(page, customer);
  await loginTestCustomer(page, customer);
  await page.getByTestId('nav-menu').click();
  await page.getByTestId('nav-sign-out').click();

  await expect(page).toHaveURL(/\/auth\/login$/);
  await expect(page.getByTestId('nav-sign-in')).toBeVisible();
});

test('opening /account while signed out redirects to sign-in', async ({ page }) => {
  await page.goto('/account');

  await expect(page).toHaveURL(/\/auth\/login$/);
  await expect(page.getByRole('heading', { name: 'Login', exact: true })).toBeVisible();
});

test('profile edits are saved and remain after reloading', async ({ page }) => {
  const customer = createTestCustomer('profile');
  await registerTestCustomer(page, customer);
  await loginTestCustomer(page, customer);
  await page.goto('/account/profile');
  await expect(page.getByTestId('first-name')).toHaveValue(customer.firstName);

  const updatedPhone = '5550102001';
  await page.getByTestId('phone').fill(updatedPhone);
  await page.getByTestId('update-profile-submit').click();
  await expect(page.getByRole('alert').filter({ hasText: /updated|success/i })).toBeVisible();
  await page.reload();

  await expect(page.getByTestId('phone')).toHaveValue(updatedPhone);
});

test('the Favorites page lists products the customer favorited', async ({ page }) => {
  const customer = createTestCustomer('favorite-account');
  await registerTestCustomer(page, customer);
  await loginTestCustomer(page, customer);
  await openProduct(page, 'Thor Hammer');
  await page.getByRole('button', { name: 'Add to favourites' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /favorite|success|added/i })).toBeVisible();
  await page.goto('/account/favorites');

  await expect(page.getByRole('heading', { name: 'Thor Hammer', exact: true })).toBeVisible();
});

test('the invoice history lists a customer order', async ({ page, request }) => {
  const customer = createTestCustomer('invoice-history');
  await registerTestCustomer(page, customer);
  await createInvoiceViaApi(request, customer);
  await loginTestCustomer(page, customer);
  await page.goto('/account/invoices');

  await expect(page.getByRole('row').filter({ hasText: '1 Broadway' })).toBeVisible();
});

test('signed-in account can view messages', async ({ page }) => {
  const customer = createTestCustomer('messages');
  await registerTestCustomer(page, customer);
  await loginTestCustomer(page, customer);
  await page.goto('/account/messages');

  await expect(page.getByRole('heading', { name: 'Messages', exact: true })).toBeVisible();
});
