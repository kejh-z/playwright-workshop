import { expect, test } from '../browser-diagnostics';

test('main navigation links open their expected pages', async ({ page }) => {
  await page.goto('/auth/login');
  await page.getByTestId('nav-home').click();
  await expect(page).toHaveURL(/\/$/);

  await page.goto('/');
  await page.getByTestId('nav-contact').click();
  await expect(page).toHaveURL(/\/contact$/);

  await page.goto('/');
  await page.getByTestId('nav-sign-in').click();
  await expect(page).toHaveURL(/\/auth\/login$/);
});

test('every Categories menu entry opens its matching page', async ({ page }) => {
  const categories = [
    '/category/hand-tools',
    '/category/power-tools',
    '/category/other',
    '/category/special-tools',
    '/rentals',
  ];

  for (const path of categories) {
    await page.goto('/');
    await page.getByTestId('nav-categories').click();
    await page.locator(`a[href="${path}"]`).click();
    await expect(page).toHaveURL(new RegExp(`${path.replaceAll('/', '\\/')}$`));
  }
});

const languageCases = [
  { code: 'de', home: 'Start', contact: 'Kontakt' },
  { code: 'el', home: 'Αρχική', contact: 'Επικοινωνία' },
  { code: 'en', home: 'Home', contact: 'Contact' },
  { code: 'es', home: 'Inicio', contact: 'Contacto' },
  { code: 'fr', home: 'Accueil', contact: 'Contact' },
  { code: 'nl', home: 'Home', contact: 'Contact' },
  { code: 'tr', home: 'Anasayfa', contact: 'İletişim' },
] as const;

for (const language of languageCases) {
  test(`language ${language.code.toUpperCase()} translates the main navigation`, async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('language-select').click();
    await page.getByTestId(`lang-${language.code}`).click();

    await expect(page.getByTestId('language-select')).toContainText(language.code.toUpperCase());
    await expect(page.getByTestId('nav-home')).toHaveText(language.home);
    await expect(page.getByTestId('nav-contact')).toHaveText(language.contact);
  });
}

test('main pages have no unexpected JavaScript or console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() !== 'error' || /401|unauthorized/i.test(message.text())) return;
    errors.push(message.text());
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Practice Software Testing - Toolshop', exact: true })).toBeVisible();
  await page.goto('/auth/login');
  await expect(page.getByRole('heading', { name: 'Login', exact: true })).toBeVisible();
  await page.goto('/contact');
  await expect(page.getByTestId('contact-submit')).toBeVisible();

  expect(errors).toEqual([]);
});
