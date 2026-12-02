const test=require('node:test');
const assert=require('node:assert/strict');
const Module=require('node:module');
const path=require('node:path');
const monitorPath=path.resolve(__dirname,'../netlify/functions/astrovials-online.js');
const live='<!doctype html><html><head><title>AstroVials Official Shop</title></head><body><main><h1>AstroVials</h1><p>Welcome to the AstroVials store! Browse our collection and shop products online.</p><a href="/en/shop">Shop</a></main></body></html>';
const closed='<!doctype html><html><head><title>AstroVials</title></head><body><main><h1>Coming soon</h1><p>This shop is not open yet.</p><a href="/en/shop">Shop</a></main></body></html>';
function harness() {
 const state=new Map(),alarms=[];let status=503,html='',error=false,failAlarm=false;
 const oldLoad=Module._load,oldFetch=global.fetch;
 Module._load=function(n,p,m){if(n==='@netlify/blobs')return {connectLambda:()=>{},getStore:()=>({get:async k=>state.get(k)||null,setJSON:async(k,v)=>state.set(k,v)})};return oldLoad.call(this,n,p,m)};
 delete require.cache[monitorPath];const {handler}=require(monitorPath);Module._load=oldLoad;
 global.fetch=async(url,opts={})=>{
   if(String(url).includes('ntfy.sh')) {if(failAlarm)return new Response('',{status:503});alarms.push({url,opts});return new Response('ok',{status:200})}
   if(error)throw new Error('fetch failed');
   return new Response(html,{status,headers:{'content-type':'text/html'}});
 };
 return {handler,alarms,setPage:(h,s=200)=>{html=h;status=s;error=false},failPage:()=>{error=true},failAlarm:v=>{failAlarm=v},restore:()=>{global.fetch=oldFetch}};
}
const run=async t=>JSON.parse((await t.handler()).body);
test('offline baseline, recovery alarm once, second outage and recovery',async()=>{
 const t=harness();try {
  t.setPage('',503);assert.equal((await run(t)).status,'down');
  t.setPage(live);assert.equal((await run(t)).notified,true);assert.equal(t.alarms.length,1);
  assert.equal(t.alarms[0].opts.headers.Priority,'5');assert.match(t.alarms[0].opts.headers.Title,/ALARM TRIGGER/);
  assert.equal((await run(t)).notified,false);
  t.setPage(closed);assert.equal((await run(t)).status,'down');
  t.setPage(live);assert.equal((await run(t)).notified,true);assert.equal(t.alarms.length,2);
 }finally{t.restore()}
});
test('403 bot block does not create a false recovery alarm',async()=>{
 const t=harness();try{
 t.setPage(live);assert.equal((await run(t)).notified,true);
 t.setPage('',403);assert.equal((await run(t)).status,'unknown');
 t.setPage(live);assert.equal((await run(t)).notified,false);assert.equal(t.alarms.length,1)
 }finally{t.restore()}
});
test('failed notification retries on next scheduled run',async()=>{
 const t=harness();try{
  t.setPage(closed);await run(t);t.setPage(live);t.failAlarm(true);
  const response=await run(t);assert.equal(response.ok,false);assert.equal(t.alarms.length,0);
  t.failAlarm(false);assert.equal((await run(t)).notified,true);assert.equal(t.alarms.length,1)
 }finally{t.restore()}
});
test('network failure is down and never notifies',async()=>{
 const t=harness();try{
 t.failPage();assert.equal((await run(t)).notified,false);
 assert.equal((await run(t)).notified,false);assert.equal(t.alarms.length,0);
 }finally{t.restore()}
});
