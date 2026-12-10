const assert = require('node:assert/strict');
const test = require('node:test');
const { renderDashboard } = require('./generate-actions-dashboard.cjs');

test('renders an escaped, read-only summary without publishing report paths', () => {
  const html = renderDashboard({
    runId: 'scheduled-1',
    startedAt: '2026-12-10T06:00:00.000Z',
    endedAt: '2026-12-10T06:05:00.000Z',
    suites: ['smoke', '<script>alert(1)</script>'],
    status: 'passed',
    total: 10,
    passed: 9,
    failed: 0,
    skipped: 1,
    reportPath: 'runs/private-report/index.html',
  }, 'https://github.com/owner/repo/actions/runs/123');

  assert.match(html, /Playwright test summary/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /View this run in GitHub Actions/);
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
});
