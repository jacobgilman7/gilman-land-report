{
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const C=window.GLR_CONFIG||{};

// Built-in picks, so Hunter, Stand and Camera are never empty. Names added under Setup are added after these.
const DEFAULTS={
 hunter:['Trent','Jacob','Jack'],
 stand:['Large plot north','Large plot south','Small plot','Old stand','10 acres south'],
 camera:['10 Acres','Barn Driveway','Barn East','Large Plot North','Large Plot South','Middle Trail Crossing','North Trail','Oak Woods','Old Stand','SE Corner','Small Plot'],
 name:[]};
const FIX={animal:['Buck','Doe','Fawn','Unknown','Turkey','Coyote'],behavior:['Feeding','Chasing','Passing through','Bedded'],
 travel:['N','NE','E','SE','S','SW','W','NW'],wind:['Calm','N','NE','E','SE','S','SW','W','NW'],plot:['Small plot','Large plot'],
 crop:['Clover','Alfalfa','Chicory','Brassicas','Turnips','Radish','Rape','Soybeans','Corn','Winter rye','Oats','Winter wheat','Peas','Other mix']};
const VIEWS=['home','photo','sit','history','plots','planner','trends','setup','entry'];
const PLAN_TYPES=['Planting','Food plot work','Stand work','Trail cams','Land work','Other'];

const ls={get(k,d){try{const v=localStorage.getItem('glr.'+k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem('glr.'+k,JSON.stringify(v))}catch(e){}},del(k){try{localStorage.removeItem('glr.'+k)}catch(e){}}};
// small IndexedDB store, used to keep a picked photo when the app is closed before saving
const idb=(()=>{let p=null;const open=()=>p||(p=new Promise((res,rej)=>{const r=indexedDB.open('glr',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}));
 const run=(mode,fn)=>open().then(db=>new Promise((res,rej)=>{const t=db.transaction('kv',mode),q=fn(t.objectStore('kv'));t.oncomplete=()=>res(q&&q.result);t.onerror=()=>rej(t.error)}));
 return{get:k=>run('readonly',s=>s.get(k)).catch(()=>null),set:(k,v)=>run('readwrite',s=>s.put(v,k)).catch(()=>null),del:k=>run('readwrite',s=>s.delete(k)).catch(()=>null)}})();

let sb=null,started=false,loadedOnce=false,loadFailed=false,lists={camera:[],stand:[],hunter:[],name:[]},entries=ls.get('entries',[]),plantings=[],land=ls.get('land',C.land||{lat:44.4,lng:-89.8}),shown=40,armed=null,urls={};
const opts=(el,list,first)=>{const cur=el.value;el.innerHTML=(first!=null?`<option value="">${esc(first)}</option>`:'')+list.map(v=>`<option>${esc(v)}</option>`).join('');if([...el.options].some(o=>o.value===cur))el.value=cur};
const hasOpt=(el,v)=>[...el.options].some(o=>o.value===v);
// built-in names first, then names added under Setup (skipping repeats)
const names=k=>{const out=[...DEFAULTS[k]],seen=new Set(out.map(x=>x.toLowerCase()));for(const r of lists[k]){const n=String(r.name||'').trim();if(n&&!seen.has(n.toLowerCase())){seen.add(n.toLowerCase());out.push(n)}}return out};
const pad=n=>String(n).padStart(2,'0');
const localInput=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const tm=t=>t?new Date(t).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):'none';
const tmd=(t,ref)=>{if(!t)return 'none';const a=new Date(t),b=new Date(ref);return a.toDateString()===b.toDateString()?tm(t):a.toLocaleDateString([],{weekday:'short'})+' '+tm(t)};
const dt=t=>new Date(t).toLocaleString([],{weekday:'short',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
// plain words for a database that refuses the app (missing table permissions in Supabase)
const denied=er=>!!er&&(er.code==='42501'||/permission denied/i.test(er.message||''));
const DENIED='The database is blocking the app. It needs a one-time permissions fix in Supabase.';
function toast(m){const e=$('toast');e.textContent=m;e.classList.add('show');clearTimeout(toast.h);toast.h=setTimeout(()=>e.classList.remove('show'),2800)}

// sun and moon
const dur=m=>m<60?`${m} min`:`${Math.floor(m/60)} hr${m%60?` ${m%60} min`:''}`;
function sunParts(a){if(a.sinceSunrise==null||a.untilSunset==null)return null;if(a.sinceSunrise<0)return[dur(-a.sinceSunrise),'before sunrise'];if(a.untilSunset<0)return[dur(-a.untilSunset),'after sunset'];return a.sinceSunrise<=a.untilSunset?[dur(a.sinceSunrise),'after sunrise']:[dur(a.untilSunset),'before sunset']}
function sunText(a){const p=sunParts(a);return p?p.join(' '):''}
function moonSvg(p,k){const waning=p>.5,rx=Math.abs(50*(2*k-1)),sw=k>.5?1:0;
 const d=k<.01?'':k>.99?'M60,10 A50,50 0 1 1 59.99,10Z':`M60,10 A50,50 0 0 1 60,110 A${rx.toFixed(2)},50 0 0 ${sw} 60,10Z`;
 $('moon').innerHTML=`<circle cx="60" cy="60" r="50" fill="#0b160d" stroke="#f5ba92" stroke-width="8"/>${d?`<path d="${d}" fill="#f5ba92" ${waning?'transform="translate(120,0) scale(-1,1)"':''}/>`:''}`}
// home greeting: time of day, plus the hunter's name when we know who is signed in
let myEmail=ls.get('meEmail','');
// a different person signing in on this phone drops the last person's name pick
function setMe(em){if(!em||em===myEmail)return;if(myEmail)ls.del('me');myEmail=em;ls.set('meEmail',em);greet()}
function myName(){const pick=ls.get('me','');const hs=names('hunter');if(pick&&hs.includes(pick))return pick;
 const local=String(myEmail||'').split('@')[0].toLowerCase().replace(/[^a-z]/g,'');if(!local)return '';
 let best='';for(const n of hs){const k=n.toLowerCase().replace(/[^a-z]/g,'');if(k.length>1&&local.startsWith(k)&&k.length>best.replace(/[^a-z]/gi,'').length)best=n}return best}
function greet(){const el=$('hello');if(!el)return;const h=new Date().getHours(),n=myName(),hi=h<4?'Hello':h<12?'Good morning':h<17?'Good afternoon':'Good evening';
 el.textContent=n?`${hi}, ${n}.`:`${hi}.`;unfinished()}
// a gentle reminder on Home when a photo or sit was started but not saved
function unfinished(){const el=$('resume');if(!el)return;const ph=!!pUp,si=!ph&&!!($('sNote')&&$('sNote').value.trim());
 el.hidden=!(ph||si);if(ph||si){el.href=ph?'#photo':'#sit';el.querySelector('span').textContent=ph?'Finish your trail cam photo':'Finish your stand sit'}}
const unsaved=()=>!!pUp||!!$('sNote').value.trim()||sEdited;
function sky(){const t=Date.now(),a=A.at(t,land.lat,land.lng);moonSvg(a.phaseVal,a.lit/100);
 $('today').textContent=new Date(t).toLocaleDateString([],{weekday:'long',month:'long',day:'numeric'});greet();
 const s=sunParts(a);$('sunLine').innerHTML=s?`Right now: <b>${esc(s[0])}</b> ${esc(s[1])}`:'&nbsp;';
 $('moonLine').textContent=`${a.lit}% lit`;$('moon').setAttribute('aria-label',`Moon: ${a.phase}, ${a.lit}% lit`);
 $('fPhase').textContent=a.phase;$('fSunr').textContent=tm(a.sunrise);$('fSuns').textContent=tm(a.sunset);
 $('landNow').textContent=`Using ${land.lat}, ${land.lng} for weather, sun and moon. In Google Maps, press and hold the middle of the land to see its two numbers.`}
function skyFor(t){const a=A.at(t,land.lat,land.lng);return{sun:{sunrise:a.sunrise,sunset:a.sunset,minSinceSunrise:a.sinceSunrise??null,minUntilSunset:a.untilSunset??null,label:sunText(a)},
 moon:{phase:a.phase,phaseValue:a.phaseVal,litPct:a.lit,up:a.moonUp,rise:a.moonrise,set:a.moonset,overhead:a.overhead}}}

// weather for any past moment, from Open-Meteo (free, no key)
const compass=d=>d==null?null:['N','NE','E','SE','S','SW','W','NW'][Math.round(d/45)%8];
async function weather(t){const ud=x=>new Date(x).toISOString().slice(0,10),age=(Date.now()-t)/864e5;
 const base=age<80?'https://api.open-meteo.com/v1/forecast':'https://archive-api.open-meteo.com/v1/archive';
 const q=`?latitude=${land.lat}&longitude=${land.lng}&start_date=${ud(t-5*36e5)}&end_date=${ud(t)}&hourly=temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,precipitation,snowfall,pressure_msl&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone=GMT`;
 const r=await fetch(base+q);if(!r.ok)throw new Error('weather '+r.status);const j=await r.json(),h=j.hourly;
 const key=new Date(Math.round(t/36e5)*36e5).toISOString().slice(0,13)+':00',i=h.time.indexOf(key);if(i<0||h.temperature_2m[i]==null)throw new Error('no hour');
 const p=h.pressure_msl[i],p3=i>=3?h.pressure_msl[i-3]:null,ch=p3!=null&&p!=null?p-p3:null,round=(v,n)=>v==null?null:+v.toFixed(n);
 return{tempF:round(h.temperature_2m[i],0),windMph:round(h.wind_speed_10m[i],0),gustMph:round(h.wind_gusts_10m[i],0),windDeg:h.wind_direction_10m[i],windFrom:compass(h.wind_direction_10m[i]),
  cloudPct:h.cloud_cover[i],precipIn:round(h.precipitation[i],2),snowIn:round(h.snowfall[i],2),pressureInHg:p==null?null:round(p*.02953,2),
  pressureTrend:ch==null?null:ch>1?'Rising':ch<-1?'Falling':'Steady',pressureChange3hInHg:ch==null?null:round(ch*.02953,2),hour:key,source:'Open-Meteo'}}
const wxLine=w=>!w?'Weather not filled in yet':[w.tempF!=null?w.tempF+'°F':'',w.windFrom?`wind ${w.windFrom} ${w.windMph} mph`:'',w.cloudPct!=null?w.cloudPct+'% cloud':'',w.precipIn?w.precipIn+' in rain':'',w.snowIn?w.snowIn+' in snow':'',w.pressureInHg?w.pressureInHg.toFixed(2)+' inHg '+(w.pressureTrend||'').toLowerCase():''].filter(Boolean).join(', ');

// shared "what you saw" fields
if(!$('pTempF'))$('pWhen').closest('label').insertAdjacentHTML('afterend','<label class="field">Temperature on photo (°F)<input id="pTempF" type="number" step="1" placeholder="Optional"></label>');
const seenHTML=p=>`<label class="field">Animal<select id="${p}Animal"></select></label><label class="field">How many<select id="${p}Count"></select></label>
 <label class="field">Animal name<select id="${p}Name"></select><input id="${p}NewName" maxlength="30" placeholder="New animal name" hidden></label>
 <label class="field">What they were doing<select id="${p}Behavior"></select></label><label class="field">Heading<select id="${p}Travel"></select></label>`;
$('pSeen').innerHTML=seenHTML('p');$('sSeen').innerHTML=seenHTML('s');
const syncNew=p=>{$(p+'NewName').hidden=$(p+'Name').value!=='__new'};
for(const p of ['p','s']){opts($(p+'Animal'),FIX.animal);opts($(p+'Count'),Array.from({length:20},(_,i)=>String(i+1)));opts($(p+'Behavior'),FIX.behavior,'Not sure');opts($(p+'Travel'),FIX.travel,'Not sure');
 $(p+'Name').addEventListener('change',()=>syncNew(p))}
opts($('sWind'),FIX.wind,'Not checked');opts($('plPlot'),FIX.plot);opts($('plCrop'),FIX.crop);opts($('fAnimal'),FIX.animal,'All animals');
const syncNone=()=>{$('sSeenWrap').hidden=$('sNone').checked};
$('sNone').addEventListener('change',syncNone);
function seen(p){let name=$(p+'Name').value;if(name==='__new')name=$(p+'NewName').value.trim();
 return{animal:$(p+'Animal').value,count:+$(p+'Count').value,name:name||null,behavior:$(p+'Behavior').value||null,travel:$(p+'Travel').value||null,isNew:$(p+'Name').value==='__new'}}
async function addName(n){if(!n)return;await sb.from('lists').upsert({kind:'name',name:n},{onConflict:'kind,name',ignoreDuplicates:true})}
const uuid=()=>crypto.randomUUID?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(c^Math.random()*16>>c/4).toString(16));

// unsaved form input is kept on the phone, so leaving the app or closing it loses nothing
const DRAFT={sit:['sHunter','sStand','sWhen','sWind','sNone','sAnimal','sCount','sName','sNewName','sBehavior','sTravel','sNote'],
 photo:['pCamera','pWhen','pTempF','pAnimal','pCount','pName','pNewName','pBehavior','pTravel','pNote'],
 plot:['plPlot','plCrop','plDate','plNote'],hist:['fWhere','fAnimal','fName'],
 note:['pnNote'],task:['tkId','tkTitle','tkDate','tkType','tkWhere']};
const FORM_OF={sf:'sit',pf:'photo',plf:'plot',pnf:'note',tkf:'task'};
const DRAFT_KEYS=Object.keys(DRAFT);
let sEdited=false;
function saveDraft(k){const d={};for(const id of DRAFT[k]){const el=$(id);if(id==='sWhen'&&!sEdited)continue;d[id]=el.type==='checkbox'?el.checked:el.value}ls.set('draft.'+k,d)}
function applyDraft(k){const d=ls.get('draft.'+k,null);if(!d)return false;
 for(const id of DRAFT[k]){if(!(id in d))continue;const el=$(id),v=d[id];if(el.type==='checkbox')el.checked=!!v;else if(el.tagName==='SELECT'){if(id==='tkWhere'&&v&&!hasOpt(el,v))el.insertAdjacentHTML('beforeend',`<option>${esc(v)}</option>`);if(hasOpt(el,v))el.value=v}else el.value=v}
 if('sWhen' in d&&d.sWhen)sEdited=true;syncNew('p');syncNew('s');syncNone();if(k==='task'&&(d.tkTitle||d.tkId||ls.get('tkOpen',false)))showTaskForm(true);return true}
const clearDraft=k=>ls.del('draft.'+k);
for(const [f,k] of Object.entries(FORM_OF)){$(f).addEventListener('input',()=>saveDraft(k));$(f).addEventListener('change',()=>saveDraft(k))}

// photo entry
// reader.js reads the info bar and checks it. Every photo gets a check before it can be saved.
// On weak signal a phone can pair this file with an older saved page, so anything the page lacks is added here.
if(!$('pCheck')){const el=document.createElement('section');el.id='pCheck';el.className='card check';el.hidden=true;$('pPrev').insertAdjacentElement('afterend',el)}
let PR=window.PhotoReader;
const needReader=()=>PR?Promise.resolve(PR):new Promise(res=>{const sc=document.createElement('script');sc.src='reader.js';sc.onload=()=>res(PR=window.PhotoReader);sc.onerror=()=>{sc.remove();res(null)};document.head.appendChild(sc)});
let pCur=null,pUp=null,pType='image/jpeg',pUrl=null,pBusy=false,pChk=null,pItems=[],pWx=null;
function showPhoto(blob){if(pUrl)URL.revokeObjectURL(pUrl);pUrl=blob?URL.createObjectURL(blob):null;$('pPrev').hidden=!blob;$('pPrev').innerHTML=blob?`<img alt="Selected photo" src="${pUrl}">`:'';$('pPickText').textContent=blob?'Choose a different photo':'Choose photo from library'}
function clearPhoto(){pCur=pUp=null;pType='image/jpeg';pBusy=false;pChk=null;pWx=null;pItems=[];showPhoto(null);$('pFile').value='';drawCheck();idb.del('photoDraft')}
const keepPhoto=()=>pUp&&idb.set('photoDraft',{blob:pUp,type:pType,chk:pChk});
const pTempVal=()=>{const v=$('pTempF').value.trim();return v===''||!isFinite(+v)?null:Math.round(+v)};
// what the checker has to go on, for the details as they stand now
function runCheck(){if(!pChk){pItems=[];return drawCheck()}
 if(!PR){const no="The checker didn't load. Compare this with the photo.",has=!!$('pWhen').value;pItems=[{k:'Date',state:has?'look':'none',note:no},{k:'Time',state:has?'look':'none',note:has?no:''},{k:'Temperature',state:pTempVal()==null?'none':'look',note:''}];return drawCheck()}
 const v=$('pWhen').value,when=v?new Date(v):null,t=when?+when:null;let sun=null;
 if(t){const d=new Date(t),x=A.at(new Date(d.getFullYear(),d.getMonth(),d.getDate(),12).getTime(),land.lat,land.lng);sun={rise:x.sunrise,set:x.sunset}}
 pItems=PR.check({read:pChk.read,when,tempF:pTempVal(),exifWhen:pChk.exifWhen,exifMake:pChk.exifMake,sun,wx:pWx&&pWx.t===t?pWx.w:null});drawCheck()}
const sig=()=>[$('pWhen').value,$('pTempF').value.trim()].join('|');
// a tap on "These are right" covers the doubts showing at that moment, and only for those values
const okd=x=>!!(pChk&&pChk.okd&&pChk.okd.sig===sig()&&pChk.okd.seen.includes(x.k+x.note));
const doubts=()=>pItems.filter(x=>x.state==='look'&&!okd(x));
function drawCheck(){const el=$('pCheck');if(!el)return;el.hidden=!pUp||(!pBusy&&!pChk);if(el.hidden){el.innerHTML='';return}
 if(pBusy){el.className='card check';el.innerHTML='<header><h2>Photo check</h2><span class="pill">Checking…</span></header><p class="sub">Reading the info bar along the bottom.</p>';return}
 const r=pChk.read||{},n=doubts().length,miss=!$('pWhen').value,done=pItems.some(okd);
 const val={Date:$('pWhen').value?new Date($('pWhen').value).toLocaleDateString([],{weekday:'short',month:'short',day:'numeric',year:'numeric'}):'Not set',Time:$('pWhen').value?tm($('pWhen').value):'Not set',Temperature:pTempVal()==null?'Not set':pTempVal()+'°F'};
 const mine=pItems.slice(0,2).some(x=>x.state==='mine'),pill=miss?['Set the time','warn']:n?[n===1?'1 to check':n+' to check','warn']:done?['You confirmed it','good']:mine?['Set by you','']:['Confirmed','good'];
 el.className='card check'+(miss||n?' look':'');
 el.innerHTML=`<header><h2>Photo check</h2><span class="pill ${pill[1]}">${pill[0]}</span></header>
  ${r.strip?`<img class="strip" style="max-width:100%" alt="Close-up of the info bar" src="${r.strip}">`:''}
  <ul>${pItems.map(x=>{const yes=x.state==='look'&&okd(x),st=yes?'ok':x.state;return `<li class="s-${st}"><span class="mk" aria-hidden="true">${st==='ok'?'✓':st==='look'?'!':st==='mine'?'•':'–'}</span><div><b>${esc(x.k)}: ${esc(val[x.k])}</b>${x.note?`<small>${esc(yes?'You confirmed this one.':x.note)}</small>`:''}</div><i class="sr">${st==='ok'?'Confirmed':st==='look'?'Needs a look':''}</i></li>`}).join('')}</ul>
  ${n&&!miss&&+new Date($('pWhen').value)<=Date.now()+9e5?'<button type="button" class="btn secondary" id="pOk">These are right</button>':''}
  ${r.noText&&!r.readable?'<button type="button" class="btn secondary" id="pAgain">Try reading it again</button>':''}
  <p class="note">Camera and animal are your picks. This check can't confirm those.</p>`}
$('pCheck').addEventListener('click',e=>{if(e.target.id==='pOk'){pChk.okd={sig:sig(),seen:pItems.filter(x=>x.state==='look').map(x=>x.k+x.note)};keepPhoto();drawCheck()}else if(e.target.id==='pAgain'&&pUp){const f=pUp;startPhoto(f,{keep:true,small:true})}});
// weather for the photo's hour, used to check the temperature and saved with the entry
let wxTimer=null;
async function checkWeather(){const v=$('pWhen').value,t=v?+new Date(v):null,me=pCur;if(!t||t>Date.now()||(pWx&&pWx.t===t))return;
 try{const w=await weather(t);if(pCur!==me||+new Date($('pWhen').value)!==t)return;pWx={t,w};runCheck()}catch(e){}}
for(const id of ['pWhen','pTempF'])$(id).addEventListener('input',()=>{if(!pChk){if(pBusy)pTouched[id]=true;return}if(id==='pWhen')pChk.typed.when=true;runCheck();keepPhoto();clearTimeout(wxTimer);wxTimer=setTimeout(checkWeather,900)});
let pTouched={};
async function startPhoto(f,{keep=false,small:isSmall=false}={}){const me={};pCur=me;pUp=f;pType=f.type||'image/jpeg';pBusy=true;pChk=null;pWx=null;pItems=[];pTouched={};showPhoto(f);
 const typed=keep&&!!$('pWhen').value;if(!typed){$('pWhen').value='';$('pTempF').value=''}
 drawCheck();idb.set('photoDraft',{blob:f,type:pType,chk:null});
 let read={},x=null;
 const small=(async()=>{try{const b=await(PR?PR.open(f):createImageBitmap(f)),w=b.width||b.naturalWidth,h=b.height||b.naturalHeight,s=Math.min(1,1600/Math.max(w,h)),c=document.createElement('canvas');c.width=Math.round(w*s);c.height=Math.round(h*s);c.getContext('2d').drawImage(b,0,0,c.width,c.height);return await new Promise(r=>c.toBlob(r,'image/jpeg',.82))}catch(e){return null}});
 try{read=await needReader()?await PR.read(f):{noText:true}}catch(e){console.warn('photo read',e);read={noText:true}}
 try{x=await exifr.parse(f,['DateTimeOriginal','Make'])}catch(e){}
 const sm=isSmall?null:await small();
 if(pCur!==me)return;if(sm){pUp=sm;pType='image/jpeg'}
 delete read.log;const ew=x&&x.DateTimeOriginal?new Date(x.DateTimeOriginal):null;
 pChk={read,exifWhen:ew&&!isNaN(ew)?ew:null,exifMake:x&&x.Make||'',typed:{when:!!(typed||pTouched.pWhen)},okd:null};pBusy=false;
 if(!$('pWhen').value||!pChk.typed.when){const own=pChk.exifWhen&&pChk.exifMake&&PR&&!PR.PHONE.test(pChk.exifMake),w=read.when||(own?pChk.exifWhen:null);if(w)$('pWhen').value=localInput(w)}
 if($('pTempF').value===''&&!pTouched.pTempF&&read.tempF!=null)$('pTempF').value=read.tempF;
 runCheck();saveDraft('photo');keepPhoto();checkWeather()}
$('pFile').addEventListener('change',()=>{const f=$('pFile').files[0];if(f)startPhoto(f)});
async function restorePhoto(){const d=await idb.get('photoDraft');if(!d||!d.blob||pUp)return;if(!d.chk){startPhoto(d.blob,{keep:true});return}pUp=d.blob;pType=d.type||'image/jpeg';pCur={};pChk=d.chk;showPhoto(d.blob);runCheck();unfinished();checkWeather()}
$('pf').addEventListener('submit',async e=>{e.preventDefault();if(!pUp){toast('Pick a photo first');return}if(pBusy){toast('Still checking the photo, one moment');return}if(!$('pWhen').value){toast('Set the time on the photo');$('pWhen').focus();return}if(+new Date($('pWhen').value)>Date.now()+9e5){toast("That date is in the future");$('pWhen').focus();return}runCheck();if(doubts().length){toast('Check the marked details first');$('pCheck').scrollIntoView({behavior:'smooth',block:'center'});return}if(!$('pCamera').value){toast('Pick a camera');return}
 const S=seen('p');if(S.isNew&&!S.name){toast('Type the new name first');return}
 const go=$('pGo');go.disabled=true;go.textContent='Saving…';
 try{const t=+new Date($('pWhen').value),id=uuid(),path=`${new Date(t).getFullYear()}/${id}.jpg`;
  let w=pWx&&pWx.t===t?pWx.w:null;if(!w)try{w=await weather(t);pWx={t,w};runCheck()}catch(err){}
  if(doubts().length){toast('Check the marked details first');$('pCheck').scrollIntoView({behavior:'smooth',block:'center'});return}
  const up=await sb.storage.from('photos').upload(path,pUp,{contentType:pType});if(up.error)throw up.error;
  const row={id,kind:'photo',t:new Date(t).toISOString(),camera:$('pCamera').value,animal:S.animal,count:S.count,name:S.name,behavior:S.behavior,travel:S.travel,note:$('pNote').value.trim().slice(0,140)||null,photo_path:path,camera_temp_f:pTempVal(),weather:w,...skyFor(t)};
  const ins=await sb.from('entries').insert(row);if(ins.error)throw ins.error;if(S.isNew)await addName(S.name);
  $('pSaved').innerHTML=`<span class="ok">Saved.</span> ${esc(wxLine(w))}.`;toast('Photo saved');
  const cam=$('pCamera').value;$('pf').reset();$('pCamera').value=cam;clearPhoto();syncNew('p');clearDraft('photo');await loadAll()}
 catch(err){toast(denied(err)?DENIED:'Could not save. Check your signal and try again.');$('pSaved').textContent='Not saved: '+(err.message||err)}
 finally{go.disabled=false;go.textContent='Save trail cam photo'}});

// stand sit, with an outbox for weak signal in the stand
const resetSit=()=>{$('sWhen').value=localInput(new Date());sEdited=false};$('sWhen').addEventListener('input',()=>sEdited=true);
let outbox=ls.get('outbox',[]);const last=ls.get('last',{});
$('sf').addEventListener('submit',async e=>{e.preventDefault();const none=$('sNone').checked,S=seen('s');
 if(!$('sHunter').value||!$('sStand').value){toast('Pick a hunter and a stand');return}
 if(!none&&S.isNew&&!S.name){toast('Type the new name first');return}
 const t=sEdited&&$('sWhen').value?+new Date($('sWhen').value):Date.now();
 const row={id:uuid(),kind:'sit',t:new Date(t).toISOString(),hunter:$('sHunter').value,stand:$('sStand').value,nothing:none,wind_pick:$('sWind').value||null,
  animal:none?null:S.animal,count:none?0:S.count,name:none?null:S.name,behavior:none?null:S.behavior,travel:none?null:S.travel,note:$('sNote').value.trim().slice(0,140)||null,weather:null,...skyFor(t),_newName:!none&&S.isNew?S.name:null};
 outbox.push(row);ls.set('outbox',outbox);last.hunter=row.hunter;last.stand=row.stand;ls.set('last',last);
 $('sSaved').innerHTML=`<span class="ok">Saved.</span> ${esc(none?'Sit at '+row.stand:row.count+' '+row.animal.toLowerCase())}, ${esc(row.sun.label)}.`;toast('Sit saved');
 $('sNote').value='';$('sNone').checked=false;syncNone();resetSit();clearDraft('sit');flush()});
let flushing=false;
async function flush(){if(!sb||flushing||!outbox.length){syncLine();return}flushing=true;
 try{while(outbox.length){const r={...outbox[0]},nn=r._newName;delete r._newName;try{r.weather=await weather(+new Date(r.t))}catch(e){}
  const res=await sb.from('entries').insert(r);if(res.error&&res.error.code!=='23505')break;if(nn)await addName(nn);outbox.shift();ls.set('outbox',outbox)}}
 catch(e){}finally{flushing=false;syncLine();loadAll()}}
function syncLine(){const n=outbox.length;$('sync').hidden=!n;$('sync').textContent=n?`${n} sit${n>1?'s':''} waiting for signal. ${n>1?'They':'It'} will send on ${n>1?'their':'its'} own.`:''}
setInterval(flush,30000);addEventListener('online',flush);

// history
['fWhere','fAnimal','fName'].forEach(k=>$(k).addEventListener('change',()=>{shown=40;saveDraft('hist');render()}));
$('more').addEventListener('click',()=>{shown+=40;render()});
const askedUrl=new Set();
async function signed(paths){const need=paths.filter(p=>p&&!urls[p]&&!askedUrl.has(p));if(!need.length)return;need.forEach(p=>askedUrl.add(p));setTimeout(()=>need.forEach(p=>askedUrl.delete(p)),60000);const r=await sb.storage.from('photos').createSignedUrls(need,3600);(r.data||[]).forEach(x=>{if(x.signedUrl)urls[x.path]=x.signedUrl})}
function setupRows(k){const db=new Map(lists[k].map(r=>[String(r.name).trim().toLowerCase(),r])),def=new Set(DEFAULTS[k].map(x=>x.toLowerCase()));
 return names(k).map(n=>{const r=db.get(n.toLowerCase()),builtIn=def.has(n.toLowerCase());
  return `<li><span>${esc(n)}</span>${builtIn||!r?'<span class="muted">Built in</span>':`<button type="button" class="rm" data-ldel="${esc(r.id)}">${armed===r.id?'Tap again to remove':'Remove'}</button>`}</li>`}).join('')}
const sameYear=t=>new Date(t).getFullYear()===new Date().getFullYear();
const shortWhen=t=>{const d=new Date(t);return d.toLocaleDateString([],sameYear(t)?{month:'short',day:'numeric'}:{month:'short',day:'numeric',year:'numeric'})+' · '+tm(t)};
const placeOf=e=>e.kind==='photo'?(e.camera||'Trail cam'):(e.stand||'Stand sit');
const sawText=e=>e.nothing?'Saw nothing':[`${e.count} ${String(e.animal||'').toLowerCase()}`,e.name,e.behavior&&e.behavior.toLowerCase(),e.travel&&'heading '+e.travel].filter(Boolean).join(', ');
const wxShort=w=>!w?'':[w.tempF!=null?w.tempF+'°F':'',w.windFrom?`${w.windFrom} ${w.windMph} mph`:''].filter(Boolean).join(' · ');
let hKind=ls.get('hkind','');if(!['','sit','photo'].includes(hKind))hKind='';
document.querySelectorAll('.pills [data-kind]').forEach(b=>b.addEventListener('click',()=>{hKind=b.dataset.kind;ls.set('hkind',hKind);shown=40;render()}));
function render(){const fw=$('fWhere').value,fa=$('fAnimal').value,fn=$('fName').value;
 document.querySelectorAll('.pills [data-kind]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.kind===hKind)));
 if(fw||fa||fn)$('hFilters').open=true;
 const rows=entries.filter(e=>(!hKind||e.kind===hKind)&&(!fw||e.camera===fw||e.stand===fw)&&(!fa||e.animal===fa)&&(!fn||e.name===fn)),vis=rows.slice(0,shown);
 $('hCount').textContent=entries.length?`${rows.length} of ${entries.length} entries`:'Nothing logged yet. Add a trail cam photo or a stand sit to start.';
 $('more').hidden=rows.length<=shown;
 $('hist').innerHTML=vis.map(e=>{const u=urls[e.photo_path],photo=e.kind==='photo';
  const bits=[sawText(e),e.wind_pick&&'wind '+e.wind_pick,!photo&&e.hunter&&'Logged by '+e.hunter].filter(Boolean).join(' · ');
  return `<li><a class="entry" href="#entry/${encodeURIComponent(e.id)}"><div class="body">
  <div class="ehead"><span><svg class="i"><use href="#${photo?'i-cam':'i-sit'}"/></svg>${photo?'Trail cam':'Stand sit'}</span><time>${esc(shortWhen(e.t))}</time></div>
  <h3>${esc(placeOf(e))}</h3><p>${esc(bits)}</p></div>
  ${e.photo_path?(u?`<img class="thumb" alt="" src="${esc(u)}" onerror="this.style.visibility='hidden'">`:'<span class="thumb"></span>'):''}</a></li>`}).join('');
 const need=vis.map(e=>e.photo_path).filter(p=>p&&!urls[p]&&!askedUrl.has(p));if(need.length&&sb)signed(need).then(()=>{if(need.some(p=>urls[p]))render()}).catch(()=>{});
 $('plotCards').innerHTML=FIX.plot.map(p=>{const r=plantings.filter(x=>x.plot===p),crops=[...new Set(r.map(x=>x.crop))];
  return `<div class="card plot"><header><h3>${esc(p)}</h3><span>${r.length?r.length+(r.length>1?' plantings':' planting'):''}</span></header>
  <p class="sub">${esc(crops.length?crops.join(' & '):'No plantings logged yet.')}</p>
  ${r.length?`<ul>${r.map(x=>`<li><span class="pl"><span>${esc(x.crop)}, planted ${esc(pday(x.planted))}</span>${x.notes?`<span class="pnote">${esc(x.notes)}</span>`:''}</span><button type="button" class="rm" data-pdel="${esc(x.id)}">${armed===x.id?'Tap again to remove':'Remove'}</button></li>`).join('')}</ul><div class="foot"><span>Last planted ${esc(pday(r[0].planted))}</span></div>`:''}</div>`}).join('');
 for(const k of ['hunter','stand','camera'])$('l-'+k).innerHTML=setupRows(k);
 $('l-name').innerHTML=lists.name.length?lists.name.map(x=>`<li><span>${esc(x.name)}</span><button type="button" class="rm" data-ldel="${esc(x.id)}">${armed===x.id?'Tap again to remove':'Remove'}</button></li>`).join(''):'<li><span class="muted">None yet</span></li>';
 if($('meName')){const el=$('meName');opts(el,names('hunter'),'Match my sign-in email');const pick=ls.get('me','');el.value=hasOpt(el,pick)?pick:'';greet()}opts($('pCamera'),names('camera'),'Pick a camera');opts($('sHunter'),names('hunter'),'Pick a hunter');opts($('sStand'),names('stand'),'Pick a stand');
 opts($('fWhere'),[...names('camera'),...names('stand')],'All cameras and stands');opts($('fName'),names('name'),'All names');
 opts($('tkType'),PLAN_TYPES);{const w=$('tkWhere').value;opts($('tkWhere'),places(),'Anywhere');if(w&&!hasOpt($('tkWhere'),w)){$('tkWhere').insertAdjacentHTML('beforeend',`<option>${esc(w)}</option>`);$('tkWhere').value=w}}
 for(const p of ['p','s']){const cur=$(p+'Name').value;$(p+'Name').innerHTML='<option value="">No name</option>'+names('name').map(v=>`<option>${esc(v)}</option>`).join('')+'<option value="__new">Add a new name…</option>';if(hasOpt($(p+'Name'),cur))$(p+'Name').value=cur;syncNew(p)}
 renderEntry();renderPlanner();if(view==='trends')renderTrends()}
const pday=k=>new Date(k+'T12:00').toLocaleDateString([],{month:'short',day:'numeric',year:'numeric'});

// one entry, opened from History
let entryId=null;
function renderEntry(){if(view!=='entry')return;const e=entries.find(x=>x.id===entryId);
 if(!e){const gone=loadedOnce,off=!gone&&loadFailed;$('eTitle').textContent=gone?'Entry not found':off?'No signal':'Loading…';$('barTitle').textContent='Entry';
  $('eBody').innerHTML=gone?'<p class="sub">It may have been deleted. Go back to History to see the rest.</p>':off?'<p class="sub">This entry will show once the phone has signal.</p>':'';return}
 const photo=e.kind==='photo',m=e.moon||{},w=e.weather,u=urls[e.photo_path];
 $('eTitle').textContent=placeOf(e);$('barTitle').textContent=placeOf(e);
 const row=(k,v,cls)=>v?`<div class="row"><span>${esc(k)}</span><b${cls?` class="${cls}"`:''}>${esc(v)}</b></div>`:'';
 $('eBody').innerHTML=(e.photo_path?(u?`<a class="ephoto" href="${esc(u)}" target="_blank" rel="noopener"><img alt="Trail cam photo from ${esc(placeOf(e))}" src="${esc(u)}" onerror="this.style.visibility='hidden'"></a>`:'<div class="ephoto blank"></div>'):'')+
  `<article class="card details"><div class="rows">${row('Entry type',photo?'Trail cam':'Stand sit','accent')}${row('Date & time',shortWhen(e.t))}${photo?row('Camera',e.camera):row('Logged by',e.hunter)}
  ${row('Seen',sawText(e))}${row('Wind felt',e.wind_pick)}${row('Conditions',w?wxShort(w):'Not filled in yet')}
  ${w&&w.pressureInHg?row('Pressure',w.pressureInHg.toFixed(2)+' inHg'+(w.pressureTrend?', '+w.pressureTrend.toLowerCase():'')):''}${w&&w.cloudPct!=null?row('Sky',w.cloudPct+'% cloud'+(w.precipIn?', '+w.precipIn+' in rain':'')+(w.snowIn?', '+w.snowIn+' in snow':'')):''}
  ${e.camera_temp_f!=null?row('Camera read',e.camera_temp_f+'°F'):''}${row('Sun',e.sun&&e.sun.label)}${m.phase?row('Moon',`${m.phase}, ${m.litPct}% lit, ${m.up?'up':'down'}`):''}</div>
  ${e.note?`<div class="stack"><span>Notes</span><p>${esc(e.note)}</p></div>`:''}</article>
  <button type="button" class="btn secondary danger-btn" data-del="${esc(e.id)}">${armed===e.id?'Tap again to delete':'Delete entry'}</button>`;
 if(e.photo_path&&!u&&sb&&!askedUrl.has(e.photo_path))signed([e.photo_path]).then(()=>{if(urls[e.photo_path])renderEntry()}).catch(()=>{})}

// planner: month calendar with day notes, and a shared task list
let plans=ls.get('plans',[]),pnMissing=false;
const dkey=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const todayKey=()=>dkey(new Date());
let pnSel=ls.get('pnSel',null);if(!/^\d{4}-\d\d-\d\d$/.test(pnSel||''))pnSel=todayKey();
let pnMon=ls.get('pnMon',null);if(!pnMon||typeof pnMon.y!=='number'){const d=new Date(pnSel+'T12:00');pnMon={y:d.getFullYear(),m:d.getMonth()}}
function places(){const out=[],seen=new Set();for(const n of [...names('stand'),...FIX.plot]){const k=n.toLowerCase();if(!seen.has(k)){seen.add(k);out.push(n)}}return out}
const isMissing=er=>{const m=((er&&er.code)||'')+' '+((er&&er.message)||'');return /42P01|PGRST205/.test(m)||/plans/.test(m)&&/does not exist|schema cache|could not find/i.test(m)};
async function loadPlans(){if(!sb)return;try{const r=await sb.from('plans').select('*').order('day');
  if(r.error){pnMissing=isMissing(r.error)}else if(r.data){pnMissing=false;plans=r.data;ls.set('plans',plans)}}catch(e){}renderPlanner()}
function setMonth(y,m){const d=new Date(y,m,1);pnMon={y:d.getFullYear(),m:d.getMonth()};ls.set('pnMon',pnMon);renderPlanner()}
function renderPlanner(){
 $('pnSetup').hidden=!pnMissing;$('pnSetup').textContent=pnMissing?"The planner needs a one-time setup in Supabase before it can save. Until then, nothing here is shared.":'';
 const {y,m}=pnMon,first=new Date(y,m,1).getDay(),dim=new Date(y,m+1,0).getDate(),tk=todayKey();
 const busy=new Set([...plans.filter(p=>!(p.kind==='task'&&p.done)).map(p=>p.day),...plantings.map(p=>p.planted)]);
 $('pnMonth').textContent=new Date(y,m,1).toLocaleDateString([],{month:'long',year:'numeric'});
 let h='';for(let i=0;i<first;i++)h+='<span></span>';
 for(let d=1;d<=dim;d++){const k=`${y}-${pad(m+1)}-${pad(d)}`,dot=busy.has(k);
  h+=`<button type="button" class="day${k===pnSel?' sel':''}${k===tk?' today':''}" data-day="${k}" aria-pressed="${k===pnSel}" aria-label="${esc(new Date(k+'T12:00').toLocaleDateString([],{weekday:'long',month:'long',day:'numeric'}))}${k===tk?', today':''}${dot?', has plans':''}"><span>${d}</span>${dot?'<i></i>':'<i class="dot-none"></i>'}</button>`}
 $('pnGrid').innerHTML=h;
 $('pnDay').textContent=new Date(pnSel+'T12:00').toLocaleDateString([],{weekday:'short',month:'short',day:'numeric',year:'numeric'});
 const notes=plans.filter(p=>p.kind==='note'&&p.day===pnSel),due=plans.filter(p=>p.kind==='task'&&p.day===pnSel),sown=plantings.filter(p=>p.planted===pnSel);
 $('pnNotes').innerHTML=(sown.map(p=>`<li class="plant"><span class="pl"><span><b>Planted</b> ${esc(p.crop)}, ${esc(p.plot)}</span>${p.notes?`<span class="pnote">${esc(p.notes)}</span>`:''}</span></li>`).join('')+notes.map(n=>`<li><span>${esc(n.title)}</span><button type="button" class="rm" data-pldel="${esc(n.id)}">${armed===n.id?'Tap again to remove':'Remove'}</button></li>`).join('')+
  due.map(t=>`<li class="task"><span>Task: ${esc(t.title)}${t.done?' (done)':''}</span></li>`).join(''))||'<li class="empty">No notes for this day yet.</li>';
 const tasks=plans.filter(p=>p.kind==='task').sort((a,b)=>a.done-b.done||(a.done?b.day.localeCompare(a.day):a.day.localeCompare(b.day)));
 const open=tasks.filter(t=>!t.done).length;
 $('tkCount').textContent=tasks.length?`${open} open`:'';
 $('tkList').innerHTML=tasks.map(t=>{const late=!t.done&&t.day<tk;return `<li class="${t.done?'done':''}${late?' late':''}">
  <label class="chk"><input type="checkbox" data-tkdone="${esc(t.id)}" ${t.done?'checked':''} aria-label="Done: ${esc(t.title)}"></label>
  <button type="button" class="tbody" data-tkedit="${esc(t.id)}"><b>${esc(t.title)}</b><span><em>${esc(pday(t.day))}${late?', past due':''}</em>${t.category?' · '+esc(t.category):''}${t.place?' · '+esc(t.place):''}</span></button></li>`}).join('')||'<li class="empty">No tasks yet. Add one for planting, stand work or anything else on the land.</li>';
 $('tkDel').textContent=armed&&armed===$('tkId').value?'Tap again to delete':'Delete task'}
$('pnPrev').addEventListener('click',()=>setMonth(pnMon.y,pnMon.m-1));
$('pnNext').addEventListener('click',()=>setMonth(pnMon.y,pnMon.m+1));
$('pnToday').addEventListener('click',()=>{pnSel=todayKey();ls.set('pnSel',pnSel);const d=new Date();setMonth(d.getFullYear(),d.getMonth())});
$('pnGrid').addEventListener('click',e=>{const b=e.target.closest('[data-day]');if(!b)return;pnSel=b.dataset.day;ls.set('pnSel',pnSel);renderPlanner()});
{let sx=null,sy=null;$('pnCal').addEventListener('touchstart',e=>{const t=e.touches[0];sx=t.clientX;sy=t.clientY},{passive:true});
 $('pnCal').addEventListener('touchend',e=>{if(sx==null)return;const t=e.changedTouches[0],dx=t.clientX-sx,dy=t.clientY-sy;sx=null;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5)setMonth(pnMon.y,pnMon.m+(dx<0?1:-1))},{passive:true})}
async function planWrite(q,ok,needRow){if(!sb||!q)return false;let r;try{r=await q}catch(e){r={error:e}}
 if(!r.error&&needRow&&Array.isArray(r.data)&&!r.data.length){toast('That task was deleted on another phone.');await loadPlans();return true}
 if(r.error){toast(isMissing(r.error)?'The planner needs its one-time setup in Supabase first.':denied(r.error)?DENIED:'Could not save. Check your signal and try again.');return false}
 if(ok)toast(ok);await loadPlans();return true}
$('pnf').addEventListener('submit',async e=>{e.preventDefault();const v=$('pnNote').value.trim();if(!v){toast('Type a note first');return}
 if(await planWrite(sb&&sb.from('plans').insert({id:uuid(),kind:'note',day:pnSel,title:v.slice(0,200)}),'Note added')){$('pnNote').value='';clearDraft('note')}});
function showTaskForm(on){$('tkf').hidden=!on;$('tkOpen').hidden=on;$('tkDel').hidden=!(on&&$('tkId').value);$('tkGo').textContent=$('tkId').value?'Save changes':'Save task';ls.set('tkOpen',on)}
function openTask(t){armed=null;$('tkId').value=t?t.id:'';$('tkTitle').value=t?t.title:'';$('tkDate').value=t?t.day:pnSel;$('tkType').value=t&&hasOpt($('tkType'),t.category)?t.category:PLAN_TYPES[0];
 if(t&&t.place&&!hasOpt($('tkWhere'),t.place))$('tkWhere').insertAdjacentHTML('beforeend',`<option>${esc(t.place)}</option>`);$('tkWhere').value=t&&t.place||'';
 showTaskForm(true);renderPlanner();saveDraft('task');$('tkTitle').focus()}
function closeTask(){$('tkf').reset();$('tkId').value='';clearDraft('task');showTaskForm(false)}
$('tkOpen').addEventListener('click',()=>openTask(null));
$('tkCancel').addEventListener('click',closeTask);
$('tkf').addEventListener('submit',async e=>{e.preventDefault();const title=$('tkTitle').value.trim(),day=$('tkDate').value,id=$('tkId').value;
 if(!title){toast('Say what needs doing');return}if(!day){toast('Pick a date');return}
 const row={title:title.slice(0,120),day,category:$('tkType').value||null,place:$('tkWhere').value||null};
 if(id&&!plans.some(x=>x.id===id)&&!pnMissing){toast('That task was deleted on another phone.');closeTask();return}
 const q=sb&&(id?sb.from('plans').update(row).eq('id',id).select('id'):sb.from('plans').insert({id:uuid(),kind:'task',done:false,...row}));
 if(await planWrite(q,id?'Task updated':'Task added',!!id))closeTask()});
$('tkDel').addEventListener('click',async()=>{const id=$('tkId').value;if(!id)return;
 if(armed!==id){armed=id;renderPlanner();setTimeout(()=>{if(armed===id){armed=null;renderPlanner()}},4000);return}
 armed=null;if(await planWrite(sb&&sb.from('plans').delete().eq('id',id),'Task deleted'))closeTask()});
$('tkList').addEventListener('click',e=>{const b=e.target.closest('[data-tkedit]');if(b){const t=plans.find(x=>x.id===b.dataset.tkedit);if(t)openTask(t)}});
$('tkList').addEventListener('change',async e=>{const c=e.target.closest('[data-tkdone]');if(!c)return;const t=plans.find(x=>x.id===c.dataset.tkdone);if(!t)return;
 const was=t.done;t.done=c.checked;renderPlanner();if(!await planWrite(sb&&sb.from('plans').update({done:c.checked}).eq('id',t.id))){t.done=was;renderPlanner()}});
async function loadAll(){if(!sb)return;const [e,l,p,s]=await Promise.all([sb.from('entries').select('*').order('t',{ascending:false}).limit(2000),sb.from('lists').select('*').order('sort').order('name'),sb.from('plantings').select('*').order('planted',{ascending:false}),sb.from('settings').select('*').eq('key','land')]);
 if(e.data){entries=e.data;ls.set('entries',entries.slice(0,300))}if(l.data){lists={camera:[],stand:[],hunter:[],name:[]};l.data.forEach(x=>lists[x.kind]&&lists[x.kind].push(x))}if(p.data)plantings=p.data;
 if(s.data&&s.data[0]){const v=s.data[0].value;if(v&&typeof v.lat==='number'){land={lat:v.lat,lng:v.lng};ls.set('land',land);if(document.activeElement!==$('lat')&&document.activeElement!==$('lng')){$('lat').value=v.lat;$('lng').value=v.lng}sky()}}
 const bad=[e,l,p,s].find(r=>r.error);loadFailed=!!bad;if(bad){console.error(bad.error);toast(navigator.onLine===false?'No signal. Your picks still work, and sits save on this phone.':denied(bad.error)?DENIED:'Could not load. Check your signal and try again.')}
 loadPlans();render();if(!bad&&!loadedOnce){loadedOnce=true;for(const k of DRAFT_KEYS)applyDraft(k);render();if(view)requestAnimationFrame(()=>scrollTo(0,scrolls[view]||0))}}
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 const id=d.del||d.ldel||d.pdel||d.pldel;if(id){if(armed===id){armed=null;
   if(d.pldel){await planWrite(sb.from('plans').delete().eq('id',id),'Removed');return}
   if(d.del){const row=entries.find(x=>x.id===id);const r=await sb.from('entries').delete().eq('id',id);if(r&&r.error){toast(denied(r.error)?DENIED:'Could not delete. Check your signal and try again.');return}if(row&&row.photo_path)await sb.storage.from('photos').remove([row.photo_path]);entries=entries.filter(x=>x.id!==id);if(view==='entry')location.hash='#history';toast('Removed');loadAll()}
   if(d.ldel||d.pdel){const r=await sb.from(d.ldel?'lists':'plantings').delete().eq('id',id);if(r&&r.error){toast(denied(r.error)?DENIED:'Could not remove. Check your signal and try again.');return}toast('Removed');loadAll()}}
  else{armed=id;render();setTimeout(()=>{if(armed===id){armed=null;render()}},4000)}return}
 if(d.add){const inp=$('a-'+d.add),v=inp.value.trim();if(!v)return;if(names(d.add).some(n=>n.toLowerCase()===v.toLowerCase())){toast('Already on the list');return}
  const r=await sb.from('lists').insert({kind:d.add,name:v,sort:lists[d.add].length+100});if(r.error){toast(r.error.code==='23505'?'Already on the list':denied(r.error)?DENIED:'Could not add. Try again.');return}inp.value='';toast('Added');loadAll()}
 if(d.show){const inp=$(d.show),showing=inp.type==='text';inp.type=showing?'password':'text';b.textContent=showing?'Show':'Hide';b.setAttribute('aria-label',showing?'Show password':'Hide password')}});
$('fillWx').addEventListener('click',async()=>{const miss=entries.filter(e=>!e.weather);if(!miss.length){$('fillMsg').textContent='Every entry has weather.';return}
 let ok=0;for(const e of miss){$('fillMsg').textContent=`Filling ${ok+1} of ${miss.length}…`;try{const w=await weather(+new Date(e.t));const r=await sb.from('entries').update({weather:w}).eq('id',e.id);if(!r.error)ok++}catch(err){}}
 $('fillMsg').textContent=`Filled ${ok} of ${miss.length}.`+(ok<miss.length?' The rest can be tried again later.':'');loadAll()});
$('plDate').value=new Date().toLocaleDateString('en-CA');
$('plf').addEventListener('submit',async e=>{e.preventDefault();if(!$('plDate').value){toast('Pick a planting date');return}const n=$('plNote').value.trim(),row={plot:$('plPlot').value,crop:$('plCrop').value,planted:$('plDate').value};if(n)row.notes=n;
 const r=await sb.from('plantings').insert(row);const er=r.error,m=er?((er.code||'')+' '+(er.message||'')):'';
 toast(!er?'Planting added':denied(er)?DENIED:/PGRST204|42703/.test(m)||/notes/.test(m)&&/column|schema cache/i.test(m)?'Notes need a one-time setup in Supabase first. Clear the notes box to save without them.':'Could not save. Try again.');if(!er){$('plNote').value='';clearDraft('plot')}loadAll()});
$('lf').addEventListener('submit',async e=>{e.preventDefault();const la=parseFloat($('lat').value),lo=parseFloat($('lng').value);if(!(la>=-90&&la<=90&&lo>=-180&&lo<=180)){toast('Enter two numbers, like 44.40 and -89.80');return}
 land={lat:+la.toFixed(5),lng:+lo.toFixed(5)};ls.set('land',land);sky();const r=await sb.from('settings').upsert({key:'land',value:land});toast(r.error?(denied(r.error)?DENIED:'Saved on this phone only. Try again with signal.'):'Location saved')});
const signOut=async()=>{ls.del('me');ls.del('meEmail');await sb.auth.signOut();location.reload()};$('signout').addEventListener('click',signOut);$('menuSignout').addEventListener('click',signOut);

// pages, menu and coming back to where you were
let view=null,scrolls=ls.get('scroll',{});
// Coming back within this long picks up where you were; after that the app opens on Home.
const RESUME_MS=30*60e3;let homeSeen=false;
const menuOpen=()=>!$('menu').hidden;
function openMenu(){$('menu').hidden=false;$('menuBtn').setAttribute('aria-expanded','true');const a=$('menu').querySelector('[aria-current=page]')||$('menu').querySelector('a');a&&a.focus()}
function closeMenu(focusBtn){if(!menuOpen())return;$('menu').hidden=true;$('menuBtn').setAttribute('aria-expanded','false');if(focusBtn)$('menuBtn').focus()}
$('menuBtn').addEventListener('click',()=>menuOpen()?closeMenu(true):openMenu());
$('menuClose').addEventListener('click',()=>closeMenu(true));
$('menu').addEventListener('click',e=>{if(e.target===$('menu'))closeMenu(true);else if(e.target.closest('a'))closeMenu(false)});
addEventListener('keydown',e=>{if(e.key==='Escape'&&menuOpen())closeMenu(true)});
const parseView=h=>{h=String(h||'');if(h.startsWith('entry/')&&h.length>6){try{return{v:'entry',id:decodeURIComponent(h.slice(6))}}catch(e){return null}}return VIEWS.includes(h)&&h!=='entry'?{v:h}:null};
// Trends: trail cam photos grouped into visits, counted by camera, light, moon and weather
const TR_GAP=30*6e4,TR_MIN=10,TR_COL={Buck:'var(--accent)',Doe:'var(--green)',Fawn:'#e6d3a3',Turkey:'#c79a74',Other:'#8a7b68'};
const trGroup=a=>['Buck','Doe','Fawn','Turkey'].includes(a)?a:'Other';
const seasonOf=t=>{const d=new Date(t),y=d.getFullYear();return d.getMonth()>=6?y:y-1};
const seasonName=y=>`${y}–${String((y+1)%100).padStart(2,'0')} season`;
// sunrise and sunset for the local calendar day of t, so evening photos aren't measured against the next day
const trSunDay={};
function trLight(t){const d=new Date(t),key=`${land.lat},${land.lng},${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
 let a=trSunDay[key];if(!a){const x=A.at(new Date(d.getFullYear(),d.getMonth(),d.getDate(),12).getTime(),land.lat,land.lng);a=trSunDay[key]={sunrise:x.sunrise,sunset:x.sunset}}
 if(!a.sunrise||!a.sunset)return null;const s=(t-a.sunrise)/6e4,u=(a.sunset-t)/6e4;
 if(Math.abs(s)<=60)return 'Around sunrise';if(Math.abs(u)<=60)return 'Around sunset';if(s<0||u<0)return 'Dark';return s<=u?'Morning':'Afternoon'}
function trVisits(){const ph=entries.filter(e=>e.kind==='photo'&&e.animal&&e.t).slice().sort((a,b)=>new Date(a.t)-new Date(b.t)),last={},out=[];
 for(const e of ph){const t=+new Date(e.t),k=[e.camera||'',e.animal,e.name||''].join('|'),v=last[k];
  if(v&&t-v.lastT<=TR_GAP){v.lastT=t;v.photos++;v.count=Math.max(v.count,e.count||1);continue}
  const nv={e,t,lastT:t,photos:1,count:e.count||1,animal:e.animal,camera:e.camera||'No camera picked',name:e.name||''};last[k]=nv;out.push(nv)}
 return out}
const TR_SEL=['trAnimal','trCamera','trName','trSeason'];
function trBars(rows,stack){const max=Math.max(1,...rows.map(r=>r.n));
 return `<ul class="bars">${rows.map(r=>{const few=r.n<TR_MIN;
  const segs=stack&&r.by?Object.entries(r.by).filter(([,n])=>n).map(([g,n])=>`<i style="width:${(n/max*100).toFixed(1)}%;background:${TR_COL[g]}"></i>`).join(''):`<i style="width:${(r.n/max*100).toFixed(1)}%"></i>`;
  return `<li class="${few?'few':''}"><div class="bh"><span>${esc(r.label)}</span><b>${r.n}</b>${few&&r.n?'<em>too few to tell</em>':''}</div><div class="bt" aria-hidden="true">${r.n?segs:''}</div></li>`}).join('')}</ul>`}
function trCount(vs,keyFn,order){const m=new Map(order.map(k=>[k,{label:k,n:0,by:{}}]));let miss=0;
 for(const v of vs){const k=keyFn(v);if(k==null){miss++;continue}if(!m.has(k))m.set(k,{label:k,n:0,by:{}});const r=m.get(k),g=trGroup(v.animal);r.n++;r.by[g]=(r.by[g]||0)+1}
 return{rows:[...m.values()],miss}}
function trCard(title,sub,c,stack,missText){
 return `<section class="card trend"><h2>${esc(title)}</h2>${sub?`<p class="sub">${esc(sub)}</p>`:''}${trBars(c.rows,stack)}${c.miss?`<p class="note">${esc(missText.replace('N',c.miss===1?'1 visit':c.miss+' visits').replace(' visit have',' visit has'))}</p>`:''}</section>`}
function renderTrends(){const all=trVisits(),st=ls.get('trends',{});
 const fill=(id,list,first)=>{const el=$(id);opts(el,list,first);if(st[id]!=null&&[...el.options].some(o=>o.value===st[id]))el.value=st[id]};
 fill('trAnimal',[...new Set([...FIX.animal,...all.map(v=>v.animal)])],'All animals');
 fill('trCamera',[...new Set(all.map(v=>v.camera))].sort(),'All cameras');
 fill('trName',[...new Set(all.map(v=>v.name).filter(Boolean))].sort(),'Any name');
 const seasons=[...new Set(all.map(v=>seasonOf(v.t)))].sort((a,b)=>b-a);
 $('trSeason').innerHTML='<option value="">All seasons</option>'+seasons.map(y=>`<option value="${y}">${esc(seasonName(y))}</option>`).join('');
 if(st.trSeason&&seasons.includes(+st.trSeason))$('trSeason').value=st.trSeason;
 const fa=$('trAnimal').value,fc=$('trCamera').value,fn=$('trName').value,fs=$('trSeason').value;
 const vs=all.filter(v=>(!fa||v.animal===fa)&&(!fc||v.camera===fc)&&(!fn||v.name===fn)&&(!fs||seasonOf(v.t)===+fs));
 const photos=vs.reduce((s,v)=>s+v.photos,0),stack=!fa;
 $('trLegend').hidden=!stack||!vs.length;
 $('trSummary').textContent=!all.length?'':vs.length?`${vs.length} ${vs.length===1?'visit':'visits'} from ${photos} ${photos===1?'photo':'photos'}.`:'No visits match these filters.';
 $('trOffline').hidden=!loadFailed;
 if(!all.length){$('trCharts').innerHTML='<section class="card"><p class="sub">No trail cam photos yet. Once photos are added, the trends show up here.</p></section>';return}
 if(!vs.length){$('trCharts').innerHTML='';return}
 const wx=v=>v.e.weather||null,moonLit=v=>{const p=v.e.moon&&v.e.moon.litPct;return p==null?null:p<25?'Dark, under 25% lit':p<50?'25 to 50% lit':p<75?'50 to 75% lit':'Bright, 75% lit or more'};
 const temp=v=>{const f=wx(v)&&wx(v).tempF;return f==null?null:f<10?'Under 10°F':f<25?'10 to 24°F':f<40?'25 to 39°F':f<55?'40 to 54°F':f<70?'55 to 69°F':'70°F or warmer'};
 const NOWX='N have no weather yet. You can fill it in from Setup.';
 const cams=trCount(vs,v=>v.camera,[]);cams.rows.sort((a,b)=>b.n-a.n||a.label.localeCompare(b.label));
 $('trCharts').innerHTML=
  trCard('By camera','',cams,stack,'')+
  trCard('Time of day','Measured from sunrise and sunset on the land, which shift through the season.',trCount(vs,v=>trLight(v.t),['Around sunrise','Morning','Afternoon','Around sunset','Dark']),stack,'N have no sunrise or sunset time.')+
  trCard('Moon','How much of the moon was lit.',trCount(vs,moonLit,['Dark, under 25% lit','25 to 50% lit','50 to 75% lit','Bright, 75% lit or more']),stack,'N have no moon data.')+
  trCard('Moon up or down','',trCount(vs,v=>v.e.moon&&v.e.moon.up!=null?(v.e.moon.up?'Moon up':'Moon down'):null,['Moon up','Moon down']),stack,'N have no moon data.')+
  trCard('Temperature','At the land, for the hour of the photo.',trCount(vs,temp,['Under 10°F','10 to 24°F','25 to 39°F','40 to 54°F','55 to 69°F','70°F or warmer']),stack,NOWX)+
  trCard('Air pressure','Rising, falling or steady over the 3 hours before.',trCount(vs,v=>wx(v)&&wx(v).pressureTrend||null,['Rising','Steady','Falling']),stack,NOWX)+
  trCard('Wind','Where the wind was coming from.',trCount(vs,v=>{const w=wx(v);return !w||w.windMph==null?null:w.windMph<3?'Calm':w.windFrom},['Calm','N','NE','E','SE','S','SW','W','NW']),stack,NOWX)}
document.addEventListener('change',e=>{if(!TR_SEL.includes(e.target.id))return;const st={};for(const id of TR_SEL)st[id]=$(id).value;ls.set('trends',st);renderTrends()});
// spreadsheet of every entry, opened in Google Sheets or Excel
function csvCell(v){if(v==null)return '';if(typeof v==='number'||typeof v==='boolean')return String(v);let s=String(v);if(/^[=+\-@\t\r]/.test(s))s="'"+s;return /[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}
function entriesCsv(list){const head=['Type','Date','Time','Camera','Stand','Hunter','Animal','How many','Animal name','Behavior','Heading','Notes','Temp °F','Wind from','Wind mph','Gusts mph','Cloud %','Rain in','Snow in','Pressure inHg','Pressure trend','Pressure change 3 hr','Camera temp °F','Light','Sun','Moon phase','Moon % lit','Moon up','Logged at (UTC)'];
 const rows=list.slice().sort((a,b)=>new Date(a.t)-new Date(b.t)).map(e=>{const d=new Date(e.t),w=e.weather||{},m=e.moon||{};
  return [e.kind==='photo'?'Trail cam':'Stand sit',`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`,`${pad(d.getHours())}:${pad(d.getMinutes())}`,e.camera,e.stand,e.hunter,e.animal,e.count,e.name,e.behavior,e.travel,e.note,
   w.tempF,w.windFrom,w.windMph,w.gustMph,w.cloudPct,w.precipIn,w.snowIn,w.pressureInHg,w.pressureTrend,w.pressureChange3hInHg,e.camera_temp_f,trLight(+d),e.sun&&e.sun.label,m.phase,m.litPct,m.up==null?null:m.up?'Yes':'No',e.t].map(csvCell).join(',')});
 return '﻿'+[head.map(csvCell).join(','),...rows].join('\r\n')}
$('trCsv').addEventListener('click',async()=>{if(!entries.length){toast('Nothing logged yet');return}
 const d=new Date(),name=`gilman-land-report-${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}.csv`,csv=entriesCsv(entries),done=()=>toast(loadFailed?`Downloaded the ${entries.length} entries saved on this phone`:`Downloaded ${entries.length} ${entries.length===1?'entry':'entries'}`);
 // the home-screen app on iPhone can't save a download, so hand the file to the share sheet there
 const home=navigator.standalone===true||(window.matchMedia&&matchMedia('(display-mode: standalone)').matches);
 if(home&&navigator.canShare&&typeof File==='function'){const f=new File([csv],name,{type:'text/csv'});if(navigator.canShare({files:[f]})){try{await navigator.share({files:[f],title:name});return}catch(e){if(e&&e.name==='AbortError')return}}}
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');
 a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);done()});
function route(){let p=parseView(location.hash.slice(1));
 if(!p){const recent=Date.now()-ls.get('leftAt',0)<RESUME_MS;p=(recent&&parseView(ls.get('view')))||{v:'home'};if(!/type=|access_token|error/.test(location.hash))history.replaceState(null,'',location.pathname+location.search+'#'+(p.v==='entry'?'entry/'+encodeURIComponent(p.id):p.v))}
 const v=p.v,changed=v!==view||(v==='entry'&&p.id!==entryId);if(view&&changed)scrolls[view]=scrollY;view=v;entryId=p.id||null;ls.set('view',v==='entry'?'entry/'+entryId:v);
 if(changed&&armed){armed=null}
 document.querySelectorAll('.view').forEach(s=>s.classList.toggle('show',s.id==='v-'+v));
 const navTo=v==='entry'?'history':v;
 document.querySelectorAll('#menu a').forEach(a=>a.getAttribute('href')==='#'+navTo?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 $('barBack').hidden=v!=='entry';$('barTitle').textContent=$('v-'+v).dataset.title;closeMenu(false);
 if(v==='entry'){if(changed)scrolls.entry=0;renderEntry()}
 if(v==='home'){unfinished();if(!homeSeen){homeSeen=true;$('v-home').classList.add('intro')}}
 if(v==='planner')renderPlanner();
 if(v==='trends')renderTrends();
 if(changed)requestAnimationFrame(()=>{scrollTo(0,scrolls[v]||0);onScroll()})}
addEventListener('hashchange',route);
function onScroll(){$('app').querySelector('.bar').classList.toggle('scrolled',scrollY>36);if(view)scrolls[view]=scrollY}
let st=null;addEventListener('scroll',()=>{onScroll();clearTimeout(st);st=setTimeout(()=>ls.set('scroll',scrolls),400)},{passive:true});
const persist=()=>{if(view){scrolls[view]=scrollY;ls.set('scroll',scrolls)}ls.set('leftAt',Date.now())};
addEventListener('pagehide',persist);

// sign-in
// the launch screen stays at least 1.9 s from when it first showed, so the buck and name finish easing in, then fades over 0.7 s while Home rises
function hideSplash(){const s=$('splash');if(!s||s.classList.contains('out'))return;const t0=window.__splashAt||0;setTimeout(()=>{if(s.classList.contains('out'))return;const cs=getComputedStyle(s);const op=parseFloat(cs.opacity);if(cs.visibility==='hidden'||op<1){s.remove();return}s.classList.add('out');const h=$('v-home');if(h&&h.classList.contains('intro')){h.classList.remove('intro');void h.offsetWidth;h.classList.add('intro')}setTimeout(()=>s.remove(),750)},Math.max(0,t0+1900-performance.now()))}
function showLogin(msg){hideSplash();$('v-boot').hidden=true;$('app').hidden=true;$('v-login').hidden=false;$('email').value=ls.get('email','');
 if(msg){$('loginMsg').textContent=msg;$('lgf').hidden=true;$('lnkRow').hidden=true}}
function start(){if(started)return;started=true;hideSplash();$('v-boot').hidden=true;$('v-login').hidden=true;$('app').hidden=false;
 render();for(const k of DRAFT_KEYS)applyDraft(k);
 if(!$('sHunter').value&&last.hunter&&hasOpt($('sHunter'),last.hunter))$('sHunter').value=last.hunter;
 if(!$('sStand').value&&last.stand&&hasOpt($('sStand'),last.stand))$('sStand').value=last.stand;
 if(!sEdited)resetSit();route();restorePhoto();loadAll().then(flush);
 document.addEventListener('visibilitychange',()=>{if(document.hidden){persist();return}if(view!=='home'&&!unsaved()&&Date.now()-ls.get('leftAt',Date.now())>=RESUME_MS)location.hash='#home';sky();if(!sEdited&&!$('sNote').value)resetSit();loadAll()})}
function loginErr(er){const m=((er&&(er.code||''))+' '+(er&&er.message||'')).toLowerCase();
 if(er&&er.status===429||/rate|security purposes|seconds/.test(m))return "Supabase only sends a few sign-in emails an hour, so that one didn't go out. Try again a little later.";
 if(/invalid_credentials|invalid login/.test(m))return "That email and password don't match. If you haven't set a password yet, tap \"First time, or forgot your password?\" below.";
 if(/signup|not allowed|not found|otp_disabled/.test(m))return "That email isn't invited yet. Invite it in Supabase under Authentication, then Users.";
 if(/weak|characters|password should/.test(m))return "That password is too short or too simple. Try a longer one.";
 if(/same_password|different from the old/.test(m))return "That's already your password.";
 if(/fetch|network|load failed/.test(m))return "No signal right now. Try again when you have service.";
 return "Something went wrong: "+(er&&er.message||'check your signal')+'.'}
$('lgf').addEventListener('submit',async e=>{e.preventDefault();const em=$('email').value.trim(),pw=$('pw').value;if(!em||!pw){$('lgStatus').textContent='Enter your email and password.';return}ls.set('email',em);
 const go=$('lgGo');go.disabled=true;go.textContent='Signing In…';$('lgStatus').textContent='';
 const r=await sb.auth.signInWithPassword({email:em,password:pw});go.disabled=false;go.textContent='Sign In';if(r.error){console.error(r.error);$('lgStatus').textContent=loginErr(r.error)}});
$('lnkToggle').addEventListener('click',()=>{const open=$('lnkHelp').hidden;$('lnkHelp').hidden=!open;$('lnkToggle').setAttribute('aria-expanded',String(open))});
$('lnk').addEventListener('click',async()=>{const em=$('email').value.trim();if(!em){$('lgStatus').textContent='Enter your email first.';$('email').focus();return}ls.set('email',em);$('lgStatus').textContent='Sending…';
 const r=await sb.auth.signInWithOtp({email:em,options:{shouldCreateUser:false,emailRedirectTo:location.origin+location.pathname}});
 $('lgStatus').textContent=r.error?loginErr(r.error):'Check your email and open the link on this phone. The app will open and ask you to set a password.'});
async function showSetPw(){const {data}=await sb.auth.getUser();$('pwUser').value=(data&&data.user&&data.user.email)||ls.get('email','');$('pwStatus').textContent='';$('pw1').value='';$('app').hidden=true;$('v-setpw').hidden=false;scrollTo(0,0)}
const hideSetPw=()=>{$('v-setpw').hidden=true;if(started)$('app').hidden=false};
$('pwf').addEventListener('submit',async e=>{e.preventDefault();const pw=$('pw1').value;if(pw.length<8){$('pwStatus').textContent='Use at least 8 characters.';return}$('pwStatus').textContent='Saving…';
 const r=await sb.auth.updateUser({password:pw});if(r.error){console.error(r.error);$('pwStatus').textContent=loginErr(r.error);return}
 hideSetPw();toast('Password saved. Use it with your email to sign in from the home screen icon.')});
$('pwSkip').addEventListener('click',hideSetPw);
$('pwOpen').addEventListener('click',showSetPw);
if($('meName'))$('meName').addEventListener('change',e=>{ls.set('me',e.target.value);greet();toast(myName()?`Home will say hello to ${myName()}.`:'Home will use your sign-in email.')});

// keep the app on the phone so it opens with no signal
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
sky();setInterval(sky,60000);syncLine();
if(!C.supabaseUrl||!C.supabaseAnonKey||!window.supabase){showLogin("Setup isn't finished yet: the app's Supabase address and key still need to be added.")}
else{const fromLink=/type=(invite|magiclink|recovery|signup)/.test(location.hash);
 sb=window.supabase.createClient(C.supabaseUrl,C.supabaseAnonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:'glr.auth'}});
 sb.auth.onAuthStateChange((ev,s)=>{if(s){setMe(s.user&&s.user.email);start();if(fromLink&&!window.__pwAsked){window.__pwAsked=1;setTimeout(showSetPw,0)}}});
 // A saved sign-in is kept even with no signal, so the app opens straight to where you were.
 const hadSaved=(()=>{try{return !!localStorage.getItem('glr.auth')}catch(e){return false}})();
 sb.auth.getSession().then(({data,error})=>{if(data&&data.session){setMe(data.session.user&&data.session.user.email);start()}else if(hadSaved&&(error||navigator.onLine===false)){start();toast('No signal. Sits save on this phone and send later.')}else showLogin()})
  .catch(()=>{hadSaved?start():showLogin()})}
}
