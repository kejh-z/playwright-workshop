# Playwright Toolshop Regression Suites

The Toolshop tests cover the public demo at `https://practicesoftwaretesting.com/`.
They live under `tests/toolshop/`; the pre-existing workshop tests remain under
`tests/original_tests/`.

## Suites

| Project | Test file | Coverage |
| --- | --- | --- |
| `toolshop-smoke` | `tests/toolshop/public/smoke.spec.ts` | Homepage, product listing, and sign-in form. |
| `toolshop-registration` | `tests/toolshop/registration/registration.spec.ts` | 12 registration scenarios, including unique synthetic users, sign-in, required fields, date/password validation, duplicate email, strength meter, and address lookup. |
| `toolshop-account` | `tests/toolshop/authenticated/account.spec.ts` | Sign-in, lockout, password reset, logout, signed-out routing, profile persistence, favorites, invoices, and messages. |
| `toolshop-catalog` | `tests/toolshop/public/catalog.spec.ts` | 19 search, category/brand/eco filters, price range, sorting, and pagination scenarios. |
| `toolshop-product` | `tests/toolshop/public/product.spec.ts` | 9 product detail, quantity, stock, favorites, compare, and related-product scenarios. |
| `toolshop-cart` | `tests/toolshop/cart/cart.spec.ts` | 6 cart badge, quantity, total, removal, empty-state, and reload scenarios. |
| `toolshop-purchase` | `tests/toolshop/checkout/checkout.spec.ts` | 10 signed-in/guest checkout, payment method, address, and card-validation scenarios. |
| `toolshop-contact` | `tests/toolshop/contact/contact.spec.ts` | 6 contact form, validation, attachment type, and attachment size scenarios. |
| `toolshop-navigation` | `tests/toolshop/navigation/navigation.spec.ts` | Main links, category links, seven languages, and unexpected console errors. |
| `toolshop-api` | `tests/toolshop/api/api.spec.ts` | 5 product search/filter, login token, cart, and authenticated invoice scenarios. |

The recommendation lists 88 cases. The account suite retains the existing
Messages check, and the two smoke tests are also included, for 91 total
Toolshop test cases.

## Running tests

```powershell
# All Toolshop suites, including the data-changing scenarios
npm run test:toolshop

# Existing workshop tests plus all Toolshop suites
npm test

# Individual suites
npm run test:toolshop:smoke
npm run test:toolshop:registration
npm run test:toolshop:account
npm run test:toolshop:catalog
npm run test:toolshop:product
npm run test:toolshop:cart
npm run test:toolshop:purchase
npm run test:toolshop:contact
npm run test:toolshop:navigation
npm run test:toolshop:api
```

The regression dashboard has a button for each suite and a “Run all Toolshop
suites” button. The periodic runner defaults to all suites:

```powershell
npm run regression:run
npm run regression:watch -- --interval-minutes=30
npm run regression:watch -- --interval-minutes=30 --suites=smoke,catalog
npm run regression:dashboard
```

Start the dashboard server in a separate terminal and open
`http://127.0.0.1:4173`. Runs are recorded locally under `reports/`.

The Docker dashboard runs independently on `http://localhost:4174`. Start it
with `npm run regression:docker:dashboard` and stop it with
`npm run regression:docker:dashboard:stop`. It runs tests inside Docker and
stores its history and archived HTML reports in the persistent
`playwright-workshop-dashboard-reports` volume. Its run buttons are manual;
periodic runs are not enabled. The Docker and host dashboards keep separate
histories.

## GitHub Actions and read-only dashboard

The `Playwright regression tests` workflow runs all Toolshop suites at 07:00
and 19:00 Europe/Berlin time and can also be started manually from the Actions
tab. GitHub scheduled workflows use UTC, so the workflow checks the local
Europe/Berlin time around the CET/CEST change and skips the non-matching UTC
trigger. Scheduled workflows run only from the repository's default branch.

Add repository Actions secrets named `TOOLSHOP_TEST_EMAIL` and
`TOOLSHOP_TEST_PASSWORD` under **Settings → Secrets and variables → Actions**.
The workflow passes them only to the test command. Configure **Settings →
Pages → Build and deployment → Source** to use **GitHub Actions**. The Pages
site is a read-only summary of the latest run; it does not publish test data or
detailed Playwright reports. The linked Actions run provides its logs, and older
runs remain available from the Actions tab. GitHub may delay scheduled starts,
so the schedule targets the 07:00/19:00 local hour rather than guaranteeing the
exact start minute. The full suites may create demo accounts and orders twice
daily; repeated runs can add records or affect shared demo inventory.

The Actions dashboard separates passes without retries from flaky passes.
Local history keeps its existing aggregate passed count and also records a
`flaky` count for new runs. The `regression-diagnostics` Actions artifact is
retained for 14 days and contains only failing/flaky test file locations,
project names, attempt outcomes, durations, fixed failure categories, and login
HTTP status codes. It deliberately excludes raw error messages, response
bodies, test titles, screenshots, traces, and credentials. Artifacts in this
public repository must not be treated as private.

Failure screenshots and first-retry traces are generated with the detailed
local reports but are not uploaded or published. Inspect those locally if
deeper investigation is needed. CI-only issues may require a sanitized,
targeted reproduction; raw traces can contain credentials and page data.

The Pages upload packages only the generated `index.html` in a tar archive.
It uses `actions/upload-artifact@v6`: this runs on Node 24 but emits the
version-4 artifact format supported by `actions/deploy-pages@v5`. Do not replace
it with the version-7 artifact format without checking deploy compatibility.
The separate diagnostics artifact does not have this Pages constraint.

### Focused timing comparison

Run **Actions -> Playwright timing comparison -> Run workflow -> main** to
compare normal speed with a 250 ms delay between browser actions. This manual
workflow runs the same three existing checks in each mode: login-page rendering
and page health, cart persistence after reload, and German navigation
translation. The cart check creates a temporary cart and uses its existing
cleanup; no account secrets, registrations, or orders are needed.

The two jobs run sequentially with no retries. Assertions, readiness checks,
and timeouts stay identical so that only action speed changes. Read each job's
test log and summary to compare results. A slower pass suggests a timing
sensitivity, but one comparison cannot establish the root cause or rule out
changes in the shared demo site between jobs. Raw reports and traces are not
uploaded, and the experiment does not update Pages or the scheduled full suite.

For the same focused comparison locally, set `TOOLSHOP_TIMING_MODE` to `normal`
or `slow` before running Playwright. Leaving it unset keeps normal speed.

The timing workflow also enables `TOOLSHOP_BROWSER_DIAGNOSTICS=1`. Its test logs
include `[browser-diagnostics]` JSON records for each selected test. These record
document/script/fetch/XHR response status and content-type categories, failed
request categories, JavaScript error types and Angular error codes, and final
login/cart/language presence checks. Main/polyfills/chunk scripts are classified
separately; redirects and service-worker responses are marked. Up to ten cart
GET responses are inspected only for a recognized items-array length, allowing
an empty API cart to be distinguished from missing UI rendering. Failed body
capture and unrecognized shapes are explicit; no cart contents are logged.
Navigation targets and request URLs are reduced to fixed route and host
categories; raw URLs, query strings, identifiers,
request/response bodies, console messages, and page text are never included.
Each test retains up to 100 general events, plus a separate set of up to 50
errors/failed requests/HTTP error responses, ten document-navigation responses,
and ten cart-body summaries so routine responses cannot crowd out those details.
Omitted-event counts are explicit. CORS, content-security-policy, module-load,
and hydration messages are reduced to fixed categories. Other console errors
without a recognized Angular code are counted without retaining their messages.
Failed state capture is reported as such, not treated as a successful snapshot.
The diagnostic fixture is disabled for normal local and scheduled runs.

## Separate self-hosted Actions runner

The full regression and timing-comparison test jobs target the repository's
`self-hosted`, `Linux`, `X64`, `toolshop-docker` runner. The schedule-window job
still uses GitHub-hosted infrastructure. This avoids the HTTP 403 responses
observed for login, checkout, and translations on GitHub-hosted test runners.
It does not fix independent demo-site or account failures.

The runner is a separate container, `playwright-workshop-actions-runner`, built
from the official `ghcr.io/actions/actions-runner` image, in its own Compose
project. It has no published
ports, no host Docker-socket mount, and no dashboard/report volume mounts.
GitHub checks out the committed source into its own persistent runner-state
volume; the host's `.env` is not copied or mounted. Existing repository Actions
secrets still supply the authenticated tests.

Start it independently from the dashboard:

```powershell
New-Item -ItemType Directory -Force docker\actions-runner\secrets
docker compose -f docker-compose.actions-runner.yml up --build -d
docker logs --tail 30 playwright-workshop-actions-runner
```

For first-time registration, open **Settings -> Actions -> Runners -> New
self-hosted runner** for this repository and select **Linux / x64**. Save only
the short-lived token from the displayed `./config.sh ... --token ...` command
in `docker\actions-runner\secrets\registration-token` using a local editor.
Create this file if it does not exist; an empty file leaves the runner waiting.
Do not paste the token into chat, commit it, or save the whole command.
The container waits for this file, then registers with the `toolshop-docker`
label. Verify **Idle** in GitHub and **Listening for Jobs** in the container log.
Delete the token file after registration; the separate state volume preserves
registration across restarts. An expired/invalid token produces an explicit
registration failure; replace it with a fresh token and restart the container.

The secrets directory is excluded from Git and both Docker build contexts.
The runner-state volume also contains sensitive runner credentials and job
outputs; do not share or publish it.

```powershell
# Pause only the Actions runner; preserve registration and dashboard history
docker compose -f docker-compose.actions-runner.yml stop

# Resume it
docker compose -f docker-compose.actions-runner.yml up -d
```

Only trusted `main` runs are allowed by these manual/scheduled workflows.
Do not add pull-request/fork triggers or allow untrusted code to execute on
this persistent runner, particularly because the repository is public.
The runner user has sudo inside its container to install Playwright packages.
Keep Docker Desktop and the host awake and connected at the scheduled times;
jobs queue if this runner is offline. `restart: unless-stopped` restarts the
container when Docker starts unless it was explicitly stopped.

## Test data and credentials

The tests use made-up names, unique `@example.com` addresses, synthetic phone
numbers, and the demo site's US postal lookup data. Registration, account,
contact, checkout, and invoice scenarios can create persistent demo accounts,
messages, or orders. Both “Run all” and the default periodic runner include
these tests as requested, so repeated runs can add demo records.

Scenarios that reuse the shared demo account or authenticate the API require
`TOOLSHOP_TEST_EMAIL` and `TOOLSHOP_TEST_PASSWORD` in the ignored local `.env`
file. No personal credentials are stored in the tests. The account project
starts with empty browser storage; tests that need the shared account log in
explicitly. The cart tests delete their temporary carts after each test.
Wrong-password, lockout, logout, and messages checks use isolated synthetic
accounts so they do not depend on, or deliberately submit wrong passwords for,
the shared demo account. These accounts can persist on the demo site.

## Notes

- Guest projects start with empty browser storage. The authenticated account
  project runs sequentially and starts signed out.
- Payment tests use the demo payment options and synthetic test values only.
- A single-item cart and reload now pass after waiting for the cart API response.
  The live demo rejects multiple Thor Hammers with HTTP 400, so multi-quantity
  cart checks use Pliers, which accepts repeated additions. Changing quantity
  updates the line price but not the cart total.
- Favorite persistence and signed-out `/account` routing pass when their
  assertions wait for the UI state. In a focused December 10 check, the shared
  demo account rejected login with HTTP 423 (account locked), while a newly
  created account still returned "Invalid email or password" after three
  completed wrong-password requests. The lockout expectation remains a failing
  check; no blanket skip or expected-failure marker has been added.
- Contact submission without an attachment succeeds. A non-empty text
  attachment was rejected with “File should be empty.”
- The password-strength meter remains at 0% even with a long password meeting
  all displayed rules.
- Checkout exposes Bank Transfer, Cash on Delivery, Credit Card, Buy Now Pay
  Later, and Gift Card. Targeted signed-in Cash on Delivery and guest Buy Now
  Pay Later flows passed; the confirmation includes the invoice number as text,
  not as a separate `#invoice-number` element.
- An earlier local full run reported 69 passed and 22 failed. Its saved UI
  snapshots showed Thor Hammer out of stock, which blocked cart, checkout, and
  quantity-control tests; the API currently reports it in stock, so live demo
  inventory can vary between runs. A focused rerun of product quantity and
  catalog filter tests passed 4/4. The cart suite passed 5/6; the remaining
  failure is a demo behavior where changing quantity updates the line price
  but leaves the cart total unchanged.
- Registration and guest-checkout tests generate unique synthetic customer
  data on each run. Successful registrations and orders may persist, however,
  and repeated purchases can affect shared demo inventory. The full suite has
  not been rerun locally since the 69/91 result.
- The first completed Actions run reported 53 passed, 1 flaky, and 37 failed.
  Focused local checks passed cart quantity/reload, registration/sign-in with
  a new account, comparison, and all seven navigation languages. The combined
  cart/navigation check passed 15/16; changing cart quantity still left the
  total at $11.14 instead of $22.28. Shared-account UI/API
  login returned HTTP 423; password strength still stayed at 0% after waiting.
  These local results do not prove the CI-only symptoms are resolved; use the
  sanitized diagnostics from the next Actions run for comparison.
