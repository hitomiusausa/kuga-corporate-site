import QRCode from './qrcode.js';
import {options,escape as e,renderCard,today,sample,publicURL,request} from './shared.js?v=20261219-beta1';
const $=id=>document.getElementById(id);
const storageKey='kuga-visit-card-managers';
let current=null,pending=null,language='ja',dirty=false;
const input=(name,label,{max=200,type='text',required=false,help=''}={})=>`<label for="${name}">${label}</label><input id="${name}" name="${name}" type="${type}" ${required?'required':''} ${type==='number'?`min="1" step="${name==='stepCount'?'1':'any'}"`:''} maxlength="${max}" ${type==='number'?`max="${max}"`:''}><p class="field-help">${help}</p>`;
const select=(name,title)=>`<label for="${name}">${title}</label><select id="${name}" name="${name}">${Object.entries(options[name]).map(([value,labels])=>`<option value="${value}">${labels[0]}</option>`).join('')}</select>`;
const multiple=(name,title)=>`<fieldset class="choice-set"><legend>${title}</legend>${Object.entries(options[name]).map(([value,labels])=>`<label><input type="checkbox" name="${name}" value="${value}">${labels[0]}</label>`).join('')}</fieldset>`;
const memo=(name,title,max)=>`<label for="${name}">${title}</label><textarea id="${name}" name="${name}" maxlength="${max}" rows="3"></textarea>`;
$('form-fields').innerHTML=`<fieldset class="editor-fieldset"><legend>お店・教室のこと</legend><p class="field-description">一般に公開できる、施設の情報を入力してください。</p>${input('name','名前',{max:80,required:true})}${input('nameEn','英語の名前（任意）',{max:100})}${select('kind','施設の種類')}${input('address','所在地',{max:180,required:true})}${input('addressEn','英語の所在地（任意）',{max:220})}${input('map','地図のURL（任意）',{type:'url',max:1000,help:'地図サービスの共有URLなど。https:// から始まるURLを使えます。'})}${input('contact','来店前に問い合わせできるページのURL',{required:true,type:'url',max:1000,help:'施設の公式サイトや問い合わせフォームなど。https:// から始まるURLを入力してください。'})}</fieldset>
<fieldset class="editor-fieldset"><legend>入口のこと</legend><p class="field-description">施設の入口について、確認できたことだけを入力します。</p>${select('entrance','入口の段差')}<div id="step-fields" class="two-fields" hidden>${input('stepCount','段差の数（段）',{type:'number',max:999})}${input('stepHeight','最も高い段差（cm）',{type:'number',max:200})}</div>${input('doorWidth','ドアの開口幅（cm・任意）',{type:'number',max:1000,help:'ドアを開けたとき、実際に通れる部分の幅を測ります。測っていない場合は空欄にしてください。'})}${select('door','ドアの種類')}</fieldset>
<fieldset class="editor-fieldset"><legend>店内・ご利用のこと</legend>${select('toilet','店内のトイレ')}${select('elevator','エレベーター')}${select('seating','席の種類')}${select('booking','予約')}${multiple('payment','利用できる支払い方法')}${multiple('languages','対応できる言語・コミュニケーション')}${input('quiet','比較的静かな時間（任意）',{max:100})}${input('quietEn','静かな時間の英語案内（任意）',{max:150})}${memo('note','来店前に伝えたいこと（任意）',600)}${memo('noteEn','英語で伝えたいこと（任意）',900)}<p class="small">自由に書いた文は、自動翻訳しません。英語欄が空欄なら、日本語の文が表示されます。</p></fieldset>`;
$('checkedAt').max=today();$('checkedAt').value=today();
function read(){
  const form=new FormData($('card-form')),data={};
  for(const key of ['name','nameEn','address','addressEn','map','contact','kind','entrance','door','toilet','elevator','seating','booking','quiet','quietEn','note','noteEn','checkedAt'])data[key]=String(form.get(key)||'').trim();
  for(const key of ['stepCount','stepHeight','doorWidth'])data[key]=form.get(key)?Number(form.get(key)):null;
  if(data.entrance!=='steps'){data.stepCount=null;data.stepHeight=null;}
  data.payment=form.getAll('payment');data.languages=form.getAll('languages');data.permission=$('publish-permission').checked;
  return data;
}
function preview(){const data=read();$('step-fields').hidden=data.entrance!=='steps';$('preview').innerHTML=renderCard(data,language,{preview:true});}
function fill(data){
  for(const node of $('card-form').elements){
    if(!node.name || node.name==='permission')continue;
    if(node.type==='checkbox')node.checked=(Array.isArray(data[node.name])?data[node.name]:[]).includes(node.value);
    else if(Object.hasOwn(data,node.name))node.value=data[node.name]??'';
  }
  $('publish-permission').checked=false;preview();
}
function notice(text){$('notice').textContent=text;$('notice').hidden=false;setTimeout(()=>{$('notice').hidden=true;},4500);}
function failure(id,error){$(id).textContent=error.name==='TimeoutError'?'時間内に保存・読み込みができませんでした。入力を残したまま、少し時間をおいてお試しください。':error instanceof TypeError?'通信できませんでした。接続を確認し、入力は下書きに保存しておいてください。公開の保存状況は「この端末のカードを開く」から確認できます。':error.message;$(id).hidden=false;}
function saveFile(name,content,type='application/json'){
  const url=URL.createObjectURL(new Blob([content],{type}));const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function credentials(){return {format:'kuga-visit-card-manager',version:1,id:current.id,token:current.token};}
function savedManagers(){try{const list=JSON.parse(localStorage.getItem(storageKey)||'[]');return Array.isArray(list)?list.filter(item=>item?.format==='kuga-visit-card-manager'):[];}catch{return [];}}
function refreshManagers(){const list=savedManagers();$('open-local').hidden=!list.length;$('saved-cards').hidden=!list.length;$('saved-cards').innerHTML=list.map(item=>`<option value="${e(item.id)}">${e(item.name||item.id)}</option>`).join('');}
function remember(){
  try{const list=savedManagers().filter(item=>item.id!==current.id);list.unshift({...credentials(),name:current.data.name});localStorage.setItem(storageKey,JSON.stringify(list));refreshManagers();}
  catch{notice('このブラウザには管理情報を保存できません。管理用ファイルを保存してください。');}
}
async function published(result){
  current={...result,token:current?.token||result.token};pending=null;dirty=false;remember();
  const url=publicURL(current.id);$('public-url').value=url;$('open-public').href=url;
  $('published-title').textContent=current.version>1?'カードを更新しました。':'カードを公開しました。';
  $('editor-title').textContent='カードの内容を見直しましょう。';$('publish').textContent='カードを更新する';$('new-card').hidden=false;
  $('published').hidden=false;$('delete-confirm').hidden=true;
  await QRCode.toCanvas($('qr'),url,{width:240,margin:4,errorCorrectionLevel:'M',color:{dark:'#453b38',light:'#ffffff'}});
  $('published').focus({preventScroll:true});$('published').scrollIntoView({behavior:'smooth'});
}
async function openManager(value){
  if(dirty)throw new Error('入力中の内容を下書きに保存してから、別のカードを読み込んでください。');
  if(value?.format!=='kuga-visit-card-manager'||value.version!==1||!/^[0-9a-f-]{36}$/.test(value.id||'')||!/^[0-9a-f]{64}$/.test(value.token||''))throw new Error('来店まえカードの管理用ファイルを選んでください。');
  const result=await request('/cards/'+value.id,{token:value.token});current={...result,token:value.token};fill(result.data);await published(current);$('published-title').textContent='公開中のカードを読み込みました。';
}
$('card-form').addEventListener('input',()=>{dirty=true;preview();});
document.querySelectorAll('[data-preview-lang]').forEach(button=>button.addEventListener('click',()=>{language=button.dataset.previewLang;document.querySelectorAll('[data-preview-lang]').forEach(node=>node.setAttribute('aria-pressed',String(node===button)));preview();}));
$('card-form').addEventListener('submit',async event=>{
  event.preventDefault();if($('publish').disabled)return;
  $('save-error').hidden=true;$('save-status').textContent='保存しています。';$('publish').disabled=true;
  try{
    const data=read();
    if(!current&&!pending){pending={id:crypto.randomUUID(),token:Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')};}
    if(!current){
      try{const list=savedManagers().filter(item=>item.id!==pending.id);list.unshift({format:'kuga-visit-card-manager',version:1,...pending,name:data.name+'（保存の確認待ち）'});localStorage.setItem(storageKey,JSON.stringify(list));refreshManagers();}
      catch{throw new Error('このブラウザに管理情報を保存できないため、公開できません。下書きを保存し、別のブラウザでお試しください。');}
    }
    const result=await request(current?'/cards/'+current.id:'/cards',{method:current?'PUT':'POST',token:current?.token,body:{data,version:current?.version,...(!current?pending:{})}});
    await published(result);$('save-status').textContent='保存しました。';
  }catch(error){failure('save-error',error);$('save-status').textContent='入力した内容は、そのまま残っています。';}
  finally{$('publish').disabled=false;}
});
$('save-draft').addEventListener('click',()=>{saveFile('来店まえカード-下書き.json',JSON.stringify({format:'kuga-visit-card-draft',version:1,data:read()},null,2));dirty=false;notice('下書きを保存しました。');});
$('save-management').addEventListener('click',()=>{if(current)saveFile('来店まえカード-管理用.json',JSON.stringify(credentials(),null,2));});
$('open-local').addEventListener('click',async()=>{
  $('load-error').hidden=true;
  try{const record=savedManagers().find(item=>item.id===$('saved-cards').value);await openManager(record);}catch(error){failure('load-error',error);}
});
$('import-file').addEventListener('change',async event=>{
  const file=event.target.files[0];if(!file)return;$('load-error').hidden=true;
  try{
    if(file.size>50000)throw new Error('50KB以下の管理用ファイル・下書きを選んでください。');
    const value=JSON.parse(await file.text());
    if(dirty)throw new Error('入力中の内容を下書きに保存してから、ファイルを読み込んでください。');
    if(value.format==='kuga-visit-card-draft'&&value.version===1&&value.data&&typeof value.data==='object'){
      fill(value.data);dirty=true;notice('下書きを読み込みました。公開前に内容をご確認ください。');
    }else await openManager(value);
  }catch(error){failure('load-error',error instanceof SyntaxError?new Error('管理用ファイル・下書きの内容を読み取れませんでした。'):error);}
  event.target.value='';
});
$('new-card').addEventListener('click',()=>{if(dirty){notice('先に入力中の内容を保存してから、新しいカードを開いてください。');return;}current=null;pending=null;$('card-form').reset();$('checkedAt').value=today();$('published').hidden=true;$('new-card').hidden=true;$('publish').textContent='カードを公開する';$('editor-title').textContent='お店のカードを作りましょう。';preview();$('create').scrollIntoView();});
$('copy-public').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('public-url').value);notice('お客様用URLをコピーしました。');}catch{$('public-url').focus();$('public-url').select();notice('URLを選択しました。コピーしてお使いください。');}});
$('save-qr').addEventListener('click',()=>{if(!current)return;const link=document.createElement('a');link.href=$('qr').toDataURL('image/png');link.download='来店まえカード-QR.png';link.click();});
$('print-card').addEventListener('click',()=>{if(!current)return;$('print-area').innerHTML=renderCard(current.data,language)+`<div class="print-qr"><img src="${$('qr').toDataURL('image/png')}" alt="カードのURLのQRコード"><p>${e(publicURL(current.id))}</p></div>`;window.print();});
$('ask-delete').addEventListener('click',()=>{$('delete-confirm').hidden=false;});
$('cancel-delete').addEventListener('click',()=>{$('delete-confirm').hidden=true;});
$('delete-card').addEventListener('click',async()=>{
  if(!current)return;$('delete-card').disabled=true;
  try{
    await request('/cards/'+current.id,{method:'DELETE',token:current.token});
    try{localStorage.setItem(storageKey,JSON.stringify(savedManagers().filter(item=>item.id!==current.id)));}catch{}
    current=null;dirty=false;$('published').hidden=true;$('new-card').hidden=true;refreshManagers();$('publish').textContent='カードを公開する';$('editor-title').textContent='お店のカードを作りましょう。';notice('カードの公開を終了しました。');
  }catch(error){failure('save-error',error);$('save-error').scrollIntoView();}
  finally{$('delete-card').disabled=false;}
});
$('consult').addEventListener('click',()=>{
  if(!current)return;
  try{sessionStorage.setItem('kuga-visit-consult',JSON.stringify({created:Date.now(),text:`来店まえカードの情報整備について相談したいです。\n\n施設名：${current.data.name}\nカードURL：${publicURL(current.id)}\n\n【相談内容・希望時期・予算】\n（こちらにご記入ください）`}));}catch{}
  location.href='/contact?topic=web&from=visit-card';
});
addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
refreshManagers();
preview();
