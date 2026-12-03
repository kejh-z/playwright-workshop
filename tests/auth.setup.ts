import { test as setup, expect } from '@playwright/test';
import fs from 'node:fs';
import { customerAuthStateFile, loginAsCustomer02 } from './auth.helpers';

setup('Authenticate existing customer 02', async ({ browser, page }) => {
  if (fs.existsSync(customerAuthStateFile)) {
    const savedContext = await browser.newContext({
      baseURL: 'https://practicesoftwaretesting.com',
      storageState: customerAuthStateFile,
    });
    try {
      const savedPage = await savedContext.newPage();
      await savedPage.goto('/account');
      if (await savedPage.getByRole('heading', { name: 'My account', exact: true }).isVisible()) {
        return;
      }
    } finally {
      await savedContext.close();
    }
  }

  await loginAsCustomer02(page, page.context());
});