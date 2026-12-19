import { AuditError, fetchPage, inspectHTML, buildReport } from './audit.js';

const sources = new Set(['direct','tools','home','ai','web','guide','widget','share','test']);
const events = new Set(['visit','audit_success','audit_error','download','print','share','embed_copy','consult_click','contact_open','contact_success','plan_created']);
const allowed = o => ['https://kugainc.com','https://kuga-corporate-site.pages.dev','http://localhost:8791','http://127.0.0.1:8791'].includes(o) || /^https:\/\/[a-z0-9-]+\.kuga-corporate-site\.pages\.dev$/.test(o);

export async function record(env,event,source) {
  if (!env.METRICS || !events.has(event)) return;
  await env.METRICS.prepare('INSERT INTO metrics (day,event,source,total) VALUES (?,?,?,1) ON CONFLICT(day,event,source) DO UPDATE SET total=total+1')
    .bind(new Date().toISOString().slice(0,10), event, sources.has(source) ? source : 'direct').run();
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('origin') || '';
    const headers = { 'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer', 'Vary':'Origin' };
    if (allowed(origin)) headers['Access-Control-Allow-Origin'] = origin;
    const reply = (body,status=200) => new Response(JSON.stringify(body),{status,headers});
    const path = new URL(request.url).pathname;
    if (path === '/health' && request.method === 'GET') return reply({ok:true,version:1});
    if (!allowed(origin)) return reply({error:'このリクエスト元からは利用できません。'},403);
    if (request.method === 'OPTIONS') return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'600'}});
    if (request.method !== 'POST' || !['/audit','/event'].includes(path)) return reply({error:'見つかりません。'},404);
    const limiter = path === '/audit' ? env.AUDIT_LIMIT : env.EVENT_LIMIT;
    if (path === '/audit' && env.GLOBAL_LIMIT && !(await env.GLOBAL_LIMIT.limit({key:'audits'})).success) return reply({error:'ただいま混み合っています。1分ほど待ってからお試しください。'},429);
    if (limiter && !(await limiter.limit({key:request.headers.get('CF-Connecting-IP') || 'local'})).success) return reply({error:'短時間の利用が多いため、1分ほど待ってからお試しください。'},429);
    if (!request.headers.get('content-type')?.startsWith('application/json')) return reply({error:'JSON形式で送信してください。'},415);
    try {
      if (Number(request.headers.get('content-length')) > 4096) throw new AuditError('入力が長すぎます。',413);
      const reader=request.body?.getReader();
      if (!reader) throw new AuditError('入力を確認してください。');
      let text='', length=0; const decoder=new TextDecoder();
      while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>4096){await reader.cancel();throw new AuditError('入力が長すぎます。',413);}text+=decoder.decode(value,{stream:true});}
      let input; try {input=JSON.parse(text+decoder.decode());} catch {throw new AuditError('入力を確認してください。');}
      if (!input || typeof input !== 'object' || Array.isArray(input)) throw new AuditError('入力を確認してください。');
      const source=sources.has(input.source)?input.source:'direct';
      if (path === '/event') {
        if (!events.has(input.event) || input.event.startsWith('audit_')) throw new AuditError('イベントを確認してください。');
        ctx.waitUntil(record(env,input.event,source).catch(()=>{}));
        return reply({ok:true});
      }
      try {
        const page=await fetchPage(input.url);
        const report=buildReport(page,await inspectHTML(page));
        ctx.waitUntil(record(env,'audit_success',source).catch(()=>{}));
        return reply(report);
      } catch(e) {ctx.waitUntil(record(env,'audit_error',source).catch(()=>{}));throw e;}
    } catch(e) {
      return reply({error:e instanceof AuditError ? e.message : 'サイトを読み取れませんでした。時間をおいてお試しください。アクセス制限やJavaScriptのみのサイトは確認できない場合があります。'},e instanceof AuditError?e.status:422);
    }
  }
};
