const assert = require('node:assert/strict');
const { handler } = require('../netlify/functions/imenu-health');
const test = require('node:test');
test('iMenu alarms on every failed check after the first and resets on recovery', async () => {
  let state = 'healthy', healthy = false, alarms = 0;
  const original = global.fetch;
  global.fetch = async (url, opts = {}) => {
    if (url.includes('/api/health')) return new Response(healthy ? '{"ok":true}' : '{"ok":false}', {status: healthy ? 200 : 503});
    if (url.includes('/avalarm?')) { alarms++; return new Response('{}'); }
    if (opts.method === 'POST') { state = opts.body; return new Response('{}'); }
    return new Response(JSON.stringify({event:'message',message:state}));
  };
  try {
    await handler(); assert.equal(state,'degraded'); assert.equal(alarms,0);
    await handler(); assert.equal(state,'unhealthy'); assert.equal(alarms,1);
    await handler(); assert.equal(alarms,2);
    healthy = true; await handler(); assert.equal(state,'healthy'); assert.equal(alarms,2);
    healthy = false; await handler(); assert.equal(state,'degraded'); assert.equal(alarms,2);
    await handler(); assert.equal(alarms,3);
  } finally { global.fetch = original; }
});
