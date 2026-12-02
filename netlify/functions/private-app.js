const auth = require('../../lib/private-app-auth.cjs');
const json=(statusCode,data)=>({statusCode,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'},body:JSON.stringify(data)});
exports.handler=async event=>{
  const action=event.queryStringParameters?.action;
  if (!auth.configured()) return json(503,{error:'Private app credentials are not configured.'});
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
