import { test, expect } from '@playwright/test';

test('selects UK currency for a Swiss storefront', async ({ page }) => {
  test.setTimeout(60_000);

  await page.context().addCookies([
    { name: 'localization', value: 'CH', domain: 'wesellclassicbikes.co.uk', path: '/' },
  ]);

  await page.goto('https://www.james-motorcycles.com/');
  await page.getByRole('link', { name: 'Resources', exact: true }).click();
  await page.getByRole('link', { name: 'Classic Motorcycle sales sites' }).click();
  const shopPromise = page.waitForEvent('popup');
  await page.getByRole('link', { name: 'Cotswold Classics' }).click();
  const shop = await shopPromise;

  const signupDialog = shop.getByRole('dialog');
  await expect(signupDialog).toBeVisible({ timeout: 10_000 });
  await signupDialog.getByRole('button', { name: 'Close' }).click();
  await expect(signupDialog).toBeHidden();

  await shop.reload();
  await expect(signupDialog).toBeHidden();

  await shop.getByRole('button', { name: 'Menu' }).click();
  await shop.getByRole('link', { name: 'FOR SALE', exact: true }).click();
  await expect(shop).toHaveURL(/\/collections\/bikes-for-sale$/);

  const currencyButton = shop.getByRole('contentinfo').getByRole('button', {
    name: /Switzerland|United Kingdom/,
  });
  await expect(currencyButton).toContainText('Switzerland (CHF');
  await currencyButton.click();
  await expect(currencyButton).toHaveAttribute('aria-expanded', 'true');

  const unitedKingdomOption = shop.getByRole('link', { name: /United Kingdom \(GBP/ });
  await expect(unitedKingdomOption).toBeVisible();
  await unitedKingdomOption.click();

  const expectUnitedKingdomMarket = async () => {
    await expect(currencyButton).toContainText('United Kingdom (GBP');
    await expect.poll(async () => {
      const cookies = await shop.context().cookies('https://wesellclassicbikes.co.uk');
      return cookies.find(cookie => cookie.name === 'localization')?.value;
    }).toBe('GB');
  };
  await expectUnitedKingdomMarket();

  await shop.getByRole('link', { name: 'Suzuki GT250' }).click();
  await expectUnitedKingdomMarket();
  await shop.locator('a:nth-child(4)').click();
});
