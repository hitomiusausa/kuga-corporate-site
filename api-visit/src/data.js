export class InputError extends Error {
  constructor(message,status=400){super(message);this.status=status;}
}
export const choices={
  kind:['shop','cafe','class','experience','other'],
  entrance:['unknown','level','steps'],
  door:['unknown','manual','automatic','open'],
  toilet:['unknown','onsite','none'],
  elevator:['unknown','yes','no','ground'],
  seating:['unknown','chairs','floor','standing','mixed'],
  booking:['unknown','required','recommended','walkin'],
  payment:['cash','card','ic','qr'],
  languages:['ja','en','zh','ko','written']
};
const limits={name:80,nameEn:100,address:180,addressEn:220,note:600,noteEn:900,quiet:100,quietEn:150};
export function validate(input){
  if(!input || typeof input!=='object' || Array.isArray(input))throw new InputError('入力内容を確認してください。');
  const out={};
  for(const [key,max]of Object.entries(limits)){
    if(input[key]!==undefined && typeof input[key]!=='string')throw new InputError('文字の入力内容を確認してください。');
    out[key]=String(input[key]||'').trim();
    if(out[key].length>max)throw new InputError('入力が長すぎます。少し短くしてお試しください。');
  }
  if(!out.name || !out.address)throw new InputError('お店・教室の名前と所在地を入力してください。');
  for(const key of ['kind','entrance','door','toilet','elevator','seating','booking']){
    if(!choices[key].includes(input[key]))throw new InputError('選択項目を確認してください。');
    out[key]=input[key];
  }
  for(const key of ['payment','languages']){
    if(!Array.isArray(input[key]) || input[key].some(x=>!choices[key].includes(x)) || input[key].length>8)throw new InputError('選択項目を確認してください。');
    out[key]=[...new Set(input[key])];
  }
  for(const [key,max]of [['stepCount',999],['stepHeight',200],['doorWidth',1000]]){
    const value=input[key];
    if(value===null || value===undefined || value===''){out[key]=null;continue;}
    if(typeof value!=='number' || !Number.isFinite(value) || value<1 || value>max || (key==='stepCount' && !Number.isInteger(value)))throw new InputError('段差や幅の数値を確認してください。分からない場合は空欄にできます。');
    out[key]=value;
  }
  if(out.entrance!=='steps'){out.stepCount=null;out.stepHeight=null;}
  for(const key of ['map','contact']){
    out[key]='';
    if(input[key]){
      if(typeof input[key]!=='string' || input[key].length>1000)throw new InputError('リンクを確認してください。');
      let url;try{url=new URL(input[key]);}catch{throw new InputError('地図と連絡先には https:// から始まるURLを入力してください。');}
      if(url.protocol!=='https:' || url.username || url.password || !url.hostname.includes('.'))throw new InputError('一般公開されたHTTPSのリンクを入力してください。');
      out[key]=url.href;
    }
  }
  if(!out.contact)throw new InputError('来店前に確認できる、お問い合わせページなどのURLを入力してください。');
  const checked=input.checkedAt;
  const stamp=typeof checked==='string'?Date.parse(checked+'T00:00:00Z'):NaN;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(checked||'') || !Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0,10)!==checked || checked>'2099-12-31' || checked<'2000-01-01' || checked>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date()))throw new InputError('情報を確認した日を、今日までの日付で入力してください。');
  out.checkedAt=checked;
  if(input.permission!==true)throw new InputError('公開の許可と、入力内容を確認してください。');
  return out;
}

export const idOK=id=>/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id||'');
export const tokenOK=token=>/^[0-9a-f]{64}$/.test(token||'');
export async function digest(token){
  const result=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
  return Array.from(new Uint8Array(result),v=>v.toString(16).padStart(2,'0')).join('');
}

export function publicCard(row){return {id:row.id,data:JSON.parse(row.data),version:row.version,createdAt:row.created_at,updatedAt:row.updated_at};}
