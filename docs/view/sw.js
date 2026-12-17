'use strict';
// The viewer has no sign-in secret or relay credential. A private MessagePort
// carries request/response records to its authenticated parent.
const scope=new URL(self.registration.scope).pathname;
const paths=new Set(['bootstrap.html','bootstrap.js','sw.js'].map(x=>scope+x));
const methods=new Set(['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS']);
const passHeaders=new Set(['content-type','content-range','accept-ranges','cache-control','etag','last-modified','location','content-disposition']);
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
let port=null,last=0,serial=0;
const pending=new Map();
const drop=()=>{if(port)port.close();port=null;for(const waiter of pending.values())waiter(null);pending.clear()};
self.addEventListener('message',e=>{
 if(e.data?.type!=='connect-from-bootstrap'||e.ports.length!==1||!e.source?.url)return;
 if(new URL(e.source.url).pathname!==scope+'bootstrap.html')return;
 if(port&&Date.now()-last<120000){e.ports[0].postMessage({busy:true});e.ports[0].close();return}
 drop();const link=e.ports[0];port=link;last=Date.now();
 link.onmessage=({data:x})=>{
   if(port!==link)return;
   if(x?.close===true){drop();return}
   last=Date.now();
   const resolve=pending.get(x?.id);if(resolve){pending.delete(x.id);resolve(x)}
 };
 link.postMessage({ready:true});
});
async function bounded(request){
 if(!request.body)return undefined;
 const reader=request.body.getReader(),chunks=[];let n=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>1_048_576){void reader.cancel();throw Error('Request too large')}chunks.push(value)}}
 finally{reader.releaseLock()}
 const body=new Uint8Array(n);let i=0;for(const part of chunks){body.set(part,i);i+=part.byteLength}return body;
}
async function forward(request,url){
 if(!port)return new Response('Connection closed. Reopen the app from the sign-in page.',{status:503,headers:{'Content-Type':'text/plain'}});
 if(!methods.has(request.method)||pending.size>=24)return new Response(null,{status:429});
 const link=port;let body;try{body=await bounded(request)}catch{return new Response(null,{status:413})}
 if(port!==link)return new Response(null,{status:503});
 const id=++serial;
 const appPath=url.pathname.startsWith(scope)?'/'+url.pathname.slice(scope.length):url.pathname;
 const record=await new Promise(resolve=>{
  const timer=setTimeout(()=>{pending.delete(id);resolve(null)},18000);
  pending.set(id,x=>{clearTimeout(timer);resolve(x)});
  try{link.postMessage({id,path:appPath+url.search,method:request.method,headers:Object.fromEntries(request.headers),body})}
  catch{pending.delete(id);clearTimeout(timer);resolve(null)}
 });
 if(!record)return new Response('App connection timed out',{status:504});
 const {status,headers,body:bytes}=record;
 if(!Number.isInteger(status)||status<200||status>599||!(bytes instanceof Uint8Array)||bytes.byteLength>8*1024*1024)return new Response(null,{status:502});
 const clean=new Headers();for(const [n,v] of Object.entries(headers||{}))if(passHeaders.has(n.toLowerCase()))clean.set(n,v);
 clean.set('Cache-Control','no-store');clean.set('X-Content-Type-Options','nosniff');
 clean.set('Content-Security-Policy',"default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; form-action 'self'; frame-src 'none'; object-src 'none'; base-uri 'self'");
 if(clean.has('location')){
   const target=clean.get('location');
   if(!target.startsWith('/')||target.startsWith('//')||target.includes(String.fromCharCode(92))||/[%]2[ef]|[%]5c/i.test(target))return new Response(null,{status:502});
   const rebased=new URL(scope+target.slice(1),self.location.origin);
   if(!rebased.pathname.startsWith(scope)||paths.has(rebased.pathname))return new Response(null,{status:502});
   clean.set('location',rebased.pathname+rebased.search+rebased.hash);
 }
 return new Response(request.method==='HEAD'||[204,205,304].includes(status)?null:bytes,{status,headers:clean});
}
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(u.origin!==location.origin){e.respondWith(new Response(null,{status:403}));return}
 if(paths.has(u.pathname))return;
 e.respondWith(forward(e.request,u));
});



