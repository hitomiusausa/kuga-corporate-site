import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {validate} from '../src/data.js';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {PNG} from 'pngjs';
const valid={name:'架空のテスト工房',nameEn:'Fictional studio',address:'架空の所在地',addressEn:'Fictional location',map:'https://example.com/map',contact:'https://example.com/contact',kind:'experience',entrance:'steps',stepCount:1,stepHeight:8,doorWidth:80,door:'manual',toilet:'unknown',elevator:'ground',seating:'chairs',booking:'required',payment:['cash'],languages:['ja'],quiet:'',quietEn:'',note:'',noteEn:'',checkedAt:'2026-12-19',permission:true};
test('data validation preserves unknowns and rejects unsupported or unsafe inputs',()=>{
 const d=validate(valid);assert.equal(d.toilet,'unknown');assert.equal(d.stepHeight,8);assert.equal(validate({...valid,entrance:'level'}).stepHeight,null);
 for(const change of [{name:''},{contact:'javascript:alert(1)'},{contact:'https://user:password@example.com/'},{stepCount:1.2},{stepHeight:-1},{doorWidth:Infinity},{checkedAt:'2099-01-01'},{checkedAt:'2026-02-30'},{toilet:'accessible'},{permission:false},{payment:['not-a-method']}])assert.throws(()=>validate({...valid,...change}));
});
test('fixed URL QR can be read by an independent decoder',async()=>{
 const target='https://kugainc.com/visit-card/card/?id=01234567-89ab-4def-8123-456789abcdef';
 const png=PNG.sync.read(await QRCode.toBuffer(target,{margin:4,width:480,errorCorrectionLevel:'M'}));
 const decoded=jsQR(new Uint8ClampedArray(png.data),png.width,png.height);assert.equal(decoded.data,target);
});
test('real Worker/D1 lifecycle, permission boundaries, conflicts and capacity',async t=>{
 const out=await build({entryPoints:['src/index.js'],bundle:true,format:'esm',write:false,target:'es2022'});
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:out.outputFiles[0].text,compatibilityDate:'2026-12-19',d1Databases:['CARDS']}));
 try{
  const {CARDS}=await mf.getBindings();await CARDS.exec((await readFile('schema.sql','utf8')).replaceAll('\n',' '));
  const createBody=data=>({data,id:crypto.randomUUID(),token:Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('')});
  const call=(path,{method='GET',body,token,origin='https://kugainc.com'}={})=>mf.dispatchFetch('https://test'+path,{method,headers:{origin,...(body!==undefined?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{})},body:body!==undefined?JSON.stringify(body):undefined});
  let a,b;
  await t.test('create returns an edit key once; reads contain no key or hash',async()=>{
   const response=await call('/cards',{method:'POST',body:createBody(valid)});assert.equal(response.status,201);a=await response.json();assert.match(a.token,/^[0-9a-f]{64}$/);assert.equal(a.version,1);
   const repeat=await call('/cards',{method:'POST',body:{data:valid,id:a.id,token:a.token}});assert.equal(repeat.status,200);assert.equal((await repeat.json()).id,a.id);
   assert.equal((await CARDS.prepare('SELECT COUNT(*) AS n FROM cards').first()).n,1);
   assert.equal((await call('/cards',{method:'POST',body:{data:valid,id:a.id,token:'0'.repeat(64)}})).status,401);
   const read=await (await call('/cards/'+a.id)).json();assert.equal(read.data.doorWidth,80);assert.equal('token'in read,false);assert.equal('token_hash'in read,false);
   const row=await CARDS.prepare('SELECT token_hash FROM cards WHERE id=?').bind(a.id).first();assert.notEqual(row.token_hash,a.token);
   b=await (await call('/cards',{method:'POST',body:createBody({...valid,name:'別の架空施設'})})).json();
  });
  await t.test('missing, wrong and another card key cannot edit or authenticate',async()=>{
   assert.equal((await call('/cards/'+a.id,{method:'PUT',body:{data:valid,version:1}})).status,401);
   assert.equal((await call('/cards/'+a.id,{method:'DELETE',token:b.token})).status,401);
   assert.equal((await call('/cards/'+a.id,{token:b.token})).status,401);
   assert.equal((await call('/cards/'+a.id,{token:a.token})).status,200);
  });
  await t.test('versioned edits prevent stale overwrites and preserve the public ID',async()=>{
   const response=await call('/cards/'+a.id,{method:'PUT',token:a.token,body:{data:{...valid,note:'更新した案内'},version:1}});assert.equal(response.status,200);const updated=await response.json();assert.equal(updated.id,a.id);assert.equal(updated.version,2);assert.equal('token'in updated,false);
   assert.equal((await call('/cards/'+a.id,{method:'PUT',token:a.token,body:{data:{...valid,note:'古い画面'},version:1}})).status,409);
   assert.equal((await (await call('/cards/'+a.id)).json()).data.note,'更新した案内');
   assert.equal((await call('/cards',{method:'POST',body:{data:valid,id:a.id,token:a.token}})).status,409);
  });
  await t.test('delete affects only the authenticated card',async()=>{
   assert.equal((await call('/cards/'+a.id,{method:'DELETE',token:a.token})).status,200);
   assert.equal((await call('/cards/'+a.id)).status,404);assert.equal((await call('/cards/'+b.id)).status,200);
  });
  await t.test('foreign origins, oversized payloads, malformed JSON and listing are rejected',async()=>{
   assert.equal((await call('/cards',{method:'POST',body:createBody(valid),origin:'https://evil.example'})).status,403);
   assert.equal((await call('/cards',{method:'POST',body:{data:{...valid,note:'x'.repeat(17000)}}})).status,413);
   assert.equal((await mf.dispatchFetch('https://test/cards',{method:'POST',headers:{origin:'https://kugainc.com','content-type':'application/json'},body:'{'})).status,400);
   assert.equal((await call('/cards')).status,404);
  });
  await t.test('beta capacity is enforced atomically at 200 cards',async()=>{
   await CARDS.exec("WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM n WHERE x<199) INSERT INTO cards(id,token_hash,data,created_at,updated_at) SELECT 'seed-'||x,'hash','{}','now','now' FROM n;");
   assert.equal((await call('/cards',{method:'POST',body:createBody(valid)})).status,503);
   assert.equal((await CARDS.prepare('SELECT COUNT(*) AS n FROM cards').first()).n,200);
  });
 }finally{await mf.dispose();}
});
