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
const VIEWS=['home','photo','sit','history','plots','setup'];

const ls={get(k,d){try{const v=localStorage.getItem('glr.'+k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem('glr.'+k,JSON.stringify(v))}catch(e){}},del(k){try{localStorage.removeItem('glr.'+k)}catch(e){}}};
// small IndexedDB store, used to keep a picked photo when the app is closed before saving
const idb=(()=>{let p=null;const open=()=>p||(p=new Promise((res,rej)=>{const r=indexedDB.open('glr',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}));
 const run=(mode,fn)=>open().then(db=>new Promise((res,rej)=>{const t=db.transaction('kv',mode),q=fn(t.objectStore('kv'));t.oncomplete=()=>res(q&&q.result);t.onerror=()=>rej(t.error)}));
 return{get:k=>run('readonly',s=>s.get(k)).catch(()=>null),set:(k,v)=>run('readwrite',s=>s.put(v,k)).catch(()=>null),del:k=>run('readwrite',s=>s.delete(k)).catch(()=>null)}})();

let sb=null,started=false,loadedOnce=false,lists={camera:[],stand:[],hunter:[],name:[]},entries=[],plantings=[],land=ls.get('land',C.land||{lat:44.4,lng:-89.8}),shown=40,armed=null,urls={};
const opts=(el,list,first)=>{const cur=el.value;el.innerHTML=(first!=null?`<option value="">${esc(first)}</option>`:'')+list.map(v=>`<option>${esc(v)}</option>`).join('');if([...el.options].some(o=>o.value===cur))el.value=cur};
const hasOpt=(el,v)=>[...el.options].some(o=>o.value===v);
// built-in names first, then names added under Setup (skipping repeats)
const names=k=>{const out=[...DEFAULTS[k]],seen=new Set(out.map(x=>x.toLowerCase()));for(const r of lists[k]){const n=String(r.name||'').trim();if(n&&!seen.has(n.toLowerCase())){seen.add(n.toLowerCase());out.push(n)}}return out};
const pad=n=>String(n).padStart(2,'0');
const localInput=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const tm=t=>t?new Date(t).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):'none';
const tmd=(t,ref)=>{if(!t)return 'none';const a=new Date(t),b=new Date(ref);return a.toDateString()===b.toDateString()?tm(t):a.toLocaleDateString([],{weekday:'short'})+' '+tm(t)};
const dt=t=>new Date(t).toLocaleString([],{weekday:'short',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
function toast(m){const e=$('toast');e.textContent=m;e.classList.add('show');clearTimeout(toast.h);toast.h=setTimeout(()=>e.classList.remove('show'),2800)}

// sun and moon
const dur=m=>m<60?`${m} min`:`${Math.floor(m/60)} hr${m%60?` ${m%60} min`:''}`;
function sunParts(a){if(a.sinceSunrise==null||a.untilSunset==null)return null;if(a.sinceSunrise<0)return[dur(-a.sinceSunrise),'before sunrise'];if(a.untilSunset<0)return[dur(-a.untilSunset),'after sunset'];return a.sinceSunrise<=a.untilSunset?[dur(a.sinceSunrise),'after sunrise']:[dur(a.untilSunset),'before sunset']}
function sunText(a){const p=sunParts(a);return p?p.join(' '):''}
function moonSvg(p,k){const waning=p>.5,rx=Math.abs(50*(2*k-1)),sw=k>.5?1:0;
 const d=k<.01?'':k>.99?'M60,10 A50,50 0 1 1 59.99,10Z':`M60,10 A50,50 0 0 1 60,110 A${rx.toFixed(2)},50 0 0 ${sw} 60,10Z`;
 $('moon').innerHTML=`<circle cx="60" cy="60" r="50" fill="#1c2b22" stroke="#3d5a48" stroke-width="2"/>${d?`<path d="${d}" fill="#f4efd9" ${waning?'transform="translate(120,0) scale(-1,1)"':''}/>`:''}`}
function sky(){const t=Date.now(),a=A.at(t,land.lat,land.lng);moonSvg(a.phaseVal,a.lit/100);
 $('today').textContent=new Date(t).toLocaleDateString([],{weekday:'long',month:'long',day:'numeric'});
 const s=sunParts(a);$('sunLine').innerHTML=s?`<b>${esc(s[0])}</b> ${esc(s[1])}`:'&nbsp;';
 $('moonLine').textContent=`${a.phase}, ${a.lit}% lit`;$('moon').setAttribute('aria-label',`Moon: ${a.phase}, ${a.lit}% lit`);
 $('fRise').textContent=tm(a.moonrise);$('fSet').textContent=tm(a.moonset);
 $('fOver').textContent=tmd(a.overhead,t);$('fUp').textContent=a.moonUp?'Up':'Down';$('fSunr').textContent=tm(a.sunrise);$('fSuns').textContent=tm(a.sunset);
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
 photo:['pCamera','pWhen','pAnimal','pCount','pName','pNewName','pBehavior','pTravel','pNote'],
 plot:['plPlot','plCrop','plDate'],hist:['fWhere','fAnimal','fName']};
const FORM_OF={sf:'sit',pf:'photo',plf:'plot'};
let sEdited=false;
function saveDraft(k){const d={};for(const id of DRAFT[k]){const el=$(id);if(id==='sWhen'&&!sEdited)continue;d[id]=el.type==='checkbox'?el.checked:el.value}ls.set('draft.'+k,d)}
function applyDraft(k){const d=ls.get('draft.'+k,null);if(!d)return false;
 for(const id of DRAFT[k]){if(!(id in d))continue;const el=$(id),v=d[id];if(el.type==='checkbox')el.checked=!!v;else if(el.tagName==='SELECT'){if(hasOpt(el,v))el.value=v}else el.value=v}
 if('sWhen' in d&&d.sWhen)sEdited=true;syncNew('p');syncNew('s');syncNone();return true}
const clearDraft=k=>ls.del('draft.'+k);
for(const [f,k] of Object.entries(FORM_OF)){$(f).addEventListener('input',()=>saveDraft(k));$(f).addEventListener('change',()=>saveDraft(k))}

// photo entry
// read the date, time and temperature printed on the Spypoint info bar
let ocrLib=null;const loadOcr=()=>ocrLib||(ocrLib=new Promise((res,rej)=>{const sc=document.createElement('script');sc.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';sc.onload=()=>res(window.Tesseract);sc.onerror=rej;document.head.appendChild(sc)}));
function stripCanvas(b){const W=b.width,H=b.height,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.drawImage(b,0,0);const d=x.getImageData(0,0,W,H).data;
 const row=y=>{let s=0,n=0;for(let i=y*W*4,e=i+W*4;i<e;i+=4){const v=(d[i]+d[i+1]+d[i+2])/3;s+=v;if(v>170)n++}return{m:s/W,n}};
 let y=H-1;while(y>H*.6&&row(y).n<3)y--;const bot=y;while(y>H*.6&&row(y).m<95)y--;const top=Math.max(0,y-2),h=Math.min(H,bot+4)-top;if(h<8||h>H*.2)return null;
 const o=document.createElement('canvas');o.width=W*3;o.height=h*3;const ox=o.getContext('2d');ox.imageSmoothingEnabled=true;ox.drawImage(c,0,top,W,h,0,0,o.width,o.height);
 const im=ox.getImageData(0,0,o.width,o.height),p=im.data;for(let i=0;i<p.length;i+=4){const v=(p[i]+p[i+1]+p[i+2])/3>150?0:255;p[i]=p[i+1]=p[i+2]=v}ox.putImageData(im,0,0);return o}
function parseStrip(txt){const t=txt.replace(/\s+/g,' '),dm=t.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/),tm2=t.match(/(\d{1,2})[:.]?(\d{2})\s*([AP])\.?\s*M/i),tf=t.match(/(-?\d{1,3})\s*°?\s*F\b/);
 if(!dm||!tm2)return null;let hh=+tm2[1]%12;if(/p/i.test(tm2[3]))hh+=12;const d=new Date(+dm[3],+dm[1]-1,+dm[2],hh,+tm2[2]);if(isNaN(d)||+tm2[2]>59)return null;return{when:d,tempF:tf?+tf[1]:null}}
let pCur=null,pUp=null,pType='image/jpeg',pTemp=null,pUrl=null;
function showPhoto(blob){if(pUrl)URL.revokeObjectURL(pUrl);pUrl=blob?URL.createObjectURL(blob):null;$('pPrev').hidden=!blob;$('pPrev').innerHTML=blob?`<img alt="Selected photo" src="${pUrl}">`:'';$('pPickText').textContent=blob?'Choose a Different Photo':'Choose a Photo'}
function clearPhoto(){pCur=pUp=null;pTemp=null;pType='image/jpeg';showPhoto(null);$('pFile').value='';$('pWhenHint').textContent='';idb.del('photoDraft')}
$('pFile').addEventListener('change',async()=>{const f=$('pFile').files[0];if(!f)return;const me={};pCur=me;pUp=f;pType=f.type||'image/jpeg';pTemp=null;showPhoto(f);
 $('pWhen').value='';$('pWhenHint').textContent='Reading the time on the photo…';idb.set('photoDraft',{blob:f,type:pType,tempF:null,hint:''});
 let bmp=null,strip=null;try{bmp=await createImageBitmap(f)}catch(e){}
 if(bmp){try{const s=Math.min(1,1600/Math.max(bmp.width,bmp.height)),c=document.createElement('canvas');c.width=Math.round(bmp.width*s);c.height=Math.round(bmp.height*s);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);const small=await new Promise(r=>c.toBlob(r,'image/jpeg',.82));if(small&&pCur===me){pUp=small;pType='image/jpeg'}}catch(e){}
  try{const sc=stripCanvas(bmp);if(sc){const T=await loadOcr(),r=await T.recognize(sc,'eng',{tessedit_pageseg_mode:'7'});strip=parseStrip(r.data.text||'')}}catch(e){strip=null}}
 if(pCur!==me)return;
 let hint;
 if(strip){$('pWhen').value=localInput(strip.when);pTemp=strip.tempF;hint=`Read from the photo's info bar${strip.tempF!=null?`, camera showed ${strip.tempF}°F`:''}. Check the time before saving.`}
 else{let when=null,make=null;try{const x=await exifr.parse(f,['DateTimeOriginal','Make']);when=x&&x.DateTimeOriginal;make=x&&x.Make}catch(e){}
  if(pCur!==me)return;
  if(make&&when&&!isNaN(new Date(when))){$('pWhen').value=localInput(new Date(when));hint='Time read from the photo file. Check it before saving.'}
  else hint="Couldn't read the time on this photo. Set it from the date and time printed along the bottom."}
 $('pWhenHint').textContent=hint;saveDraft('photo');idb.set('photoDraft',{blob:pUp,type:pType,tempF:pTemp,hint})});
async function restorePhoto(){const d=await idb.get('photoDraft');if(!d||!d.blob||pUp)return;pUp=d.blob;pType=d.type||'image/jpeg';pTemp=d.tempF??null;pCur={};showPhoto(d.blob);$('pWhenHint').textContent=d.hint||''}
$('pf').addEventListener('submit',async e=>{e.preventDefault();if(!pUp){toast('Pick a photo first');return}if(!$('pWhen').value){toast('Set the time on the photo');return}if(!$('pCamera').value){toast('Pick a camera');return}
 const S=seen('p');if(S.isNew&&!S.name){toast('Type the new name first');return}
 const go=$('pGo');go.disabled=true;go.textContent='Saving…';
 try{const t=+new Date($('pWhen').value),id=uuid(),path=`${new Date(t).getFullYear()}/${id}.jpg`;
  const up=await sb.storage.from('photos').upload(path,pUp,{contentType:pType});if(up.error)throw up.error;
  let w=null;try{w=await weather(t)}catch(err){}
  const row={id,kind:'photo',t:new Date(t).toISOString(),camera:$('pCamera').value,animal:S.animal,count:S.count,name:S.name,behavior:S.behavior,travel:S.travel,note:$('pNote').value.trim().slice(0,140)||null,photo_path:path,camera_temp_f:pTemp,weather:w,...skyFor(t)};
  const ins=await sb.from('entries').insert(row);if(ins.error)throw ins.error;if(S.isNew)await addName(S.name);
  $('pSaved').innerHTML=`<span class="ok">Saved.</span> ${esc(wxLine(w))}.`;toast('Photo saved');
  const cam=$('pCamera').value;$('pf').reset();$('pCamera').value=cam;clearPhoto();syncNew('p');clearDraft('photo');await loadAll()}
 catch(err){toast('Could not save. Check your signal and try again.');$('pSaved').textContent='Not saved: '+(err.message||err)}
 finally{go.disabled=false;go.textContent='Save Photo'}});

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
async function signed(paths){const need=paths.filter(p=>p&&!urls[p]);if(!need.length)return;const r=await sb.storage.from('photos').createSignedUrls(need,3600);(r.data||[]).forEach(x=>{if(x.signedUrl)urls[x.path]=x.signedUrl})}
function setupRows(k){const db=new Map(lists[k].map(r=>[String(r.name).trim().toLowerCase(),r])),def=new Set(DEFAULTS[k].map(x=>x.toLowerCase()));
 return names(k).map(n=>{const r=db.get(n.toLowerCase()),builtIn=def.has(n.toLowerCase());
  return `<li><span>${esc(n)}</span>${builtIn||!r?'<span class="muted">Built in</span>':`<button type="button" class="rm" data-ldel="${esc(r.id)}">${armed===r.id?'Tap again to remove':'Remove'}</button>`}</li>`}).join('')}
function render(){const fw=$('fWhere').value,fa=$('fAnimal').value,fn=$('fName').value;
 const rows=entries.filter(e=>(!fw||e.camera===fw||e.stand===fw)&&(!fa||e.animal===fa)&&(!fn||e.name===fn)),vis=rows.slice(0,shown);
 $('hCount').textContent=entries.length?`${rows.length} of ${entries.length} entries`:'Nothing logged yet. Add a camera photo or a stand sit to start.';
 $('more').hidden=rows.length<=shown;
 $('hist').innerHTML=vis.map(e=>{const m=e.moon||{},u=urls[e.photo_path];return `<li class="item">
  ${e.photo_path?(u?`<a href="${esc(u)}" target="_blank" rel="noopener"><img class="thumb" alt="Camera photo" src="${esc(u)}"></a>`:'<span class="thumb"></span>'):''}
  <div class="body"><h3>${esc(e.nothing?'Sat, saw nothing':`${e.count} ${String(e.animal||'').toLowerCase()}${e.name?' · '+e.name:''}${e.behavior?' · '+e.behavior.toLowerCase():''}${e.travel?' · heading '+e.travel:''}`)}</h3>
  <p>${esc(dt(e.t))} · ${esc(e.kind==='photo'?'Camera: '+e.camera:e.hunter+' at '+e.stand)}${e.wind_pick?esc(' · wind felt '+e.wind_pick):''}</p>
  <p>${esc(wxLine(e.weather))}${e.camera_temp_f!=null?esc(' · camera read '+e.camera_temp_f+'°F'):''}</p><p>${esc([e.sun&&e.sun.label,m.phase?`${m.phase.toLowerCase()} ${m.litPct}%, moon ${m.up?'up':'down'}`:''].filter(Boolean).join(' · '))}</p>${e.note?`<p>Note: ${esc(e.note)}</p>`:''}</div>
  <button type="button" class="rm" data-del="${esc(e.id)}">${armed===e.id?'Tap again to delete':'Delete'}</button></li>`}).join('');
 const need=vis.map(e=>e.photo_path).filter(p=>p&&!urls[p]);if(need.length&&sb)signed(need).then(render).catch(()=>{});
 $('plotCards').innerHTML=FIX.plot.map(p=>{const r=plantings.filter(x=>x.plot===p);return `<div class="plot"><h3>${esc(p)}</h3>${r.length?`<ul>${r.map(x=>`<li><span>${esc(x.crop)}, planted ${esc(new Date(x.planted+'T12:00').toLocaleDateString([],{month:'short',day:'numeric',year:'numeric'}))}</span><button type="button" class="rm" data-pdel="${esc(x.id)}">Remove</button></li>`).join('')}</ul>`:'<p class="sub">No plantings logged yet.</p>'}</div>`}).join('');
 for(const k of ['hunter','stand','camera'])$('l-'+k).innerHTML=setupRows(k);
 $('l-name').innerHTML=lists.name.length?lists.name.map(x=>`<li><span>${esc(x.name)}</span><button type="button" class="rm" data-ldel="${esc(x.id)}">${armed===x.id?'Tap again to remove':'Remove'}</button></li>`).join(''):'<li><span class="muted">None yet</span></li>';
 opts($('pCamera'),names('camera'),'Pick a camera');opts($('sHunter'),names('hunter'),'Pick a hunter');opts($('sStand'),names('stand'),'Pick a stand');
 opts($('fWhere'),[...names('camera'),...names('stand')],'All cameras and stands');opts($('fName'),names('name'),'All names');
 for(const p of ['p','s']){const cur=$(p+'Name').value;$(p+'Name').innerHTML='<option value="">No name</option>'+names('name').map(v=>`<option>${esc(v)}</option>`).join('')+'<option value="__new">Add a new name…</option>';if(hasOpt($(p+'Name'),cur))$(p+'Name').value=cur;syncNew(p)}}
async function loadAll(){if(!sb)return;const [e,l,p,s]=await Promise.all([sb.from('entries').select('*').order('t',{ascending:false}).limit(2000),sb.from('lists').select('*').order('sort').order('name'),sb.from('plantings').select('*').order('planted',{ascending:false}),sb.from('settings').select('*').eq('key','land')]);
 if(e.data)entries=e.data;if(l.data){lists={camera:[],stand:[],hunter:[],name:[]};l.data.forEach(x=>lists[x.kind]&&lists[x.kind].push(x))}if(p.data)plantings=p.data;
 if(s.data&&s.data[0]){const v=s.data[0].value;if(v&&typeof v.lat==='number'){land={lat:v.lat,lng:v.lng};ls.set('land',land);if(document.activeElement!==$('lat')&&document.activeElement!==$('lng')){$('lat').value=v.lat;$('lng').value=v.lng}sky()}}
 const bad=[e,l,p,s].find(r=>r.error);if(bad){console.error(bad.error);toast(navigator.onLine===false?'No signal. Your picks still work, and sits save on this phone.':'Could not load: '+(bad.error.message||'check your signal'))}
 render();if(!bad&&!loadedOnce){loadedOnce=true;for(const k of ['sit','photo','plot','hist'])applyDraft(k);render();if(view)requestAnimationFrame(()=>scrollTo(0,scrolls[view]||0))}}
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 const id=d.del||d.ldel||d.pdel;if(id){if(d.pdel||armed===id){armed=null;
   if(d.del){const row=entries.find(x=>x.id===id);await sb.from('entries').delete().eq('id',id);if(row&&row.photo_path)await sb.storage.from('photos').remove([row.photo_path])}
   if(d.ldel)await sb.from('lists').delete().eq('id',id);if(d.pdel)await sb.from('plantings').delete().eq('id',id);toast('Removed');loadAll()}
  else{armed=id;render();setTimeout(()=>{if(armed===id){armed=null;render()}},4000)}return}
 if(d.add){const inp=$('a-'+d.add),v=inp.value.trim();if(!v)return;if(names(d.add).some(n=>n.toLowerCase()===v.toLowerCase())){toast('Already on the list');return}
  const r=await sb.from('lists').insert({kind:d.add,name:v,sort:lists[d.add].length+100});if(r.error){toast(r.error.code==='23505'?'Already on the list':'Could not add. Try again.');return}inp.value='';toast('Added');loadAll()}
 if(d.show){const inp=$(d.show),showing=inp.type==='text';inp.type=showing?'password':'text';b.textContent=showing?'Show':'Hide';b.setAttribute('aria-label',showing?'Show password':'Hide password')}});
$('fillWx').addEventListener('click',async()=>{const miss=entries.filter(e=>!e.weather);if(!miss.length){$('fillMsg').textContent='Every entry has weather.';return}
 let ok=0;for(const e of miss){$('fillMsg').textContent=`Filling ${ok+1} of ${miss.length}…`;try{const w=await weather(+new Date(e.t));const r=await sb.from('entries').update({weather:w}).eq('id',e.id);if(!r.error)ok++}catch(err){}}
 $('fillMsg').textContent=`Filled ${ok} of ${miss.length}.`+(ok<miss.length?' The rest can be tried again later.':'');loadAll()});
$('plDate').value=new Date().toLocaleDateString('en-CA');
$('plf').addEventListener('submit',async e=>{e.preventDefault();if(!$('plDate').value){toast('Pick a planting date');return}const r=await sb.from('plantings').insert({plot:$('plPlot').value,crop:$('plCrop').value,planted:$('plDate').value});toast(r.error?'Could not save. Try again.':'Planting added');if(!r.error)clearDraft('plot');loadAll()});
$('lf').addEventListener('submit',async e=>{e.preventDefault();const la=parseFloat($('lat').value),lo=parseFloat($('lng').value);if(!(la>=-90&&la<=90&&lo>=-180&&lo<=180)){toast('Enter two numbers, like 44.40 and -89.80');return}
 land={lat:+la.toFixed(5),lng:+lo.toFixed(5)};ls.set('land',land);sky();const r=await sb.from('settings').upsert({key:'land',value:land});toast(r.error?'Saved on this phone only. Try again with signal.':'Location saved')});
$('signout').addEventListener('click',async()=>{await sb.auth.signOut();location.reload()});

// pages, menu and coming back to where you were
let view=null,scrolls=ls.get('scroll',{});
const menuOpen=()=>!$('menu').hidden;
function openMenu(){$('menu').hidden=false;$('menuBtn').setAttribute('aria-expanded','true');const a=$('menu').querySelector('[aria-current=page]')||$('menu').querySelector('a');a&&a.focus()}
function closeMenu(focusBtn){if(!menuOpen())return;$('menu').hidden=true;$('menuBtn').setAttribute('aria-expanded','false');if(focusBtn)$('menuBtn').focus()}
$('menuBtn').addEventListener('click',()=>menuOpen()?closeMenu(true):openMenu());
$('menuClose').addEventListener('click',()=>closeMenu(true));
$('menu').addEventListener('click',e=>{if(e.target===$('menu'))closeMenu(true);else if(e.target.closest('a'))closeMenu(false)});
addEventListener('keydown',e=>{if(e.key==='Escape'&&menuOpen())closeMenu(true)});
function route(){const h=location.hash.slice(1);let v=VIEWS.includes(h)?h:null;
 if(!v){v=VIEWS.includes(ls.get('view'))?ls.get('view'):'home';if(!/type=|access_token|error/.test(location.hash))history.replaceState(null,'',location.pathname+location.search+'#'+v)}
 const changed=v!==view;if(view&&changed)scrolls[view]=scrollY;view=v;ls.set('view',v);
 document.querySelectorAll('.view').forEach(s=>s.classList.toggle('show',s.id==='v-'+v));
 document.querySelectorAll('#menu a').forEach(a=>a.getAttribute('href')==='#'+v?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 $('barTitle').textContent=$('v-'+v).dataset.title;closeMenu(false);
 if(changed)requestAnimationFrame(()=>{scrollTo(0,scrolls[v]||0);onScroll()})}
addEventListener('hashchange',route);
function onScroll(){$('app').querySelector('.bar').classList.toggle('scrolled',scrollY>36);if(view)scrolls[view]=scrollY}
let st=null;addEventListener('scroll',()=>{onScroll();clearTimeout(st);st=setTimeout(()=>ls.set('scroll',scrolls),400)},{passive:true});
const persist=()=>{if(view){scrolls[view]=scrollY;ls.set('scroll',scrolls)}};
addEventListener('pagehide',persist);

// sign-in
function showLogin(msg){$('v-boot').hidden=true;$('app').hidden=true;$('v-login').hidden=false;$('email').value=ls.get('email','');
 if(msg){$('loginMsg').textContent=msg;$('lgf').hidden=true;$('lnkRow').hidden=true}}
function start(){if(started)return;started=true;$('v-boot').hidden=true;$('v-login').hidden=true;$('app').hidden=false;
 render();for(const k of ['sit','photo','plot','hist'])applyDraft(k);
 if(!$('sHunter').value&&last.hunter&&hasOpt($('sHunter'),last.hunter))$('sHunter').value=last.hunter;
 if(!$('sStand').value&&last.stand&&hasOpt($('sStand'),last.stand))$('sStand').value=last.stand;
 if(!sEdited)resetSit();route();restorePhoto();loadAll().then(flush);
 document.addEventListener('visibilitychange',()=>{if(document.hidden){persist();return}sky();if(!sEdited&&!$('sNote').value)resetSit();loadAll()})}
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

sky();setInterval(sky,60000);syncLine();
if(!C.supabaseUrl||!C.supabaseAnonKey||!window.supabase){showLogin("Setup isn't finished yet: the app's Supabase address and key still need to be added.")}
else{const fromLink=/type=(invite|magiclink|recovery|signup)/.test(location.hash);
 sb=window.supabase.createClient(C.supabaseUrl,C.supabaseAnonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:'glr.auth'}});
 sb.auth.onAuthStateChange((ev,s)=>{if(s){start();if(fromLink&&!window.__pwAsked){window.__pwAsked=1;setTimeout(showSetPw,0)}}});
 // A saved sign-in is kept even with no signal, so the app opens straight to where you were.
 const hadSaved=(()=>{try{return !!localStorage.getItem('glr.auth')}catch(e){return false}})();
 sb.auth.getSession().then(({data,error})=>{if(data&&data.session)start();else if(hadSaved&&(error||navigator.onLine===false)){start();toast('No signal. Sits save on this phone and send later.')}else showLogin()})
  .catch(()=>{hadSaved?start():showLogin()})}
}
