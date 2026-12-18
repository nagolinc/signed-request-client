import {connect,takeSetupLink,enroll,save,load,clear} from './transport.js';
const $=id=>document.getElementById(id), say=s=>{$('status').textContent=s;};
const base=new URL('./view/',import.meta.url), launch=new URL('bootstrap.html',base);
const viewer=$('viewer'), methods=new Set(['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS']);
let session,port,current,queue=Promise.resolve(),endpoint,invite,forgetting=false;
const key='private-app-remember-endpoint-v1';
try{
 invite=takeSetupLink();
 if(invite){$('url').value=invite.endpoint;$('url').readOnly=true;$('pass').autocomplete='new-password';$('pass').minLength=12;say('Choose a permanent passphrase.');}
}catch{say('The setup link is invalid or expired.');}
function stop(){
 current?.abort();current=undefined;forgetting=false;document.getElementById('forget').hidden=true;
 if(port){port.postMessage({close:true});port.close();port=undefined;}
 session?.close();session=undefined;
 viewer.removeAttribute('src');viewer.hidden=true;$('login').hidden=false;$('lock').hidden=true;
}
window.addEventListener('message',e=>{
 if(!session||!current||port||e.origin!==location.origin||e.source!==viewer.contentWindow||e.data?.type!=='viewer-ready')return;
 try{if(viewer.contentWindow.location.href!==launch.href)return;}catch{return;}
 const channel=new MessageChannel(), link=channel.port1, active=session, signal=current.signal;
 port=link;queue=Promise.resolve();
 let pending=0;
 function answer(record,transfer=[]){if(!signal.aborted&&port===link)link.postMessage(record,transfer);}
 link.onmessage=({data:r})=>{
  if(signal.aborted||port!==link||forgetting)return;
  if(r?.ready===true){viewer.hidden=false;$('login').hidden=true;say('Connected.');viewer.src=base.href;return;}
  if(r?.busy===true){stop();say('Close the other private app tab and reconnect.');return;}
  if(!Number.isSafeInteger(r?.id))return;
  if(pending>=24||!methods.has(r.method)||typeof r.path!=='string'||r.path.length>2048||!r.path.startsWith('/')||r.path.startsWith('//')||r.path.startsWith('/__transport/')||r.path.includes(String.fromCharCode(92))||(r.body!==undefined&&(!(r.body instanceof Uint8Array)||r.body.length>1048576))){
   answer({id:r.id,status:400,headers:{},body:new Uint8Array()});return;
  }
  pending++;
  queue=queue.then(async()=>{
   if(signal.aborted)return;
   try{
    const headers={};for(const name of ['range','content-type','accept','if-range','if-none-match','if-modified-since']){
      const v=r.headers?.[name];if(typeof v==='string'&&v.length<1024&&!/[\r\n]/.test(v))headers[name]=v;
    }
    const response=await active.exchange({method:r.method,path:r.path,body:r.body,headers});
    const body=Uint8Array.from(response.body);
    answer({id:r.id,status:response.status,headers:Object.fromEntries(response.headers),body},[body.buffer]);
   }catch{answer({id:r.id,status:502,headers:{'content-type':'text/plain'},body:new TextEncoder().encode('Authenticated app request failed.')});}
  }).finally(()=>pending--);
 };
 viewer.contentWindow.postMessage({type:'open-private-app'},location.origin,[channel.port2]);
});
async function openNativeSession(active){
 const response=await active.exchange({method:'POST',path:'/__transport/native-session'});
 if(response.status===404)return false;
 if(response.status!==200||response.body.byteLength>4096)throw Error('Could not open the authenticated session');
 const grant=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(response.body));
 const origin=new URL(grant.origin);
 if(grant.version!==1||origin.protocol!=='https:'||origin.origin!==grant.origin||origin.username||origin.password||
    !/^[a-f0-9]{64}$/.test(grant.ticket)||!Number.isSafeInteger(grant.expires)||grant.expires<=0)
   throw Error('Invalid session handoff');
 const launch=new URL('/__private/session',origin);
 launch.hash=grant.ticket;
 location.assign(launch.href);
 return true;
}
async function start(target,password,resume){
 if(current)return;
 let stage='sign-in';
 const task=new AbortController();current=task;$('lock').hidden=false;say('Connecting…');
 try{
  if(invite){await enroll(invite,password);invite=undefined;$('url').readOnly=false;}
  task.signal.throwIfAborted();
  const s=await connect(target,password,resume?{deviceId:resume.id}:undefined);
  if(task.signal.aborted){s.close();return;}
  session=s;endpoint=target;
  if(!resume&&$('remember').checked){
   try{
    const record=await s.rememberDevice();
    try{await save(target,record);localStorage.setItem(key,target);}
    catch(e){await s.revokeDevice(record.id).catch(()=>{});throw e;}
   }catch{if(!task.signal.aborted)say('Connected, but this browser could not be remembered.');}
  }
  task.signal.throwIfAborted();
  stage='handoff';
  if(await openNativeSession(s))return;
  task.signal.throwIfAborted();
  viewer.src=launch.href;
  const remembered=await load(target);
  if(!task.signal.aborted)$('forget').hidden=!remembered;
 }catch(e){
  if(task.signal.aborted)return;
  stop();
  if(stage==='handoff')say('Signed in, but the app session did not open. (Handoff.)');
  else if(e?.message==='Incorrect password or invalid server'){
   say(resume?'Saved sign-in was not accepted. Use your passphrase to sign in here. (Saved sign-in.)':'The secure sign-in reply could not be verified. (Sign-in verification.)');
  }else if(e?.name==='TypeError'||e?.name==='TimeoutError')say('No usable reply from the gateway. (Connection.)');
  else say('The secure sign-in could not finish. (Sign-in setup.)');
 }
}
$('login').onsubmit=e=>{
 e.preventDefault();const pass=$('pass').value;$('pass').value='';
 void start($('url').value,pass);
};
$('lock').onclick=()=>{stop();say('Disconnected.');};
$('forget').onclick=async()=>{
 if(forgetting||!session)return;
 forgetting=true;const active=session;const bound=endpoint;
 try{
  const entry=await load(bound);await queue;
  if(active!==session)return;
  if(entry)await active.revokeDevice(entry.id);
  await clear(bound);localStorage.removeItem(key);
  stop();say('This browser has been forgotten.');
 }catch{if(active===session)say('Could not forget this browser. Try again.');}
 finally{if(active===session)forgetting=false;}
};
window.addEventListener('pagehide',stop);
void(async()=>{
 if(invite)return;
 try{
  const target=localStorage.getItem(key);if(!target)return;
  const entry=await load(target);if(!entry||current)return;
  $('url').value=target;await start(target,entry.token,entry);
 }catch{}
})();
viewer.addEventListener('load',()=>{
 if(viewer.hidden||!session)return;
 try{
  const page=new URL(viewer.contentWindow.location.href);
  if(page.origin===location.origin&&page.pathname.startsWith(base.pathname)&&page.pathname!==launch.pathname){
   const title=viewer.contentDocument.title.trim();
   if(title)document.title=title;
  }
 }catch{}
});
