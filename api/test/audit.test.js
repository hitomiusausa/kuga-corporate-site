import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicURL,publicIP,fetchPage,buildReport} from '../src/audit.js';
import api from '../src/index.js';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';

test('only public HTTPS URLs, without private URL parameters, are accepted',()=>{
  assert.equal(publicURL('kugainc.com/path').href,'https://kugainc.com/path');
  for(const url of ['http://kugainc.com/','https://localhost','https://127.0.0.1/','https://2130706433','https://[::1]','https://foo.local/','https://user:pass@kugainc.com/','https://kugainc.com:8080/','https://kugainc.com/?token=private','https://kugainc.com/#private','file:///etc/passwd','https://foo.example/','https://kugainc.com./'])assert.throws(()=>publicURL(url),url);
});

test('private, reserved and alternate IP representations are excluded',()=>{
  for(const ip of ['127.0.0.1','0.0.0.0','10.1.1.1','169.254.169.254','172.16.0.1','192.168.0.1','100.64.0.1','192.0.2.1','198.51.100.1','203.0.113.1','224.0.0.1','::1','::ffff:127.0.0.1','fe80::1','fc00::1','2001:db8::1','2001:0020::1','2002:7f00:1::','3fff::1','bad'])assert.equal(publicIP(ip),false,ip);
  for(const ip of ['1.1.1.1','8.8.8.8','2606:4700:4700::1111','2001:4860:4860::8888'])assert.equal(publicIP(ip),true,ip);
});

const dns=(ip='1.1.1.1')=>Response.json({Status:0,Answer:[{type:1,data:ip}]});
test('DNS is checked before fetching, and private DNS destinations are not fetched',async()=>{
  let pages=0;
  await assert.rejects(()=>fetchPage('https://public-site.com/',async(url)=>{if(url.startsWith('https://cloudflare-dns.com/'))return dns('10.0.0.1');pages++;return new Response('');}));
  assert.equal(pages,0);
});

test('redirects to private hosts and token URLs are blocked, with no forwarded credentials',async()=>{
  for(const dest of ['https://127.0.0.1/','https://private.local/','https://public-site.com/?secret=x']){
    let pages=0;
    await assert.rejects(()=>fetchPage('https://public-site.com/',async(url,options)=>{
      if(url.startsWith('https://cloudflare-dns.com/'))return dns();
      pages++;assert.equal(options.redirect,'manual');assert.equal(options.headers.Cookie,undefined);assert.equal(options.headers.Authorization,undefined);
      return new Response('',{status:302,headers:{location:dest}});
    }));assert.equal(pages,1);
  }
});

test('public redirects are re-resolved and final HTML is decoded',async()=>{
  let calls=0;
  const p=await fetchPage('https://public-site.com/',async(url)=>{
    if(url.startsWith('https://cloudflare-dns.com/'))return dns();
    calls++;return calls===1?new Response('',{status:301,headers:{location:'/home'}}):new Response('<title>日本語</title>',{headers:{'content-type':'text/html; charset=utf-8'}});
  });assert.equal(p.url,'https://public-site.com/home');assert.equal(p.html,'<title>日本語</title>');assert.equal(calls,2);
});

test('non-HTML, error responses and oversized pages return useful errors',async()=>{
  for(const response of [()=>new Response('pdf',{headers:{'content-type':'application/pdf'}}),()=>new Response('blocked',{status:403}),()=>new Response('a'.repeat(1_500_001),{headers:{'content-type':'text/html'}})]){
    await assert.rejects(()=>fetchPage('https://public-site.com/',async(url)=>url.startsWith('https://cloudflare-dns.com/')?dns():response()));
  }
});

test('HTMLRewriter reads real elements, ignores commented tags, and decodes entities',async()=>{
  const out=await build({stdin:{contents:`import {inspectHTML,buildReport} from './src/audit.js';export default {async fetch(r){const p={html:await r.text(),url:'https://public-site.com/',size:100,robotsHeader:r.headers.get('x-robots-tag')||''};return Response.json(buildReport(p,await inspectHTML(p)));}}`,resolveDir:process.cwd()},bundle:true,format:'esm',write:false,target:'es2022'});
  const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:out.outputFiles[0].text,compatibilityDate:'2026-12-19'}));
  try {
    const html=`<!doctype html><html lang="ja"><head><title>Tea &amp; Music</title><meta name="description" content="地域の教室"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, follow"><link rel="canonical" href="https://public-site.com/"><meta property="og:title" content="Music"><meta property="og:image" content="/photo.jpg"><link rel="alternate" hreflang="ja" href="/"><link rel="alternate" hreflang="en" href="/en/"><script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization"}</script></head><body><h1>Tea <em>&amp;</em> Music</h1><p>月額料金 8,000円（税込）</p><address>所在地：愛知県日進市</address><a href="/contact/">お問い合わせ</a><img src="/decoration.jpg" alt=""><img src="/photo.jpg"><!-- <img src="ghost.jpg"><meta name="robots" content="index"> --></body></html>`;
    const r=await (await mf.dispatchFetch('https://test/',{method:'POST',body:html})).json();
    assert.equal(r.title,'Tea & Music');assert.equal(r.checks.length,14);
    const c=id=>r.checks.find(c=>c.id===id);
    assert.equal(c('contact').status,'found');assert.equal(c('price').status,'found');assert.equal(c('area').status,'found');
    assert.equal(c('heading').evidence,'h1を1件確認：Tea & Music');
    assert.equal(c('index').status,'review');assert.match(c('alt').evidence,/画像2件.*画像1件/);
    assert.equal(c('translation').status,'found');assert.equal(c('schema').status,'found');
    const empty=await (await mf.dispatchFetch('https://test/',{method:'POST',body:'<!-- <title>fake</title><a href="/contact">contact</a> --><script>const price="料金無料";</script><a href="/information/">事業案内</a><div id="root"></div>',headers:{'x-robots-tag':'noindex'}})).json();
    assert.equal(empty.title,'');assert.equal(empty.checks.find(c=>c.id==='contact').status,'review');assert.equal(empty.checks.find(c=>c.id==='price').status,'review');assert.equal(empty.checks.find(c=>c.id==='index').status,'review');
  }finally{await mf.dispose();}
});

test('API rejects foreign origins, oversized bodies, bad JSON and excessive use',async()=>{
  const env={AUDIT_LIMIT:{limit:async()=>({success:true})},EVENT_LIMIT:{limit:async()=>({success:true})}};
  const ctx={waitUntil:()=>{}};
  const req=(body,origin='https://kugainc.com',path='/audit')=>new Request('https://api.test'+path,{method:'POST',headers:{origin,'content-type':'application/json'},body});
  assert.equal((await api.fetch(req('{}','https://evil.com'),env,ctx)).status,403);
  assert.equal((await api.fetch(req('{'),env,ctx)).status,400);
  assert.equal((await api.fetch(req('null'),env,ctx)).status,400);
  assert.equal((await api.fetch(req('x'.repeat(4100)),env,ctx)).status,413);
  assert.equal((await api.fetch(req('{}'),{AUDIT_LIMIT:{limit:async()=>({success:false})}},ctx)).status,429);
  const event=await api.fetch(req('{"event":"visit","source":"arbitrary-user-url"}','https://kugainc.com','/event'),env,ctx);
  assert.equal(event.status,200);assert.equal(event.headers.get('Access-Control-Allow-Origin'),'https://kugainc.com');
});
