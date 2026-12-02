(() => {
  const key='JOHNVITOR_PRIVATE_SESSION_V1';
  const endpoint='/.netlify/functions/private-app';
  const getToken=()=>localStorage.getItem(key)||'';
  const clear=()=>localStorage.removeItem(key);
  const headers=()=>({'Content-Type':'application/json','Authorization':'Bearer '+getToken()});
  async function requireAccess(){
    const old=getToken();
    if(old && Number(old.split('.')[0])>Date.now()){
      const response=await fetch(endpoint+'?action=session',{headers:headers(),cache:'no-store'});
      if(response.ok)return true;
      if(response.status!==401)throw Error('Could not verify session.');
    }
    clear();const password=prompt('Enter password:');if(password===null)return false;
    const response=await fetch(endpoint+'?action=login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:password.trim()}),cache:'no-store'});
    if(response.status===401){alert('Wrong password.');return false;}
    if(!response.ok)throw Error('Private app authentication is unavailable.');
    const {token}=await response.json();if(!token)throw Error('Missing session.');
    localStorage.setItem(key,token);return true;
  }
  async function jsonbinFetch(method,path,body){
    if(!((method==='GET'&&path==='/latest')||(method==='PUT'&&path==='')))throw Error('Unsupported JSONBin operation.');
    const res=await fetch(endpoint+'?action=data',{method,headers:headers(),body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});
    if(res.status===401)clear();
    const data=await res.json().catch(()=>({}));
    if(!res.ok)throw Error(data.error||'JSONBin request failed.');return data;
  }
  window.PrivateAppAuth={requireAccess,headers,jsonbinFetch,hasSession:()=>Boolean(getToken())};
})();
