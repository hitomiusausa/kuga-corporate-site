import {InputError,validate,idOK,tokenOK,digest,publicCard} from './data.js';
const allowed=o=>['https://kugainc.com','https://kuga-corporate-site.pages.dev','http://127.0.0.1:8791','http://localhost:8791'].includes(o)||/^https:\/\/[a-z0-9-]+\.kuga-corporate-site\.pages\.dev$/.test(o);

export default {
  async fetch(request,env){
    const origin=request.headers.get('origin')||'';
    const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex','Referrer-Policy':'no-referrer','Vary':'Origin'};
    if(allowed(origin))headers['Access-Control-Allow-Origin']=origin;
    const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
    const path=new URL(request.url).pathname;
    if(path==='/health' && request.method==='GET')return reply({ok:true,version:1});
    if(!allowed(origin))return reply({error:'このリクエスト元からは利用できません。'},403);
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'GET, POST, PUT, DELETE, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Max-Age':'600'}});
    const id=path.startsWith('/cards/')?path.slice(7):'';
    if(path!=='/cards' && !idOK(id))return reply({error:'カードが見つかりません。'},404);
    const write=request.method!=='GET';
    const limit=write?env.WRITE_LIMIT:env.READ_LIMIT;
    if(limit && !(await limit.limit({key:request.headers.get('CF-Connecting-IP')||'local'})).success)return reply({error:'短時間の操作が多いため、1分ほど待ってからお試しください。'},429);
    if(write && env.GLOBAL_LIMIT && !(await env.GLOBAL_LIMIT.limit({key:'writes'})).success)return reply({error:'ただいま混み合っています。少し時間をおいてお試しください。'},429);
    try{
      if(request.method==='GET'){
        if(!id)throw new InputError('カードが見つかりません。',404);
        const row=await env.CARDS.prepare('SELECT id,data,token_hash,version,created_at,updated_at FROM cards WHERE id=?').bind(id).first();
        if(!row)throw new InputError('カードが見つからないか、公開が終了しています。',404);
        if(request.headers.has('authorization')){
          const token=request.headers.get('authorization').replace(/^Bearer /,'');
          if(!tokenOK(token)||row.token_hash!==await digest(token))throw new InputError('管理情報を確認してください。',401);
        }
        return reply(publicCard(row));
      }
      if(!['POST','PUT','DELETE'].includes(request.method))return reply({error:'この操作には対応していません。'},405);
      let row=null;
      if(request.method!=='POST'){
        if(!idOK(id))throw new InputError('カードが見つかりません。',404);
        const token=(request.headers.get('authorization')||'').replace(/^Bearer /,'');
        if(!tokenOK(token))throw new InputError('管理情報を確認してください。',401);
        row=await env.CARDS.prepare('SELECT id,token_hash,version FROM cards WHERE id=?').bind(id).first();
        if(!row || row.token_hash!==await digest(token))throw new InputError('管理情報を確認してください。',401);
        if(request.method==='DELETE'){
          await env.CARDS.prepare('DELETE FROM cards WHERE id=? AND token_hash=?').bind(id,row.token_hash).run();
          return reply({ok:true});
        }
      }else if(path!=='/cards')throw new InputError('この操作には対応していません。',405);
      if(!request.headers.get('content-type')?.startsWith('application/json'))throw new InputError('入力形式を確認してください。',415);
      if(Number(request.headers.get('content-length'))>16000)throw new InputError('入力が長すぎます。',413);
      const reader=request.body?.getReader();if(!reader)throw new InputError('入力内容を確認してください。');
      const decoder=new TextDecoder();let body='',size=0;
      while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>16000){await reader.cancel();throw new InputError('入力が長すぎます。',413);}body+=decoder.decode(value,{stream:true});}
      let input;try{input=JSON.parse(body+decoder.decode());}catch{throw new InputError('入力内容を確認してください。');}
      const data=validate(input?.data);
      const now=new Date().toISOString();
      if(request.method==='POST'){
        const newId=input.id,token=input.token;
        if(!idOK(newId)||!tokenOK(token))throw new InputError('作成用の管理情報を確認してください。');
        const hash=await digest(token);
        const previous=await env.CARDS.prepare('SELECT * FROM cards WHERE id=?').bind(newId).first();
        const retry=previous=>{
          if(previous.token_hash!==hash)throw new InputError('管理情報を確認してください。',401);
          if(previous.data!==JSON.stringify(data))throw new InputError('前の保存結果が見つかりました。「この端末のカードを開く」から内容を確認してください。入力中の内容は、先に下書きに保存できます。',409);
          return reply({...publicCard(previous),token});
        };
        if(previous)return retry(previous);
        const result=await env.CARDS.prepare('INSERT OR IGNORE INTO cards (id,token_hash,data,created_at,updated_at) SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM cards)<200')
          .bind(newId,hash,JSON.stringify(data),now,now).run();
        if(result.meta.changes!==1){
          const raced=await env.CARDS.prepare('SELECT * FROM cards WHERE id=?').bind(newId).first();
          if(raced)return retry(raced);
          throw new InputError('β版の受付上限に達しました。くうがへお問い合わせください。',503);
        }
        return reply({id:newId,token,data,version:1,createdAt:now,updatedAt:now},201);
      }
      if(!Number.isInteger(input.version)||input.version<1)throw new InputError('更新する前に、現在のカードを読み直してください。',409);
      const result=await env.CARDS.prepare('UPDATE cards SET data=?,version=version+1,updated_at=? WHERE id=? AND token_hash=? AND version=?')
        .bind(JSON.stringify(data),now,id,row.token_hash,input.version).run();
      if(result.meta.changes!==1)throw new InputError('別の画面で更新されました。入力を手元に残してから、カードを読み直してください。',409);
      const updated=await env.CARDS.prepare('SELECT id,data,version,created_at,updated_at FROM cards WHERE id=?').bind(id).first();
      return reply(publicCard(updated));
    }catch(error){return reply({error:error instanceof InputError?error.message:'保存・読み込みができませんでした。入力を手元に残し、少し時間をおいてお試しください。'},error instanceof InputError?error.status:503);}
  }
};
