const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const historyFile = path.join(root, 'reports', 'history.json');
const outputDirectory = path.join(root, 'site');
const outputFile = path.join(outputDirectory, 'index.html');

function htmlEscape(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function validateRun(run) {
  if (!run || typeof run !== 'object' || Array.isArray(run)) {
    throw new Error('The latest history entry must be an object.');
  }
  if (typeof run.runId !== 'string' || typeof run.startedAt !== 'string' || typeof run.endedAt !== 'string') {
    throw new Error('The latest history entry is missing its run ID or timestamps.');
  }
  if (!Array.isArray(run.suites) || run.suites.length === 0 || run.suites.some(suite => typeof suite !== 'string')) {
    throw new Error('The latest history entry must contain one or more suite names.');
  }
  if (!['passed', 'failed', 'report-error'].includes(run.status)) {
    throw new Error(`Unsupported run status: ${run.status}`);
  }
  for (const count of ['total', 'passed', 'failed', 'skipped']) {
    if (!Number.isInteger(run[count]) || run[count] < 0) {
      throw new Error(`The latest history entry has an invalid ${count} count.`);
    }
  }
  if (run.flaky !== undefined && (!Number.isInteger(run.flaky) || run.flaky < 0 || run.flaky > run.passed)) {
    throw new Error('The latest history entry has an invalid flaky count.');
  }
  if (Number.isNaN(Date.parse(run.startedAt)) || Number.isNaN(Date.parse(run.endedAt))) {
    throw new Error('The latest history entry contains an invalid timestamp.');
  }
}

function formatTime(value) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZoneName: 'short',
    hourCycle: 'h23',
  }).format(new Date(value));
}

function renderDashboard(run, runUrl) {
  validateRun(run);
  const parsedRunUrl = new URL(runUrl);
  if (parsedRunUrl.protocol !== 'https:') {
    throw new Error('The workflow run URL must use HTTPS.');
  }

  const statusLabel = run.status.replaceAll('-', ' ');
  const suiteList = run.suites.map(htmlEscape).join(', ');
  const flaky = run.flaky ?? 0;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>Playwright test summary</title>
  <style>
    :root { color-scheme: light dark; font: 16px/1.5 system-ui, sans-serif; }
    body { margin: 0 auto; max-width: 900px; padding: 2rem; }
    h1 { margin-top: 0; }
    .status { font-weight: 700; text-transform: uppercase; }
    .passed { color: #198754; }
    .failed, .report-error { color: #dc3545; }
    dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 1rem; }
    dl div { border: 1px solid #8886; border-radius: .5rem; padding: 1rem; }
    dt { opacity: .8; }
    dd { font-size: 1.5rem; font-weight: 700; margin: .25rem 0 0; }
    footer { border-top: 1px solid #8886; margin-top: 2rem; padding-top: 1rem; }
  </style>
</head>
<body>
  <main>
    <h1>Playwright test summary</h1>
    <p class="status ${htmlEscape(run.status)}">${htmlEscape(statusLabel)}</p>
    <dl>
      <div><dt>Total</dt><dd>${run.total}</dd></div>
      <div><dt>Passed without retries</dt><dd>${run.passed - flaky}</dd></div>
      <div><dt>Flaky (passed on retry)</dt><dd>${flaky}</dd></div>
      <div><dt>Failed</dt><dd>${run.failed}</dd></div>
      <div><dt>Skipped</dt><dd>${run.skipped}</dd></div>
    </dl>
    <p><strong>Suites:</strong> ${suiteList}</p>
    <p><strong>Started:</strong> ${htmlEscape(formatTime(run.startedAt))}</p>
    <p><strong>Finished:</strong> ${htmlEscape(formatTime(run.endedAt))}</p>
    <p><a href="${htmlEscape(parsedRunUrl.href)}">View this run in GitHub Actions</a></p>
    <footer>This read-only page publishes summary counts only. Detailed Playwright reports and test data are not published here.</footer>
  </main>
</body>
</html>
`;
}

function buildDiagnostics(report) {
  const tests = [];
  function visit(suite) {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? []) {
        if (!['unexpected', 'flaky'].includes(test.status)) continue;
        const file = spec.file.split(/[\\/]/).at(-1);
        if (!/^[a-z0-9-]+\.spec\.ts$/.test(file)
          || !/^toolshop-[a-z]+$/.test(test.projectName)
          || !Number.isInteger(spec.line) || spec.line < 1) {
          throw new Error('Unexpected test location in the diagnostic report.');
        }
        tests.push({
          project: test.projectName,
          file,
          line: spec.line,
          outcome: test.status,
          attempts: test.results.map(result => {
            const messages = (result.errors ?? []).map(error => error.message ?? '').join('\n');
            const httpStatus = messages.match(/Login rejected \(HTTP (\d{3})\)/)?.[1];
            const failureKind = /Login rejected .*account locked/.test(messages) ? 'account-locked'
              : /Login rejected/.test(messages) ? 'login-rejected'
                : /login form should be ready/i.test(messages) ? 'login-form-unavailable'
                  : /strong password should eventually fill/.test(messages) ? 'password-strength-mismatch'
                    : /File should be empty/.test(messages) ? 'attachment-rejected'
                      : result.status === 'timedOut' ? 'timeout'
                        : messages ? 'assertion-or-application-error' : null;
            if (!['passed', 'failed', 'timedOut', 'skipped', 'interrupted'].includes(result.status)
              || !Number.isInteger(result.retry) || result.retry < 0
              || !Number.isFinite(result.duration) || result.duration < 0) {
              throw new Error('Unexpected test attempt in the diagnostic report.');
            }
            return {
              retry: result.retry,
              status: result.status,
              durationMs: result.duration,
              failureKind,
              ...(httpStatus ? { httpStatus: Number(httpStatus) } : {}),
            };
          }),
        });
      }
    }
    for (const child of suite.suites ?? []) visit(child);
  }
  if (!Array.isArray(report.suites)) throw new Error('The Playwright report must contain suites.');
  for (const suite of report.suites) visit(suite);
  return { schemaVersion: 1, reportAvailable: true, tests };
}

function createRunUrl(environment) {
  const { GITHUB_REPOSITORY: repository, GITHUB_RUN_ID: runId, GITHUB_SERVER_URL: serverUrl } = environment;
  if (!repository || !runId || !serverUrl) {
    throw new Error('GITHUB_REPOSITORY, GITHUB_RUN_ID, and GITHUB_SERVER_URL are required.');
  }
  return new URL(`${repository}/actions/runs/${encodeURIComponent(runId)}`, `${serverUrl}/`).href;
}

function main() {
  if (!fs.existsSync(historyFile)) {
    throw new Error(`Run history was not found at ${historyFile}.`);
  }

  const history = JSON.parse(fs.readFileSync(historyFile, 'utf8'));
  if (!Array.isArray(history) || history.length === 0) {
    throw new Error(`${historyFile} must contain at least one completed run.`);
  }

  const run = history.at(-1);
  const runUrl = createRunUrl(process.env);
  const html = renderDashboard(run, runUrl);
  if (!/^[a-zA-Z0-9-]+$/.test(run.runId)) throw new Error('Invalid run ID in history.');
  const resultsFile = path.join(root, 'reports', 'runs', run.runId, 'results.json');
  let diagnostics;
  if (fs.existsSync(resultsFile)) {
    diagnostics = buildDiagnostics(JSON.parse(fs.readFileSync(resultsFile, 'utf8')));
  } else if (run.status === 'report-error') {
    console.error('The Playwright JSON report is missing; publishing an explicit report-error summary without attempt diagnostics.');
    diagnostics = { schemaVersion: 1, reportAvailable: false, tests: [] };
  } else {
    throw new Error(`Cannot generate diagnostics: the Playwright JSON report is missing at ${resultsFile}.`);
  }
  fs.writeFileSync(path.join(root, 'reports', 'ci-diagnostics.json'), `${JSON.stringify(diagnostics, null, 2)}\n`);
  fs.mkdirSync(outputDirectory, { recursive: true });
  fs.writeFileSync(outputFile, html);
  console.log(`Read-only dashboard generated at ${outputFile}`);
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  }
}

module.exports = { buildDiagnostics, renderDashboard };
