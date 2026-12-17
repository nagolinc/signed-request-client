'use strict';
const origin=location.origin;
const status=document.querySelector('#status');
if(window.parent!==window){
 navigator.serviceWorker.register('./sw.js',{scope:'./'}).then(async()=>{
   await navigator.serviceWorker.ready;
   if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
   const launched=e=>{
    if(e.origin!==origin||e.source!==parent||e.data?.type!=='open-private-app'||e.ports.length!==1)return;
    window.removeEventListener('message',launched);
    navigator.serviceWorker.controller.postMessage({type:'connect-from-bootstrap'},[e.ports[0]]);
   };
   window.addEventListener('message',launched);
   parent.postMessage({type:'viewer-ready'},origin);
 }).catch(()=>{status.textContent='This browser could not start the app viewer.'});
}else status.textContent='Open this viewer through your private app sign-in page.';


