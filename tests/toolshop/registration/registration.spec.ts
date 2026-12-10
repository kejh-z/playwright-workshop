import { expect, test } from '@playwright/test';
import {
  createTestCustomer,
  dateOfBirthYearsAgo,
  fillRegistrationForm,
  loginTestCustomer,
  registerTestCustomer,
} from '../test-helpers';

test('registering a new customer allows them to sign in', async ({ page }) => {
  const customer = createTestCustomer('registration');

  await registerTestCustomer(page, customer);
  await loginTestCustomer(page, customer);
});

test('submitting an empty registration form shows an error on every required field', async ({ page }) => {
  await page.goto('/auth/register');
  await page.getByTestId('register-submit').click();

  const requiredFieldErrors = [
    'First name is required',
    'Last name is required',
    'Date of Birth is required',
    'Country is required',
    'Postcode is required',
    'House number is required',
    'Street is required',
    'City is required',
    'State is required',
    'Phone is required.',
    'Email is required',
    'Password is required',
  ];

  for (const error of requiredFieldErrors) {
    await expect(page.getByText(error, { exact: true })).toBeVisible();
  }
});

test('registration rejects a date of birth in the wrong format', async ({ page }) => {
  const customer = createTestCustomer();
  await fillRegistrationForm(page, customer, { dateOfBirth: '31/12/1990' });
  await page.getByTestId('register-submit').click();

  await expect(page.getByRole('alert').filter({ hasText: /valid date/i })).toBeVisible();
  await expect(page).not.toHaveURL(/\/auth\/login$/);
});

test('registration rejects a customer who is under 18', async ({ page }) => {
  const customer = createTestCustomer();
  await fillRegistrationForm(page, customer, { dateOfBirth: dateOfBirthYearsAgo(17) });
  await page.getByTestId('register-submit').click();

  await expect(page.getByText(/customer must be 18 years old/i)).toBeVisible();
});

test('registration rejects a future date of birth', async ({ page }) => {
  const customer = createTestCustomer();
  await fillRegistrationForm(page, customer, { dateOfBirth: '2999-01-01' });
  await page.getByTestId('register-submit').click();

  await expect(page.getByText(/customer must be 18 years old/i)).toBeVisible();
});

test('registration rejects passwords shorter than eight characters', async ({ page }) => {
  const customer = createTestCustomer();
  await fillRegistrationForm(page, customer, { password: 'Ab1!xyz' });
  await page.getByTestId('register-submit').click();

  await expect(page.getByRole('alert').filter({ hasText: /password|characters|length/i })).toBeVisible();
  await expect(page).not.toHaveURL(/\/auth\/login$/);
});

test('registration rejects passwords without both uppercase and lowercase letters', async ({ page }) => {
  const customer = createTestCustomer();
  await fillRegistrationForm(page, customer, { password: 'UPPER123!' });
  await page.getByTestId('register-submit').click();
  await expect(page.getByRole('alert').filter({ hasText: /uppercase|lowercase|password/i })).toBeVisible();

  await page.getByRole('textbox', { name: 'Password' }).fill('lowercase123!');
  await page.getByTestId('register-submit').click();
  await expect(page.getByRole('alert').filter({ hasText: /uppercase|lowercase|password/i })).toBeVisible();
});

test('registration rejects passwords without a number', async ({ page }) => {
  const customer = createTestCustomer();
  await fillRegistrationForm(page, customer, { password: 'Password!' });
  await page.getByTestId('register-submit').click();

  await expect(page.getByRole('alert').filter({ hasText: /number|digit|password/i })).toBeVisible();
});

test('registration rejects passwords without a symbol', async ({ page }) => {
  const customer = createTestCustomer();
  await fillRegistrationForm(page, customer, { password: 'Password1' });
  await page.getByTestId('register-submit').click();

  await expect(page.getByRole('alert').filter({ hasText: /symbol|special|password/i })).toBeVisible();
});

test('password strength meter increases from Weak to Excellent', async ({ page }) => {
  await page.goto('/auth/register');
  const password = page.getByTestId('password');
  const meter = page.locator('.strength-bar .fill');
  const values = ['a', 'aA', 'aA1', 'aA1!', 'aA1!abcd'];
  const widths: number[] = [];

  for (const value of values) {
    await password.fill(value);
    await expect.poll(async () => {
      const style = await meter.getAttribute('style');
      return Number(style?.match(/width:\s*([\d.]+)%/)?.[1] ?? 0);
    }).toBeGreaterThanOrEqual(widths.at(-1) ?? 0);
    const style = await meter.getAttribute('style');
    widths.push(Number(style?.match(/width:\s*([\d.]+)%/)?.[1] ?? 0));
  }

  await expect.poll(async () => {
    const style = await meter.getAttribute('style');
    return Number(style?.match(/width:\s*([\d.]+)%/)?.[1] ?? 0);
  }, { message: 'A strong password should eventually fill the strength meter.' }).toBe(100);
});

test('registration rejects an email address that already exists', async ({ page }) => {
  const customer = createTestCustomer('duplicate');
  await registerTestCustomer(page, customer);
  await fillRegistrationForm(page, customer);
  await page.getByTestId('register-submit').click();

  await expect(page.getByText(/a customer with this email address already exists/i)).toBeVisible();
});

test('postcode and house number fill the address fields automatically', async ({ page }) => {
  await page.goto('/auth/register');
  await page.getByRole('combobox', { name: 'Country' }).selectOption('US');
  await page.getByRole('textbox', { name: 'Postal code' }).fill('10001');
  await page.getByRole('textbox', { name: 'House number' }).fill('1');

  await expect(page.getByRole('textbox', { name: 'Street' })).not.toHaveValue('');
  await expect(page.getByRole('textbox', { name: 'City' })).not.toHaveValue('');
  await expect(page.getByRole('textbox', { name: 'State' })).not.toHaveValue('');
  await expect(page.getByRole('textbox', { name: 'Email address' })).toHaveValue('');
});
