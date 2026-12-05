const auth = require('../../lib/private-app-auth.cjs');
const json=(statusCode,data)=>({statusCode,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'},body:JSON.stringify(data)});
const {createHash,createHmac,randomBytes,timingSafeEqual}=require('node:crypto');
const COOKIE='__Secure-jv-merge-device-v1';
const COOKIE_PATH='/.netlify/functions/private-app';
const MAX_AGE=400*24*60*60;
const ENROLL_HASH='b545285d0c304210a97c68f0d1eeab828ba1d5ceeed0686ec1954a8df16632c4';
const ENROLL_UNTIL=1796507344279+24*60*60*1000;
const hash=s=>createHash('sha256').update(s).digest();
const equal=(a,b)=>timingSafeEqual(hash(a),hash(b));
const header=(event,name)=>Object.entries(event.headers||{}).find(([k])=>k.toLowerCase()===name)?.[1]||'';
const sign=(payload)=>createHmac('sha256',process.env.PRIVATE_APPS_SESSION_SECRET).update('merge-device-v1:'+payload+':'+process.env.PRIVATE_APPS_PASSWORD).digest('base64url');
function newDeviceCookie(){
  const payload=(Date.now()+MAX_AGE*1000)+'.'+randomBytes(32).toString('base64url');
  return COOKIE+'='+payload+'.'+sign(payload)+'; Max-Age='+MAX_AGE+'; Path='+COOKIE_PATH+'; Secure; HttpOnly; SameSite=Strict';
}
function trustedDevice(event){
  const value=header(event,'cookie').split(';').map(s=>s.trim()).find(s=>s.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);
  if(!value||!/^\d{13}\.[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}$/.test(value))return false;
  const [expiry,nonce,sig]=value.split('.');
  return Number(expiry)>Date.now()&&equal(sig,sign(expiry+'.'+nonce));
}
function deviceSession(){
  const res=json(200,{token:auth.issueSession()});
  res.headers['Set-Cookie']=newDeviceCookie();
  return res;
}
exports.handler=async event=>{
  const action=event.queryStringParameters?.action;
  if (!auth.configured()) return json(503,{error:'Private app credentials are not configured.'});
  if(action==='merge-device-enroll'||action==='merge-device-session'){
    if(event.httpMethod!=='POST')return json(405,{error:'Method not allowed.'});
    if(header(event,'origin')!=='https://johnvitor.com')return json(403,{error:'Invalid origin.'});
    if(action==='merge-device-session'){
      if(!trustedDevice(event))return json(401,{error:'No trusted device.'});
      return deviceSession();
    }
    let body;try{body=JSON.parse(event.body||'{}');}catch{return json(400,{error:'Invalid JSON.'});}
    const code=body?.code;
    if(Date.now()>ENROLL_UNTIL||typeof code!=='string'||!(/^[a-f0-9]{64}$/.test(code))||!equal(hash(code).toString('hex'),ENROLL_HASH))return json(401,{error:'Invalid enrollment.'});
    return deviceSession();
  }
  if (action==='login') {
    if(event.httpMethod!=='POST') return json(405,{error:'Method not allowed.'});
    let body;try{body=JSON.parse(event.body||'{}');}catch{return json(400,{error:'Invalid JSON.'});}
    if(!auth.checkPassword(body?.password)) return json(401,{error:'Wrong password.'});
    return json(200,{token:auth.issueSession()});
  }
  if(!auth.authorized(event)) return json(401,{error:'Session expired. Reload to sign in.'});
  if(action==='session' && event.httpMethod==='GET')return json(200,{ok:true});
  if(action!=='data'||!['GET','PUT'].includes(event.httpMethod))return json(405,{error:'Method not allowed.'});
  const bin=process.env.JSONBIN_BIN_ID,key=process.env.JSONBIN_API_KEY;
  if(!bin||!key||!/^[a-f0-9]{24}$/i.test(bin))return json(503,{error:'JSONBin is not configured.'});
  let body;if(event.httpMethod==='PUT'){try{const data=JSON.parse(event.body||'');if(!data||typeof data!=='object'||Array.isArray(data))throw Error();body=JSON.stringify(data);}catch{return json(400,{error:'Invalid record.'});}}
  try{const upstream=await fetch('https://api.jsonbin.io/v3/b/'+bin+(event.httpMethod==='GET'?'/latest':''),{method:event.httpMethod,headers:{'Content-Type':'application/json','X-Master-Key':key},body,signal:AbortSignal.timeout(15000)});
    if(!upstream.ok)return json(502,{error:'JSONBin request failed ('+upstream.status+').'});
    return json(200,await upstream.json());
  }catch{return json(502,{error:'JSONBin is unavailable.'});}
};
