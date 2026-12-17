import test from 'node:test';
import assert from 'node:assert/strict';
import {ml_dsa44} from '@noble/post-quantum/ml-dsa.js';
import {publicKey,seal,unseal,signGenerate} from './signer.mjs';
test('the encrypted seed stays usable only with the expected passphrase',async()=>{
  const seed=new Uint8Array(32).fill(7), pass='fixture passphrase, not a credential';
  const box=await seal(seed,pass);
  assert.deepEqual(await unseal(box,pass),seed);
  await assert.rejects(unseal(box,'another fixture passphrase'));
});
test('signature binds the device, challenge, operation and payload',()=>{
  const seed=new Uint8Array(32).fill(7);
  const frame=signGenerate(seed,'08'.repeat(32),'09'.repeat(32),8,'piano','');
  const sig=frame.slice(0,2420), msg=frame.slice(2420);
  assert(ml_dsa44.verify(sig,msg,publicKey(seed)));
  msg[msg.length-1]^=1;
  assert(!ml_dsa44.verify(sig,msg,publicKey(seed)));
  assert.throws(()=>signGenerate(seed,'08'.repeat(31),'09'.repeat(32),8,'piano',''));
});
