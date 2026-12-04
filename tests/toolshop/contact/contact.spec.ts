import { expect, test, type Page } from '@playwright/test';

async function openContactPage(page: Page) {
  const currentUser = page.waitForResponse(response => response.url().includes('/users/me'));
  await page.goto('/contact');
  await currentUser;
}

async function fillValidContactForm(page: Page) {
  await page.getByTestId('first-name').fill('Taylor');
  await page.getByTestId('last-name').fill('Tester');
  await page.getByTestId('email').fill('taylor.tester@example.com');
  await page.getByTestId('subject').selectOption('customer-service');
  await page.getByTestId('message').fill(
    'This is a synthetic customer message containing more than fifty characters for a contact form test.',
  );
}

test('a valid message without an attachment shows a success confirmation', async ({ page }) => {
  await openContactPage(page);
  await fillValidContactForm(page);
  await page.getByTestId('contact-submit').click();

  await expect(page.getByRole('alert')).toContainText(/thank|sent|success/i);
});

test('a valid message with a text attachment shows a success confirmation', async ({ page }) => {
  await openContactPage(page);
  await fillValidContactForm(page);
  await page.getByTestId('attachment').setInputFiles({
    name: 'test-note.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Synthetic attachment for the contact form test.'),
  });
  await page.getByTestId('contact-submit').click();

  await expect(page.getByRole('alert')).toContainText(/thank|sent|success/i);
});

test('an empty contact form shows errors for required fields', async ({ page }) => {
  await openContactPage(page);
  await page.getByTestId('contact-submit').click();

  await expect(page.getByTestId('first-name-error')).toBeVisible();
  await expect(page.getByTestId('last-name-error')).toBeVisible();
  await expect(page.getByTestId('email-error')).toBeVisible();
  await expect(page.getByTestId('subject-error')).toBeVisible();
  await expect(page.getByTestId('message-error')).toBeVisible();
});

test('an invalid email address is rejected', async ({ page }) => {
  await openContactPage(page);
  await fillValidContactForm(page);
  await page.getByTestId('email').fill('not-an-email');
  await page.getByTestId('contact-submit').click();

  await expect(page.getByTestId('email-error')).toContainText(/valid|email/i);
});

test('a disallowed attachment file type is rejected', async ({ page }) => {
  await openContactPage(page);
  await fillValidContactForm(page);
  await page.getByTestId('attachment').setInputFiles({
    name: 'not-allowed.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 synthetic test file'),
  });
  await page.getByTestId('contact-submit').click();

  await expect(page.getByTestId('attachment-error')).toBeVisible();
});

test('an attachment larger than the allowed size is rejected', async ({ page }) => {
  await openContactPage(page);
  await fillValidContactForm(page);
  await page.getByTestId('attachment').setInputFiles({
    name: 'oversized-test-file.txt',
    mimeType: 'text/plain',
    buffer: Buffer.alloc(10 * 1024 * 1024, 'x'),
  });
  await page.getByTestId('contact-submit').click();

  await expect(page.getByTestId('attachment-error')).toBeVisible();
});
