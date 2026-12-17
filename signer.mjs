import { ml_dsa44 } from '@noble/post-quantum/ml-dsa.js';
const enc = new TextEncoder();
const DOMAIN = enc.encode('YuE Radio phone-to-PC command v1\0');
const params = {name:'PBKDF2', hash:'SHA-256', iterations:600000};
const aad = enc.encode('Signed Request Client disposable demo key-file v1');
export function hex(bytes) { return Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join(''); }
export function unhex(s,n) {
  if (typeof s !== 'string' || s.length !== 2*n || !/^[a-f0-9]+$/i.test(s)) throw Error('Invalid hex field');
  return Uint8Array.from(s.match(/../g), x=>parseInt(x,16));
}
function join(...parts) {
  const out = new Uint8Array(parts.reduce((n,p)=>n+p.length,0)); let i=0;
  for (const p of parts) {out.set(p,i); i+=p.length;}
  return out;
}
async function wrapKey(pass,salt) {
  if (typeof pass!=='string' || pass.length<16 || pass.length>256) throw Error('Use a strong, independent passphrase of 16 to 256 characters.');
  const material=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({...params,salt},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function seal(seed,pass) {
  const salt=crypto.getRandomValues(new Uint8Array(32)), iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await wrapKey(pass,salt);
  const box=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},key,seed);
  return {v:1,salt:hex(salt),iv:hex(iv),box:hex(new Uint8Array(box))};
}
export async function unseal(file,pass) {
  if (!file || file.v!==1) throw Error('Unsupported key file');
  const salt=unhex(file.salt,32), iv=unhex(file.iv,12), box=unhex(file.box,48);
  const key=await wrapKey(pass,salt);
  return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad},key,box));
}
export function publicKey(seed) {
  const kp=ml_dsa44.keygen(seed);
  try { return kp.publicKey; } finally {kp.secretKey.fill(0);}
}
export function signGenerate(seed, device, challenge, seconds, style, lyrics) {
  if (!(seed instanceof Uint8Array) || seed.length!==32) throw Error('Unlock a valid key first.');
  const a=enc.encode(style), b=enc.encode(lyrics);
  if (!Number.isInteger(seconds)||seconds<5||seconds>180||!style.trim()||a.length>1000||b.length>5000) throw Error('Check duration, style, or lyrics length.');
  const fields=new Uint8Array(6);
  fields[0]=1; fields[1]=seconds;
  new DataView(fields.buffer).setUint16(2,a.length);
  new DataView(fields.buffer).setUint16(4,b.length);
  const message=join(DOMAIN,unhex(device,32),unhex(challenge,32),fields,a,b);
  const kp=ml_dsa44.keygen(seed);
  try { return join(ml_dsa44.sign(message,kp.secretKey),message); }
  finally {kp.secretKey.fill(0);}
}

