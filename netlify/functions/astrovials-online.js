const { connectLambda, getStore } = require('@netlify/blobs');

const URLS = ['https://astrovials.com/', 'https://astrovials.com/en'];
const TOPIC = 'https://ntfy.sh/astrovialseen';
const STORE_NAME = 'astrovials-page-monitor';
const STORE_KEY = 'website-recovery-v1';

function json(statusCode, body) {
  return { statusCode, headers: {'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store'}, body:JSON.stringify(body) };
}

function classify(status, contentType, html) {
  if (status === 403 || status === 429) return 'unknown';
  if (status < 200 || status >= 300) return 'down';
  if (!contentType.includes('text/html') || !html || html.length < 150) return 'unknown';
  if (/coming soon|shop is not open yet|under maintenance|maintenance mode|site under construction|just a moment|checking your browser|verify you are human|access denied/i.test(html)) return 'down';
  if (/astrovials/i.test(html) && /<(?:title|main|body)\b/i.test(html) && /(?:href\s*=\s*["'][^"']*(?:shop|product|order|\/en)|<h1\b)/i.test(html)) return 'up';
  return 'unknown';
}

async function inspect(fetchImpl=globalThis.fetch) {
  let sawUnknown=false;
  for (const url of URLS) {
    for (let attempt=0;attempt<2;attempt++) {
      try {
        const response=await fetchImpl(url,{headers:{'Accept':'text/html','Cache-Control':'no-cache, no-store','User-Agent':'Mozilla/5.0 AstroVialsOnlineWatcher/1.0'},cache:'no-store',signal:AbortSignal.timeout(4500)});
        const html=response.ok ? await response.text() : '';
        const status=classify(response.status,response.headers.get('content-type')||'',html);
        if (status === 'up') return {status,url};
        if (status === 'unknown') sawUnknown=true;
        if (status === 'down' && response.ok) break;
      } catch { /* Retry transient network errors. */ }
    }
  }
  return {status:sawUnknown?'unknown':'down'};
}

async function notify(url) {
  const response=await fetch(TOPIC,{
    method:'POST',
    headers:{'Content-Type':'text/plain; charset=utf-8','Title':'ALARM TRIGGER - AstroVials WEBSITE BACK ONLINE',Priority:'5',Tags:'warning,rotating_light',Click:url},
    body:'AstroVials website is accessible again: '+url,
    signal:AbortSignal.timeout(7000)
  });
  if (!response.ok) throw new Error('Alarm HTTP '+response.status);
}

exports.handler=async event => {
  try {
    connectLambda(event);
    const store=getStore(STORE_NAME);
    const previous=await store.get(STORE_KEY,{type:'json'});
    const observed=await inspect();
    if (observed.status==='unknown') return json(200,{ok:true,status:'unknown',notified:false});
    if (observed.status==='down') {
      if (previous?.status!=='down') await store.setJSON(STORE_KEY,{status:'down',checkedAt:new Date().toISOString()});
      return json(200,{ok:true,status:'down',notified:false});
    }
    if (previous?.status !== 'up') {
      await notify(observed.url); // On failure, leave prior state so next minute can retry.
      await store.setJSON(STORE_KEY,{status:'up',url:observed.url,checkedAt:new Date().toISOString()});
      return json(200,{ok:true,status:'up',notified:true});
    }
    return json(200,{ok:true,status:'up',notified:false});
  } catch(error) {
    console.error('AstroVials website recovery monitor:',error);
    return json(502,{ok:false,error:error?.message||String(error),notified:false});
  }
};
exports._test={classify,inspect};
