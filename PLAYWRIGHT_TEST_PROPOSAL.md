# Playwright Toolshop Regression Plan

## Scope and organization

The Toolshop tests target `https://practicesoftwaretesting.com/` and live under
`tests/toolshop/`, separate from the pre-existing workshop tests. The original
`test` and `test:chromium` commands still include the existing suite; new
Toolshop-only commands run the corresponding projects.

The authenticated project uses the existing setup in `tests/auth.setup.ts` to
reuse `.auth/customer02.json` when it still authenticates, or refresh it through
the existing setup login when absent/expired. Guest projects explicitly use an
empty browser storage state. Account tests also check authentication before
each test so a single test started from Playwright UI can recover a missing or
expired session. They run sequentially to avoid concurrent demo-account logins.
The saved state remains local and ignored by Git.

## Implemented Toolshop suites

| Playwright project | Test file | Coverage |
| --- | --- | --- |
| `toolshop-smoke` | `tests/toolshop/public/smoke.spec.ts` | Guest homepage loads with the expected title, heading, and nine product cards; the login page displays its email/password fields and submit button. |
| `toolshop-catalog` | `tests/toolshop/public/catalog.spec.ts` | Product search and reset, zero-result search, Hammer category filtering, and page navigation. |
| `toolshop-product` | `tests/toolshop/public/product.spec.ts` | Thor Hammer detail route, manufacturer, price, specifications, default quantity, and visibility of cart/favorites/compare controls. |
| `toolshop-account` | `tests/toolshop/authenticated/account.spec.ts` | Signed-in account navigation and access to Favorites, Invoices, and Messages; Favorites accepts either products or the empty state. |

### Test cases in detail

**Smoke / public entry points**

- **Homepage and product listing:** opens the site as a guest, checks the exact page title and main heading, and verifies that nine product cards are displayed.
- **Login form:** opens `/auth/login` and checks that the Login heading, email and password fields, and Login button are visible. This checks form availability; it does not submit credentials.

**Catalog**

- **Matching search and reset:** searches for “Thor Hammer,” verifies exactly one matching card and its heading, then clears the search and verifies that all nine cards return.
- **No matching results:** searches for a deliberately nonexistent product name and verifies that no product cards are shown.
- **Category filter:** selects the Hammer checkbox and verifies that Thor Hammer appears and the filtered listing is not empty.
- **Pagination:** records the first product on the initial page, selects page 2, and verifies that the first displayed product changes.

**Product detail**

- **Product information and controls:** searches for and opens Thor Hammer, verifies the product URL, name, manufacturer, price, Specifications section, weight row, and default quantity of 1. It also checks that Add to cart, Add to favourites, and Compare controls are visible. The test does not activate those controls, so it does not alter cart or favorites data.

**Authenticated account**

- **Account overview:** checks that the signed-in “My account” page exposes Favorites, Profile, Invoices, and Messages navigation links.
- **Favorites page:** opens `/account/favorites`, checks its heading, then waits for either favorite-product headings or the “There are no favorites yet” empty state. This allows for the demo account's variable favorite data.
- **Invoices page:** opens `/account/invoices` and checks that the Invoices heading is displayed; it does not assert that invoices exist.
- **Messages page:** opens `/account/messages` and checks that the Messages heading is displayed; it does not assume a particular message count or content.

The account project uses the existing customer2 demo account. Its setup reuses
the saved browser session when it is still valid, otherwise it signs in and
saves a fresh session locally. Each account test also checks authentication
before proceeding, which supports running an individual test from Playwright
UI when the saved session has expired.

The shared `baseURL` is now valid. The existing tests for playwright.dev and the
James Motorcycles site remain outside the Toolshop-specific projects.

## Running regression groups

```powershell
# All existing and Toolshop tests
npm test

# All Toolshop groups or a smaller group
npm run test:toolshop
npm run test:toolshop:smoke
npm run test:toolshop:catalog
npm run test:toolshop:product
npm run test:toolshop:account
```

## Periodic runs

`scripts/regression-runner.cjs` runs the selected Toolshop projects immediately
and then repeats them sequentially. The default interval is 60 minutes; set an
interval in whole minutes or use `REGRESSION_INTERVAL_MINUTES`:

```powershell
npm run regression:run
npm run regression:watch -- --interval-minutes=30
npm run regression:watch -- --interval-minutes=30 --suites=smoke,catalog
$env:REGRESSION_INTERVAL_MINUTES = "15"; npm run regression:watch
```

The watcher does not overlap runs and can be stopped with Ctrl+C. It records
failed runs and continues the schedule; keep the terminal/process running.
For unattended runs after sign-in or restart, schedule the command with Windows
Task Scheduler rather than relying on an open VS Code terminal.

If the demo account credentials change, set `TOOLSHOP_TEST_EMAIL` and
`TOOLSHOP_TEST_PASSWORD` in the local environment before running authenticated
tests. The four supplied public demo-account email/password pairs are listed in
`tests/toolshop/demo-accounts.ts` and are tracked in this repository. Do not add
private or production credentials to that file. Authenticated tests continue
to use customer2 by default unless the environment variables override it.

## Restarting after shutdown

The test files and report history remain in the project, but shutting down the
PC stops the watcher and dashboard server. After restarting Windows and opening
the project in VS Code, start periodic tests again from the integrated terminal:

```powershell
npm run regression:watch -- --interval-minutes=30
```

Change `30` to the desired interval. The watcher runs once immediately, then
repeats at that interval; it does not catch up runs missed while the PC was off.
To use dashboard buttons, start a second terminal with
`npm run regression:dashboard`, then open `http://127.0.0.1:4173`. Keep each
terminal running while you use its service. For automatic startup without
manually opening VS Code, configure Windows Task Scheduler to launch the watcher
at sign-in or startup.

## Results dashboard and storage

Each run saves Playwright JSON and HTML output under `reports/runs/`. The runner
also maintains `reports/history.json`, a spreadsheet-friendly
`reports/history.csv`, and a self-contained accessible table at
`reports/dashboard.html`. Open the dashboard in a browser to see run status and
links to detailed reports. Dashboard timestamps use Central European local time
(CET/CEST); CSV and JSON timestamps remain UTC. To run suites from dashboard
buttons, start `npm run regression:dashboard` and open
`http://127.0.0.1:4173`; keep the local server running. Opening the HTML file
directly still lets you review results, but browser security disables its run
buttons in `file://` mode. Generated reports are local and ignored by Git;
review them before sharing because they may contain page data or traces. No
hosted service or added dependency is required.

## Exploratory observation and limits

During the authenticated review, `/account/profile` emitted a 403, an uncaught
`TypeError` reading `totp_enabled`, and an empty-input QR-code warning. The
current account suite avoids editing profile/TOTP settings until this is
investigated. Favorites differed between exploratory visits (empty once,
populated later), so the test accepts either valid state. Messages appeared
empty during review; the regression check does not assume that stays true.
Invoices displayed a heading but no visible empty-state message.

The tests do not place orders, change profile data, send contact messages, or
toggle favorites on the shared demo account. Cart/checkout and successful
contact submissions should be added only with isolated test data and a cleanup
strategy. Generated reports remain local and should not be published
automatically.

## Latest validation

The Jane account login returned 401/“Invalid email or password,” so the
authenticated Toolshop suite now uses the existing Jack Howe account from
`tests/login.spec.ts` and stores its session separately in
`.auth/customer02.json`. The account suite passed 5/5, and the complete
Toolshop suite passed 12/12. The periodic runner also recorded a full 12/12
pass in the dashboard. The history retains earlier failed attempts for context.
