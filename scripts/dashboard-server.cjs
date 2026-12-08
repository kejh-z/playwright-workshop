const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { readHistory, suites, writeHistory } = require('./regression-runner.cjs');

const root = path.resolve(__dirname, '..');
const reportsDirectory = path.join(root, 'reports');
const runsDirectory = path.join(reportsDirectory, 'runs');
const runnerPath = path.join(__dirname, 'regression-runner.cjs');
const hostname = process.env.REGRESSION_DASHBOARD_HOST ?? '127.0.0.1';
const bindHost = process.env.REGRESSION_DASHBOARD_BIND_HOST ?? hostname;
const configuredPort = Number(process.env.REGRESSION_DASHBOARD_PORT ?? 4173);
const expectedHost = `${hostname}:${configuredPort}`;
const origin = `http://${expectedHost}`;
const jobs = new Map();
let activeRunId;

if (!Number.isInteger(configuredPort) || configuredPort < 1 || configuredPort > 65535) {
  throw new Error('REGRESSION_DASHBOARD_PORT must be a valid TCP port.');
}

writeHistory(readHistory());

class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function send(response, statusCode, contentType, body, extraHeaders = {}) {
  response.writeHead(statusCode, {
    'Cache-Control': 'no-store',
    'Content-Type': contentType,
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  response.end(body);
}

function sendJson(response, statusCode, value) {
  send(response, statusCode, 'application/json; charset=utf-8', JSON.stringify(value));
}

function publicJob(job) {
  return {
    id: job.id,
    status: job.status,
    suites: job.suites,
    startedAt: job.startedAt,
    endedAt: job.endedAt,
    exitCode: job.exitCode,
    error: job.error,
  };
}

function rememberJob(job) {
  jobs.set(job.id, job);
  while (jobs.size > 25) {
    const oldestId = jobs.keys().next().value;
    if (oldestId === activeRunId) break;
    jobs.delete(oldestId);
  }
}

function finishJob(job, status, exitCode, error) {
  if (job.status !== 'running') return;
  job.status = status;
  job.exitCode = exitCode;
  job.endedAt = new Date().toISOString();
  if (error) job.error = error;
  if (activeRunId === job.id) activeRunId = undefined;
}

function startRun(suiteNames) {
  const job = {
    id: randomUUID(),
    status: 'running',
    suites: suiteNames,
    startedAt: new Date().toISOString(),
  };
  rememberJob(job);
  activeRunId = job.id;

  const child = spawn(
    process.execPath,
    [runnerPath, '--once', `--suites=${suiteNames.join(',')}`],
    { cwd: root, env: process.env, stdio: 'inherit' },
  );
  job.child = child;

  child.once('error', error => {
    finishJob(job, 'failed', 1, error.message);
    console.error(`Could not start regression run: ${error.message}`);
  });
  child.once('close', (code, signal) => {
    if (signal) {
      finishJob(job, 'failed', 1, `Runner stopped by ${signal}.`);
    } else {
      finishJob(job, code === 0 ? 'passed' : 'failed', code ?? 1);
    }
  });

  return job;
}

async function readJsonBody(request) {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (Buffer.byteLength(body) > 2048) {
      throw new HttpError(413, 'Request body is too large.');
    }
  }

  try {
    return JSON.parse(body);
  } catch {
    throw new HttpError(400, 'Request body must be valid JSON.');
  }
}

function contentType(filePath) {
  const types = {
    '.css': 'text/css; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.ico': 'image/x-icon',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.txt': 'text/plain; charset=utf-8',
    '.wasm': 'application/wasm',
    '.webp': 'image/webp',
    '.woff2': 'font/woff2',
    '.zip': 'application/zip',
  };
  return types[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream';
}

function serveDashboard(response) {
  const dashboardFile = path.join(reportsDirectory, 'dashboard.html');
  if (!fs.existsSync(dashboardFile)) {
    sendJson(response, 404, { error: 'Dashboard has not been generated yet.' });
    return;
  }

  send(response, 200, 'text/html; charset=utf-8', fs.readFileSync(dashboardFile), {
    'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  });
}

function serveCsv(response) {
  const csvFile = path.join(reportsDirectory, 'history.csv');
  send(response, 200, 'text/csv; charset=utf-8', fs.readFileSync(csvFile));
}

function serveRunAsset(response, pathname) {
  let relativePath;
  try {
    relativePath = decodeURIComponent(pathname.slice(1));
  } catch {
    sendJson(response, 400, { error: 'Invalid report path.' });
    return;
  }

  const targetPath = path.resolve(reportsDirectory, relativePath);
  const relativeToRuns = path.relative(runsDirectory, targetPath);
  if (relativeToRuns.startsWith('..') || path.isAbsolute(relativeToRuns)) {
    sendJson(response, 404, { error: 'Report not found.' });
    return;
  }

  let realPath;
  try {
    realPath = fs.realpathSync(targetPath);
  } catch {
    sendJson(response, 404, { error: 'Report not found.' });
    return;
  }
  const realRunsDirectory = fs.realpathSync(runsDirectory);
  const realRelativePath = path.relative(realRunsDirectory, realPath);
  if (realRelativePath.startsWith('..') || path.isAbsolute(realRelativePath)) {
    sendJson(response, 404, { error: 'Report not found.' });
    return;
  }

  const stat = fs.statSync(realPath);
  if (!stat.isFile()) {
    sendJson(response, 404, { error: 'Report not found.' });
    return;
  }
  send(response, 200, contentType(realPath), fs.readFileSync(realPath));
}

function validateSuites(value) {
  if (!Array.isArray(value) || value.length === 0 || value.some(suite => typeof suite !== 'string')) {
    throw new HttpError(400, 'Choose at least one valid suite.');
  }
  const selected = [...new Set(value)];
  const unknown = selected.filter(suite => !suites.has(suite));
  if (unknown.length > 0) {
    throw new HttpError(400, `Unknown suite(s): ${unknown.join(', ')}.`);
  }
  return selected;
}

const server = http.createServer(async (request, response) => {
  if (request.headers.host !== expectedHost) {
    sendJson(response, 403, { error: 'This dashboard is available only through its local address.' });
    return;
  }

  let pathname;
  try {
    pathname = new URL(request.url, origin).pathname;
  } catch {
    sendJson(response, 400, { error: 'Invalid request URL.' });
    return;
  }

  if (request.method === 'GET' && pathname === '/') {
    serveDashboard(response);
    return;
  }
  if (request.method === 'GET' && pathname === '/history.csv') {
    serveCsv(response);
    return;
  }
  if (request.method === 'GET' && pathname.startsWith('/runs/')) {
    serveRunAsset(response, pathname);
    return;
  }
  if (request.method === 'GET' && pathname === '/api/status') {
    const activeJob = activeRunId ? jobs.get(activeRunId) : undefined;
    sendJson(response, 200, { activeRun: activeJob ? publicJob(activeJob) : null });
    return;
  }
  if (request.method === 'GET' && pathname.startsWith('/api/runs/')) {
    const job = jobs.get(pathname.slice('/api/runs/'.length));
    if (!job) {
      sendJson(response, 404, { error: 'Run not found.' });
      return;
    }
    sendJson(response, 200, publicJob(job));
    return;
  }
  if (request.method === 'POST' && pathname === '/api/runs') {
    if (request.headers.origin !== origin) {
      sendJson(response, 403, { error: 'Run requests must originate from this dashboard.' });
      return;
    }
    if (!String(request.headers['content-type'] ?? '').startsWith('application/json')) {
      sendJson(response, 415, { error: 'Content-Type must be application/json.' });
      return;
    }

    try {
      const body = await readJsonBody(request);
      const selectedSuites = validateSuites(body?.suites);
      if (activeRunId) {
        sendJson(response, 409, { error: 'A regression run is already in progress.' });
        return;
      }
      const job = startRun(selectedSuites);
      sendJson(response, 202, publicJob(job));
    } catch (error) {
      sendJson(response, error instanceof HttpError ? error.statusCode : 500, {
        error: error instanceof Error ? error.message : 'Unable to start regression run.',
      });
    }
    return;
  }

  sendJson(response, 404, { error: 'Not found.' });
});

server.listen(configuredPort, bindHost, () => {
  console.log(`Playwright dashboard: ${origin}`);
  console.log('Keep this terminal open while using the run buttons. Press Ctrl+C to stop.');
});

server.on('error', error => {
  console.error(`Dashboard server failed: ${error.message}`);
  process.exitCode = 1;
});

process.on('SIGINT', () => {
  if (activeRunId) jobs.get(activeRunId)?.child?.kill('SIGINT');
  server.close(() => process.exit(0));
});
