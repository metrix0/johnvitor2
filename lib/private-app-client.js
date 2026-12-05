(() => {
  const key='JOHNVITOR_PRIVATE_SESSION_V1';
  const endpoint='/.netlify/functions/private-app';
  const getToken=()=>localStorage.getItem(key)||'';
  const clear=()=>localStorage.removeItem(key);
  const headers=()=>({'Content-Type':'application/json','Authorization':'Bearer '+getToken()});
  const isMerge=()=>/^\/merge\/?$/.test(location.pathname);
  async function deviceAccess(action,body){
    const response=await fetch(endpoint+'?action='+action,{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify(body||{}),cache:'no-store'});
    if(response.status===401)return false;
    if(!response.ok)throw Error('Trusted device sign-in is unavailable.');
    const {token}=await response.json();if(!token)throw Error('Missing session.');
    localStorage.setItem(key,token);return true;
  }
  async function requireAccess(){
    if(isMerge()){
      const code=new URLSearchParams(location.hash.slice(1)).get('merge-device-setup');
      if(code!==null){
        history.replaceState(null,'',location.pathname+location.search);
        if(await deviceAccess('merge-device-enroll',{code}))return true;
        alert('Device setup failed. Please sign in normally.');
      }
    }
    const old=getToken();
    if(old && Number(old.split('.')[0])>Date.now()){
      const response=await fetch(endpoint+'?action=session',{headers:headers(),cache:'no-store'});
      if(response.ok)return true;
      if(response.status!==401)throw Error('Could not verify session.');
    }
    clear();
    if(isMerge()&&await deviceAccess('merge-device-session'))return true;
    const password=prompt('Enter password:');if(password===null)return false;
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
