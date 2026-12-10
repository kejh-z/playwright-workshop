const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildDiagnostics, renderDashboard } = require('./generate-actions-dashboard.cjs');
const { readTestCounts } = require('./regression-runner.cjs');

test('renders an escaped, read-only summary without publishing report paths', () => {
  const html = renderDashboard({
    runId: 'scheduled-1',
    startedAt: '2026-12-10T06:00:00.000Z',
    endedAt: '2026-12-10T06:05:00.000Z',
    suites: ['smoke', '<script>alert(1)</script>'],
    status: 'passed',
    total: 10,
    passed: 9,
    flaky: 2,
    failed: 0,
    skipped: 1,
    reportPath: 'runs/private-report/index.html',
  }, 'https://github.com/owner/repo/actions/runs/123');

  assert.match(html, /Playwright test summary/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /View this run in GitHub Actions/);
  assert.match(html, /<dt>Passed without retries<\/dt><dd>7<\/dd>/);
  assert.match(html, /<dt>Flaky \(passed on retry\)<\/dt><dd>2<\/dd>/);
  assert.doesNotMatch(html, /<script\b|<form\b|<button\b|private-report/);
});

test('rejects invalid counts and non-HTTPS workflow links', () => {
  const run = {
    runId: 'scheduled-1',
    startedAt: '2026-12-10T06:00:00.000Z',
    endedAt: '2026-12-10T06:05:00.000Z',
    suites: ['smoke'],
    status: 'passed',
    total: -1,
    passed: 9,
    failed: 0,
    skipped: 1,
  };

  assert.throws(() => renderDashboard(run, 'https://github.com/owner/repo/actions/runs/123'), /invalid total count/);
  run.total = 10;
  assert.throws(() => renderDashboard(run, 'http://github.com/owner/repo/actions/runs/123'), /must use HTTPS/);
  run.flaky = 10;
  assert.throws(() => renderDashboard(run, 'https://github.com/owner/repo/actions/runs/123'), /invalid flaky count/);
});

test('diagnostics retain failed and flaky attempts without exposing raw report data', () => {
  const result = {
    retry: 0, status: 'failed', duration: 500,
    errors: [{ message: 'Login rejected (HTTP 423): account locked. sensitive-value' }],
    attachments: [{ body: 'sensitive-value', path: 'private-trace.zip' }],
  };
  const diagnostics = buildDiagnostics({ suites: [{
    suites: [{
      specs: [{
        file: '/private/workspace/account.spec.ts', line: 11, title: 'sensitive-value',
        tests: [
          { projectName: 'toolshop-account', status: 'unexpected', results: [result] },
          { projectName: 'toolshop-account', status: 'flaky', results: [
            result, { retry: 1, status: 'passed', duration: 100, errors: [] },
          ] },
          { projectName: 'toolshop-account', status: 'expected', results: [] },
        ],
      }],
    }],
  }] });
  assert.equal(diagnostics.tests.length, 2);
  assert.equal(diagnostics.tests[0].file, 'account.spec.ts');
  assert.equal(diagnostics.tests[0].attempts[0].failureKind, 'account-locked');
  assert.equal(diagnostics.tests[0].attempts[0].httpStatus, 423);
  assert.equal(diagnostics.tests[1].outcome, 'flaky');
  assert.equal(diagnostics.tests[1].attempts[1].failureKind, null);
  assert.doesNotMatch(JSON.stringify(diagnostics), /sensitive-value|private|trace/);
  assert.throws(() => buildDiagnostics({}), /must contain suites/);
});

test('run counts preserve the existing pass total while recording flaky tests separately', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'playwright-counts-'));
  try {
    const file = path.join(directory, 'results.json');
    fs.writeFileSync(file, JSON.stringify({
      stats: { expected: 53, unexpected: 37, flaky: 1, skipped: 0 },
    }));
    assert.deepEqual(readTestCounts(file), {
      passed: 54, failed: 37, flaky: 1, skipped: 0, total: 91,
    });
  } finally {
    fs.rmSync(directory, { recursive: true });
  }
});
