export const API='https://kuga-visit-card-api.hitomiusausa.workers.dev';
export const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const options={
  kind:{shop:['お店','Shop'],cafe:['飲食店・カフェ','Restaurant / cafe'],class:['教室・スクール','Class / studio'],experience:['体験・ワークショップ','Experience / workshop'],other:['その他','Other venue']},
  entrance:{unknown:['まだ確認していません','Not yet checked'],level:['入口に段差はありません','No steps reported at the entrance'],steps:['入口に段差があります','Steps at the entrance']},
  door:{unknown:['まだ確認していません','Not yet checked'],manual:['手で開けるドア','Manual door'],automatic:['自動ドア','Automatic door'],open:['ドアのない入口','Open entrance']},
  toilet:{unknown:['まだ確認していません','Not yet checked'],onsite:['店内にトイレがあります','Toilet on the premises'],none:['店内にトイレはありません','No toilet on the premises']},
  elevator:{unknown:['まだ確認していません','Not yet checked'],yes:['エレベーターがあります','Elevator available'],no:['エレベーターはありません','No elevator'],ground:['1階のため利用しません','Ground-floor venue; elevator not used']},
  seating:{unknown:['まだ確認していません','Not yet checked'],chairs:['椅子の席','Chairs'],floor:['床・畳の席','Floor / tatami seating'],standing:['立って利用します','Standing'],mixed:['複数の種類の席','Mixed seating']},
  booking:{unknown:['まだ確認していません','Not yet checked'],required:['事前予約が必要です','Advance booking required'],recommended:['事前予約をおすすめします','Advance booking recommended'],walkin:['予約なしでもご利用いただけます','Walk-ins accepted']},
  payment:{cash:['現金','Cash'],card:['クレジットカード','Credit card'],ic:['交通系IC','Transit IC card'],qr:['QRコード決済','QR payment']},
  languages:{ja:['日本語','Japanese'],en:['英語','English'],zh:['中国語','Chinese'],ko:['韓国語','Korean'],written:['筆談に対応','Written communication']}
};
const label=(key,value,lang)=>options[key]?.[value]?.[lang==='en'?1:0]||options[key]?.unknown?.[lang==='en'?1:0]||'';
export const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
export const safeURL=value=>{try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:'';}catch{return '';}};
export const publicURL=id=>`https://kugainc.com/visit-card/card/?id=${encodeURIComponent(id)}`;
export const sample={name:'こもれび工房（架空の見本）',nameEn:'Komorebi Studio (fictional example)',address:'愛知県日進市・架空の所在地',addressEn:'A fictional location in Nisshin, Aichi',kind:'experience',entrance:'steps',stepCount:1,stepHeight:8,doorWidth:82,door:'manual',toilet:'onsite',elevator:'ground',seating:'chairs',booking:'required',payment:['cash','card'],languages:['ja','en','written'],quiet:'平日の午前は、比較的静かです。',quietEn:'Weekday mornings are usually quieter.',note:'入口の段差やトイレについては、ご予約前にご相談ください。',noteEn:'Please contact the venue before booking to discuss the entrance step and toilet facilities.',map:'',contact:'https://kugainc.com/contact',checkedAt:today()};

export function renderCard(data,lang='ja',{example=false,preview=false}={}){
  const en=lang==='en',e=escape,heading=preview?'h3':'h1';
  const t=(ja,eng)=>en?eng:ja;
  const unknown=t('まだ確認していません','Not yet checked');
  const pair=(ja,eng)=>en?(eng||ja):ja;
  const row=(title,value)=>`<div class="fact-row"><dt>${e(title)}</dt><dd>${e(value||unknown)}</dd></div>`;
  const values=key=>Array.isArray(data[key])&&data[key].length?data[key].map(v=>label(key,v,lang)).filter(Boolean).join(t('・',', ')):unknown;
  const height=data.entrance==='level'?t('該当なし','Not applicable'):data.entrance==='steps'&&data.stepHeight!=null?`${data.stepHeight} cm`:unknown;
  const count=data.entrance==='steps'&&data.stepCount!=null?(en?`${data.stepCount} ${data.stepCount===1?'step':'steps'}`:`${data.stepCount}段`):data.entrance==='level'?t('入口の段差なし','No entrance steps reported'):unknown;
  const map=safeURL(data.map),contact=safeURL(data.contact);
  const note=pair(data.note,data.noteEn),quiet=pair(data.quiet,data.quietEn);
  return `<article class="visitor-card"><div class="card-heading"><p class="card-kind">${e(label('kind',data.kind,lang))}</p>${example?`<p class="example-label">${t('架空の施設を使った見本です','Fictional example — not a real venue')}</p>`:''}<${heading}>${e(pair(data.name,data.nameEn)||t('お店・教室の名前','Venue name'))}</${heading}><p class="card-address">${e(pair(data.address,data.addressEn)||t('所在地を入力してください','Venue location'))}</p><p class="card-date">${t('情報を確認した日','Information checked')}: ${e(data.checkedAt||t('未入力','Not entered'))}</p></div>
  <section class="facts-section"><h2>${t('入口について','The entrance')}</h2><dl>${row(t('入口の段差','Entrance steps'),label('entrance',data.entrance,lang))}${row(t('段差の数','Number of steps'),count)}${row(t('最も高い段差','Highest entrance step'),height)}${row(t('ドアの開口幅','Clear doorway width'),data.doorWidth!=null?`${data.doorWidth} cm`:unknown)}${row(t('ドアの種類','Door type'),label('door',data.door,lang))}</dl><p class="fact-note">${t('入口についての情報です。店内の通路や移動のしやすさは、直接ご確認ください。','These details describe the entrance. Please contact the venue about routes and movement inside.')}</p></section>
  <section class="facts-section"><h2>${t('店内・施設について','Inside the venue')}</h2><dl>${row(t('トイレ','Toilet'),label('toilet',data.toilet,lang))}${row(t('エレベーター','Elevator'),label('elevator',data.elevator,lang))}${row(t('席の種類','Seating'),label('seating',data.seating,lang))}${row(t('静かに過ごしやすい時間','Quieter times'),quiet)}</dl><p class="fact-note">${t('トイレの寸法や設備、必要なサポートについては、来店前にご相談ください。','Please ask the venue about toilet dimensions, facilities, and any support you need before visiting.')}</p></section>
  <section class="facts-section"><h2>${t('ご利用の前に','Planning your visit')}</h2><dl>${row(t('予約','Booking'),label('booking',data.booking,lang))}${row(t('支払い方法','Payment'),values('payment'))}${row(t('対応できる言語など','Communication'),values('languages'))}</dl>${note?`<div class="owner-note"><h3>${t('お店・教室からのメモ','A note from the venue')}</h3><p>${e(note)}</p>${en&&!data.noteEn?'<p class="fact-note">The venue has provided this note in Japanese.</p>':''}</div>`:''}</section>
  <div class="visitor-links">${contact?`<a class="button primary" href="${e(contact)}" target="_blank" rel="noopener noreferrer">${t('来店前に問い合わせる','Contact the venue')}</a>`:''}${map?`<a class="button outline" href="${e(map)}" target="_blank" rel="noopener noreferrer">${t('地図を開く','Open map')}</a>`:''}</div>
  <p class="source-note">${t('この情報は、施設の公開許可があるとの申告に基づくものです。くうがは、施設との関係の確認・現地調査・認証を行っていません。ご自身に必要な条件は、来店前に施設へお確かめください。','The publisher stated that they have permission to share this information. KUGA has not verified their connection to the venue, inspected it, or certified it. Please contact the venue to confirm the details you need before visiting.')}</p>${preview?`<p class="preview-only">${t('入力中の見本です。まだ公開されていません。','Draft preview. Not published yet.')}</p>`:''}</article>`;
}

export async function request(path,{method='GET',token,body}={}){
  const response=await fetch(API+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(18000)});
  const result=await response.json();
  if(!response.ok){const error=new Error(result.error||'通信できませんでした。');error.status=response.status;throw error;}
  return result;
}
