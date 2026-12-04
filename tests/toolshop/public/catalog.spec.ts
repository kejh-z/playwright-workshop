import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { apiBaseUrl } from '../test-helpers';

const productCards = 'a.card[data-test^="product-"]';

async function getVisibleProductIds(page: Page) {
  return page.locator(productCards).evaluateAll(cards =>
    cards.map(card => card.getAttribute('href')?.split('/').pop()).filter((id): id is string => Boolean(id)),
  );
}

async function visibleProductsMatch(
  page: Page,
  request: APIRequestContext,
  matches: (product: Record<string, unknown>) => boolean,
) {
  const productIds = await getVisibleProductIds(page);
  if (productIds.length === 0) return false;

  const products = await Promise.all(productIds.map(async id => {
    const response = await request.get(`${apiBaseUrl}/products/${encodeURIComponent(id)}`);
    if (!response.ok()) throw new Error(`Could not load product ${id} (${response.status()}).`);
    return await response.json() as Record<string, unknown>;
  }));
  return products.every(matches);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator(productCards)).toHaveCount(9);
});

test('searching for thor returns only Thor Hammer at $11.14', async ({ page }) => {
  await page.getByRole('textbox', { name: 'Search' }).fill('thor');
  await page.getByRole('button', { name: 'Search', exact: true }).click();

  await expect(page.locator(productCards)).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Thor Hammer', exact: true })).toBeVisible();
  await expect(page.locator(productCards)).toContainText('$11.14');
});

test('clearing a search restores the full product list', async ({ page }) => {
  await page.getByRole('textbox', { name: 'Search' }).fill('thor');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.locator(productCards)).toHaveCount(1);

  await page.getByRole('button', { name: 'X', exact: true }).click();
  await expect(page.locator(productCards)).toHaveCount(9);
});

test('search with no matches shows the no-results message', async ({ page }) => {
  await page.getByRole('textbox', { name: 'Search' }).fill('no-such-tool-987654');
  await page.getByRole('button', { name: 'Search', exact: true }).click();

  await expect(page.locator(productCards)).toHaveCount(0);
  await expect(page.getByText(/no products|no results/i)).toBeVisible();
});

test('Hammer category filtering returns only Hammer products', async ({ page, request }) => {
  await page.getByRole('checkbox', { name: 'Hammer', exact: true }).check();
  await expect.poll(() => visibleProductsMatch(page, request, product => {
    const category = product.category;
    return typeof category === 'string'
      ? category === 'Hammer'
      : typeof category === 'object' && category !== null && category.name === 'Hammer';
  })).toBe(true);
});

test('selecting Hand Tools includes products from its subcategories', async ({ page }) => {
  await page.getByRole('checkbox', { name: 'Hand Tools', exact: true }).check();

  await expect(page.getByRole('heading', { name: 'Thor Hammer', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Pliers', exact: true })).toBeVisible();
});

test('selecting Hammer and Pliers together includes products from both categories', async ({ page }) => {
  await page.getByRole('checkbox', { name: 'Hammer', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Pliers', exact: true }).check();

  await expect(page.getByRole('heading', { name: 'Thor Hammer', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Combination Pliers', exact: true })).toBeVisible();
});

test('brand filtering returns products from the selected brand', async ({ page, request }) => {
  await page.getByRole('checkbox', { name: 'ForgeFlex Tools', exact: true }).check();
  await expect.poll(() => visibleProductsMatch(page, request, product => {
    const brand = product.brand;
    return typeof brand === 'string'
      ? brand === 'ForgeFlex Tools'
      : typeof brand === 'object' && brand !== null && brand.name === 'ForgeFlex Tools';
  })).toBe(true);
});

test('eco-friendly filtering returns only eco-rated products', async ({ page, request }) => {
  const ecoProductIds: string[] = [];
  let pageNumber = 1;
  let lastPage = 1;
  do {
    const inventoryResponse = await request.get(`${apiBaseUrl}/products?per_page=100&page=${pageNumber}`);
    expect(inventoryResponse.ok()).toBeTruthy();
    const inventory = await inventoryResponse.json() as {
      data: Array<{ id: string; is_eco_friendly?: boolean | number }>;
      last_page: number;
    };
    ecoProductIds.push(...inventory.data
      .filter(product => Boolean(product.is_eco_friendly))
      .map(product => product.id));
    lastPage = inventory.last_page;
    pageNumber += 1;
  } while (pageNumber <= lastPage);

  await page.getByRole('checkbox', { name: 'Show only eco-friendly products' }).check();
  await expect.poll(async () => {
    const visibleIds = await getVisibleProductIds(page);
    return visibleIds.length === Math.min(ecoProductIds.length, 9)
      && visibleIds.every(id => ecoProductIds.includes(id));
  }).toBe(true);
});

test('brand filtering combined with search narrows the results correctly', async ({ page }) => {
  const cards = page.locator(productCards);
  const search = page.getByRole('textbox', { name: 'Search' });

  await search.fill('Thor Hammer');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(cards).toHaveCount(1);

  await page.getByRole('checkbox', { name: 'MightyCraft Hardware', exact: true }).check();
  await expect(cards).toHaveCount(0);

  await page.getByRole('checkbox', { name: 'MightyCraft Hardware', exact: true }).uncheck();
  await page.getByRole('checkbox', { name: 'ForgeFlex Tools', exact: true }).check();
  await expect(page.getByRole('heading', { name: 'Thor Hammer', exact: true })).toBeVisible();
});

test('every displayed price stays inside the selected price range', async ({ page }) => {
  const sliders = page.getByRole('slider');
  const maxSlider = sliders.nth(1);
  for (let index = 0; index < 80; index += 1) {
    await maxSlider.press('ArrowLeft');
  }
  const minSlider = sliders.nth(0);
  for (let index = 0; index < 9; index += 1) {
    await minSlider.press('ArrowRight');
  }

  const min = Number(await minSlider.getAttribute('aria-valuenow'));
  const max = Number(await maxSlider.getAttribute('aria-valuenow'));
  await expect.poll(async () => {
    const texts = await page.locator(productCards).allInnerTexts();
    const prices = texts.map(text => Number(text.match(/\$([\d.]+)/)?.[1]));
    return prices.length > 0
      && prices.every(Number.isFinite)
      && prices.every(price => price >= min && price <= max);
  }).toBe(true);
});

const sortingCases = [
  { label: 'Name (A - Z)', field: 'name', direction: 'asc' },
  { label: 'Name (Z - A)', field: 'name', direction: 'desc' },
  { label: 'Price (High - Low)', field: 'price', direction: 'desc' },
  { label: 'Price (Low - High)', field: 'price', direction: 'asc' },
  { label: 'CO₂ Rating (A - E)', field: 'co2', direction: 'asc' },
  { label: 'CO₂ Rating (E - A)', field: 'co2', direction: 'desc' },
] as const;

for (const sortingCase of sortingCases) {
  test(`sorting by ${sortingCase.label} orders the visible products correctly`, async ({ page }) => {
    await page.getByRole('combobox', { name: 'sort' }).selectOption({ label: sortingCase.label });

    if (sortingCase.field === 'name') {
      await expect.poll(async () => {
        const names = await page.locator(productCards).locator('h5').allInnerTexts();
        const sorted = [...names].sort((first, second) => first.localeCompare(second));
        const expected = sortingCase.direction === 'asc' ? sorted : sorted.reverse();
        return names.length > 0 && names.every((name, index) => name === expected[index]);
      }).toBe(true);
      return;
    }

    if (sortingCase.field === 'price') {
      await expect.poll(async () => {
        const texts = await page.locator(productCards).allInnerTexts();
        const prices = texts.map(text => Number(text.match(/\$([\d.]+)/)?.[1]));
        return prices.length > 0
          && prices.every(Number.isFinite)
          && prices.every((price, index) => index === 0 || (
            sortingCase.direction === 'asc' ? prices[index - 1] <= price : prices[index - 1] >= price
          ));
      }).toBe(true);
      return;
    }

    await expect.poll(async () => {
      const ratings = await page.locator(productCards).locator('.co2-letter.active').allInnerTexts();
      return ratings.length > 0 && ratings.every((rating, index) => index === 0 || (
        sortingCase.direction === 'asc'
          ? ratings[index - 1].localeCompare(rating) <= 0
          : ratings[index - 1].localeCompare(rating) >= 0
      ));
    }).toBe(true);
  });
}

test('next page shows a different set of products', async ({ page }) => {
  const firstProduct = page.locator(productCards).first().locator('h5');
  const firstPageProduct = await firstProduct.innerText();

  await page.getByRole('button', { name: 'Page-2', exact: true }).click();
  await expect(page.locator(productCards).first().locator('h5')).not.toHaveText(firstPageProduct);
});

test('previous page returns to the earlier products', async ({ page }) => {
  const firstPageProduct = await page.locator(productCards).first().locator('h5').innerText();
  await page.getByRole('button', { name: 'Page-2', exact: true }).click();
  await page.getByRole('button', { name: 'Previous', exact: true }).click();

  await expect(page.locator(productCards).first().locator('h5')).toHaveText(firstPageProduct);
});

test('filters remain applied when changing pages', async ({ page }) => {
  await page.getByRole('checkbox', { name: 'Hammer', exact: true }).check();
  await page.getByRole('button', { name: 'Page-2', exact: true }).click();

  await expect(page.getByRole('checkbox', { name: 'Hammer', exact: true })).toBeChecked();
  await expect(page.locator(productCards)).not.toHaveCount(0);
});
