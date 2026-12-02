const {test,afterEach}=require('node:test');
const assert=require('node:assert/strict');
const auth=require('../lib/private-app-auth.cjs');
const {handler}=require('../netlify/functions/private-app.js');
const notion=require('../netlify/functions/notion.js').handler, merge=require('../netlify/functions/merge.js').handler;
const originalFetch=global.fetch;
process.env.PRIVATE_APPS_PASSWORD='test-long-password-only';
process.env.PRIVATE_APPS_SESSION_SECRET='test-session-secret-only-32-characters';
process.env.JSONBIN_BIN_ID='a'.repeat(24); process.env.JSONBIN_API_KEY='fake-jsonbin-test-key';
afterEach(()=>{global.fetch=originalFetch;});
const event=(action,method='GET',token='',body)=>({httpMethod:method,queryStringParameters:{action},headers:token?{Authorization:'Bearer '+token}:{},body:body===undefined?undefined:JSON.stringify(body)});
test('login rejects wrong password and returns signed token, never credentials',async()=>{assert.equal((await handler(event('login','POST','',{password:'bad'}))).statusCode,401);const result=await handler(event('login','POST','',{password:process.env.PRIVATE_APPS_PASSWORD}));assert.equal(result.statusCode,200);const {token}=JSON.parse(result.body);assert.ok(auth.verifySession(token));assert.equal(auth.verifySession(token.slice(0,-1)+'!'),false);assert.equal(auth.verifySession('1000000000000.'+token.split('.')[1]),false);assert.equal(result.body.includes(process.env.JSONBIN_API_KEY),false);assert.equal((await handler(event('session','GET',token))).statusCode,200);});
test('missing and forged sessions cannot read or write JSONBin, Notion, or Merge',async()=>{global.fetch=async()=>{throw Error('Unexpected upstream call');};for(const method of ['GET','PUT']){assert.equal((await handler(event('data',method,'fake',{}))).statusCode,401);assert.equal((await notion({httpMethod:method})).statusCode,401);}assert.equal((await merge({httpMethod:'POST',body:JSON.stringify({project:'imenu',action:'status'})})).statusCode,401);});
test('authorized GET and PUT proxy only fixed bin, pass record, do not return key',async()=>{const calls=[];global.fetch=async(url,options)=>{calls.push({url,options});return Response.json({record:{msg:'ok'}});};const token=auth.issueSession();for(const method of ['GET','PUT']){const result=await handler(event('data',method,token,method==='PUT'?{msg:'ok'}:undefined));assert.equal(result.statusCode,200);assert.deepEqual(JSON.parse(result.body),{record:{msg:'ok'}});assert.equal(result.body.includes(process.env.JSONBIN_API_KEY),false);}assert.equal(calls[0].url,'https://api.jsonbin.io/v3/b/'+'a'.repeat(24)+'/latest');assert.equal(calls[1].url,'https://api.jsonbin.io/v3/b/'+'a'.repeat(24));assert.equal(calls[0].options.headers['X-Master-Key'],process.env.JSONBIN_API_KEY);assert.equal(calls[1].options.body,JSON.stringify({msg:'ok'}));});
test('weak or missing password fails closed',async()=>{const old=process.env.PRIVATE_APPS_PASSWORD;try{process.env.PRIVATE_APPS_PASSWORD='abc';assert.equal((await handler(event('login','POST','',{password:'abc'}))).statusCode,503);}finally{process.env.PRIVATE_APPS_PASSWORD=old;}});

test('explicit legacy access code works with signed sessions and fails closed when disabled',async()=>{
  const old=process.env.LEGACY_PRIVATE_APPS_PASSWORD;
  try{
    process.env.LEGACY_PRIVATE_APPS_PASSWORD='x7q';
    const result=await handler(event('login','POST','',{password:'x7q'}));
    assert.equal(result.statusCode,200);
    assert.ok(auth.verifySession(JSON.parse(result.body).token));
    assert.equal((await handler(event('login','POST','',{password:'x7z'}))).statusCode,401);
    delete process.env.LEGACY_PRIVATE_APPS_PASSWORD;
    assert.equal((await handler(event('login','POST','',{password:'x7q'}))).statusCode,401);
  }finally{
    if(old===undefined)delete process.env.LEGACY_PRIVATE_APPS_PASSWORD;
    else process.env.LEGACY_PRIVATE_APPS_PASSWORD=old;
  }
});
