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
      <div><dt>Passed</dt><dd>${run.passed}</dd></div>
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

  fs.mkdirSync(outputDirectory, { recursive: true });
  fs.writeFileSync(outputFile, renderDashboard(history.at(-1), createRunUrl(process.env)));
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

module.exports = { renderDashboard };
