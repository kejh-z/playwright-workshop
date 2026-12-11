import { test as base, expect, type ConsoleMessage, type Request, type Response } from '@playwright/test';
import path from 'node:path';

function routeKind(url: string) {
  const { pathname } = new URL(url);
  if (pathname === '/') return 'home';
  if (pathname === '/auth/login') return 'login-page';
  if (pathname === '/contact') return 'contact-page';
  if (pathname === '/checkout') return 'checkout';
  if (pathname === '/account') return 'account';
  if (/\/carts(?:\/|$)/.test(pathname)) return 'cart-api';
  if (/\/users\/login$/.test(pathname)) return 'login-api';
  if (/\/users\/me$/.test(pathname)) return 'current-user-api';
  if (/\/(?:i18n|translations|locales)\//.test(pathname)
    || /\/(?:de|el|en|es|fr|nl|tr)\.json$/.test(pathname)) return 'translation';
  if (/\/main[^/]*\.js$/.test(pathname)) return 'main-script';
  if (/\/polyfills[^/]*\.js$/.test(pathname)) return 'polyfills-script';
  if (/\/chunk[^/]*\.js$/.test(pathname)) return 'chunk-script';
  return 'other';
}

function errorKind(name: string) {
  return ['TypeError', 'ReferenceError', 'SyntaxError', 'RangeError'].includes(name) ? name : 'other';
}

function sourceKind(url: string) {
  const { hostname } = new URL(url);
  return hostname === 'practicesoftwaretesting.com'
    ? 'toolshop' : hostname === 'api.practicesoftwaretesting.com' ? 'api' : 'other';
}

function knownErrorCode(message: string) {
  return message.match(/\bNG\d{4}\b/)?.[0] ?? null;
}

function messageKind(message: string) {
  if (/cors policy|access-control-allow-origin/i.test(message)) return 'cors';
  if (/content security policy|violates.*(?:script-src|connect-src)/i.test(message)) return 'content-security-policy';
  if (/dynamically imported module|loading chunk|ChunkLoadError/i.test(message)) return 'module-load';
  if (/hydration|server rendered.*(?:match|mismatch)/i.test(message)) return 'hydration';
  return 'other';
}

function networkFailure(message: string) {
  const codes = [
    'ERR_ABORTED', 'ERR_FAILED', 'ERR_TIMED_OUT', 'ERR_CONNECTION_CLOSED',
    'ERR_CONNECTION_RESET', 'ERR_CONNECTION_REFUSED', 'ERR_NAME_NOT_RESOLVED',
    'ERR_BLOCKED_BY_CLIENT', 'ERR_CERT_AUTHORITY_INVALID', 'ERR_HTTP_RESPONSE_CODE_FAILURE',
  ];
  return codes.find(code => message.includes(`net::${code}`)) ?? 'other';
}

export const test = base.extend<{ browserDiagnostics: void }>({
  browserDiagnostics: [async ({ page }, use, testInfo) => {
    if (process.env.TOOLSHOP_BROWSER_DIAGNOSTICS !== '1') {
      await use();
      return;
    }

    type DiagnosticEvent = Record<string, string | number | boolean | null>;
    const events: DiagnosticEvent[] = [];
    const issues: DiagnosticEvent[] = [];
    const navigations: DiagnosticEvent[] = [];
    const cartSummaries: DiagnosticEvent[] = [];
    const cartBodyCaptures: Array<Promise<void>> = [];
    let omittedEvents = 0;
    let omittedIssues = 0;
    let omittedNavigations = 0;
    let omittedCartCaptures = 0;
    let consoleErrorCount = 0;
    const record = (event: DiagnosticEvent) => {
      if (events.length < 100) events.push(event);
      else omittedEvents += 1;
      if (event.kind !== 'response' || (typeof event.status === 'number' && event.status >= 400)) {
        if (issues.length < 50) issues.push(event);
        else omittedIssues += 1;
      }
      if (event.kind === 'response' && event.resource === 'document') {
        if (navigations.length < 10) navigations.push(event);
        else omittedNavigations += 1;
      }
    };
    const captureCartBody = async (response: Response, elapsedMs: number) => {
      try {
        const payload: unknown = await response.json();
        const items = payload && typeof payload === 'object' && !Array.isArray(payload)
          ? 'cart_items' in payload ? payload.cart_items
            : 'items' in payload ? payload.items : undefined
          : undefined;
        cartSummaries.push({
          kind: 'cart-body-summary',
          elapsedMs,
          status: response.status(),
          capture: 'complete',
          itemsShape: Array.isArray(items) ? 'array' : 'unrecognized',
          itemCount: Array.isArray(items) ? items.length : null,
        });
      } catch (error) {
        cartSummaries.push({
          kind: 'cart-body-summary',
          elapsedMs,
          status: response.status(),
          capture: 'failed',
          errorKind: errorKind(error instanceof Error ? error.name : ''),
        });
      }
    };
    const startedAt = Date.now();
    const requestDetails = (request: Request) => {
      return {
        resource: request.resourceType(),
        method: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'].includes(request.method())
          ? request.method() : 'other',
        route: routeKind(request.url()),
        redirected: request.redirectedFrom() !== null,
        source: sourceKind(request.url()),
      };
    };
    const onResponse = (response: Response) => {
      const request = response.request();
      const resource = request.resourceType();
      if (!['document', 'script', 'xhr', 'fetch'].includes(resource)) return;
      const contentType = response.headers()['content-type'] ?? '';
      record({
        kind: 'response',
        elapsedMs: Date.now() - startedAt,
        ...requestDetails(request),
        status: response.status(),
        fromServiceWorker: response.fromServiceWorker(),
        content: /json/i.test(contentType) ? 'json'
          : /javascript/i.test(contentType) ? 'javascript'
            : /html/i.test(contentType) ? 'html' : 'other',
      });
      if (routeKind(response.url()) === 'cart-api' && request.method() === 'GET') {
        if (cartBodyCaptures.length < 10) {
          cartBodyCaptures.push(captureCartBody(response, Date.now() - startedAt));
        }
        else omittedCartCaptures += 1;
      }
    };
    const onRequestFailed = (request: Request) => {
      if (!['document', 'script', 'xhr', 'fetch'].includes(request.resourceType())) return;
      record({
        kind: 'request-failed',
        elapsedMs: Date.now() - startedAt,
        ...requestDetails(request),
        failure: networkFailure(request.failure()?.errorText ?? ''),
      });
    };
    const onPageError = (error: Error) => {
      record({
        kind: 'page-error',
        name: errorKind(error.name),
        code: knownErrorCode(error.message),
        messageKind: messageKind(error.message),
      });
    };
    const onConsole = (message: ConsoleMessage) => {
      if (message.type() === 'error') {
        consoleErrorCount += 1;
        const code = knownErrorCode(message.text());
        const category = messageKind(message.text());
        if (code || category !== 'other') record({ kind: 'console-error', code, messageKind: category });
      }
    };

    page.on('response', onResponse);
    page.on('requestfailed', onRequestFailed);
    page.on('pageerror', onPageError);
    page.on('console', onConsole);
    try {
      await use();
    } finally {
      page.off('response', onResponse);
      page.off('requestfailed', onRequestFailed);
      page.off('pageerror', onPageError);
      page.off('console', onConsole);

      await Promise.all(cartBodyCaptures);

      let state: Record<string, string | number | boolean>;
      if (page.isClosed()) {
        state = { capture: 'page-closed' };
      } else {
        try {
          state = await page.evaluate(() => {
            const home = document.querySelector('[data-test="nav-home"]')?.textContent?.trim();
            return {
              capture: 'complete',
              readyState: document.readyState,
              appRootPresent: !!document.querySelector('app-root'),
              loginComponentPresent: !!document.querySelector('app-login'),
              loginFieldPresent: !!document.querySelector('[data-test="email"]'),
              loginHeadingPresent: Array.from(document.querySelectorAll('h1,h2,h3'))
                .some(heading => heading.textContent?.trim() === 'Login'),
              cartProductCount: document.querySelectorAll('[data-test="product-title"]').length,
              homeIsEnglish: home === 'Home',
              homeIsGerman: home === 'Start',
              germanSelected: /\bDE\b/.test(
                document.querySelector('[data-test="language-select"]')?.textContent ?? '',
              ),
            };
          });
        } catch (error) {
          state = { capture: 'failed', errorKind: errorKind(error instanceof Error ? error.name : '') };
        }
      }
      console.log('[browser-diagnostics]', JSON.stringify({
        project: testInfo.project.name,
        file: path.basename(testInfo.file),
        line: testInfo.line,
        retry: testInfo.retry,
        status: testInfo.status,
        finalRoute: routeKind(page.url()),
        finalSource: sourceKind(page.url()),
        state,
        events,
        issues,
        navigations,
        cartSummaries,
        consoleErrorCount,
        omittedEvents,
        omittedIssues,
        omittedNavigations,
        omittedCartCaptures,
      }));
    }
  }, { auto: true }],
});

export { expect };
