import { createHash, randomBytes } from 'node:crypto';
import { getStore } from '@netlify/blobs';

const STORE = 'ai-report-inbox-v1';
const BASE = 'https://johnvitor.com';
const LIMIT = 60;
const PUBLIC_CHANNEL = 'public'; // Shared, no-reporting-key inbox. Submissions and shared feed are unauthenticated.


function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'private, no-store, max-age=0',
      'referrer-policy': 'no-referrer',
      'x-robots-tag': 'noindex, nofollow',
      'access-control-allow-origin': BASE
    }
  });
}
const digest = value => createHash('sha256').update(String(value)).digest('hex');
const token = () => randomBytes(32).toString('base64url');
const text = (v, max = 160) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
const validToken = v => typeof v === 'string' && /^[A-Za-z0-9_-]{40,100}$/.test(v);
function safeChatUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(String(value));
    if (url.protocol !== 'https:' || !['chatgpt.com', 'chat.openai.com'].includes(url.hostname)) return '';
    const parts = url.pathname.split('/').filter(Boolean);
    const chatId = parts[0] === 'c' && parts.length === 2 ? parts[1] :
      parts[0] === 'g' && parts[2] === 'c' && parts.length === 4 ? parts[3] : '';
    if (!/^[a-f0-9-]{16,}$/i.test(chatId)) return '';
    return url.origin + url.pathname;
  } catch { return ''; }
}
function store() { return getStore({ name: STORE, consistency: 'strong' }); }
async function register() {
  const inbox = token(), write = token(), channel = token();
  const blobs = store();
  await Promise.all([
    blobs.setJSON('read/' + digest(inbox), { channel }, { onlyIfNew: true }),
    blobs.setJSON('write/' + digest(write), { channel }, { onlyIfNew: true })
  ]);
  return json(201, {
    ok: true,
    readKey: inbox,
    writeKey: write,
    reportUrl: BASE + '/ai?key=' + encodeURIComponent(write),
    version: 1
  });
}
async function submit(params) {
  // No authorization or reporting key: any AI with HTTP access can send a result.
  const blobs = store();
  const kind = params.kind === 'cron' ? 'cron' : params.kind === 'chat' ? 'chat' : null;
  const status = ['done', 'blocked', 'unknown'].includes(params.status) ? params.status : null;
  const title = text(params.title, 100);
  const summary = text(params.summary, 280);
  const nonce = text(params.nonce, 80);
  if (!kind || !status || !title || !summary || !/^[a-zA-Z0-9_-]{8,80}$/.test(nonce)) {
    return json(400, { ok: false, error: 'Required: kind=chat|cron, status=done|blocked|unknown, title, summary, unique nonce (8-80 ASCII characters)' });
  }

  const channel = PUBLIC_CHANNEL;
  const nonceKey = 'nonce/' + channel + '/' + digest(nonce);
  const prior = await blobs.get(nonceKey, { type: 'json' });
  if (prior?.id) {
    // A reservation can survive a crash before the event write. Repair on retry.
    if (prior.report) await blobs.setJSON('event/' + channel + '/' + prior.id, prior.report, { onlyIfNew: true });
    const existing = await blobs.get('event/' + channel + '/' + prior.id, { type: 'json' });
    if (!existing?.id) return json(503, { ok: false, error: 'Report reservation exists but event is not verified; retry the same nonce.' });
    return json(200, { ok: true, id: prior.id, duplicate: true });
  }

  const now = new Date();
  const id = now.toISOString().replace(/[:.]/g, '-') + '-' + randomBytes(8).toString('hex');
  const report = {
    id, kind, status, title, summary,
    conversationUrl: safeChatUrl(params.conversationUrl || params.url),
    sourceId: text(params.sourceId, 100),
    reportedAt: now.toISOString()
  };
  // Reserve the nonce first, using a conditional write. Concurrent retries
  // must publish the same winning report rather than separate events.
  await blobs.setJSON(nonceKey, { id, report }, { onlyIfNew: true });
  const winner = await blobs.get(nonceKey, { type: 'json' });
  if (!winner?.id) return json(503, { ok: false, error: 'Report reservation not verified; retry the same nonce.' });
  const eventKey = 'event/' + channel + '/' + winner.id;
  if (winner.report) await blobs.setJSON(eventKey, winner.report, { onlyIfNew: true });
  const saved = await blobs.get(eventKey, { type: 'json' });
  if (saved?.id !== winner.id) return json(503, { ok: false, error: 'Report event not verified; retry the same nonce.' });
  return json(winner.id === id ? 201 : 200, { ok: true, id: winner.id, stored: true, duplicate: winner.id !== id, kind: saved.kind, status: saved.status });
}
async function feed(blobs, prefix) {
  const listing = await blobs.list({ prefix });
  return listing.blobs
    .map(x => x.key)
    .filter(k => k.startsWith(prefix))
    .sort().reverse()
    .slice(0, LIMIT);
}
async function inbox(request) {
  const blobs = store();
  // Existing extensions still pass a Bearer credential; their old private history
  // remains accessible, while all new unkeyed submissions appear in the shared feed.
  const header = request.headers.get('authorization') || '';
  const readKey = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  let privateChannel = null;
  if (validToken(readKey)) {
    const who = await blobs.get('read/' + digest(readKey), { type: 'json' });
    privateChannel = who?.channel || null;
  }
  const publicPrefix = 'event/' + PUBLIC_CHANNEL + '/';
  const prefixes = [publicPrefix];
  if (privateChannel && privateChannel !== PUBLIC_CHANNEL) prefixes.push('event/' + privateChannel + '/');
  const keys = (await Promise.all(prefixes.map(p => feed(blobs, p))))
    .flat().sort().reverse().slice(0, LIMIT);
  const entries = await Promise.all(keys.map(k => blobs.get(k, { type: 'json' }).catch(() => null)));
  const reports = entries.filter(x => x?.id).sort((a, b) => b.reportedAt.localeCompare(a.reportedAt));
  return json(200, { ok: true, reports, serverTime: new Date().toISOString(), limit: LIMIT, shared: true });
}


const EMAIL_PREFIX = 'email-outbox/v1/';
const emailStore = () => getStore({ name: 'ai-email-outbox-v1', consistency: 'strong' });
const emailEventKey = id => EMAIL_PREFIX + digest(id);
const validEmailEvent = id => typeof id === 'string' && /^(?:[a-f0-9]{64}|(?:egv|unesp):[a-f0-9]{12,64})$/.test(id);
const validReportId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{8,150}$/.test(id);
async function fetchVerifiedPage() {
  const page = await fetch(BASE + '/ai', { redirect: 'follow', cache: 'no-store', signal: AbortSignal.timeout(6000) });
  if (page.status !== 200 || new URL(page.url).origin !== BASE) throw new Error('Protocol page unavailable');
  const html = await page.text();
  if (!html.includes('AI reporting protocol') || !html.includes('action=report')) throw new Error('Protocol page not verified');
}
async function postEmailReport(body) {
  const response = await fetch(BASE + '/api/ai?action=report', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    redirect: 'error', signal: AbortSignal.timeout(6000)
  });
  const data = await response.json();
  if (![200,201].includes(response.status) || data.ok !== true || !validReportId(data.id)) throw new Error('Report POST not confirmed');
  return data.id;
}
// Each event is reserved atomically before any HTTP delivery. Retries reuse its
// stored report body/nonce, even after the calling agent or function restarts.
export async function deliverEmailEvents(blobs, keys, {readPage = fetchVerifiedPage, send = postEmailReport} = {}) {
  const groups = new Map();
  for (const key of keys) {
    const item = await blobs.get(key, { type: 'json' });
    if (!item || item.confirmed) continue;
    const group = groups.get(item.body.nonce) || [];
    group.push({key, item});
    groups.set(item.body.nonce, group);
  }
  for (const [nonce, group] of groups) {
    const receiptKey = 'email-receipt/v1/' + digest(nonce);
    try {
      let receipt = await blobs.get(receiptKey, {type:'json'});
      if (!receipt?.pageRead) {
        await readPage();
        await blobs.setJSON(receiptKey, {pageRead:true}, {onlyIfNew:true});
        receipt = await blobs.get(receiptKey, {type:'json'});
      }
      if (!receipt?.pageRead) throw new Error('Page receipt not persisted');
      if (!validReportId(receipt.id)) {
        const id = await send(group[0].item.body);
        // Keep the same nonce across concurrent attempts; POST is idempotent.
        await blobs.setJSON(receiptKey, {pageRead:true,id});
        receipt = await blobs.get(receiptKey,{type:'json'});
      }
      if (!validReportId(receipt?.id)) throw new Error('Report receipt not persisted');
      for (const {key,item} of group) {
        await blobs.setJSON(key,{...item,confirmed:true,id:receipt.id});
      }
    } catch (e) {
      console.warn('email-outbox delivery pending:', e?.message || 'unknown failure');
    }
  }
}
async function emailReport(params) {
  const events = Array.isArray(params.events) ? params.events : String(params.events || '').split(',');
  const ids = [...new Set(events)];
  const {status} = params;
  const title = text(params.title,100), summary = text(params.summary,280);
  const nonce = params.nonce || 'email-' + randomBytes(24).toString('hex');
  if (!ids.length || ids.length > 30 || ids.some(id=>!validEmailEvent(id)) ||
      !['done','blocked'].includes(status) || !title || !summary || !/^[A-Za-z0-9_-]{8,80}$/.test(nonce)) {
    return json(400,{ok:false,error:'Expected 1-30 opaque event IDs (SHA256 or egv/unesp provider hex), status, generic title, summary, optional original nonce'});
  }
  const blobs = emailStore();
  const keys = ids.map(emailEventKey);
  const body = {kind:'cron',status,title,summary,nonce};
  for (const key of keys) await blobs.setJSON(key,{body,confirmed:false},{onlyIfNew:true});
  await deliverEmailEvents(blobs,keys);
  const results = await Promise.all(keys.map(async(key,i)=>{
    const item = await blobs.get(key,{type:'json'});
    return {event:ids[i],persisted:!!item,confirmed:item?.confirmed===true && validReportId(item.id),id:item?.id || null};
  }));
  const confirmed = results.every(x=>x.confirmed);
  return json(confirmed?200:202,{ok:confirmed,persisted:results.every(x=>x.persisted),events:results});
}
export async function reconcileEmailOutbox() {
  const blobs = emailStore();
  const listing = await blobs.list({prefix:EMAIL_PREFIX});
  const pending = [];
  for (const {key} of listing.blobs) {
    const item = await blobs.get(key,{type:'json'});
    if (item && !item.confirmed) pending.push(key);
    if (pending.length >= 30) break;
  }
  if (pending.length) await deliverEmailEvents(blobs,pending);
  return {attempted:pending.length};
}

export default async function handler(request) {
  try {
    const url = new URL(request.url);
    const action = url.searchParams.get('action');
    if (request.method === 'GET' && action === 'health') {
      await store().list({ prefix: 'healthcheck/' });
      return json(200, { ok: true, service: 'ai-report-inbox', storage: 'reachable' });
    }
    if (request.method === 'POST' && action === 'register') return await register();
    if (request.method === 'GET' && action === 'inbox') return await inbox(request);
    if ((request.method === 'POST' || request.method === 'GET') && ['report','email-report'].includes(action)) {
      if (request.method === 'GET' && url.search.length > 1800) return json(413, { ok: false, error: 'Report URL too long' });
      let params;
      if (request.method === 'POST') {
        if (Number(request.headers.get('content-length') || 0) > 4096) return json(413, { ok: false, error: 'Body too large' });
        const raw = await request.text();
        if (raw.length > 4096) return json(413, { ok: false, error: 'Body too large' });
        try { params = JSON.parse(raw); } catch { return json(400, { ok: false, error: 'Invalid JSON' }); }
      } else {
        // URL-based submission works with ordinary URL-fetch tools.
        params = Object.fromEntries(url.searchParams.entries());
      }
      return action === 'email-report' ? await emailReport(params || {}) : await submit(params || {});
    }
    return json(405, {
      ok: false, error: 'Supported: POST/GET ?action=report; GET ?action=inbox',
      instructions: BASE + '/ai'
    });
  } catch (error) {
    console.error('ai-report-inbox:', error?.message || String(error));
    return json(500, { ok: false, error: 'Storage unavailable. No report was recorded.' });
  }
}
