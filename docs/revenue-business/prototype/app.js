import {fields,sample,label,validateProject,draftFrom,htmlFrom,economics} from './core.mjs';
const $=id=>document.getElementById(id);
let revision=0,reviewed=false,stale=false;
const readAnswers=()=>Object.fromEntries(Object.keys(fields).map(key=>[key,$(key).value]));
const say=text=>{$('message').textContent=text;};
const renderSources=()=>{
  $('sources').replaceChildren();
  for(const [key,title] of Object.entries(fields)){
    const dt=document.createElement('dt'),dd=document.createElement('dd');
    dt.textContent=title;dd.textContent=$(key).value.trim()||'未入力';$('sources').append(dt,dd);
  }
};
function refresh(){
  $('revision').textContent=!$('draft').value.trim()?'原稿はまだありません':stale?'回答が変わっています。原稿を組み立て直してください。':reviewed?`第${revision}版の確認操作済み（見本・実際の掲載承認ではありません）`:`第${revision||1}版・未確認の操作見本`;
  $('markdown').disabled=$('html').disabled=!reviewed;
}
function invalidate(answerChanged=false){
  if(reviewed)revision++;
  reviewed=false;$('facts').checked=$('permission').checked=false;
  if(answerChanged && $('draft').value.trim())stale=true;
  refresh();
}
for(const key of Object.keys(fields))$(key).addEventListener('input',()=>{invalidate(true);renderSources();say('回答を変更しました。原稿と確認操作を更新してください。');});
$('draft').addEventListener('input',()=>{invalidate();say('原稿を変更しました。確認操作をやり直してください。');});
for(const key of ['facts','permission'])$(key).addEventListener('change',()=>{if(reviewed){reviewed=false;refresh();}});
$('sample').addEventListener('click',()=>{
  if(Object.values(readAnswers()).some(Boolean) || $('draft').value){if(!confirm('今の入力と原稿を、架空の回答に入れ替えます。必要なら先に案件JSONを保存してください。'))return;}
  for(const key of Object.keys(fields))$(key).value=sample[key];
  $('draft').value='';revision=0;reviewed=false;stale=false;$('facts').checked=$('permission').checked=false;
  renderSources();refresh();say('架空の回答を入れました。「回答から原稿を組み立てる」で進めます。');
});
$('interview').addEventListener('submit',event=>{
  event.preventDefault();
  try{
    const next=draftFrom(readAnswers());
    if($('draft').value && !confirm('今の原稿を、現在の回答から組み立て直します。原稿への手直しは置き換わります。'))return;
    $('draft').value=next;revision++;reviewed=false;stale=false;$('facts').checked=$('permission').checked=false;
    renderSources();refresh();say('回答を引用した原稿を作りました。原文と見比べて、確認操作を試せます。');
  }catch(error){say(error.message);}
});
$('review').addEventListener('click',()=>{
  if(!$('draft').value.trim()){say('先に原稿を作ってください。');return;}
  if(stale){say('回答を変更したため、原稿を組み立て直してください。');return;}
  if(!$('facts').checked||!$('permission').checked){say('2つの確認操作にチェックを入れてください。実際の許諾とは別の見本です。');return;}
  revision=revision||1;reviewed=true;refresh();say('この版の確認操作を試しました。操作見本の表示つきで原稿を保存できます。');
});
function download(name,content,type){
  const url=URL.createObjectURL(new Blob([content],{type}));
  const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
$('save').addEventListener('click',()=>{
  download('caseletter-demo-project.json',JSON.stringify({format:'kuga-caseletter-demo',version:1,notice:label,answers:readAnswers(),draft:$('draft').value},null,2),'application/json;charset=utf-8');
  say('案件JSONを保存しました。回答と原稿が含まれます。確認操作の状態は保存しません。');
});
$('restore').addEventListener('change',async event=>{
  const file=event.target.files?.[0];if(!file)return;
  try{
    if(file.size>100000)throw new Error('100KB以下の案件JSONを選んでください。');
    const project=validateProject(JSON.parse(await file.text()));
    if(Object.values(readAnswers()).some(Boolean)||$('draft').value){if(!confirm('今の入力を、保存した案件に入れ替えます。'))return;}
    for(const key of Object.keys(fields))$(key).value=project.answers[key];
    $('draft').value=project.draft;revision=project.draft?1:0;reviewed=false;stale=false;
    $('facts').checked=$('permission').checked=false;renderSources();refresh();
    say('回答と編集済みの原稿を開きました。原文・数字と照合して、確認操作をやり直してください。');
  }catch(error){say(error instanceof SyntaxError?'JSONを読み取れませんでした。実績レターで保存した案件を選んでください。':error.message);}
  finally{event.target.value='';}
});
$('markdown').addEventListener('click',()=>{if(!reviewed)return;download('caseletter-demo.md',`${label}\n\n${$('draft').value}`,'text/markdown;charset=utf-8');say('架空の操作見本と表示した原稿を保存しました。');});
$('html').addEventListener('click',()=>{if(!reviewed)return;download('caseletter-demo.html',htmlFrom($('draft').value),'text/html;charset=utf-8');say('Web用HTMLの操作見本を保存しました。外部には公開していません。');});
function renderEconomics(){
  const keys=['accounts','price','variable','support','hours','hourly','fees','fixed'];
  try{
    for(const key of keys)if(!$(key).value.trim()||!$(key).checkValidity())throw new Error('入力欄の範囲内の数値を入れてください。契約社数は整数です。');
    const result=economics(Object.fromEntries(keys.map(key=>[key,Number($(key).value)])));
    const yen=value=>Math.round(value).toLocaleString('ja-JP')+'円';
    $('totals').replaceChildren();
    for(const [title,value,cls] of [['月間売上（税込）',yen(result.gross),''],['月間費用・時間の費用',yen(result.cost),''],['差引額（税抜売上 − 費用）',yen(result.remaining),'result'],['作業時間の合計',result.time.toLocaleString('ja-JP')+'時間','']]){
      const p=document.createElement('p'),strong=document.createElement('strong');p.className=cls;p.textContent=title;strong.textContent=value;p.append(strong);$('totals').append(p);
    }
  }catch(error){$('totals').textContent=error.message;}
}
$('cost-form').addEventListener('submit',event=>event.preventDefault());
$('cost-form').addEventListener('input',renderEconomics);
renderSources();refresh();renderEconomics();
