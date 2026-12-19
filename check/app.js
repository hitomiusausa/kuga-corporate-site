const API = 'https://kuga-entry-check-api.hitomiusausa.workers.dev';
const $ = id => document.getElementById(id);
const sources = new Set(['tools','home','ai','web','guide','widget','share','test']);
const source = sources.has(new URLSearchParams(location.search).get('src')) ? new URLSearchParams(location.search).get('src') : 'direct';
const e = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let report = null, reportText = '', demo = false;
export function track(event) {
  fetch(`${API}/event`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({event,source}),keepalive:true}).catch(()=>{});
}
track('visit');
let toastTimer;
function toast(message) { $('toast').textContent=message; $('toast').hidden=false; clearTimeout(toastTimer); toastTimer=setTimeout(()=>{$('toast').hidden=true;},4500); }
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('コピーしました。'); return true; }
  catch {
    const el=document.createElement('textarea');el.value=text;el.style.position='fixed';el.style.opacity='0';document.body.append(el);el.select();
    let ok=false; try {ok=document.execCommand('copy');} catch {} el.remove();
    if(ok)toast('コピーしました。');else{toast('コピーできませんでした。「メモを保存」をお使いください。');}return ok;
  }
}
function showTab(name,focus=false) {
  for(const tab of ['url','plan']) {const selected=tab===name;$(`tab-${tab}`).setAttribute('aria-selected',String(selected));$(`tab-${tab}`).tabIndex=selected?0:-1;$(`${tab}-panel`).hidden=!selected;}
  if(focus)$(`tab-${name}`).focus();
}
for(const name of ['url','plan']) {
  $(`tab-${name}`).addEventListener('click',()=>showTab(name));
  $(`tab-${name}`).addEventListener('keydown',event=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();showTab(event.key==='Home'?'url':event.key==='End'?'plan':name==='url'?'plan':'url',true);}});
}
try {
  const fragment=new URLSearchParams(location.hash.slice(1));
  const pending=fragment.get('url');
  if(pending){$('site-url').value=pending.slice(0,1800);history.replaceState(null,'',location.pathname+location.search);$('start').scrollIntoView();}
}catch{}

function date(iso) { return new Intl.DateTimeFormat('ja-JP',{dateStyle:'medium',timeStyle:'short'}).format(new Date(iso)); }
function priorities(r) {return r.checks.filter(c=>c.status==='review' && c.id!=='translation').sort((a,b)=>a.priority-b.priority).slice(0,3);}
function reportToText(r) {
  return `${demo?'【見本：架空のサイト】\n':''}Web集客 入口チェック\n${r.title}\n${r.url}\n点検日時：${date(r.checkedAt)}\n\n${r.limits.replaceAll('要確認','見直しのヒント')}\n\n【優先して確かめたいこと】\n${priorities(r).map((c,i)=>`${i+1}. ${c.title}\n${c.action}`).join('\n\n') || '自動確認項目の次は、下の実操作を確認してください。'}\n\n【14項目の確認結果】\n${r.checks.map(c=>`・${c.title}：${c.status==='found'?'確認できた':'見直しのヒント'}\n確認した情報：${c.evidence}\n次の一歩：${c.action}`).join('\n\n')}\n\n【最後に、スマホで確かめたいこと】\n・何を頼めるか、初めて見た人に伝わるか\n・問い合わせボタンが見つかり、実際に送信できるか\n・料金と対応範囲が、自分のお客様に分かりやすいか\n\n作成：https://kugainc.com/check/\n運営：くうが株式会社\n`;
}
const consultByGoal = {
 web:{topic:'web',title:'気になるところから、一緒に。',text:'改善したい箇所の調整から、ホームページの制作まで。点検メモを添えて、くうがに相談できます。',href:'https://usamimidsgn.com/?utm_source=kuga_entry_check&utm_medium=referral&utm_campaign=entry_check',label:'うさみみWebデザインを見る ↗'},
 international:{topic:'netdelink',title:'外国語の入口を、整える。',text:'誰に、何語で、どう対応するか。行政書士事務所向けの多言語サイトを手がける、くうがに相談できます。',href:'https://netdelink.com/?utm_source=kuga_entry_check&utm_medium=referral&utm_campaign=entry_check',label:'ネットでLINKを見る ↗'},
 automation:{topic:'ai',title:'相談の「その後」も、軽く。',text:'問い合わせの整理や、繰り返し行う事務。自社で開発・運用しているくうがが、AIの活用方法から一緒に考えます。',href:'/ai?utm_source=kuga_entry_check&utm_medium=referral',label:'AI活用サポートを見る ↗'}
};
function consultHTML(goal) {
  const c=consultByGoal[goal] || consultByGoal.web;
  return `<div class="consult-box"><div><h3>${c.title}</h3><p>${c.text}</p><a class="button" id="consult" href="/contact?topic=${c.topic}&amp;from=entry-check">このメモを添えて相談する</a><p class="consult-note">メモを入れた相談フォームが開きます。内容を編集してから送信できます。制作・個別のお手伝いは、お見積もりしてから進めます。</p></div><div><h3>メモは、いつもの相談相手にも。</h3><p>ご自身で見直すときも、いつもの制作会社に頼むときも。必要なところだけ使えるよう、メモを残しておけます。</p><a href="${c.href}" id="service-link">${c.label}</a></div></div>`;
}
function actionHTML() {return '<div class="result-actions"><button type="button" class="button outline" id="copy-report">メモをコピー</button><button type="button" class="button outline" id="save-report">メモを保存</button><button type="button" class="button outline" id="print-report">印刷・PDF</button><button type="button" class="button outline" id="share-tool">ツールを紹介 ↗</button></div>';}
function bindActions(goal) {
  $('copy-report').addEventListener('click',()=>copy(reportText));
  $('save-report').addEventListener('click',()=>{
    const blob=new Blob([reportText],{type:'text/plain;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`web-entry-check-${new Date().toISOString().slice(0,10)}.txt`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);if(!demo)track('download');
  });
  $('print-report').addEventListener('click',()=>{window.print();if(!demo)track('print');});
  $('share-tool').addEventListener('click',async()=>{
    const url='https://kugainc.com/check/?src=share';
    if(navigator.share){try{await navigator.share({title:'Web集客 入口チェック',text:'ホームページの入口を14項目で点検。無料・登録不要。',url});track('share');}catch(err){if(err.name!=='AbortError' && await copy(url))track('share');}}
    else if(await copy(url))track('share');
  });
  $('consult').addEventListener('click',()=>{
    try {sessionStorage.setItem('kuga-entry-consult',JSON.stringify({created:Date.now(),source,text:reportText.slice(0,16000)}));}catch{}
    if(!demo)track('consult_click');
  });
  $('service-link').addEventListener('click',()=>{if(!demo)track('consult_click');});
}
function revealResults() {$('results').hidden=false;$('results').focus({preventScroll:true});$('results').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}
function render(r, isDemo=false) {
  report=r;demo=isDemo;reportText=reportToText(r);
  const next=priorities(r), found=r.checks.filter(c=>c.status==='found').length;
  const groups=[...new Set(r.checks.map(c=>c.group))];
  $('results').innerHTML=`${demo?'<p class="demo-badge">架空の教室を使った、結果の見本です。</p>':''}<div class="result-top"><div><p class="eyebrow">今のページを、見直すために</p><h2>ホームページの確認メモ</h2><p class="result-url">${e(r.title || 'ページタイトル未確認')}<br>${e(r.url)}<br>点検：${e(date(r.checkedAt))}</p></div><div class="result-summary"><div><b>${found}</b>確認できた</div><div><b>${r.checks.length-found}</b>見直しのヒント</div></div></div><p class="result-limits">${e(r.limits.replaceAll('要確認','見直しのヒント'))} 「確認できた」は、ページに情報が見つかったという意味です。内容が分かりやすいかは、実際に読んで確かめてみてください。</p>${actionHTML()}<h3>${next.length?'はじめに見直したいこと':'次は、スマホで確かめてみましょう。'}</h3><div class="priority-grid">${next.map((c,i)=>`<article class="priority-card"><p class="eyebrow">見直しのヒント ${i+1}</p><h3>${e(c.title)}</h3><p>${e(c.action)}</p></article>`).join('')}</div>${groups.map(group=>`<div class="check-group"><h3>${e(group)}</h3>${r.checks.filter(c=>c.group===group).map(c=>`<article class="check-item"><div><span class="status ${c.status}">${c.status==='found'?'確認できた':'見直しのヒント'}</span><h4>${e(c.title)}</h4></div><div><p>${e(c.action)}</p><details class="evidence-panel"><summary>確認した情報を見る</summary><p class="evidence">${e(c.evidence)}</p></details></div></article>`).join('')}</div>`).join('')}<h3>最後に、スマホで確かめたいこと。</h3><ul class="manual-list"><li>何を頼めるか、初めて見た人に伝わりますか？</li><li>問い合わせボタンが見つかり、実際に送信できますか？</li><li>料金と対応範囲が、お客様に分かりやすく書かれていますか？</li></ul>${consultHTML($('goal').value)}`;
  bindActions($('goal').value);revealResults();
}

$('audit-form').addEventListener('submit',async event=>{
  event.preventDefault();if($('audit-submit').disabled)return;
  $('error').hidden=true;$('results').hidden=true;$('audit-submit').disabled=true;$('audit-form').setAttribute('aria-busy','true');$('progress').textContent='公開ページを確認しています。通常は数秒、最大で約20秒かかります。';
  const signal=AbortSignal.timeout(25000);
  try {
    const response=await fetch(`${API}/audit`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:$('site-url').value.trim(),source}),signal});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error || 'このページを確認できませんでした。');
    if(!Array.isArray(data.checks) || data.checks.length!==14)throw new Error('確認メモを受け取れませんでした。少し時間をおいて、もう一度お試しください。');
    render(data);
    $('progress').textContent='チェックが完了しました。';
  } catch(err){$('error').textContent=err.name==='TimeoutError'?'時間内に読み取れませんでした。別のページか、時間をおいてお試しください。':err instanceof TypeError?'通信できませんでした。接続を確認して、もう一度お試しください。':err.message || '通信できませんでした。接続を確認してください。';$('error').hidden=false;$('progress').textContent='';}
  finally{$('audit-submit').disabled=false;$('audit-form').removeAttribute('aria-busy');}
});

$('sample').addEventListener('click',async()=>{
  try{const response=await fetch('/check/sample.json');if(!response.ok)throw new Error();render(await response.json(),true);}catch{toast('見本を読み込めませんでした。ページを再読み込みしてください。');}
});
$('copy-embed').addEventListener('click',async()=>{if(await copy($('embed-code').value))track('embed_copy');});
$('plan-form').addEventListener('submit',event=>{
  event.preventDefault();demo=false;report=null;
  const business=$('business').value.trim(), audience=$('audience').value.trim(), offer=$('offer').value.trim(), area=$('area').value.trim(), action=$('next-action').value;
  if(![business,audience,offer,area].every(Boolean))return;
  const heading=`${area}で、${offer}。`;
  const intro=`${business}は、${audience}のために、${offer}をお届けします。`;
  reportText=`ホームページの準備メモ\n作成：${date(new Date().toISOString())}\n\n【事業名】${business}\n【対象のお客様】${audience}\n【提供すること】${offer}\n【地域・提供場所】${area}\n【最初の行動】${action}\n\n【冒頭文のたたき台】\n${heading}\n${intro}\nボタン：${action}\n※入力を定型文に整理しています。公開前に事業に合う自然な文章に調整してください。\n\n【ページに用意するもの】\n1. 誰に、何を提供するか（上の冒頭文）\n2. サービス内容と実際の写真\n3. 料金・含まれるもの・追加費用\n4. 利用までの流れ（相談→確認→申し込み）\n5. 場所・対応範囲・営業時間\n6. 運営者の情報・連絡先\n7. よくある質問（初心者対応・持ち物・キャンセルなど）\n8. ${action}ための入口\n\n【制作前に確認したいこと】\n・写真や実績の掲載許可は取れているか\n・料金と対応範囲は決まっているか\n・問い合わせに誰が、いつ返事するか\n・ドメインや画像の権利・契約は誰が管理するか\n\n【相談したいこと】\n（ここに予算・時期・困っていることを書き足してください）\n\n作成：https://kugainc.com/check/\n運営：くうが株式会社\n`;
  $('results').innerHTML=`<p class="eyebrow">ホームページをつくる前に</p><h2>ホームページの準備メモ</h2><p class="result-limits">お答えいただいた内容を、ひな形に沿ってまとめました。ご自身の言葉に直しながらお使いください。入力内容は送信していません。</p>${actionHTML()}<div class="plan-output">${e(reportText)}</div>${consultHTML('web')}`;
  bindActions('web');revealResults();track('plan_created');
});

// Include the evidence in printed copies, then restore the reader's open sections.
addEventListener('beforeprint',()=>{document.querySelectorAll('.evidence-panel').forEach(node=>{node.dataset.printWasOpen=String(node.open);node.open=true;});});
addEventListener('afterprint',()=>{document.querySelectorAll('.evidence-panel').forEach(node=>{node.open=node.dataset.printWasOpen==='true';delete node.dataset.printWasOpen;});});
