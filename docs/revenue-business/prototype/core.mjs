export const fields = {
  service:'提供したサービス', customer:'取材先の表示名', before:'以前の課題',
  reason:'依頼の決め手', work:'取り組んだこと', after:'変化と残った課題', evidence:'数字と確認元'
};
export const sample = {
  service:'はるのデザインのWebリニューアル', customer:'こもれび工房（架空）',
  before:'展示会でお会いした方に、私たちの得意な仕事を説明できるページがありませんでした。',
  reason:'最初の相談で、見た目より先に「誰に何を伝えたいか」を聞いてもらえたことです。',
  work:'過去の制作物を一緒に整理し、相談できる仕事の範囲と、依頼の流れを載せました。',
  after:'商談の前にページを見てもらい、話を始めやすくなりました。問い合わせ件数への効果は、まだ分かりません。',
  evidence:''
};
export const label = '架空の操作見本／実在の導入事例・掲載承認ではありません';
export function validateProject(value) {
  if (!value || typeof value!=='object' || value.format!=='kuga-caseletter-demo' || value.version!==1 || !value.answers || typeof value.answers!=='object') throw new Error('実績レターの案件JSONを選んでください。');
  const answers={};
  for(const key of Object.keys(fields)){
    const text=value.answers[key];
    if(typeof text!=='string' || text.length>(['service','customer'].includes(key)?100:2000)) throw new Error('回答の形式か文字数が正しくありません。元の案件JSONを選んでください。');
    answers[key]=text;
  }
  if(typeof value.draft!=='string' || value.draft.length>18000)throw new Error('原稿の形式か文字数が正しくありません。');
  return {answers,draft:value.draft};
}
export function draftFrom(answers){
  if(!answers.service.trim() || !answers.customer.trim())throw new Error('サービス名と取材先の架空名を入力してください。');
  if(!answers.before.trim() || !answers.work.trim() || !answers.after.trim())throw new Error('以前の課題・取り組んだこと・変化の3つを入力してください。');
  const lines=[`# ${answers.service.trim()}`,`\n${label}`,`\n取材先：${answers.customer.trim()}`];
  for(const key of ['before','reason','work','after','evidence']){
    if(answers[key].trim())lines.push(`\n## ${fields[key]}\n\n${answers[key].trim().split('\n').map(line=>`> ${line}`).join('\n')}`);
  }
  if(!answers.evidence.trim())lines.push('\n数値の根拠：未入力。数値効果は補っていません。');
  return lines.join('\n');
}
export function escapeHTML(text){return String(text).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));}
export function htmlFrom(draft){
  return '<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>実績レターの操作見本</title><style>body{font-family:sans-serif;line-height:1.9;color:#453b38;background:#fbf7f3;margin:32px auto;padding:0 20px;max-width:760px}aside{border:2px solid #a24964;padding:16px}pre{font-family:inherit;white-space:pre-wrap;overflow-wrap:anywhere;background:white;padding:24px;border-radius:12px}h1{font-size:1.6rem}</style><body><aside>'+escapeHTML(label)+'。試作内の確認操作は実際の許諾ではありません。</aside><h1>実績レター</h1><pre>'+escapeHTML(draft)+'</pre></body></html>';
}
export function economics({accounts,price,variable,support,hours,hourly,fees,fixed}){
  const input=[accounts,price,variable,support,hours,hourly,fees,fixed];
  if(input.some(v=>!Number.isFinite(v)||v<0)||fees>100||!Number.isInteger(accounts))throw new Error('0以上の数値で入力してください。契約社数は整数、割合は100％までです。');
  const gross=accounts*price, revenue=gross/1.1, time=accounts*support+hours;
  const cost=accounts*variable+time*hourly+gross*fees/100+fixed;
  return {gross,revenue,cost,remaining:revenue-cost,time};
}
