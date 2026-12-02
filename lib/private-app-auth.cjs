const { createHmac, createHash, timingSafeEqual } = require('node:crypto');
const DAY = 86400000;
function configured() { return typeof process.env.PRIVATE_APPS_PASSWORD === 'string' && process.env.PRIVATE_APPS_PASSWORD.length >= 16 && typeof process.env.PRIVATE_APPS_SESSION_SECRET === 'string' && process.env.PRIVATE_APPS_SESSION_SECRET.length >= 32; }
function safeEqual(a,b) { if (typeof a !== 'string' || typeof b !== 'string') return false; return timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest()); }
function checkPassword(value) {
  if (!configured() || typeof value !== 'string') return false;
  const input = value.trim();
  const legacy = process.env.LEGACY_PRIVATE_APPS_PASSWORD;
  return safeEqual(input, process.env.PRIVATE_APPS_PASSWORD) ||
    (typeof legacy === 'string' && legacy.length === 3 && safeEqual(input, legacy));
}
function signature(expiry) { return createHmac('sha256', process.env.PRIVATE_APPS_SESSION_SECRET).update('private-app-v1:'+expiry+':'+process.env.PRIVATE_APPS_PASSWORD).digest('base64url'); }
function issueSession() { if (!configured()) throw Error('Private app credentials are not configured.'); const expiry = Date.now()+DAY; return expiry+'.'+signature(expiry); }
function verifySession(token) { if (!configured() || typeof token !== 'string' || !/^\d{13}\.[A-Za-z0-9_-]{43}$/.test(token)) return false; const [expiry,sig]=token.split('.'); const n=Number(expiry); return n>Date.now() && n<=Date.now()+DAY && safeEqual(sig,signature(expiry)); }
function authorized(event) { const headers=event.headers||{}; const header=Object.entries(headers).find(([k])=>k.toLowerCase()==='authorization')?.[1]; return typeof header==='string' && header.startsWith('Bearer ') && verifySession(header.slice(7)); }
module.exports={configured,checkPassword,issueSession,verifySession,authorized};
