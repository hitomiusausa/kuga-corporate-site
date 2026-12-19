// Explicit navigation is required; never send an inquiry on behalf of a visitor.
(() => {
  if(new URLSearchParams(location.search).get('from')!=='entry-check')return;
  const API='https://kuga-entry-check-api.hitomiusausa.workers.dev';
  let source='direct';
  const track=event=>fetch(`${API}/event`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({event,source}),keepalive:true}).catch(()=>{});
  const form=document.querySelector('.form-wrap');
  const field=document.getElementById('f-message');
  if(!form || !field)return;
  try{
    const raw=sessionStorage.getItem('kuga-entry-consult');
    sessionStorage.removeItem('kuga-entry-consult');
    const memo=raw?JSON.parse(raw):null;
    if(memo && Date.now()-memo.created>=0 && Date.now()-memo.created<30*60*1000 && typeof memo.text==='string' && !field.value){
      if(['tools','home','ai','web','guide','widget','share','test'].includes(memo.source))source=memo.source;
      field.value=`Web集客 入口チェックを利用しました。以下の内容について相談したいです。\n\n【相談内容・希望時期・予算】\n（こちらにご記入ください）\n\n${memo.text.slice(0,16000)}`;
    }
  }catch{}
  const note=document.createElement('p');note.className='form-note';note.textContent='入口チェックからのご相談です。メモが入っている場合は、内容を確認・編集してから送信してください。';form.prepend(note);
  const input=document.createElement('input');input.type='hidden';input.name='source';input.value='kuga-entry-check';form.append(input);
  track('contact_open');
  const done=document.querySelector('.form-done');
  if(done){const observer=new MutationObserver(()=>{if(!done.hidden){track('contact_success');observer.disconnect();}});observer.observe(done,{attributes:true,attributeFilter:['hidden']});}
})();
