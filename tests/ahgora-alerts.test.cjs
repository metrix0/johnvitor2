const test = require('node:test');
const assert = require('node:assert/strict');

test('all four triggers report dispatch failures and alert, without retry', async () => {
  const oldFetch = global.fetch;
  const oldTopic = process.env.NTFY_TOPIC;
  process.env.NTFY_TOPIC = 'mock-topic';
  try {
    for (const slot of ['0900', '1200', '1215', '1515']) {
      const { handler } = require('../netlify/functions/ahgora-clock-' + slot);
      for (const status of [202, 200, 500, 'network', 'alert-failure']) {
        const calls = [];
        global.fetch = async (url, options) => {
          calls.push({ url, options });
          if (calls.length === 1) {
            if (status === 'network') throw new Error('mock failure');
            return { status: status === 'alert-failure' ? 500 : status };
          }
          assert.equal(options.headers.Title, 'ALARM TRIGGER - Ahgora: batida nao confirmada');
          assert.equal(/\p{M}/u.test(options.body.normalize('NFD')), false);
          return { ok: status !== 'alert-failure', status: status === 'alert-failure' ? 503 : 200 };
        };
        const result = await handler();
        assert.equal(result.statusCode, status === 202 ? 202 : 502);
        assert.equal(calls.length, status === 202 ? 1 : 2);
        if (status !== 202) assert.equal(JSON.parse(result.body).alerted, status !== 'alert-failure');
      }
    }
  } finally {
    global.fetch = oldFetch;
    if (oldTopic === undefined) delete process.env.NTFY_TOPIC;
    else process.env.NTFY_TOPIC = oldTopic;
  }
});

test('background reports missing NSR and never resubmits on ambiguous result', async () => {
  const oldFetch = global.fetch;
  const oldDate = global.Date;
  const oldRandom = Math.random;
  const oldTopic = process.env.NTFY_TOPIC;
  const oldExtra = process.env.AHGORA_EXTRA_NONWORK_DATES;
  process.env.NTFY_TOPIC = 'mock-topic';
  delete process.env.AHGORA_EXTRA_NONWORK_DATES;
  global.Date = class extends oldDate {
    constructor(...args) { super(...(args.length ? args : ['2026-12-02T15:00:00Z'])); }
  };
  Math.random = () => 0;
  try {
    const { handler } = require('../netlify/functions/ahgora-clock-background');
    for (const data of [{ ok: true, punched: true }, { ok: true, punched: true, nsr: 123 }, { ok: false, error: 'Falha na configuração: ação não confirmada.' }]) {
      const calls = [];
      global.fetch = async (url, options) => {
        calls.push({ url, options });
        if (calls.length === 1) return { ok: true, status: 200, text: async () => JSON.stringify(data) };
        assert.equal(options.headers.Title, 'ALARM TRIGGER - Ahgora: batida nao confirmada');
          assert.equal(/\p{M}/u.test(options.body.normalize('NFD')), false);
        return { ok: true, status: 200 };
      };
      await handler({ body: JSON.stringify({ slot: '12:00' }) });
      assert.equal(calls.length, data.nsr ? 1 : 2);
    }
  } finally {
    global.fetch = oldFetch;
    global.Date = oldDate;
    Math.random = oldRandom;
    if (oldTopic === undefined) delete process.env.NTFY_TOPIC;
    else process.env.NTFY_TOPIC = oldTopic;
    if (oldExtra === undefined) delete process.env.AHGORA_EXTRA_NONWORK_DATES;
    else process.env.AHGORA_EXTRA_NONWORK_DATES = oldExtra;
  }
});

test('manual test and dispatch alerts send accent-free ntfy messages', async () => {
  const oldFetch = global.fetch;
  const oldTopic = process.env.NTFY_TOPIC;
  process.env.NTFY_TOPIC = 'mock-topic';
  try {
    const { sendFailureAlert, stripAccents } = require('../lib/ahgora-failure-alert');
    assert.equal(stripAccents('Não, ação, café, útil, avó, órgão'), 'Nao, acao, cafe, util, avo, orgao');
    const calls = [];
    global.fetch = async (url, options) => {
      calls.push(options);
      return { ok: true, status: 200 };
    };
    await sendFailureAlert('09:00', 'Falha de conexão');
    const { handler } = require('../netlify/functions/ahgora-test-notification');
    await handler({ httpMethod: 'POST' });
    assert.equal(calls.length, 2);
    assert.equal(calls[0].headers.Title, 'ALARM TRIGGER - Ahgora: batida nao confirmada');
    assert.match(calls[0].body, /Falha de conexao/);
    assert.equal(calls[1].headers.Title, 'ALARM TRIGGER - Ahgora: teste de falha');
    assert.equal(calls[1].body, 'Teste de notificacao: simulacao de falha na batida.');
    for (const call of calls) assert.equal(/\p{M}/u.test(call.body.normalize('NFD')), false);
  } finally {
    global.fetch = oldFetch;
    if (oldTopic === undefined) delete process.env.NTFY_TOPIC;
    else process.env.NTFY_TOPIC = oldTopic;
  }
});
