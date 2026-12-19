import {escape as e,renderCard,sample,request} from './shared.js?v=20261219-beta1';
const params=new URLSearchParams(location.search),id=params.get('id'),example=params.get('sample')==='1';
let card=null,lang=params.get('lang')==='en'?'en':'ja';
function render(){
  document.documentElement.lang=lang;
  document.querySelector('.visitor-header>a').textContent=lang==='en'?'Before you visit — KUGA':'くうがの来店まえカード';
  document.querySelectorAll('[data-lang]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.lang===lang)));
  document.getElementById('card-content').innerHTML=renderCard(card.data,lang,{example});
  document.title=(lang==='en'?(card.data.nameEn||card.data.name):card.data.name)+(lang==='en'?' | Before you visit':'｜来店まえカード');
  document.getElementById('print').hidden=false;
}
document.querySelectorAll('[data-lang]').forEach(button=>button.addEventListener('click',()=>{lang=button.dataset.lang;if(card)render();}));
document.getElementById('print').addEventListener('click',()=>window.print());
try{
  if(example)card={data:sample};
  else{if(!/^[0-9a-f-]{36}$/.test(id||''))throw new Error('カードのURLを確認してください。 / Please check the card URL.');card=await request('/cards/'+id);}
  render();
}catch(error){document.getElementById('card-content').innerHTML=`<div class="visitor-card"><h1>${lang==='en'?'Card unavailable':'カードを開けませんでした。'}</h1><p>${e(error.message)}</p><p class="fact-note">${lang==='en'?'Please check the URL or contact the venue. The card may have been removed.':'URLをお確かめください。公開が終了している場合は、施設へ直接お問い合わせください。'}</p></div>`;}
