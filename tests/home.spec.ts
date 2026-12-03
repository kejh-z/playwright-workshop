import { test, expect } from "@playwright/test";

test.describe("Home Page", () => {
    test.beforeEach(async ({ page }) => {
        await page.goto("https://practicesoftwaretesting.com/");
    });
  test("check sign in", async ({ page }) => {
    await expect(page.getByTestId("nav-sign-in")).toHaveText("Sign in");
   });

   test("validate page title", async ({ page }) => {
    await expect(page).toHaveTitle(
      "Practice Software Testing - Toolshop - v5.0",
    );

   });

   test("grid loads with 9 items", async ({ page }) => {
    //Check the count of items displayed
    await expect(page.locator('a.card[data-test^="product-"]')).toHaveCount(9);
});

  test("Search for Thor Hammer", async ({ page }) => {
    await page.getByTestId("search-query").fill("Thor Hammer");
    await page.getByTestId("search-submit").click();

    await expect(page.locator('a.card[data-test^="product-"]')).toHaveCount(1);
    await expect(
      page.getByRole("heading", { name: "Thor Hammer", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByAltText("Thor Hammer", { exact: true }),
        ).toBeVisible();
    });
});
