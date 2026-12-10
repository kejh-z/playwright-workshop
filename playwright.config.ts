import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config({ path: path.resolve(__dirname, '.env') });

const timingMode = process.env.TOOLSHOP_TIMING_MODE;
if (timingMode !== undefined && timingMode !== 'normal' && timingMode !== 'slow') {
  throw new Error('TOOLSHOP_TIMING_MODE must be normal or slow.');
}

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: 'html',
  use: {
    baseURL: 'https://practicesoftwaretesting.com',
    testIdAttribute: 'data-test',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    launchOptions: {
      slowMo: timingMode === 'slow' ? 250 : 0,
    },
  },
  projects: [
    {
      name: 'toolshop-smoke',
      testMatch: '**/toolshop/public/smoke.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        storageState: { cookies: [], origins: [] },
      },
    },
    {
      name: 'toolshop-catalog',
      testMatch: '**/toolshop/public/catalog.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        storageState: { cookies: [], origins: [] },
      },
    },
    {
      name: 'toolshop-product',
      testMatch: '**/toolshop/public/product.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        storageState: { cookies: [], origins: [] },
      },
    },
    {
      name: 'toolshop-cart',
      testMatch: '**/toolshop/cart/cart.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        storageState: { cookies: [], origins: [] },
      },
    },
    {
      name: 'toolshop-account',
      testMatch: '**/toolshop/authenticated/account.spec.ts',
      workers: 1,
      use: {
        ...devices['Desktop Chrome'],
        storageState: { cookies: [], origins: [] },
      },
    },
    {
      name: 'toolshop-registration',
      testMatch: '**/toolshop/registration/registration.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        storageState: { cookies: [], origins: [] },
      },
    },
    {
      name: 'toolshop-purchase',
      testMatch: '**/toolshop/checkout/checkout.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        storageState: { cookies: [], origins: [] },
      },
    },
    {
      name: 'toolshop-contact',
      testMatch: '**/toolshop/contact/contact.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        storageState: { cookies: [], origins: [] },
      },
    },
    {
      name: 'toolshop-navigation',
      testMatch: '**/toolshop/navigation/navigation.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        storageState: { cookies: [], origins: [] },
      },
    },
    {
      name: 'toolshop-api',
      testMatch: '**/toolshop/api/api.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        storageState: { cookies: [], origins: [] },
      },
    },
  ],
});
