const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const reportsDirectory = path.join(root, 'reports');
const runsDirectory = path.join(reportsDirectory, 'runs');
const historyFile = path.join(reportsDirectory, 'history.json');
const csvFile = path.join(reportsDirectory, 'history.csv');
const dashboardFile = path.join(reportsDirectory, 'dashboard.html');
const intervalFromEnvironment = process.env.REGRESSION_INTERVAL_MINUTES;
const dashboardTitle = process.env.REGRESSION_DASHBOARD_TITLE ?? '# Playwright regression test history';
const dashboardTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Berlin',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
  timeZoneName: 'short',
});

const suites = new Map([
  ['smoke', 'toolshop-smoke'],
  ['catalog', 'toolshop-catalog'],
  ['product', 'toolshop-product'],
  ['cart', 'toolshop-cart'],
  ['account', 'toolshop-account'],
  ['registration', 'toolshop-registration'],
  ['purchase', 'toolshop-purchase'],
  ['contact', 'toolshop-contact'],
  ['navigation', 'toolshop-navigation'],
  ['api', 'toolshop-api'],
]);
const routineSuites = [...suites.keys()];

function parseArguments(args) {
  let intervalMinutes = intervalFromEnvironment === undefined
    ? 60
    : Number(intervalFromEnvironment);
  let runOnce = false;
  let selectedSuites = [...routineSuites];

  for (let index = 0; index < args.length; index += 1) {
    const [option, inlineValue] = args[index].split('=', 2);
    const value = inlineValue ?? args[index + 1];

    if (option === '--once') {
      runOnce = true;
      continue;
    }

    if (option === '--interval-minutes') {
      if (inlineValue === undefined) index += 1;
      intervalMinutes = Number(value);
      continue;
    }

    if (option === '--suites') {
      if (inlineValue === undefined) index += 1;
      selectedSuites = value.split(',').map(suite => suite.trim()).filter(Boolean);
      continue;
    }

    throw new Error(`Unknown option: ${args[index]}`);
  }

  if (!Number.isInteger(intervalMinutes) || intervalMinutes < 1) {
    throw new Error('Interval must be a positive whole number of minutes.');
  }

  const unknownSuites = selectedSuites.filter(suite => !suites.has(suite));
  if (unknownSuites.length > 0) {
    throw new Error(`Unknown suite(s): ${unknownSuites.join(', ')}. Use: ${[...suites.keys()].join(', ')}`);
  }
  if (selectedSuites.length === 0) {
    throw new Error('Select at least one suite with --suites.');
  }

  return {
    intervalMinutes,
    runOnce,
    selectedSuites,
    projects: selectedSuites.map(suite => suites.get(suite)),
  };
}

function createRunId(date) {
  return `${date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')}-${process.pid}`;
}

function htmlEscape(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function csvEscape(value) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

function readHistory() {
  if (!fs.existsSync(historyFile)) return [];

  const history = JSON.parse(fs.readFileSync(historyFile, 'utf8'));
  if (!Array.isArray(history)) {
    throw new Error(`${historyFile} must contain a JSON array.`);
  }
  return history;
}

function writeHistory(history) {
  fs.mkdirSync(reportsDirectory, { recursive: true });
  fs.writeFileSync(historyFile, `${JSON.stringify(history, null, 2)}\n`);

  const headers = [
    'run_id',
    'started_at',
    'ended_at',
    'suites',
    'status',
    'total',
    'passed',
    'failed',
    'skipped',
    'exit_code',
    'report_path',
  ];
  const rows = history.map(run => [
    run.runId,
    run.startedAt,
    run.endedAt,
    run.suites.join(','),
    run.status,
    run.total,
    run.passed,
    run.failed,
    run.skipped,
    run.exitCode,
    run.reportPath,
  ]);
  fs.writeFileSync(csvFile, `${[headers, ...rows].map(row => row.map(csvEscape).join(',')).join('\r\n')}\r\n`);

  const tableRows = [...history].reverse().map(run => {
    const reportLink = run.reportPath
      ? `<a href="${htmlEscape(run.reportPath)}">Open report</a>`
      : 'Unavailable';

    return `<tr>
      <td>${htmlEscape(dashboardTimeFormatter.format(new Date(run.startedAt)))}</td>
      <td>${htmlEscape(run.suites.join(', '))}</td>
      <td><span class="status ${htmlEscape(run.status)}">${htmlEscape(run.status)}</span></td>
      <td>${htmlEscape(run.total)}</td>
      <td>${htmlEscape(run.passed)}</td>
      <td>${htmlEscape(run.failed)}</td>
      <td>${htmlEscape(run.skipped)}</td>
      <td>${reportLink}</td>
    </tr>`;
  }).join('\n');

  const emptyRow = '<tr><td colspan="8">No regression runs have been recorded yet.</td></tr>';
  const document = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${htmlEscape(dashboardTitle)}</title>
  <style>
    :root { color-scheme: light dark; font: 16px/1.5 system-ui, sans-serif; }
    body { margin: 0 auto; max-width: 1200px; padding: 2rem; }
    h1 { margin-top: 0; }
    .table-wrap { overflow-x: auto; }
    table { border-collapse: collapse; width: 100%; }
    th, td { border: 1px solid #8886; padding: .6rem .75rem; text-align: left; }
    th { background: #8882; }
    .status { font-weight: 700; text-transform: uppercase; }
    .status.passed { color: #198754; }
    .status.failed, .status.report-error { color: #dc3545; }
    .run-controls { border: 1px solid #8886; border-radius: .5rem; margin: 1.5rem 0; padding: 1rem; }
    .suite-buttons { display: flex; flex-wrap: wrap; gap: .5rem; }
    .persistent-data-note { margin: 1rem 0; }
    button { cursor: pointer; font: inherit; padding: .5rem .75rem; }
    button:disabled { cursor: wait; opacity: .65; }
    #run-status { min-height: 1.5em; }
    footer { margin-top: 1.5rem; opacity: .8; }
  </style>
</head>
<body>
  <main>
    <h1>${htmlEscape(dashboardTitle)}</h1>
    <p>Run data is stored locally. Detailed Playwright HTML reports are archived per run.</p>
    <section class="run-controls" aria-labelledby="run-tests-heading">
      <h2 id="run-tests-heading">Run tests</h2>
      <div class="suite-buttons">
        <button type="button" data-suites="smoke">Run smoke</button>
        <button type="button" data-suites="catalog">Run catalog</button>
        <button type="button" data-suites="product">Run product</button>
        <button type="button" data-suites="cart">Run cart</button>
        <button type="button" data-suites="account">Run account</button>
        <button type="button" data-suites="contact">Run contact</button>
        <button type="button" data-suites="navigation">Run navigation</button>
        <button type="button" data-suites="api">Run API</button>
        <button type="button" data-suites="${[...suites.keys()].join(',')}">Run all Toolshop suites</button>
      </div>
      <p class="persistent-data-note">Account, registration, contact, purchase, and API tests may create persistent demo records. They are included in “Run all” and periodic runs.</p>
      <div class="suite-buttons persistent-data-buttons">
        <button type="button" data-suites="registration">Run registration (creates accounts)</button>
        <button type="button" data-suites="purchase">Run purchase (creates orders)</button>
      </div>
      <p id="run-status" role="status" aria-live="polite"></p>
    </section>
    <p><a href="history.csv">Download CSV history</a></p>
    <div class="table-wrap">
      <table>
        <caption>Runs, newest first</caption>
        <thead><tr>
          <th scope="col">Started (CET/CEST)</th><th scope="col">Suites</th><th scope="col">Status</th>
          <th scope="col">Total</th><th scope="col">Passed</th><th scope="col">Failed</th>
          <th scope="col">Skipped</th><th scope="col">Details</th>
        </tr></thead>
        <tbody>${tableRows || emptyRow}</tbody>
      </table>
    </div>
    <footer>Run buttons require the local dashboard server. Reports may contain page data and are excluded from Git; review them before sharing.</footer>
  </main>
  <script>
    const buttons = [...document.querySelectorAll('[data-suites]')];
    const status = document.querySelector('#run-status');
    let monitoredRunId;

    function setButtonsDisabled(disabled) {
      for (const button of buttons) button.disabled = disabled;
    }

    async function monitorRun(runId) {
      monitoredRunId = runId;
      setButtonsDisabled(true);
      while (monitoredRunId === runId) {
        const response = await fetch('/api/runs/' + encodeURIComponent(runId));
        const run = await response.json();
        if (!response.ok) throw new Error(run.error || 'Unable to read run status.');
        if (run.status !== 'running') {
          status.textContent = run.status === 'passed'
            ? 'Run passed. Refreshing the results…'
            : 'Run failed. Refreshing the results…';
          monitoredRunId = undefined;
          window.setTimeout(() => window.location.reload(), 1000);
          return;
        }
        status.textContent = 'Running ' + run.suites.join(', ') + '…';
        await new Promise(resolve => window.setTimeout(resolve, 1500));
      }
    }

    async function refreshActiveRun() {
      const response = await fetch('/api/status');
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to read dashboard status.');
      if (result.activeRun && !monitoredRunId) {
        void monitorRun(result.activeRun.id).catch(error => {
          status.textContent = error.message;
          monitoredRunId = undefined;
          setButtonsDisabled(false);
        });
      } else if (!result.activeRun && !monitoredRunId) {
        setButtonsDisabled(false);
      }
    }

    async function startRun(button) {
      const suites = button.dataset.suites.split(',');
      setButtonsDisabled(true);
      status.textContent = 'Starting ' + button.textContent + '…';
      try {
        const response = await fetch('/api/runs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ suites }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Unable to start the run.');
        await monitorRun(result.id);
      } catch (error) {
        monitoredRunId = undefined;
        status.textContent = error.message;
        setButtonsDisabled(false);
      }
    }

    if (window.location.protocol === 'file:') {
      status.textContent = 'Start “npm run regression:dashboard” and open its local URL to run suites here.';
      setButtonsDisabled(true);
    } else {
      for (const button of buttons) button.addEventListener('click', () => startRun(button));
      void refreshActiveRun().catch(error => {
        status.textContent = error.message;
      });
      window.setInterval(() => {
        void refreshActiveRun().catch(error => {
          status.textContent = error.message;
        });
      }, 2000);
    }
  </script>
</body>
</html>
`;
  fs.writeFileSync(dashboardFile, document);
}

function readTestCounts(jsonFile) {
  const report = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
  const stats = report.stats;
  if (!stats || !['expected', 'unexpected', 'skipped', 'flaky'].every(key => Number.isFinite(stats[key]))) {
    throw new Error('Playwright JSON report is missing valid test statistics.');
  }

  const passed = stats.expected + stats.flaky;
  const failed = stats.unexpected;
  const skipped = stats.skipped;
  return { passed, failed, skipped, flaky: stats.flaky, total: passed + failed + skipped };
}

async function runRegression(projects) {
  const started = new Date();
  const runId = createRunId(started);
  const runDirectory = path.join(runsDirectory, runId);
  const jsonFile = path.join(runDirectory, 'results.json');
  const htmlReportDirectory = path.join(runDirectory, 'html-report');
  fs.mkdirSync(runDirectory, { recursive: true });

  console.log(`\n[${started.toLocaleString()}] Running: ${projects.join(', ')}`);

  const cliPath = require.resolve('@playwright/test/cli');
  const result = await new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [cliPath, 'test', ...projects.map(project => `--project=${project}`), '--reporter=json,html'],
      {
        cwd: root,
        env: {
          ...process.env,
          PLAYWRIGHT_JSON_OUTPUT_NAME: jsonFile,
          PLAYWRIGHT_HTML_OUTPUT_DIR: htmlReportDirectory,
          PLAYWRIGHT_HTML_OPEN: 'never',
        },
        stdio: 'inherit',
      },
    );

    child.once('error', reject);
    child.once('close', (code, signal) => resolve({ code, signal }));
  });

  const ended = new Date();
  let counts = { passed: 0, failed: 0, skipped: 0, flaky: 0, total: 0 };
  let reportError;
  try {
    counts = readTestCounts(jsonFile);
  } catch (error) {
    reportError = error.message;
    console.error(`Could not read the Playwright JSON report: ${reportError}`);
  }

  const exitCode = result.code ?? 1;
  const status = reportError ? 'report-error' : exitCode === 0 ? 'passed' : 'failed';
  const run = {
    runId,
    startedAt: started.toISOString(),
    endedAt: ended.toISOString(),
    suites: projects.map(project => project.replace('toolshop-', '')),
    ...counts,
    exitCode: reportError ? 1 : exitCode,
    status,
    reportPath: fs.existsSync(path.join(htmlReportDirectory, 'index.html'))
      ? `runs/${runId}/html-report/index.html`
      : '',
  };

  if (result.signal) {
    run.status = 'failed';
    run.exitCode = 1;
    console.error(`Playwright was interrupted by ${result.signal}.`);
  }
  if (reportError) run.error = reportError;

  const history = readHistory();
  history.push(run);
  writeHistory(history);
  console.log(`History dashboard: ${dashboardFile}`);

  return run;
}

function sleep(milliseconds) {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  const intervalMilliseconds = options.intervalMinutes * 60 * 1000;

  if (options.runOnce) {
    const run = await runRegression(options.projects);
    if (run.exitCode !== 0) process.exitCode = run.exitCode;
    return;
  }

  console.log(`Regression runner started. Interval: ${options.intervalMinutes} minute(s). Press Ctrl+C to stop.`);
  let nextStart = Date.now();
  while (true) {
    await sleep(Math.max(0, nextStart - Date.now()));
    await runRegression(options.projects);
    nextStart += intervalMilliseconds;
    if (nextStart < Date.now()) nextStart = Date.now() + intervalMilliseconds;
  }
}

if (require.main === module) {
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}

module.exports = { readHistory, readTestCounts, suites, writeHistory };
