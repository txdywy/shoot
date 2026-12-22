import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import worker from '../src/index.mjs';
const full = Uint8Array.from({length:20}, (_,i)=>i);
const origin='https://shoot.test';
const track='/audio/arena-loop-v1.mp3';
function fixture() {
 const calls=[];
 const env={ASSETS:{fetch(input){
  calls.push(input);
  return new Response(input.method==='HEAD'?null:full,{status:200,headers:{'Content-Type':'audio/mpeg','Content-Length':String(full.length),'ETag':'"version-one"'}});
 }}};
 const get=(headers={},path=track,method='GET')=>worker.fetch(new Request(origin+path,{headers,method}),env);
 return {get,calls};
}
test('Safari probe and effect seeks get exact 206 slices and valid MIME', async()=>{
 for(const [range,want,bytes] of [
  ['bytes=0-1','bytes 0-1/20',[0,1]],
  ['bytes=4-9','bytes 4-9/20',[4,5,6,7,8,9]],
  ['bytes=17-','bytes 17-19/20',[17,18,19]],
  ['bytes=-3','bytes 17-19/20',[17,18,19]],
  ['bytes=-999','bytes 0-19/20',[...full]],
 ]){
  const {get,calls}=fixture();
  const r=await get({Range:range});
  assert.equal(r.status,206);
  assert.equal(r.headers.get('Content-Range'),want);
  assert.equal(r.headers.get('Content-Type'),'audio/mpeg');
  assert.equal(r.headers.get('Accept-Ranges'),'bytes');
  assert.equal(r.headers.get('Content-Length'),String(bytes.length));
  assert.deepEqual([...new Uint8Array(await r.arrayBuffer())],bytes);
  assert.equal(calls[0].headers.has('Range'),false);
 }
});
test('every direct game sound support the Safari audio probe', async()=>{
 for (const file of ['board','floor','floor-soft','rim','rim-soft','net']) {
   const {get}=fixture();
   const r=await get({Range:'bytes=0-1'}, '/audio/court-'+file+'-v2.mp3');
   assert.equal(r.status,206);
   assert.deepEqual([...new Uint8Array(await r.arrayBuffer())],[0,1]);
 }
});
test('invalid bounds, unsupported range syntax, stale validators and HEAD', async()=>{
 const {get}=fixture();
 for(const Range of ['bytes=99-100','bytes=8-2','bytes=-0']){
  const r=await get({Range});
  assert.equal(r.status,416);assert.equal(r.headers.get('Content-Range'),'bytes */20');
  assert.equal((await r.arrayBuffer()).byteLength,0);
 }
 for(const Range of ['chars=1-2','bytes=1-2,5-6','bytes=-']) assert.equal((await get({Range})).status,200);
 assert.equal((await get({Range:'bytes=0-1','If-Range':'"other"'})).status,200);
 assert.equal((await get({Range:'bytes=0-1','If-Range':'"version-one"'})).status,206);
 const r=await get({Range:'bytes=0-1'},track,'HEAD');
 assert.equal(r.status,200);assert.equal(r.headers.get('Accept-Ranges'),'bytes');assert.equal(await r.text(),'');
});
test('normal assets and health route are unchanged',async()=>{
 const {get,calls}=fixture();
 await get({Range:'bytes=0-1'},'/loader-ball.webp');
 assert.equal(calls[0].headers.get('Range'),'bytes=0-1');
 assert.deepEqual(await (await get({},'/healthz')).json(),{status:'ok'});
});


test('the native long music mix supports Safari byte ranges without raising the audio cap', async () => {
  const path = '/audio/arena-loop-v3.mp3';
  const asset = await readFile(new URL('../public'+path, import.meta.url));
  assert.ok(asset.length > 200000 && asset.length <= 256 * 1024);
  const env={ASSETS:{fetch() {
    return new Response(asset,{headers:{'Content-Type':'audio/mpeg','Content-Length':String(asset.length)}});
  }}};
  const r=await worker.fetch(new Request(origin+path,{headers:{Range:'bytes=0-1'}}),env);
  assert.equal(r.status,206);
  assert.equal(r.headers.get('Content-Range'), 'bytes 0-1/'+asset.length);
  assert.deepEqual(Buffer.from(await r.arrayBuffer()),asset.subarray(0,2));
});
