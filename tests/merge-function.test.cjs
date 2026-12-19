const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { handler } = require('../netlify/functions/merge.js');
const auth = require('../lib/private-app-auth.cjs');
process.env.PRIVATE_APPS_PASSWORD = 'test-long-password-only';
process.env.PRIVATE_APPS_SESSION_SECRET = 'test-session-secret-only-32-characters';
const SHA = 'a'.repeat(40);
const PR = { number: 12, state: 'open', merged: false, html_url: 'https://github.com/metrix0/imenu/pull/12', head: { ref: 'preview', sha: SHA, repo: { full_name: 'metrix0/imenu' } }, base: { ref: 'main' } };
const SNAPSHOT_PR = { ...PR, head: { ...PR.head, ref: "merge-snapshot-" + SHA } };
const comparison = { ahead_by: 2, files: [{ filename: 'app.ts' }], commits: [{ sha: SHA, commit: { message: 'Fix menu\n\nDetails' } }] };
const check = { id: 10, name: 'merge-typecheck', status: 'completed', conclusion: 'success', html_url: 'https://github.com/metrix0/imenu/actions/runs/10' };
const originalFetch = global.fetch;
const originalToken = process.env.GITHUB_MERGE_TOKEN;
const originalLog = console.error;
afterEach(() => { global.fetch = originalFetch; console.error = originalLog; if (originalToken === undefined) delete process.env.GITHUB_MERGE_TOKEN; else process.env.GITHUB_MERGE_TOKEN = originalToken; });
function setup(overrides = {}) {
  process.env.GITHUB_MERGE_TOKEN = 'test-token';
  console.error = () => {};
  const calls = [];
  global.fetch = async (url, options = {}) => {
    const path = new URL(url).pathname.replace('/repos/metrix0/imenu', '');
    const method = options.method || 'GET';
    calls.push({ path, method, body: options.body ? JSON.parse(options.body) : null });
    if (path === '/api/health' && !overrides[path]) return Response.json({ ok: true });
    if (overrides[path]) return overrides[path](options, calls);
    if (path === '/compare/main...preview' || path === `/compare/main...${SHA}`) return Response.json(comparison);
    if (path === '/branches/preview') return Response.json({ commit: { sha: SHA } });
    if (path === '/branches/main') return Response.json({ commit: { sha: 'b'.repeat(40) } });
    if (path === '/pulls') return Response.json(method === 'POST' ? SNAPSHOT_PR : [SNAPSHOT_PR]);
    if (path === '/git/refs') return Response.json({ ref: 'refs/heads/merge-snapshot-' + SHA });
    if (method === 'DELETE' && path === '/git/refs/heads/merge-snapshot-' + SHA) return new Response(null, { status: 204 });
    if (path === '/pulls/12') return Response.json(PR);
    if (path === `/commits/${SHA}/check-runs`) return Response.json({ check_runs: [check] });
    if (path === '/pulls/12/merge') return Response.json({ merged: true, sha: 'b'.repeat(40) });
    if (path === '/actions/runs') return Response.json({ workflow_runs: [] });
    throw new Error(`Unexpected request: ${method} ${path}`);
  };
  return calls;
}
async function run(action, extra = {}) {
  const { password, ...rest } = extra;
  const response = await handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + (password === 'wrong' ? 'invalid' : auth.issueSession()) }, body: JSON.stringify({ project: 'imenu', ...(action ? { action } : {}), ...rest }) });
  return { status: response.statusCode, ...JSON.parse(response.body) };
}
function noMerge(calls) { assert.equal(calls.filter(call => call.method === 'PUT').length, 0); }

test('status only compares branches: no PR creation or validation', async () => {
  const calls = setup();
  const data = await run('status');
  assert.deepEqual(data.commits, ['Fix menu']);
  assert.equal(data.status, 200);
  assert.deepEqual(calls.map(call => call.path), ['/compare/main...preview']);
});

function reconciledComparison() {
  const main = 'b'.repeat(40);
  const reconciliation = 'Reconcile remote preview snapshot with accepted local commits';
  const commit = (sha, message, ...parents) => ({
    sha, commit: { message }, parents: parents.map(sha => ({ sha }))
  });
  const old = [];
  for (let i = 1; i <= 38; i++) {
    const sha = i.toString(16).padStart(40, '0');
    const parent = old.at(-1)?.sha || main;
    old.push([21, 38].includes(i)
      ? commit(sha, reconciliation, parent, main)
      : commit(sha, 'Already delivered ' + i, parent));
  }
  const snapshot = old.at(-1).sha;
  const pendingTitles = [
    'Reconcile verified preview resets during publication',
    'Remove repeat suppression from critical monitoring alarms',
    'Resolve order notification recipients using verified WhatsApp contacts',
    'Clarify complement group deletion scope'
  ];
  const pending = [];
  for (const [i, title] of pendingTitles.entries()) {
    pending.push(commit((i + 39).toString(16).padStart(40, '0'), title, pending.at(-1)?.sha || snapshot));
  }
  const reconciled = commit(SHA, reconciliation, pending.at(-1).sha, main);
  return {
    pendingTitles,
    data: {
      ...comparison,
      ahead_by: 43,
      base_commit: { sha: main, commit: { message: `Preview (#517)\n\n[merge-snapshot:${snapshot}]` } },
      commits: [...old, ...pending, reconciled]
    }
  };
}

test('reconnected squash history reports only four pending changes out of 43 commits', async () => {
  const { data, pendingTitles } = reconciledComparison();
  const calls = setup({ '/compare/main...preview': () => Response.json(data) });
  assert.deepEqual((await run('status')).commits, pendingTitles);
  assert.deepEqual(calls.map(call => call.path), ['/compare/main...preview']);
});

test('validation and squash message use the pending task titles without modifying the snapshot', async () => {
  const { data, pendingTitles } = reconciledComparison();
  const calls = setup({
    [`/compare/main...${SHA}`]: () => Response.json(data),
    '/pulls/12': () => Response.json(SNAPSHOT_PR)
  });
  assert.deepEqual((await run('validate', { pr: 12 })).commits, pendingTitles);
  const merged = await run('merge', { pr: 12, headSha: SHA });
  assert.deepEqual(merged.commits, pendingTitles);
  const put = calls.find(call => call.method === 'PUT');
  assert.equal(put.body.sha, SHA);
  assert.equal(put.body.commit_message, pendingTitles.map(title => '* ' + title).join('\n') + `\n\n[merge-snapshot:${SHA}]`);
});

test('a reset preview with fresh commits still reports its changes', async () => {
  const { data } = reconciledComparison();
  setup({ '/compare/main...preview': () => Response.json({ ...data, ...comparison }) });
  assert.deepEqual((await run('status')).commits, ['Fix menu']);
});

test('a truncated comparison uses the last delivered snapshot to find new work', async () => {
  const { data, pendingTitles } = reconciledComparison();
  const snapshot = data.commits[37].sha;
  const main = data.base_commit.sha;
  setup({
    '/compare/main...preview': () => Response.json({
      ...data, total_commits: 300, commits: data.commits.slice(0, 20),
      merge_base_commit: { sha: main }
    }),
    [`/compare/${snapshot}...preview`]: () => Response.json({
      status: 'ahead', commits: [data.base_commit, ...data.commits.slice(38)]
    })
  });
  assert.deepEqual((await run('status')).commits, pendingTitles);
});

test('VPS statuses use production health and last five preview workflow runs', async () => {
  const calls = setup({
    '/branches/preview': () => Response.json({ commit: { sha: SHA } }),
    '/actions/runs': () => Response.json({ workflow_runs: [
      { path: '.github/workflows/validate-build.yml', head_sha: SHA, created_at: '2026-10-16T14:00:00Z' },
      { path: '.github/workflows/deploy-vps-preview.yml', head_sha: SHA, status: 'completed', conclusion: 'success', created_at: '2026-10-16T13:00:00Z', html_url: 'https://github.com/metrix0/imenu/actions/runs/12' },
      { path: '.github/workflows/deploy-vps-preview.yml', head_sha: 'b'.repeat(40), status: 'completed', conclusion: 'failure', created_at: '2026-10-16T12:00:00Z' },
      { path: '.github/workflows/deploy-vps-preview.yml', head_sha: 'c'.repeat(40), status: 'completed', conclusion: 'success', created_at: '2026-10-16T11:00:00Z' },
      { path: '.github/workflows/deploy-vps-preview.yml', head_sha: 'd'.repeat(40), status: 'completed', conclusion: 'success', created_at: '2026-10-16T10:00:00Z' }
    ] })
  });
  const data = await run('deploy-status');
  assert.equal(data.ok, true);
  assert.equal(data.deployments.main.state, 'success');
  assert.equal(data.deployments.main.sha, 'b'.repeat(40));
  assert.deepEqual(data.deployments.main.history, []);
  assert.equal(data.deployments.preview.state, 'success');
  assert.equal(data.deployments.preview.sha, SHA);
  assert.equal(data.deployments.preview.history.length, 4);
  assert.deepEqual(data.deployments.preview.history.map(x => x.state), ['success', 'failure', 'success', 'success']);
  assert.equal(data.deployments.preview.url, 'https://github.com/metrix0/imenu/actions/runs/12');
  assert.deepEqual(calls.map(x => x.path), ['/branches/preview', '/actions/runs', '/api/health', '/branches/main', '/actions/runs']);
  noMerge(calls);
});
test('production workflow tracks merged SHA independently of live health', async () => {
  const sha = 'b'.repeat(40);
  const calls = setup({
    '/actions/runs': () => Response.json({ workflow_runs: [
      { path: '.github/workflows/deploy-vps-production.yml', head_sha: SHA, status: 'completed', conclusion: 'success', created_at: '2026-10-16T14:00:00Z' },
      { path: '.github/workflows/deploy-vps-production.yml', head_sha: sha, status: 'in_progress', created_at: '2026-10-16T13:00:00Z' }
    ] })
  });
  const data = await run('deploy-status', { deploySha: sha });
  assert.equal(data.deployments.main.state, 'success');
  assert.equal(data.deployments.main.workflow.trackedRun.state, 'pending');
  assert.equal(data.deployments.main.workflow.trackedRun.sha, sha);
  assert.equal(data.deployments.main.history.length, 2);
  assert.ok(calls.every(call => call.method === 'GET'));
});
test('old preview workflow runs are not presented as current deployment', async () => {
  setup({
    '/branches/preview': () => Response.json({ commit: { sha: SHA } }),
    '/actions/runs': () => Response.json({ workflow_runs: [
      { path: '.github/workflows/deploy-vps-preview.yml', head_sha: 'b'.repeat(40), status: 'completed', conclusion: 'success', created_at: '2026-10-16T10:00:00Z' }
    ] })
  });
  const data = await run('deploy-status');
  assert.equal(data.deployments.preview.state, 'not_deployed');
  assert.equal(data.deployments.preview.history.length, 1);
});
test('unreachable production health does not count as a failed deployment', async () => {
  setup({
    '/branches/preview': () => Response.json({ commit: { sha: SHA } }),
    '/actions/runs': () => Response.json({ workflow_runs: [] }),
    '/api/health': () => { throw new Error('Unreachable'); }
  });
  const data = await run('deploy-status');
  assert.equal(data.deployments.main.state, 'unknown');
  assert.equal(data.deployments.preview.state, 'unknown');
});
test('authentication failure makes no GitHub calls', async () => {
  const calls = setup();
  assert.equal((await run('validate', { password: 'wrong' })).status, 401);
  assert.equal(calls.length, 0);
});
test('synced preview does not create a PR or merge', async () => {
  const calls = setup({ [`/compare/main...${SHA}`]: () => Response.json({ ...comparison, files: [] }) });
  assert.equal((await run('validate')).synced, true);
  assert.equal(calls.length, 2);
});
test('validation success returns the exact head and never merges', async () => {
  const calls = setup();
  const data = await run('validate');
  assert.equal(data.ready, true); assert.equal(data.headSha, SHA); assert.equal(data.validation.typecheck.state, 'success');
  noMerge(calls);
});
test('pending validation exposes queued/running state without merging', async () => {
  const calls = setup({ [`/commits/${SHA}/check-runs`]: () => Response.json({ check_runs: [{ ...check, status: 'in_progress', conclusion: null }] }) });
  const data = await run('validate');
  assert.equal(data.status, 202); assert.equal(data.pending, true); assert.equal(data.validation.typecheck.status, 'in_progress');
  noMerge(calls);
});
test('dirty snapshot PR reports merge conflicts instead of waiting for a check', async () => {
  const calls = setup({
    '/pulls/12': () => Response.json({ ...SNAPSHOT_PR, mergeable: false, mergeable_state: 'dirty' })
  });
  const data = await run('validate', { pr: 12 });
  assert.equal(data.status, 409);
  assert.equal(data.code, 'merge_conflict');
  assert.match(data.error, /merge conflicts/);
  assert.equal(calls.some(call => call.path.includes('/check-runs')), false);
  noMerge(calls);
});
test('failed validation retains source locations and errors', async () => {
  const calls = setup({
    [`/commits/${SHA}/check-runs`]: () => Response.json({ check_runs: [{ ...check, conclusion: 'failure' }] }),
    '/check-runs/10/annotations': () => Response.json([{ path: 'menu.ts', start_line: 4, message: 'TS2322: Type mismatch' }])
  });
  const data = await run('validate');
  assert.equal(data.status, 409); assert.match(data.error, /menu.ts:4\nTS2322/);
  noMerge(calls);
});

test('typecheck reports only the failed step, not expected Jest or PostgreSQL errors', async () => {
  const calls = setup({
    [`/commits/${SHA}/check-runs`]: () => Response.json({ check_runs: [{
      ...check, id: 99, conclusion: 'failure',
      details_url: 'https://github.com/metrix0/imenu/actions/runs/77/job/99'
    }] }),
    '/actions/jobs/99': () => Response.json({ steps: [
      { name: 'Critical-flow, payment and PostgreSQL regression tests', conclusion: 'success',
        started_at: '2026-11-10T15:19:00Z', completed_at: '2026-11-10T15:19:09Z' },
      { name: 'Typecheck', conclusion: 'failure',
        started_at: '2026-11-10T15:19:10Z', completed_at: '2026-11-10T15:19:13Z' },
      { name: 'Stop containers', conclusion: 'success',
        started_at: '2026-11-10T15:19:14Z', completed_at: '2026-11-10T15:19:20Z' }
    ] }),
    '/actions/jobs/99/logs': () => new Response([
      '2026-11-10T15:19:04.100Z [MENU_DARK_THEME] Error: Denied',
      '2026-11-10T15:19:08.200Z ERROR: new row violates ia_vendas_credit_purchases_price_cents_check',
      '2026-11-10T15:19:10.100Z ##[group]Run npx tsc --noEmit',
      "2026-11-10T15:19:13.200Z ##[error]app/(extra)/dev/analytics/page.tsx(36,25): error TS2339: Property 'setTimeout' does not exist on type 'never'.",
      '2026-11-10T15:19:13.290Z ##[error]Process completed with exit code 2.',
      '2026-11-10T15:19:15.100Z ERROR: new row violates ia_vendas_credit_purchases_price_cents_check'
    ].join('\n')),
    '/check-runs/99/annotations': () => Response.json([
      { path: '.github', start_line: 18, message: 'Process completed with exit code 2.' }
    ])
  });
  const data = await run('validate');
  assert.equal(data.status, 409);
  assert.match(data.error, /Failed step: Typecheck/);
  assert.match(data.error, /analytics\/page\.tsx\(36,25\): error TS2339/);
  assert.doesNotMatch(data.error, /MENU_DARK_THEME|ia_vendas_credit_purchases|Process completed with exit code/);
  noMerge(calls);
});

test('Jest failure diagnostics omit expected console errors within the failed step', async () => {
  const calls = setup({
    [`/commits/${SHA}/check-runs`]: () => Response.json({ check_runs: [{
      ...check, id: 99, conclusion: 'failure',
      details_url: 'https://github.com/metrix0/imenu/actions/runs/77/job/99'
    }] }),
    '/actions/jobs/99': () => Response.json({ steps: [
      { name: 'Critical-flow, payment and PostgreSQL regression tests', conclusion: 'failure',
        started_at: '2026-11-10T14:54:46Z', completed_at: '2026-11-10T14:55:04Z' }
    ] }),
    '/actions/jobs/99/logs': () => new Response([
      '2026-11-10T14:54:46.100Z ##[group]Run npx jest --runInBand',
      '2026-11-10T14:54:50.000Z [MENU_DARK_THEME] Error: Denied',
      '2026-11-10T14:54:51.000Z ERROR: price_cents_check expected violation',
      '2026-11-10T14:55:02.900Z FAIL lib/ia-vendas/__tests__/checkout-ui.test.tsx',
      '2026-11-10T14:55:02.901Z   ● Assistant free limit displays reset date',
      '2026-11-10T14:55:02.902Z     Expected: reset date',
      '2026-11-10T14:55:02.903Z     Received: no reset date',
      '2026-11-10T14:55:04.400Z Test Suites: 1 failed, 124 passed'
    ].join('\n')),
    '/check-runs/99/annotations': () => Response.json([])
  });
  const data = await run('validate');
  assert.equal(data.status, 409);
  assert.match(data.error, /FAIL .*checkout-ui\.test\.tsx/);
  assert.match(data.error, /Expected: reset date/);
  assert.match(data.error, /Received: no reset date/);
  assert.doesNotMatch(data.error, /MENU_DARK_THEME|price_cents_check/);
  noMerge(calls);
});

test('failed E2E job shows failing step and diagnostic log after TypeScript passed', async () => {
  const calls = setup({
    [`/commits/${SHA}/check-runs`]: () => Response.json({ check_runs: [{ ...check, id: 99, conclusion: 'failure', details_url: 'https://github.com/metrix0/imenu/actions/runs/77/job/99' }] }),
    '/actions/jobs/99': () => Response.json({ steps: [
      { name: 'Typecheck', conclusion: 'success' },
      { name: 'Build', conclusion: 'success' },
      { name: 'Browser E2E — checkout', conclusion: 'failure' }
    ] }),
    '/actions/jobs/99/logs': () => new Response('2026-10-23T15:15:29Z TimeoutError: Waiting failed: 15000ms exceeded\n2026-10-23T15:15:29Z     at click (e2e/checkout.cjs:94:16)\n2026-10-23T15:15:29Z ##[error]Process completed with exit code 1.'),
    '/check-runs/99/annotations': () => Response.json([{ path: '.github', start_line: 38, message: 'Process completed with exit code 1.' }])
  });
  const data = await run('validate');
  assert.equal(data.status, 409);
  assert.equal(data.validation.typecheck.failedStep, 'Browser E2E — checkout');
  assert.deepEqual(data.validation.typecheck.passedSteps, ['Typecheck', 'Build']);
  assert.match(data.validation.typecheck.error, /TimeoutError: Waiting failed: 15000ms exceeded/);
  assert.match(data.validation.typecheck.error, /e2e\/checkout.cjs:94:16/);
  noMerge(calls);
});

test('cancelled checks cannot pass validation', async () => {
  const calls = setup({ [`/commits/${SHA}/check-runs`]: () => Response.json({ check_runs: [{ ...check, conclusion: 'cancelled' }] }) });
  const data = await run('validate');
  assert.equal(data.validation.failed, true); assert.equal(data.validation.typecheck.conclusion, 'cancelled');
  noMerge(calls);
});
test('latest applicable check controls validation', async () => {
  const calls = setup({ [`/commits/${SHA}/check-runs`]: () => Response.json({ check_runs: [check, { ...check, id: 20, conclusion: 'cancelled' }, { ...check, id: 30, conclusion: 'skipped' }] }) });
  assert.equal((await run('validate')).validation.failed, true);
  noMerge(calls);
});
test('blocked checks retain existing close/reopen recovery', async () => {
  const calls = setup({
    [`/commits/${SHA}/check-runs`]: () => Response.json({ check_runs: [] }),
    '/actions/runs': () => Response.json({ workflow_runs: [{ id: 1, path: '.github/workflows/validate-build.yml', conclusion: 'action_required', html_url: 'https://github.com/metrix0/imenu/actions/runs/1' }] })
  });
  assert.equal((await run('validate')).pending, true);
  assert.deepEqual(calls.filter(call => call.method === 'PATCH').map(call => call.body.state), ['closed', 'open']);
  noMerge(calls);
});
test('newer workflow avoids repeatedly restarting a blocked run', async () => {
  const calls = setup({
    [`/commits/${SHA}/check-runs`]: () => Response.json({ check_runs: [] }),
    '/actions/runs': () => Response.json({ workflow_runs: [
      { id: 1, path: '.github/workflows/validate-build.yml', conclusion: 'action_required', created_at: '2026-10-10T10:00:00Z' },
      { id: 2, path: '.github/workflows/validate-build.yml', conclusion: null, created_at: '2026-10-10T10:01:00Z', html_url: 'https://github.com/metrix0/imenu/actions/runs/2' }
    ] })
  });
  assert.equal((await run('validate')).pending, true);
  assert.equal(calls.filter(call => call.method === 'PATCH').length, 0);
});
test('merge rejects a head that changed after validation', async () => {
  const calls = setup({ '/pulls/12': () => Response.json({ ...PR, head: { ...PR.head, sha: 'c'.repeat(40) } }), ['/compare/main...'+'c'.repeat(40)]: () => Response.json(comparison) });
  const data = await run('merge', { pr: 12, headSha: SHA });
  assert.equal(data.code, 'preview_changed'); noMerge(calls);
});
test('merge revalidates and pins the GitHub PUT to the validated head', async () => {
  const calls = setup();
  const data = await run('merge', { pr: 12, headSha: SHA });
  assert.equal(data.merged, true);
  assert.deepEqual(calls.find(call => call.method === 'PUT').body, { merge_method: 'squash', sha: SHA });
});
test('merge refuses when validation is pending again', async () => {
  const calls = setup({ [`/commits/${SHA}/check-runs`]: () => Response.json({ check_runs: [] }) });
  assert.equal((await run('merge', { pr: 12, headSha: SHA })).pending, true);
  noMerge(calls);
});
test('legacy merge callers still validate and squash merge', async () => {
  const calls = setup();
  assert.equal((await run()).merged, true);
  assert.equal(calls.find(call => call.method === 'PUT').body.sha, SHA);
});
test('a known GitHub refusal is not reported as uncertain', async () => {
  setup({ '/pulls/12/merge': () => Response.json({ message: 'Merge conflict' }, { status: 409 }) });
  const data = await run('merge', { pr: 12, headSha: SHA });
  assert.equal(data.status, 409); assert.equal(data.uncertain, undefined); assert.equal(data.pr, 12);
});
test('lost write response preserves PR metadata for read-only confirmation', async () => {
  setup({ '/pulls/12/merge': () => { throw new Error('Connection lost'); } });
  const data = await run('merge', { pr: 12, headSha: SHA });
  assert.equal(data.uncertain, true); assert.equal(data.pr, 12);
});
test('result confirms previous merge even when newer preview changes exist', async () => {
  const calls = setup({ '/pulls/12': () => Response.json({ ...PR, merged: true, state: 'closed', merge_commit_sha: 'b'.repeat(40) }) });
  const data = await run('result', { pr: 12 });
  assert.equal(data.merged, true); assert.equal(data.sha, 'b'.repeat(40));
  assert.deepEqual(calls.map(call => call.path), ['/pulls/12']); noMerge(calls);
});
test('result distinguishes open from closed without merging', async () => {
  setup(); assert.equal((await run('result', { pr: 12 })).closed, false);
  const calls = setup({ '/pulls/12': () => Response.json({ ...PR, state: 'closed' }) });
  const data = await run('result', { pr: 12 });
  assert.equal(data.closed, true); assert.equal(data.merged, false); noMerge(calls);
});
test('result rejects unrelated PRs', async () => {
  const calls = setup({ '/pulls/12': () => Response.json({ ...PR, head: { ...PR.head, ref: 'feature' } }) });
  assert.equal((await run('result', { pr: 12 })).status, 400); noMerge(calls);
});
test('invalid action and missing validated SHA are rejected before API calls', async () => {
  const calls = setup();
  assert.equal((await run('delete')).status, 400);
  assert.equal((await run('merge', { pr: 12 })).status, 400);
  assert.equal((await run('result', { pr: '../other' })).status, 400);
  assert.equal(calls.length, 0);
});

test('validation creates a missing snapshot PR, without sending a merge', async () => {
  const calls = setup({ '/pulls': options => Response.json(options.method === 'POST' ? SNAPSHOT_PR : []) });
  assert.equal((await run('validate')).ready, true);
  assert.deepEqual(calls.find(call => call.path === '/pulls' && call.method === 'POST').body, { title: 'Preview', head: 'merge-snapshot-' + SHA, base: 'main' });
  noMerge(calls);
});
test('concurrent PR creation reuses the PR returned after GitHub 422', async () => {
  let reads = 0;
  const calls = setup({ '/pulls': options => {
    if (options.method === 'POST') return Response.json({ message: 'Already exists' }, { status: 422 });
    return Response.json(++reads === 1 ? [] : [SNAPSHOT_PR]);
  } });
  assert.equal((await run('validate')).pr, 12); noMerge(calls);
});
test('an incomplete write response cannot be reported as not merged', async () => {
  setup({ '/pulls/12/merge': () => new Response('{"merged":tr') });
  const data = await run('merge', { pr: 12, headSha: SHA });
  assert.equal(data.uncertain, true); assert.equal(data.pr, 12);
});

test('confirmed snapshot merge deletes only the exact snapshot ref', async () => {
  const calls = setup({ '/pulls/12': () => Response.json(SNAPSHOT_PR) });
  const data = await run('merge', { pr: 12, headSha: SHA });
  assert.equal(data.merged, true);
  assert.equal(data.snapshotDeleted, true);
  const mergeIndex = calls.findIndex(c => c.method === 'PUT' && c.path === '/pulls/12/merge');
  const deleteIndex = calls.findIndex(c => c.method === 'DELETE');
  assert.ok(mergeIndex >= 0 && deleteIndex > mergeIndex);
  assert.equal(calls[deleteIndex].path, '/git/refs/heads/merge-snapshot-' + SHA);
});

test('merged result retries snapshot cleanup without another merge', async () => {
  const calls = setup({ '/pulls/12': () => Response.json({
    ...SNAPSHOT_PR, merged: true, state: 'closed', merge_commit_sha: 'b'.repeat(40)
  }) });
  const data = await run('result', { pr: 12 });
  assert.equal(data.merged, true);
  assert.equal(data.snapshotDeleted, true);
  assert.equal(calls.filter(c => c.method === 'DELETE').length, 1);
  noMerge(calls);
});

test('already-deleted snapshot is treated as cleanup complete', async () => {
  const calls = setup({
    '/pulls/12': () => Response.json({ ...SNAPSHOT_PR, merged: true, state: 'closed' }),
    ['/git/refs/heads/merge-snapshot-' + SHA]: () =>
      Response.json({ message: 'Not Found' }, { status: 404 })
  });
  const data = await run('result', { pr: 12 });
  assert.equal(data.snapshotDeleted, true);
  assert.equal(calls.some(c => c.path === '/git/refs/heads/preview'), false);
});

test('snapshot deletion failure cannot undo or misreport a successful merge', async () => {
  const calls = setup({
    '/pulls/12': () => Response.json(SNAPSHOT_PR),
    ['/git/refs/heads/merge-snapshot-' + SHA]: () =>
      Response.json({ message: 'Forbidden' }, { status: 403 })
  });
  const data = await run('merge', { pr: 12, headSha: SHA });
  assert.equal(data.merged, true);
  assert.equal(data.snapshotDeleted, false);
  assert.match(data.snapshotCleanupError, /could not delete/);
  assert.equal(calls.filter(c => c.method === 'DELETE').length, 1);
});

test('snapshot is retained when merge is rejected or PR remains unmerged', async () => {
  const calls = setup({
    '/pulls/12': () => Response.json(SNAPSHOT_PR),
    '/pulls/12/merge': () => Response.json({ message: 'Conflict' }, { status: 409 })
  });
  const data = await run('merge', { pr: 12, headSha: SHA });
  assert.equal(data.merged, undefined);
  assert.equal(calls.some(c => c.method === 'DELETE'), false);
});

test('snapshot remains pinned when newer preview commits arrive during validation', async () => {
  const newer = 'c'.repeat(40);
  const calls = setup({
    '/pulls/12': () => Response.json(SNAPSHOT_PR),
    '/branches/preview': () => Response.json({ commit: { sha: SHA } })
  });
  const first = await run('validate');
  assert.equal(first.headSha, SHA);
  const poll = await run('validate', { pr: first.pr });
  assert.equal(poll.headSha, SHA);
  const merged = await run('merge', { pr: first.pr, headSha: SHA });
  assert.equal(merged.merged, true);
  assert.equal(calls.filter(x => x.path === '/branches/preview').length, 1);
  const put = calls.find(x => x.path === '/pulls/12/merge');
  assert.equal(put.body.sha, SHA);
  assert.match(put.body.commit_message, /merge-snapshot:/);
  assert.equal(calls.filter(c => c.method === 'DELETE').length, 1);
});
