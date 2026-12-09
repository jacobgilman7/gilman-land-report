{
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const C=window.GLR_CONFIG||{};
const FIX={animal:['Buck','Doe','Fawn','Unknown','Turkey','Coyote'],behavior:['Feeding','Chasing','Passing through','Bedded'],
 travel:['N','NE','E','SE','S','SW','W','NW'],wind:['Calm','N','NE','E','SE','S','SW','W','NW'],plot:['Small plot','Large plot'],
 crop:['Clover','Alfalfa','Chicory','Brassicas','Turnips','Radish','Rape','Soybeans','Corn','Winter rye','Oats','Winter wheat','Peas','Other mix']};
const ls={get(k,d){try{const v=localStorage.getItem('glr.'+k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem('glr.'+k,JSON.stringify(v))}catch(e){}}};
let sb=null,started=false,lists={camera:[],stand:[],hunter:[],name:[]},entries=[],plantings=[],land=ls.get('land',C.land||{lat:44.4,lng:-89.8}),shown=40,armed=null,urls={};
const opts=(el,list,first)=>{const cur=el.value;el.innerHTML=(first!=null?`<option value="">${esc(first)}</option>`:'')+list.map(v=>`<option>${esc(v)}</option>`).join('');if([...el.options].some(o=>o.value===cur))el.value=cur};
const pad=n=>String(n).padStart(2,'0');
const localInput=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const tm=t=>t?new Date(t).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):'none';
const tmd=(t,ref)=>{if(!t)return 'none';const a=new Date(t),b=new Date(ref);return a.toDateString()===b.toDateString()?tm(t):a.toLocaleDateString([],{weekday:'short'})+' '+tm(t)};
const dt=t=>new Date(t).toLocaleString([],{weekday:'short',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
function toast(m){const e=$('toast');e.textContent=m;e.classList.add('show');clearTimeout(toast.h);toast.h=setTimeout(()=>e.classList.remove('show'),2800)}
function sunText(a){if(a.sinceSunrise==null||a.untilSunset==null)return '';if(a.sinceSunrise<0)return `${-a.sinceSunrise} min before sunrise`;if(a.untilSunset<0)return `${-a.untilSunset} min after sunset`;return a.sinceSunrise<=a.untilSunset?`${a.sinceSunrise} min after sunrise`:`${a.untilSunset} min before sunset`}
function moonSvg(p,k){const waning=p>.5,rx=Math.abs(50*(2*k-1)),sw=k>.5?1:0;
 const d=k<.01?'':k>.99?'M60,10 A50,50 0 1 1 59.99,10Z':`M60,10 A50,50 0 0 1 60,110 A${rx.toFixed(2)},50 0 0 ${sw} 60,10Z`;
 $('moon').innerHTML=`<circle cx="60" cy="60" r="50" fill="#0b1a12" stroke="#3d5a48" stroke-width="2"/>${d?`<path d="${d}" fill="#f4efd9" ${waning?'transform="translate(120,0) scale(-1,1)"':''}/>`:''}`}
function sky(){const t=Date.now(),a=A.at(t,land.lat,land.lng);moonSvg(a.phaseVal,a.lit/100);
 const s=sunText(a).match(/^(\d+)(.*)$/);$('sunLine').innerHTML=s?`<b>${s[1]}</b>${esc(s[2])}`:'&nbsp;';
 $('fPhase').textContent=a.phase;$('fLit').textContent=a.lit+'%';$('fRise').textContent=tm(a.moonrise);$('fSet').textContent=tm(a.moonset);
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
const seenHTML=p=>`<label>Animal<select id="${p}Animal"></select></label><label>How many<select id="${p}Count"></select></label>
 <label class="full">Animal name<select id="${p}Name"></select><input id="${p}NewName" maxlength="30" placeholder="New animal name" hidden></label>
 <label>What they were doing<select id="${p}Behavior"></select></label><label>Heading<select id="${p}Travel"></select></label>`;
$('pSeen').innerHTML=seenHTML('p');$('sSeen').innerHTML=seenHTML('s');
for(const p of ['p','s']){opts($(p+'Animal'),FIX.animal);opts($(p+'Count'),Array.from({length:20},(_,i)=>String(i+1)));opts($(p+'Behavior'),FIX.behavior,'Not sure');opts($(p+'Travel'),FIX.travel,'Not sure');
 $(p+'Name').addEventListener('change',()=>$(p+'NewName').hidden=$(p+'Name').value!=='__new')}
opts($('sWind'),FIX.wind,'Not checked');opts($('plPlot'),FIX.plot);opts($('plCrop'),FIX.crop);opts($('fAnimal'),FIX.animal,'All animals');
$('sNone').addEventListener('change',()=>$('sSeen').hidden=$('sNone').checked);
function seen(p){let name=$(p+'Name').value;if(name==='__new')name=$(p+'NewName').value.trim();
 return{animal:$(p+'Animal').value,count:+$(p+'Count').value,name:name||null,behavior:$(p+'Behavior').value||null,travel:$(p+'Travel').value||null,isNew:$(p+'Name').value==='__new'}}
async function addName(n){if(!n)return;await sb.from('lists').upsert({kind:'name',name:n},{onConflict:'kind,name',ignoreDuplicates:true})}
const uuid=()=>crypto.randomUUID?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(c^Math.random()*16>>c/4).toString(16));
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
let pBlob=null,pRaw=null,pStrip=null;
$('pFile').addEventListener('change',async()=>{const f=$('pFile').files[0];pRaw=f||null;pBlob=null;pStrip=null;$('pPrev').hidden=!f;if(!f)return;
 $('pPrev').innerHTML=`<img alt="Selected photo" src="${URL.createObjectURL(f)}">`;$('pWhen').value='';$('pWhenHint').textContent='Reading the time on the photo…';
 let bmp=null;try{bmp=await createImageBitmap(f)}catch(e){}
 if(bmp){try{const s=Math.min(1,1600/Math.max(bmp.width,bmp.height)),c=document.createElement('canvas');c.width=Math.round(bmp.width*s);c.height=Math.round(bmp.height*s);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);pBlob=await new Promise(r=>c.toBlob(r,'image/jpeg',.82))}catch(e){pBlob=null}
  try{const sc=stripCanvas(bmp);if(sc){const T=await loadOcr(),r=await T.recognize(sc,'eng',{tessedit_pageseg_mode:'7'});pStrip=parseStrip(r.data.text||'')}}catch(e){pStrip=null}}
 if(f!==pRaw)return;
 if(pStrip){$('pWhen').value=localInput(pStrip.when);$('pWhenHint').textContent=`Read from the photo's info bar${pStrip.tempF!=null?`, camera showed ${pStrip.tempF}°F`:''}. Check the time before saving.`;return}
 let when=null,make=null;try{const x=await exifr.parse(f,['DateTimeOriginal','Make']);when=x&&x.DateTimeOriginal;make=x&&x.Make}catch(e){}
 if(make&&when&&!isNaN(new Date(when))){$('pWhen').value=localInput(new Date(when));$('pWhenHint').textContent='Time read from the photo file. Check it before saving.'}
 else $('pWhenHint').textContent="Couldn't read the time on this photo. Set it from the date and time printed along the bottom.";});
$('pf').addEventListener('submit',async e=>{e.preventDefault();if(!pRaw){toast('Pick a photo first');return}if(!$('pWhen').value){toast('Set the time on the photo');return}if(!$('pCamera').value){toast('No cameras loaded yet');return}
 const S=seen('p');if(S.isNew&&!S.name){toast('Type the new name first');return}
 const go=$('pGo');go.disabled=true;go.textContent='Saving…';
 try{const t=+new Date($('pWhen').value),id=uuid(),path=`${new Date(t).getFullYear()}/${id}.jpg`;
  const up=await sb.storage.from('photos').upload(path,pBlob||pRaw,{contentType:pBlob?'image/jpeg':(pRaw.type||'image/jpeg')});if(up.error)throw up.error;
  let w=null;try{w=await weather(t)}catch(err){}
  const row={id,kind:'photo',t:new Date(t).toISOString(),camera:$('pCamera').value,animal:S.animal,count:S.count,name:S.name,behavior:S.behavior,travel:S.travel,note:$('pNote').value.trim().slice(0,140)||null,photo_path:path,camera_temp_f:pStrip&&pStrip.tempF!=null?pStrip.tempF:null,weather:w,...skyFor(t)};
  const ins=await sb.from('entries').insert(row);if(ins.error)throw ins.error;if(S.isNew)await addName(S.name);
  $('pSaved').innerHTML=`<span class="ok">Saved.</span> ${esc(wxLine(w))}.`;toast('Photo saved');
  $('pf').reset();$('pPrev').hidden=true;pRaw=pBlob=pStrip=null;$('pWhenHint').textContent='';await loadAll()}
 catch(err){toast('Could not save. Check your signal and try again.');$('pSaved').textContent='Not saved: '+(err.message||err)}
 finally{go.disabled=false;go.textContent='Save photo'}});
// stand sit, with an outbox for weak signal in the stand
let sEdited=false;const resetSit=()=>{$('sWhen').value=localInput(new Date());sEdited=false};$('sWhen').addEventListener('input',()=>sEdited=true);
let outbox=ls.get('outbox',[]);const last=ls.get('last',{});
$('sf').addEventListener('submit',async e=>{e.preventDefault();const none=$('sNone').checked,S=seen('s');if(!none&&S.isNew&&!S.name){toast('Type the new name first');return}
 const t=sEdited&&$('sWhen').value?+new Date($('sWhen').value):Date.now();
 const row={id:uuid(),kind:'sit',t:new Date(t).toISOString(),hunter:$('sHunter').value,stand:$('sStand').value,nothing:none,wind_pick:$('sWind').value||null,
  animal:none?null:S.animal,count:none?0:S.count,name:none?null:S.name,behavior:none?null:S.behavior,travel:none?null:S.travel,note:$('sNote').value.trim().slice(0,140)||null,weather:null,...skyFor(t),_newName:!none&&S.isNew?S.name:null};
 outbox.push(row);ls.set('outbox',outbox);ls.set('last',{hunter:row.hunter,stand:row.stand});
 $('sSaved').innerHTML=`<span class="ok">Saved.</span> ${esc(none?'Sit at '+row.stand:row.count+' '+row.animal.toLowerCase())}, ${esc(row.sun.label)}.`;toast('Sit saved');
 $('sNote').value='';$('sNone').checked=false;$('sSeen').hidden=false;resetSit();flush()});
let flushing=false;
async function flush(){if(!sb||flushing||!outbox.length){syncLine();return}flushing=true;
 try{while(outbox.length){const r={...outbox[0]},nn=r._newName;delete r._newName;try{r.weather=await weather(+new Date(r.t))}catch(e){}
  const res=await sb.from('entries').insert(r);if(res.error&&res.error.code!=='23505')break;if(nn)await addName(nn);outbox.shift();ls.set('outbox',outbox)}}
 catch(e){}finally{flushing=false;syncLine();loadAll()}}
function syncLine(){$('sync').textContent=outbox.length?`${outbox.length} sit${outbox.length>1?'s':''} waiting for signal`:''}
setInterval(flush,30000);addEventListener('online',flush);
// history
['fWhere','fAnimal','fName'].forEach(k=>$(k).addEventListener('change',()=>{shown=40;render()}));
$('more').addEventListener('click',()=>{shown+=40;render()});
async function signed(paths){const need=paths.filter(p=>p&&!urls[p]);if(!need.length)return;const r=await sb.storage.from('photos').createSignedUrls(need,3600);(r.data||[]).forEach(x=>{if(x.signedUrl)urls[x.path]=x.signedUrl})}
function render(){const fw=$('fWhere').value,fa=$('fAnimal').value,fn=$('fName').value;
 const rows=entries.filter(e=>(!fw||e.camera===fw||e.stand===fw)&&(!fa||e.animal===fa)&&(!fn||e.name===fn)),vis=rows.slice(0,shown);
 $('hCount').textContent=entries.length?`${rows.length} of ${entries.length} entries`:'Nothing logged yet. Add a camera photo or a stand sit to start.';
 $('more').hidden=rows.length<=shown;
 $('hist').innerHTML=vis.map(e=>{const m=e.moon||{},u=urls[e.photo_path];return `<li class="item${e.nothing?' sit':''}"><div class="row"><div class="row media">
  ${e.photo_path?(u?`<a href="${esc(u)}" target="_blank" rel="noopener"><img class="thumb" alt="Camera photo" src="${esc(u)}"></a>`:'<span class="thumb"></span>'):''}
  <div><h3>${esc(e.nothing?'Sat, saw nothing':`${e.count} ${String(e.animal||'').toLowerCase()}${e.name?' · '+e.name:''}${e.behavior?' · '+e.behavior.toLowerCase():''}${e.travel?' · heading '+e.travel:''}`)}</h3>
  <p>${esc(dt(e.t))} · ${esc(e.kind==='photo'?'Camera: '+e.camera:e.hunter+' at '+e.stand)}${e.wind_pick?esc(' · wind felt '+e.wind_pick):''}</p>
  <p>${esc(wxLine(e.weather))}${e.camera_temp_f!=null?esc(' · camera read '+e.camera_temp_f+'°F'):''}</p><p>${esc([e.sun&&e.sun.label,m.phase?`${m.phase.toLowerCase()} ${m.litPct}%, moon ${m.up?'up':'down'}`:''].filter(Boolean).join(' · '))}</p>${e.note?`<p>Note: ${esc(e.note)}</p>`:''}</div></div>
  <button type="button" data-del="${esc(e.id)}">${armed===e.id?'Tap again to delete':'Delete'}</button></div></li>`}).join('');
 const need=vis.map(e=>e.photo_path).filter(p=>p&&!urls[p]);if(need.length)signed(need).then(render).catch(()=>{});
 const pl=plantings;$('plotCards').innerHTML=FIX.plot.map(p=>{const r=pl.filter(x=>x.plot===p);return `<div class="plot"><h3>${esc(p)}</h3>${r.length?`<ul>${r.map(x=>`<li>${esc(x.crop)}, planted ${esc(new Date(x.planted+'T12:00').toLocaleDateString([],{month:'short',day:'numeric',year:'numeric'}))} <button type="button" data-pdel="${esc(x.id)}">Remove</button></li>`).join('')}</ul>`:'<p class="hint">No plantings logged yet.</p>'}</div>`}).join('');
 for(const k of ['camera','stand','name'])$('l-'+k).innerHTML=lists[k].length?lists[k].map(x=>`<li>${esc(x.name)} <button type="button" data-ldel="${esc(x.id)}">${armed===x.id?'Tap again':'Remove'}</button></li>`).join(''):'<li class="hint">None yet.</li>';
 const n=k=>lists[k].map(x=>x.name);opts($('pCamera'),n('camera'),lists.camera.length?null:'No cameras loaded yet');opts($('sHunter'),n('hunter'));opts($('sStand'),n('stand'));
 opts($('fWhere'),[...n('camera'),...n('stand')],'All cameras and stands');opts($('fName'),n('name'),'All names');
 for(const p of ['p','s']){const cur=$(p+'Name').value;$(p+'Name').innerHTML='<option value="">No name</option>'+n('name').map(v=>`<option>${esc(v)}</option>`).join('')+'<option value="__new">Add a new name…</option>';if([...$(p+'Name').options].some(o=>o.value===cur))$(p+'Name').value=cur;$(p+'NewName').hidden=$(p+'Name').value!=='__new'}
 if(last.hunter&&!$('sHunter').dataset.set){$('sHunter').value=last.hunter;$('sStand').value=last.stand;$('sHunter').dataset.set=1}}
async function loadAll(){if(!sb)return;const [e,l,p,s]=await Promise.all([sb.from('entries').select('*').order('t',{ascending:false}).limit(2000),sb.from('lists').select('*').order('sort').order('name'),sb.from('plantings').select('*').order('planted',{ascending:false}),sb.from('settings').select('*').eq('key','land')]);
 if(e.data)entries=e.data;if(l.data){lists={camera:[],stand:[],hunter:[],name:[]};l.data.forEach(x=>lists[x.kind]&&lists[x.kind].push(x))}if(p.data)plantings=p.data;
 if(s.data&&s.data[0]){const v=s.data[0].value;if(typeof v.lat==='number'){land={lat:v.lat,lng:v.lng};ls.set('land',land);$('lat').value=v.lat;$('lng').value=v.lng;sky()}}
 const bad=[e,l,p,s].find(r=>r.error);if(bad){console.error(bad.error);toast('Could not load: '+(bad.error.message||'check your signal'))}render()}
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 const id=d.del||d.ldel||d.pdel;if(id){if(d.pdel||armed===id){armed=null;
   if(d.del){const row=entries.find(x=>x.id===id);await sb.from('entries').delete().eq('id',id);if(row&&row.photo_path)await sb.storage.from('photos').remove([row.photo_path])}
   if(d.ldel)await sb.from('lists').delete().eq('id',id);if(d.pdel)await sb.from('plantings').delete().eq('id',id);toast('Removed');loadAll()}
  else{armed=id;render();setTimeout(()=>{if(armed===id){armed=null;render()}},4000)}return}
 if(d.add){const inp=$('a-'+d.add),v=inp.value.trim();if(!v)return;const r=await sb.from('lists').insert({kind:d.add,name:v,sort:lists[d.add].length+1});if(r.error){toast(r.error.code==='23505'?'Already on the list':'Could not add. Try again.');return}inp.value='';loadAll()}});
$('fillWx').addEventListener('click',async()=>{const miss=entries.filter(e=>!e.weather);if(!miss.length){$('fillMsg').textContent='Every entry has weather.';return}
 let ok=0;for(const e of miss){$('fillMsg').textContent=`Filling ${ok+1} of ${miss.length}…`;try{const w=await weather(+new Date(e.t));const r=await sb.from('entries').update({weather:w}).eq('id',e.id);if(!r.error)ok++}catch(err){}}
 $('fillMsg').textContent=`Filled ${ok} of ${miss.length}.`+(ok<miss.length?' The rest can be tried again later.':'');loadAll()});
$('plDate').value=new Date().toLocaleDateString('en-CA');
$('plf').addEventListener('submit',async e=>{e.preventDefault();if(!$('plDate').value){toast('Pick a planting date');return}const r=await sb.from('plantings').insert({plot:$('plPlot').value,crop:$('plCrop').value,planted:$('plDate').value});toast(r.error?'Could not save. Try again.':'Planting added');loadAll()});
$('lf').addEventListener('submit',async e=>{e.preventDefault();const la=parseFloat($('lat').value),lo=parseFloat($('lng').value);if(!(la>=-90&&la<=90&&lo>=-180&&lo<=180)){toast('Enter two numbers, like 44.40 and -89.80');return}
 land={lat:+la.toFixed(5),lng:+lo.toFixed(5)};ls.set('land',land);sky();const r=await sb.from('settings').upsert({key:'land',value:land});toast(r.error?'Saved on this phone only. Try again with signal.':'Location saved')});
$('signout').addEventListener('click',async()=>{await sb.auth.signOut();location.reload()});
// views and sign-in
function route(){const v=(location.hash||'#photo').slice(1),ok=['photo','sit','history','plots','setup'].includes(v)?v:'photo';
 document.querySelectorAll('.view').forEach(s=>s.classList.toggle('show',s.id==='v-'+ok));document.querySelectorAll('.nav a').forEach(a=>a.classList.toggle('on',a.getAttribute('href')==='#'+ok))}
addEventListener('hashchange',route);
function showLogin(msg){$('app').hidden=true;$('v-login').hidden=false;if(msg){$('loginMsg').textContent=msg;$('lgf').hidden=true;$('lnkRow').hidden=true}}
function start(){if(started)return;started=true;$('v-login').hidden=true;$('app').hidden=false;route();resetSit();loadAll().then(flush);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)loadAll()})}
function loginErr(er){const m=((er&&(er.code||''))+' '+(er&&er.message||'')).toLowerCase();
 if(er&&er.status===429||/rate|security purposes|seconds/.test(m))return "Supabase only sends a few sign-in emails an hour, so that one didn't go out. Try again a little later.";
 if(/invalid_credentials|invalid login/.test(m))return "That email and password don't match. If you haven't set a password yet, use the sign-in link below.";
 if(/signup|not allowed|not found|otp_disabled/.test(m))return "That email isn't invited yet. Invite it in Supabase under Authentication, then Users.";
 if(/weak|characters|password should/.test(m))return "That password is too short or too simple. Try a longer one.";
 if(/same_password|different from the old/.test(m))return "That's already your password.";
 return "Something went wrong: "+(er&&er.message||'check your signal')+'.'}
$('lgf').addEventListener('submit',async e=>{e.preventDefault();const em=$('email').value.trim(),pw=$('pw').value;if(!em||!pw){toast('Enter your email and password');return}ls.set('email',em);$('lgStatus').textContent='Signing in…';
 const r=await sb.auth.signInWithPassword({email:em,password:pw});if(r.error){console.error(r.error);$('lgStatus').textContent=loginErr(r.error);return}$('lgStatus').textContent=''});
$('lnk').addEventListener('click',async()=>{const em=$('email').value.trim();if(!em){toast('Enter your email first');$('email').focus();return}ls.set('email',em);$('lgStatus').textContent='Sending…';
 const r=await sb.auth.signInWithOtp({email:em,options:{shouldCreateUser:false,emailRedirectTo:location.origin+location.pathname}});
 $('lgStatus').textContent=r.error?loginErr(r.error):'Check your email and open the link on this phone. The app will open and ask you to set a password.'});
async function showSetPw(){const {data}=await sb.auth.getUser();$('pwUser').value=(data&&data.user&&data.user.email)||ls.get('email','');$('pwStatus').textContent='';$('pw1').value='';$('v-setpw').hidden=false;window.scrollTo(0,0)}
$('pwf').addEventListener('submit',async e=>{e.preventDefault();const pw=$('pw1').value;if(pw.length<8){$('pwStatus').textContent='Use at least 8 characters.';return}$('pwStatus').textContent='Saving…';
 const r=await sb.auth.updateUser({password:pw});if(r.error){console.error(r.error);$('pwStatus').textContent=loginErr(r.error);return}
 $('v-setpw').hidden=true;toast('Password saved. Use it with your email to sign in from the home screen icon.')});
$('pwSkip').addEventListener('click',()=>{$('v-setpw').hidden=true});
$('pwOpen').addEventListener('click',showSetPw);
sky();setInterval(sky,60000);syncLine();
if(!C.supabaseUrl||!C.supabaseAnonKey||!window.supabase){showLogin("Setup isn't finished yet: the app's Supabase address and key still need to be added.")}
else{const fromLink=/type=(invite|magiclink|recovery|signup)/.test(location.hash);sb=window.supabase.createClient(C.supabaseUrl,C.supabaseAnonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:'glr.auth'}});$('email').value=ls.get('email','');
 sb.auth.onAuthStateChange((ev,s)=>{if(s){start();if(fromLink&&!window.__pwAsked){window.__pwAsked=1;setTimeout(showSetPw,0)}}});
 sb.auth.getSession().then(({data})=>{if(data.session)start();else showLogin()})}
}
