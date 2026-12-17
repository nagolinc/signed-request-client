import {hex,publicKey,seal,unseal,signGenerate} from './signer.mjs';
const v=id=>document.getElementById(id);
function alert(text) {v('status').textContent=text;}
function action(id,fn) {
  v(id).addEventListener('click',async()=>{
    for(const x of ['create','unlock','sign']) v(x).disabled=true;
    try {await fn();}catch(e){alert(e.message);}
    finally {v('pass').value=''; for(const x of ['create','unlock','sign']) v(x).disabled=false;}
  });
}
let seed;
function clearKey() {seed?.fill(0);seed=undefined;v('public').value='';v('packet').value='';}
for (const id of ['device','challenge','style','lyrics','seconds']) v(id).addEventListener('input',()=>{v('packet').value='';});
v('file').addEventListener('change',clearKey);
function setSeed(next) {seed?.fill(0);seed=next;v('public').value=hex(publicKey(seed));v('packet').value='';}
action('create',async()=>{
  clearKey();
  const next=crypto.getRandomValues(new Uint8Array(32));
  let file;
  try {file=await seal(next,v('pass').value);} catch(e){next.fill(0);throw e;}
  setSeed(next);
  const link=document.createElement('a');
  const url=URL.createObjectURL(new Blob([JSON.stringify(file)],{type:'application/json'}));
  link.href=url;link.download='signer-key.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  alert('Encrypted key file created. Nothing was sent.');
});
action('unlock',async()=>{
  clearKey();
  const file=v('file').files?.[0];
  if(!file||file.size>2048)throw Error('Choose a small encrypted key file.');
  setSeed(await unseal(JSON.parse(await file.text()),v('pass').value));
  alert('Key unlocked on this page only.');
});
action('sign',async()=>{
  v('packet').value='';
  v('packet').value=hex(signGenerate(seed,v('device').value.trim(),v('challenge').value.trim(),Number(v('seconds').value),v('style').value,v('lyrics').value));
  alert('Request signed locally. Nothing was sent.');
});
addEventListener('pagehide',()=>{seed?.fill(0);seed=undefined;v('pass').value='';v('packet').value='';});

