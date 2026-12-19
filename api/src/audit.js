import ipaddr from 'ipaddr.js';
import { decodeHTML } from 'entities';

export class AuditError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

// Only ordinary public HTTPS web pages. Query strings may contain private tokens.
export function publicURL(input) {
  if (typeof input !== 'string' || input.length > 1800) throw new AuditError('URLを確認してください。');
  let u;
  try { u = new URL(input.includes('://') ? input.trim() : `https://${input.trim()}`); }
  catch { throw new AuditError('https:// から始まるWebサイトのURLを入力してください。'); }
  const host = u.hostname.toLowerCase();
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443') || u.search || u.hash ||
      host.endsWith('.') || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host) ||
      /(?:^|\.)(?:localhost|local|internal|test|invalid|example|onion|arpa)$/.test(host)) {
    throw new AuditError('一般公開されたHTTPSのURLを使ってください。ログイン用URL・IPアドレス・? や # を含むURLは使えません。');
  }
  return u;
}

export function publicIP(ip) {
  try {
    const addr=ipaddr.parse(ip);
    return addr.range()==='unicast' && (addr.kind()==='ipv4' || /^[23][0-9a-f]{3}:/i.test(addr.toNormalizedString()));
  } catch { return false; }
}

async function checkDNS(host, net, signal) {
  const responses = await Promise.all(['A','AAAA'].map(async type => {
    const r = await net(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`, {
      headers: { accept: 'application/dns-json' }, signal
    });
    if (!r.ok) throw new AuditError('接続先を確認できませんでした。時間をおいてお試しください。', 502);
    const data = await r.json();
    if (![0,3].includes(data.Status)) throw new AuditError('DNS応答を確認できませんでした。', 502);
    return (data.Answer || []).filter(a => a.type === 1 || a.type === 28).map(a => a.data);
  }));
  const ips = responses.flat();
  if (!ips.length || ips.some(ip => !publicIP(ip))) throw new AuditError('一般公開されたWebサイトのみチェックできます。');
}

export async function fetchPage(input, net = fetch) {
  let url = publicURL(input);
  const signal = AbortSignal.timeout(18000);
  for (let i = 0; i < 4; i++) {
    await checkDNS(url.hostname, net, signal);
    const response = await net(url.href, {
      redirect: 'manual', signal,
      headers: { 'User-Agent': 'KugaEntryCheck/1.0 (+https://kugainc.com/check/)', accept: 'text/html' }
    });
    if ([301,302,303,307,308].includes(response.status)) {
      const target = response.headers.get('location');
      await response.body?.cancel();
      if (!target) throw new AuditError('転送先を確認できませんでした。', 422);
      url = publicURL(new URL(target, url).href);
      continue;
    }
    if (!response.ok) { await response.body?.cancel(); throw new AuditError(`サイトがHTTP ${response.status}を返しました。アクセス制限のあるページは確認できません。`, 422); }
    if (!response.headers.get('content-type')?.toLowerCase().includes('text/html')) { await response.body?.cancel(); throw new AuditError('HTMLのWebページを指定してください。', 422); }
    const reader = response.body.getReader();
    const parts = []; let size = 0;
    try {
      while (true) {
        const {done,value} = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 1_500_000) throw new AuditError('ページが大きいため確認できませんでした（上限1.5MB）。', 422);
        parts.push(value);
      }
    } catch (e) { await reader.cancel(); throw e; }
    const bytes = new Uint8Array(size); let offset = 0;
    for (const part of parts) { bytes.set(part, offset); offset += part.length; }
    const charset = response.headers.get('content-type').match(/charset\s*=\s*["']?([\w-]+)/i)?.[1] || 'utf-8';
    let html;
    try { html = new TextDecoder(charset).decode(bytes); } catch { throw new AuditError('ページの文字コードを読み取れませんでした。', 422); }
    return { html, url: url.href, size, robotsHeader: response.headers.get('x-robots-tag') || '' };
  }
  throw new AuditError('転送が多いため確認できませんでした。最終的に表示されるURLを入力してください。', 422);
}

const clean = (s, max = 180) => String(s || '').replace(/\s+/g, ' ').trim().slice(0,max);

export async function inspectHTML(page) {
  const s = { title:'', description:'', viewport:'', lang:'', h1:[], links:[], images:0, missingAlt:0, forms:0, text:'', ogTitle:'', ogImage:'', canonical:'', robots:page.robotsHeader, languages:[], jsonld:[] };
  let heading = null, json = null;
  const rewriter = new HTMLRewriter()
    .on('html', {element(e){ s.lang = e.getAttribute('lang') || ''; }})
    .on('title', {text(t){ s.title += t.text; }})
    .on('meta', {element(e){
      const n = (e.getAttribute('name') || e.getAttribute('property') || '').toLowerCase();
      const c = e.getAttribute('content') || '';
      const key = {description:'description',viewport:'viewport','og:title':'ogTitle','og:image':'ogImage'}[n];
      if (key) s[key] = c;
      if (n === 'robots' || n === 'googlebot') s.robots += ` ${c}`;
    }})
    .on('link', {element(e){
      const rel = (e.getAttribute('rel') || '').toLowerCase().split(/\s+/);
      if (rel.includes('canonical')) s.canonical = e.getAttribute('href') || '';
      if (rel.includes('alternate') && e.getAttribute('hreflang')) s.languages.push(e.getAttribute('hreflang'));
    }})
    .on('h1', {element(e){ heading = {text:''}; s.h1.push(heading); const item = heading; e.onEndTag(() => { if (heading === item) heading = null; }); },text(t){ if (heading) heading.text += t.text; }})
    .on('a', {element(e){ const href = e.getAttribute('href'); if (href && s.links.length < 1500) s.links.push(href); }})
    .on('img', {element(e){ s.images++; if (e.getAttribute('alt') === null) s.missingAlt++; }})
    .on('form', {element(){ s.forms++; }})
    .on('h1,h2,h3,p,address,li,dt,dd,td,th,button,a,label', {text(t){ if (s.text.length < 100000) s.text += t.text + ' '; }})
    .on('script[type="application/ld+json"]', {element(e){ json = {text:''}; s.jsonld.push(json); e.onEndTag(() => {json = null;}); },text(t){ if (json && json.text.length < 100000) json.text += t.text; }});
  await rewriter.transform(new Response(page.html)).text();
  s.title = clean(decodeHTML(s.title)); s.text = clean(decodeHTML(s.text), 100000); s.description = clean(decodeHTML(s.description),400);
  s.h1 = s.h1.map(h => ({text:decodeHTML(h.text)}));
  return s;
}

export function buildReport(page, s) {
  const c = (id, title, ok, evidence, action, group, priority = 2) => ({id,title,status:ok ? 'found':'review', evidence:clean(evidence,260),action,group,priority});
  const contact = s.links.find(h => /^(?:tel:|mailto:)/i.test(h) || /(?:^|[\/._?#=&-])(?:contact|inquiry|reserve|reservation|booking|form|forms)(?:$|[\/._?#=&-])|問い合わせ|予約|^https:\/\/(?:forms\.gle|lin\.ee|wa\.me)\//i.test(h));
  const price = s.text.match(/.{0,28}(?:料金|費用|価格|[0-9０-９,，]+\s*円|¥|無料|見積).{0,55}/)?.[0];
  const area = s.text.match(/.{0,18}(?:所在地|アクセス|住所|オンライン|全国対応|〒\s*\d|[都道府県市区町村].{0,8}[市区町村]).{0,65}/)?.[0];
  const noindex = /(?:^|[\s,:;])(?:noindex|none)(?:$|[\s,;])/i.test(s.robots);
  const structured = s.jsonld.some(j => { try { const value=JSON.parse(j.text); return !!value && typeof value === 'object'; } catch { return false; } });
  const checks = [
    c('contact','問い合わせへのリンク',!!contact || s.forms > 0,contact || (s.forms ? `フォーム要素を${s.forms}件確認` : '取得HTMLに問い合わせ先と判断できるリンクを確認できませんでした。'),'電話・予約・問い合わせボタンを分かりやすい名前で置き、スマホで実際に送信・発信できるか確かめましょう。','相談のしやすさ',1),
    c('price','料金・費用の手がかり',!!price,price || '取得HTMLの文章に料金・費用の手がかりを確認できませんでした。','目安の料金、含まれるもの、追加料金の条件を一緒に記載しましょう。別ページにある場合は、そのページを確認してください。','相談のしやすさ',1),
    c('area','場所・対応範囲の手がかり',!!area,area || '取得HTMLの文章に場所・対応範囲の手がかりを確認できませんでした。','対象地域、最寄り駅、オンライン対応など、お客様が利用できるか判断できる情報を記載しましょう。','相談のしやすさ',1),
    c('title','ページのタイトル',!!s.title,s.title || 'title要素の文字を確認できませんでした。','事業名に加え「誰に、何を提供するか」が伝わるタイトルに整えましょう。文字数だけで良し悪しは決まりません。','検索・紹介での伝わり方'),
    c('description','検索向けの説明文',!!s.description,s.description || 'descriptionメタタグの内容を確認できませんでした。','このページで解決できることと対象のお客様を、自然な短い文章で説明しましょう。検索結果での表示は検索エンジンが決めます。','検索・紹介での伝わり方'),
    c('heading','主な見出し',s.h1.some(h => clean(h.text)),s.h1.length ? `h1を${s.h1.length}件確認：${s.h1.map(h=>clean(h.text,60)).join(' / ')}` : 'h1見出しを確認できませんでした。','ページの中心となる内容を、具体的な言葉の見出しで伝えましょう。見出しの数だけで検索順位は決まりません。','検索・紹介での伝わり方'),
    c('index','検索の非表示指定',!noindex,noindex ? `非表示指定を確認：${s.robots}` : '取得HTMLとHTTPヘッダーにnoindex / noneを確認しませんでした。','公開ページを検索に出したい場合は、意図せずnoindexになっていないか確認しましょう。robots.txt・登録状況・検索順位はこのチェックの対象外です。','検索・紹介での伝わり方',1),
    c('viewport','スマホ向けの表示設定',/width\s*=\s*device-width/i.test(s.viewport),s.viewport || 'viewportメタタグを確認できませんでした。','viewport設定を確認し、スマホ実機で文字の大きさ・横スクロール・ボタンの押しやすさも確認しましょう。','使いやすさ'),
    c('alt','画像の代替テキストの属性',s.images > 0 && s.missingAlt === 0,s.images ? `画像${s.images}件のうち、alt属性のない画像${s.missingAlt}件。空のalt属性は不足に数えていません。` : 'img要素を確認できませんでした。画像を使わないページでは対応不要です。','内容を伝える画像には説明を、装飾画像には空のaltを設定します。説明文の適切さは人が確認してください。','使いやすさ',3),
    c('language','ページの言語設定',!!s.lang,s.lang ? `html lang="${s.lang}"` : 'html要素のlang属性を確認できませんでした。','日本語ページはjaなど、ページに合う言語を指定しましょう。読み上げや翻訳の助けになります。','使いやすさ',3),
    c('ogp','リンク紹介用の設定',!!s.ogTitle && !!s.ogImage,`og:title ${s.ogTitle ? 'あり':'未確認'} / og:image ${s.ogImage ? 'あり':'未確認'}`,'紹介リンクに見出しと画像が出るようOGPを設定しましょう。画像の取得可否や各アプリの表示は別途確認が必要です。','検索・紹介での伝わり方',3),
    c('canonical','正規URLの指定',!!s.canonical,s.canonical || 'canonicalリンクを確認できませんでした。','同じ内容を複数URLで公開している場合、正規URLを整理しましょう。指定がないことだけで問題とは限りません。','検索・紹介での伝わり方',3),
    c('schema','構造化データの手がかり',structured,structured ? 'JSONとして読み取れるJSON-LDを確認しました。' : 'JSONとして読み取れるJSON-LDを確認できませんでした。','必要な場合は実際の事業情報と一致する構造化データを設定します。検索向け仕様への適合・表示保証の検証は行っていません。','検索・紹介での伝わり方',3),
    c('translation','別言語ページの案内',new Set(s.languages.filter(l=>l !== 'x-default')).size > 1,s.languages.length ? `hreflang：${[...new Set(s.languages)].join(', ')}` : '別言語ページを示すhreflangを確認できませんでした。','外国語のお客様を受け入れる場合だけ検討しましょう。必要な言語・料金・問い合わせ対応を先に決めることが大切です。','必要に応じて',3)
  ];
  return { version:1, checkedAt:new Date().toISOString(), url:page.url, title:s.title, bytes:page.size, checks,
    limits:'入力された1ページの取得HTMLだけを確認しています。JavaScript実行後の内容、別ページ、検索順位、アクセス数、表示速度、売上、フォームの送信可否は確認していません。「要確認」は不備の断定ではありません。' };
}
