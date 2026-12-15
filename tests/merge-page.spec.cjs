const { test, expect, chromium } = require('playwright/test');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const auth = require('../lib/private-app-auth.cjs');
process.env.PRIVATE_APPS_PASSWORD = 'test-long-password-only';
process.env.PRIVATE_APPS_SESSION_SECRET = 'test-session-secret-only-32-characters';
const SHA = 'a'.repeat(40);
const ready = { ok: true, ready: true, pr: 12, prUrl: 'https://github.com/metrix0/imenu/pull/12', headSha: SHA, commits: ['Improve menu'], validation: { ready: true, typecheck: { state: 'success', status: 'completed', url: 'https://github.com/metrix0/imenu/actions/runs/10' } } };
const merged = { ok: true, merged: true, pr: 12, prUrl: ready.prUrl, sha: 'b'.repeat(40) };
const synced = { ok: true, synced: true, commits: [] };
let server, browser, base;
test.beforeAll(async () => {
  server = http.createServer((req, res) => {
    if (req.url === '/lib/private-app-client.js') { res.setHeader('Content-Type', 'application/javascript'); res.end(fs.readFileSync(path.join(__dirname, '../lib/private-app-client.js'))); return; }
    if (req.url === '/merge') { res.setHeader('Content-Type', 'text/html'); res.end(fs.readFileSync(path.join(__dirname, '../merge/index.html'))); return; }
    res.writeHead(404); res.end();
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ executablePath: process.env.MERGE_TEST_CHROMIUM || undefined, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
});
test.afterAll(async () => { await browser?.close(); if (server) await new Promise(resolve => server.close(resolve)); });
async function setup(mock, options = {}) {
  const context = await browser.newContext({ viewport: options.viewport || { width: 1200, height: 900 } });
  const page = await context.newPage();
  const calls = [], errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(token => localStorage.setItem('JOHNVITOR_PRIVATE_SESSION_V1', token), auth.issueSession());
  await page.route('**/.netlify/functions/private-app?action=session', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
  await page.route('**/api/merge', async route => {
    const body = route.request().postDataJSON();
    if (body.action === 'deploy-status') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        ok: true, deployments: {
          main: { state: 'success', sha: merged.sha, url: 'https://www.imenuapp.com.br',
            workflow: { sha: merged.sha, state: 'pending', url: 'https://github.com/metrix0/imenu/actions/runs/13',
              trackedSha: body.deploySha, trackedRun: body.deploySha ? { sha: body.deploySha, state: options.productionState?.() || 'pending', url: 'https://github.com/metrix0/imenu/actions/runs/13' } : null },
            history: [{ sha: merged.sha, state: options.productionState?.() || 'pending', url: 'https://github.com/metrix0/imenu/actions/runs/13' }] },
          preview: { state: 'pending', sha: SHA, url: 'https://github.com/metrix0/imenu/actions/runs/10',
            history: [
              { state: 'pending', sha: SHA, date: '2026-10-16T13:00:00Z', url: 'https://github.com/metrix0/imenu/actions/runs/10' },
              { state: 'success', sha: 'b'.repeat(40), date: '2026-10-16T12:00:00Z', url: 'https://github.com/metrix0/imenu/actions/runs/9' },
              { state: 'failure', sha: 'c'.repeat(40), date: '2026-10-16T11:00:00Z', url: 'https://github.com/metrix0/imenu/actions/runs/8' }
            ] }
        }
      }) });
      return;
    }
    calls.push(body);
    const result = await mock(body, calls);
    if (result === 'abort') { await route.abort('failed'); return; }
    await route.fulfill({ status: result.status || 200, contentType: 'application/json', body: JSON.stringify(result.body || result) });
  });
  await page.goto(`${base}/merge`);
  return { context, page, calls, errors, card: page.locator('[data-id="imenu"]') };
}
const status = { ok: true, commits: ['Improve menu', '<script>Untrusted title</script>'] };
function defaultMock(body) { return body.project === 'engravida' ? synced : status; }

test('loading the page only reads status and keeps commit titles as text', async () => {
  const { context, page, card, calls, errors } = await setup(defaultMock);
  await expect(card.locator('button[data-project="imenu"]')).toHaveText('Validate & merge');
  await expect(card.locator('.commits li')).toHaveCount(2);
  await expect(card.locator('.commits')).toContainText('<script>Untrusted title</script>');
  expect(calls.every(call => call.action === 'status')).toBeTruthy();
  await expect(page.locator('[data-id="engravida"] .badge')).toHaveText('Synced');
  expect(errors).toEqual([]);
  if (process.env.MERGE_SCREENSHOTS) await page.screenshot({ path: `${process.env.MERGE_SCREENSHOTS}/ready.png`, fullPage: true });
  await context.close();
});
test('iMenu displays both deployment statuses without affecting Engravida', async () => {
  const { context, page, card, errors } = await setup(defaultMock);
  await expect(card.locator('.deploy-row')).toHaveCount(2);
  await expect(card.locator('[data-branch="main"] .deploy-state')).toHaveText('Healthy');
  await expect(card.locator('[data-branch="preview"] .deploy-state')).toHaveText('Deploying');
  await expect(card.locator('[data-branch="main"] .deploy-links a').first()).toHaveAttribute('href', 'https://www.imenuapp.com.br/');
  await expect(card.locator('[data-branch="preview"] .deploy-history li')).toHaveCount(3);
  await expect(card.locator('[data-branch="main"] .deploy-history li')).toHaveCount(1);
  await expect(card.locator('.step')).toHaveCount(4);
  await expect(page.locator('[data-id="engravida"] .step')).toHaveCount(3);
  await expect(page.locator("#imenu-preview-summary .deploy-state")).toHaveText("Deploying");
  await expect(page.locator("#imenu-preview-summary .preview-summary-sha")).toHaveText(SHA.slice(0, 7));
  await expect(page.locator("#imenu-preview-summary .preview-summary-link a")).toHaveAttribute("href", "https://github.com/metrix0/imenu/actions/runs/10");
  await expect(page.locator("#imenu-preview-summary .preview-summary-latest")).toHaveText("In progress");
  await expect(page.locator("#imenu-preview-summary .preview-summary-success")).toHaveText("bbbbbbb");
  await expect(page.locator("#imenu-preview-summary .preview-summary-production")).toHaveText("Healthy");
  await expect(page.locator("#imenu-preview-summary .preview-summary-history li")).toHaveCount(3);
  await expect(page.locator("#imenu-preview-summary .preview-summary-updated")).toContainText("auto-refresh every 60s");
  await page.locator("#imenu-preview-refresh").click();
  await expect(page.locator("#imenu-preview-refresh")).toBeEnabled();
  await expect(page.locator('[data-id="engravida"] .deployments')).toHaveCount(0);
  expect(errors).toEqual([]);
  await context.close();
});
test('deployment step follows exact merged commit and updates without another merge', async () => {
  let productionState = 'pending';
  const { context, page, card, calls } = await setup(body => {
    if (body.project === 'engravida') return synced;
    if (body.action === 'validate') return ready;
    if (body.action === 'merge') return merged;
    return status;
  }, { productionState: () => productionState, viewport: { width: 390, height: 844 } });
  await card.locator('button[data-project="imenu"]').click();
  const step = card.locator('.deployment-step');
  await expect(step).toHaveAttribute('data-state', 'active');
  await expect(step).toContainText('Deploying');
  productionState = 'failure';
  await page.locator('#imenu-preview-refresh').click();
  await expect(step).toHaveAttribute('data-state', 'error');
  productionState = 'success';
  await page.locator('#imenu-preview-refresh').click();
  await expect(step).toHaveAttribute('data-state', 'done');
  await expect(step).toContainText('Workflow passed');
  expect(calls.filter(call => call.action === 'merge')).toHaveLength(1);
  if (process.env.MERGE_SCREENSHOTS) await card.screenshot({ path: `${process.env.MERGE_SCREENSHOTS}/deploy.png` });
  await context.close();
});
test('queued → running → passed → merged remains visible after refresh and reload', async () => {
  let validations = 0, hasMerged = false;
  let releaseMerge;
  const mergeGate = new Promise(resolve => { releaseMerge = resolve; });
  const { context, page, card, calls, errors } = await setup(async body => {
    if (body.project === 'engravida') return synced;
    if (body.action === 'status') return hasMerged ? synced : status;
    if (body.action === 'validate') {
      validations++;
      if (validations < 3) return { status: 202, body: { ...ready, ready: false, pending: true, validation: { typecheck: { state: 'pending', status: validations === 1 ? 'queued' : 'in_progress', url: ready.validation.typecheck.url } } } };
      return ready;
    }
    if (body.action === 'merge') { await mergeGate; hasMerged = true; return merged; }
    throw new Error('Unexpected action');
  });
  await card.locator('button[data-project="imenu"]').click();
  await expect(card.getByRole('heading', { name: 'Waiting for the TypeScript check' })).toBeVisible();
  await expect(card.locator('button[data-project="imenu"]')).toBeDisabled();
  await expect(card.locator('.step').nth(0)).toHaveAttribute('data-state', 'active');
  await expect(card.getByRole('heading', { name: 'TypeScript check is running' })).toBeVisible({ timeout: 6000 });
  expect(calls.filter(call => call.action === 'merge')).toHaveLength(0);
  await expect(card.getByRole('heading', { name: 'Validation passed · merging' })).toBeVisible({ timeout: 6000 });
  await expect(card.locator('.step').nth(0)).toHaveAttribute('data-state', 'done');
  releaseMerge();
  await expect(card.getByRole('heading', { name: 'Merged successfully' })).toBeVisible();
  await expect(card.locator('button[data-project="imenu"]')).toHaveText('Merged successfully ✓');
  await expect(card.locator('.commits li')).toHaveCount(0);
  expect(calls.filter(call => call.action === 'merge')).toEqual([expect.objectContaining({ pr: 12, headSha: SHA })]);
  expect(errors).toEqual([]);
  if (process.env.MERGE_SCREENSHOTS) await page.screenshot({ path: `${process.env.MERGE_SCREENSHOTS}/merged.png`, fullPage: true });
  await page.reload();
  await expect(card.getByRole('heading', { name: 'Merged successfully' })).toBeVisible();
  expect(calls.filter(call => call.action === 'merge')).toHaveLength(1);
  await context.close();
});
test('Stop during TypeScript validation prevents merging and allows a fresh attempt', async () => {
  let allowReady = false;
  const { context, page, card, calls, errors } = await setup(body => {
    if (body.project === 'engravida') return synced;
    if (body.action === 'validate') return allowReady ? ready : {
      status: 202, body: { ...ready, ready: false, pending: true,
        validation: { typecheck: { state: 'pending', status: 'in_progress', url: ready.validation.typecheck.url } } }
    };
    if (body.action === 'merge') return merged;
    return defaultMock(body);
  });
  const mergeButton = card.locator('button[data-project="imenu"]');
  await mergeButton.click();
  await expect(card.getByRole('heading', { name: 'TypeScript check is running' })).toBeVisible();
  const stopButton = card.locator('.stop-validation');
  await expect(stopButton).toBeVisible();
  await stopButton.click();
  await expect(card.getByRole('heading', { name: 'Validation stopped' })).toBeVisible();
  await expect(mergeButton).toHaveText('Restart validation & merge');
  await expect(mergeButton).toBeEnabled();
  await expect(stopButton).toBeHidden();
  const validationsAtStop = calls.filter(call => call.action === 'validate').length;
  await page.waitForTimeout(3500);
  expect(calls.filter(call => call.action === 'validate')).toHaveLength(validationsAtStop);
  expect(calls.filter(call => call.action === 'merge')).toHaveLength(0);
  allowReady = true;
  await mergeButton.click();
  await expect(card.getByRole('heading', { name: 'Merged successfully' })).toBeVisible();
  expect(calls.filter(call => call.action === 'merge')).toHaveLength(1);
  expect(errors).toEqual([]);
  await context.close();
});

test('validation failure stays inline, preserves errors, and sends no merge', async () => {
  const { context, page, card, calls } = await setup(body => body.action === 'validate'
    ? { status: 409, body: { ok: false, error: 'TypeScript validation failed.', pr: 12, prUrl: ready.prUrl, validation: { typecheck: { state: 'failure', failedStep: 'Browser E2E — checkout', passedSteps: ['Typecheck', 'Build'], error: 'Failed step: Browser E2E — checkout\n\nLog excerpt:\nTimeoutError: Waiting failed: 15000ms exceeded', url: ready.validation.typecheck.url } } } }
    : defaultMock(body));
  await card.locator('button[data-project="imenu"]').click();
  await expect(card.getByRole('heading', { name: 'Validation did not pass · not merged' })).toBeVisible();
  await expect(card.locator('.outcome')).toContainText('Browser E2E — checkout');
  await expect(card.locator('.outcome')).toContainText('TypeScript passed');
  await expect(card.locator('pre')).toContainText('TimeoutError: Waiting failed');
  await expect(card.getByRole('link', { name: 'GitHub Actions check' })).toHaveAttribute('href', ready.validation.typecheck.url);
  await page.waitForTimeout(1500);
  await expect(card.locator('.badge')).toHaveText('Not merged');
  expect(calls.filter(call => call.action === 'merge')).toHaveLength(0);
  if (process.env.MERGE_SCREENSHOTS) await page.screenshot({ path: `${process.env.MERGE_SCREENSHOTS}/failed.png`, fullPage: true });
  await context.close();
});
test('merge conflicts stop validation with a useful error and PR link', async () => {
  const { context, card, calls } = await setup(body => body.action === 'validate'
    ? { status: 409, body: { ok: false, code: 'merge_conflict', pr: 12, prUrl: ready.prUrl, error: 'GitHub reports merge conflicts between this snapshot and main.' } }
    : defaultMock(body));
  await card.locator('button[data-project="imenu"]').click();
  await expect(card.getByRole('heading', { name: 'Merge conflicts · not merged' })).toBeVisible();
  await expect(card.locator('.outcome')).toContainText('merge conflicts');
  await expect(card.getByRole('link', { name: 'Pull request #12' })).toHaveAttribute('href', ready.prUrl);
  expect(calls.filter(call => call.action === 'merge')).toHaveLength(0);
  await context.close();
});
test('preview changes after validation are clearly not merged', async () => {
  const { context, card, calls } = await setup(body => {
    if (body.action === 'validate') return ready;
    if (body.action === 'merge') return { status: 409, body: { ok: false, code: 'preview_changed', error: 'Preview changed', commits: ['A newer change'] } };
    return defaultMock(body);
  });
  await card.locator('button[data-project="imenu"]').click();
  await expect(card.locator('.outcome')).toContainText('Preview changed after validation');
  await expect(card.locator('button[data-project="imenu"]')).toHaveText('Retry validation & merge');
  await expect(card.locator('.commits')).toContainText('A newer change');
  expect(calls.filter(call => call.action === 'merge')).toHaveLength(1);
  await context.close();
});
test('lost response checks the existing PR and confirms success without retrying merge', async () => {
  const { context, card, calls } = await setup(body => {
    if (body.action === 'validate') return ready;
    if (body.action === 'merge') return 'abort';
    if (body.action === 'result') return merged;
    return defaultMock(body);
  });
  await card.locator('button[data-project="imenu"]').click();
  await expect(card.getByRole('heading', { name: 'Merged successfully' })).toBeVisible();
  expect(calls.filter(call => call.action === 'merge')).toHaveLength(1);
  expect(calls.filter(call => call.action === 'result')).toHaveLength(1);
  await expect(card.locator('button[data-project="imenu"]')).toHaveText('Merge new changes');
  await expect(card.locator('.outcome')).toContainText('New preview changes');
  await context.close();
});
test('unconfirmed result stays honest and Check result only reads GitHub', async () => {
  let confirm = false;
  const { context, page, card, calls } = await setup(body => {
    if (body.action === 'validate') return ready;
    if (body.action === 'merge') return { status: 500, body: { ok: false, uncertain: true, pr: 12, error: 'Lost connection' } };
    if (body.action === 'result') return confirm ? merged : { ok: true, merged: false, closed: false, pr: 12 };
    return defaultMock(body);
  });
  await card.locator('button[data-project="imenu"]').click();
  await expect(card.getByRole('heading', { name: 'Merge result not confirmed' })).toBeVisible({ timeout: 14000 });
  await expect(card.locator('button[data-project="imenu"]')).toHaveText('Check merge result');
  expect(calls.filter(call => call.action === 'merge')).toHaveLength(1);
  if (process.env.MERGE_SCREENSHOTS) await page.screenshot({ path: `${process.env.MERGE_SCREENSHOTS}/unconfirmed.png`, fullPage: true });
  confirm = true;
  await card.locator('button[data-project="imenu"]').click();
  await expect(card.getByRole('heading', { name: 'Merged successfully' })).toBeVisible();
  expect(calls.filter(call => call.action === 'merge')).toHaveLength(1);
  await context.close();
});
test('reload during a merge recovers through a read-only result check', async () => {
  const { context, page, card, calls } = await setup(body => body.action === 'result' ? merged : defaultMock(body));
  await page.evaluate(() => sessionStorage.setItem('MERGE_RESULT_imenu', JSON.stringify({ phase: 'uncertain', pr: 12, prUrl: 'https://github.com/metrix0/imenu/pull/12' })));
  await page.reload();
  await expect(card.getByRole('heading', { name: 'Merged successfully' })).toBeVisible();
  expect(calls.filter(call => ['merge', 'validate'].includes(call.action))).toHaveLength(0);
  await context.close();
});
test('closed PR is confirmed as not merged', async () => {
  const { context, card } = await setup(body => {
    if (body.action === 'validate') return ready;
    if (body.action === 'merge') return 'abort';
    if (body.action === 'result') return { ok: true, merged: false, closed: true, pr: 12 };
    return defaultMock(body);
  });
  await card.locator('button[data-project="imenu"]').click();
  await expect(card.locator('.outcome')).toContainText('closed without merging');
  await expect(card.locator('.badge')).toHaveText('Not merged');
  await context.close();
});
test('loading error offers a read-only retry, not a merge', async () => {
  let fail = true;
  const { context, card, calls } = await setup(body => body.project === 'imenu' && fail ? { status: 500, body: { ok: false, error: 'GitHub unavailable' } } : defaultMock(body));
  await expect(card.locator('button[data-project="imenu"]')).toHaveText('Retry loading changes');
  fail = false;
  await card.locator('button[data-project="imenu"]').click();
  await expect(card.locator('button[data-project="imenu"]')).toHaveText('Validate & merge');
  expect(calls.every(call => call.action === 'status')).toBeTruthy();
  await context.close();
});
test('projects operate independently and the mobile page has no horizontal overflow', async () => {
  const { context, page, card, calls, errors } = await setup(body => body.action === 'validate'
    ? { status: 202, body: { ...ready, ready: false, pending: true } }
    : status, { viewport: { width: 390, height: 844 } });
  await card.locator('button[data-project="imenu"]').click();
  await expect(card.locator('button[data-project="imenu"]')).toBeDisabled();
  await expect(page.locator('button[data-project="engravida"]')).toBeEnabled();
  await page.locator('button[data-project="engravida"]').click();
  await expect.poll(() => calls.filter(call => call.action === 'validate').length).toBe(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  expect(errors).toEqual([]);
  if (process.env.MERGE_SCREENSHOTS) await page.screenshot({ path: `${process.env.MERGE_SCREENSHOTS}/mobile.png`, fullPage: true });
  await context.close();
});

test('browser drives the actual function from validation to confirmed squash merge', async () => {
  const { handler } = require('../netlify/functions/merge.js');
  const originalFetch = global.fetch;
  const originalToken = process.env.GITHUB_MERGE_TOKEN;
  const githubCalls = [];
  let checks = 0, didMerge = false, context;
  process.env.GITHUB_MERGE_TOKEN = 'test-token';
  global.fetch = async (url, options = {}) => {
    const parsed = new URL(url);
    const route = parsed.pathname.replace('/repos/metrix0/imenu', '');
    githubCalls.push({ route, method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null });
    const pr = { number: 12, state: 'open', merged: false, html_url: ready.prUrl, head: { ref: 'preview', sha: SHA, repo: { full_name: 'metrix0/imenu' } }, base: { ref: 'main' } };
    if (route === '/branches/preview') return Response.json({ commit: { sha: SHA } });
    if (route === '/compare/main...preview' || route === `/compare/main...${SHA}`) return Response.json({ ahead_by: didMerge ? 0 : 1, files: didMerge ? [] : [{ filename: 'menu.ts' }], commits: [{ sha: SHA, commit: { message: 'Improve menu' } }] });
    if (route === '/pulls') return Response.json([{ ...pr, head: { ...pr.head, ref: 'merge-snapshot-' + SHA } }]);
    if (route === '/pulls/12') return Response.json({ ...pr, head: { ...pr.head, ref: 'merge-snapshot-' + SHA } });
    if (route === `/commits/${SHA}/check-runs`) return Response.json({ check_runs: [{ id: 10, name: 'merge-typecheck', status: ++checks === 1 ? 'in_progress' : 'completed', conclusion: checks === 1 ? null : 'success' }] });
    if (route === '/pulls/12/merge') { didMerge = true; return Response.json({ merged: true, sha: merged.sha }); }
    throw new Error(`Unexpected GitHub call: ${route}`);
  };
  try {
    const state = await setup(async body => {
      if (body.project === 'engravida') return synced;
      const result = await handler({ httpMethod: 'POST', headers: { host: 'example.test', authorization: 'Bearer ' + auth.issueSession() }, body: JSON.stringify(body) });
      return { status: result.statusCode, body: JSON.parse(result.body) };
    });
    context = state.context;
    await state.card.locator('button[data-project="imenu"]').click();
    await expect(state.card.getByRole('heading', { name: 'TypeScript check is running' })).toBeVisible();
    await expect(state.card.getByRole('heading', { name: 'Merged successfully' })).toBeVisible({ timeout: 7000 });
    await expect(state.card.locator('button[data-project="imenu"]')).toHaveText('Merged successfully ✓');
    expect(githubCalls.filter(call => call.method === 'PUT')).toEqual([expect.objectContaining({ route: '/pulls/12/merge', method: 'PUT', body: expect.objectContaining({ merge_method: 'squash', sha: SHA, commit_message: expect.stringContaining('[merge-snapshot:') }) })]);
    expect(state.errors).toEqual([]);
  } finally {
    await context?.close(); global.fetch = originalFetch;
    if (originalToken === undefined) delete process.env.GITHUB_MERGE_TOKEN; else process.env.GITHUB_MERGE_TOKEN = originalToken;
  }
});
