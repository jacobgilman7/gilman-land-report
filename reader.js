// Reads the info bar printed along the bottom of a trail cam photo, and checks the reading.
// Everything here runs on the phone. Nothing is sent anywhere. Used by app.js as window.PhotoReader.
window.PhotoReader=(()=>{
const VER='5.1.1',CDN='https://cdn.jsdelivr.net/npm/';
const OPT=Object.assign({lib:`${CDN}tesseract.js@${VER}/dist/tesseract.min.js`},window.GLR_READER||{});
const wait=(p,ms,why)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error(why)),ms);p.then(v=>{clearTimeout(t);res(v)},e=>{clearTimeout(t);rej(e)})});

// ---- the text reader: one copy, kept ready, and fetched again if the last try failed on weak signal
let libP=null,workP=null;
const lib=()=>libP||(libP=new Promise((res,rej)=>{if(window.Tesseract)return res(window.Tesseract);const s=document.createElement('script');s.src=OPT.lib;
 s.onload=()=>window.Tesseract?res(window.Tesseract):rej(new Error('reader'));s.onerror=()=>{s.remove();rej(new Error('reader'))};document.head.appendChild(s)}).catch(e=>{libP=null;throw e}));
function worker(){if(workP)return workP;
 const p=lib().then(async T=>{const w=await T.createWorker('eng',1,{...(OPT.paths||{}),errorHandler:()=>{}});
  await w.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789/:-APMFC° ',user_defined_dpi:'150'});return w});
 workP=p;p.catch(()=>{if(workP===p)workP=null});return p}
function dropWorker(){const p=workP;workP=null;if(p)p.then(w=>w.terminate()).catch(()=>{})}
const warm=()=>worker().then(()=>true,()=>false);

// ---- finding the bar
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c};
const ctx=c=>c.getContext('2d',{willReadFrequently:true});
// brightness, one byte per pixel
function gray(c){const d=ctx(c).getImageData(0,0,c.width,c.height).data,g=new Uint8Array(c.width*c.height);for(let i=0,j=0;j<g.length;i+=4,j++)g[j]=(d[i]*77+d[i+1]*150+d[i+2]*29)>>8;return g}
// The bar is a black strip with white letters. It can sit anywhere: at the very bottom of a saved photo, or partway down a screenshot.
// A night photo is dark too, so darkness alone isn't enough: rows must be nearly all black or white, and switch between them many times.
function findBars(g,W,H){const rows=new Array(H);
 for(let y=0;y<H;y++){let k=0,w=0,sw=0,st=0,o=y*W;for(let x=0;x<W;x++){const v=g[o+x];if(v<62)k++;if(v>150)w++;const s=v>140?1:v<85?-1:0;if(s&&s!==st){if(st)sw++;st=s}}
  rows[y]={k:k/W,w:w/W,sw}}
 const on=r=>r.sw>=12&&r.k>.5&&r.w>.015&&r.w<.45,out=[];let a=-1,gap=0;
 for(let y=0;y<=H;y++){const t=y<H&&on(rows[y]);if(t){if(a<0)a=y;gap=0}else if(a>=0&&(++gap>2||y===H)){const b=y-gap;if(b-a+1>=7)out.push([a,b]);a=-1;gap=0}}
 return out.map(([a,b])=>{let k=0,sw=0;for(let y=a;y<=b;y++){k+=rows[y].k;sw+=rows[y].sw}const n=b-a+1;
  // a clean black edge just above and below the letters is a strong sign of the bar
  const edge=y=>y<0||y>=H||(rows[y].w<.01&&rows[y].k>.85);let e=0;for(const y of [a-3,a-2,b+2,b+3])if(edge(y))e++;
  return{a,b,h:n,score:(k/n)*2+Math.min(sw/n,60)/60+e*.4+(b/H)*.5}}).filter(r=>r.h>=W*.008&&r.h<=W*.09).sort((p,q)=>q.score-p.score)}

// cut the letters out of the bar: columns with ink, joined into fields wherever the gap is small
function layout(g,W,a,b){const h=b-a+1,ink=new Uint8Array(W);for(let x=0;x<W;x++){let m=0;for(let y=a;y<=b;y++)m=Math.max(m,g[y*W+x]);ink[x]=m>125?1:0}
 const runs=[];let s=-1;for(let x=0;x<=W;x++){if(x<W&&ink[x]){if(s<0)s=x}else if(s>=0){runs.push([s,x-1]);s=-1}}
 const f=[];for(const r of runs){const l=f[f.length-1];if(l&&r[0]-l.x1<h*.95){l.x1=r[1];l.n++}else f.push({x0:r[0],x1:r[1],n:1})}
 return f}

// a clean black-on-white line for the reader. Gaps between fields are evened out, and letters widened a little,
// because this lettering is narrow and a plain read can drop one of the 1s in 11.
function lineImage(src,box,fields,v){const {sy,sh,sx}=box,k=v.h/sh,kx=k*v.wide,pad=Math.round(v.h*.6),sp=Math.round(v.h*.9);
 const parts=fields.map(f=>({x:sx+f.x0*box.r-2*box.r,w:(f.x1-f.x0+1+4)*box.r}));let w=pad*2;for(const p of parts)w+=p.w*kx+sp;
 const m=Math.round(v.h*.18),c=canvas(w,v.h+pad*2),x=ctx(c);x.fillStyle='#000';x.fillRect(0,0,c.width,c.height);x.imageSmoothingEnabled=true;x.imageSmoothingQuality='high';
 let at=pad;for(const p of parts){x.drawImage(src,p.x,sy,p.w,sh,at,pad,p.w*kx,v.h);at+=p.w*kx+sp}
 const im=x.getImageData(0,0,c.width,c.height),d=im.data,hist=new Uint32Array(256);for(let i=0;i<d.length;i+=4){const q=(d[i]*77+d[i+1]*150+d[i+2]*29)>>8;hist[q]++;d[i]=q}
 // white and black levels taken from this bar, so a dim or washed-out one reads the same
 const tot=c.width*c.height;let hi=255,n=0;while(hi>90&&(n+=hist[hi])<tot*.02)hi--;let lo=0;n=0;while(lo<80&&(n+=hist[lo])<tot*.4)lo++;
 for(let i=0;i<d.length;i+=4){let q=(d[i]-lo)/Math.max(30,hi-lo);q=q<0?0:q>1?1:q;if(v.cut)q=q>v.cut?1:0;d[i]=d[i+1]=d[i+2]=255-Math.round(q*255);d[i+3]=255}
 x.putImageData(im,0,0);return c}

// ---- turning the text into a date, time and temperature
const okDate=(y,m,d)=>{const x=new Date(y,m-1,d);return y>=2010&&y<=2099&&x.getFullYear()===y&&x.getMonth()===m-1&&x.getDate()===d};
function parseText(raw){const t=String(raw||'').replace(/[Oo]/g,'0').replace(/\s+/g,' ').trim(),out={text:t,date:null,time:null,f:null,c:null,dayFirst:false,h24:false};
 // Spypoint always prints two digits for the month, day and hour, so anything shorter means a digit was missed
 const dm=t.match(/(?:^|[^\d])(\d{2}) ?[\/\-] ?(\d{2}) ?[\/\-] ?(\d{4})/),iso=!dm&&t.match(/(?:^|[^\d])(\d{4}) ?[\/\-] ?(\d{2}) ?[\/\-] ?(\d{2})(?!\d)/);let at=0;
 if(dm){let m=+dm[1],d=+dm[2];const y=+dm[3];if(m>12&&d<=12){[m,d]=[d,m];out.dayFirst=true} // a camera set to day first, or a clipped first digit: never treated as certain
  if(okDate(y,m,d))out.date=[y,m,d];at=dm.index+dm[0].length}
 else if(iso){const y=+iso[1],m=+iso[2],d=+iso[3];if(okDate(y,m,d))out.date=[y,m,d];at=iso.index+iso[0].length}
 const cut=[at,at,t.length];let rest=t.slice(at);
 const tm=rest.match(/(?:^|[^\d])(\d{2}) ?(:?) ?(\d{2})(?:(?: ?: ?)?(\d{2})(?![\d°]))? ?(?:([AP]) ?M?(?![A-Z]))?/);
 if(tm&&(dm||iso||tm[2])){let h=+tm[1];const mi=+tm[3],ap=tm[5];if(mi<60&&(ap?h>=1&&h<=12:h<24&&(tm[2]||tm[4]))){if(ap)h=h%12+(ap==='P'?12:0);out.time=[h,mi];out.h24=!ap;at+=tm.index+tm[0].length;cut[1]=at;rest=t.slice(at)}}
 const f=rest.match(/(-?) ?(\d{1,3}) ?° ?F/)||rest.match(/(-?) ?(\d{1,3}) ?F/),c=rest.match(/(-?) ?(\d{1,2}) ?° ?C/)||rest.match(/(-?) ?(\d{1,2}) ?C/);
 if(f)out.f=(f[1]?-1:1)*+f[2];if(c)out.c=(c[1]?-1:1)*+c[2];const last=[f,c].filter(Boolean).map(q=>at+q.index+q[0].length);if(last.length)cut[2]=Math.max(...last);
 out.cut=cut;return out}
// The bar prints the same temperature twice, in F and C, so each one checks the other.
const f2c=f=>(f-32)*5/9,c2f=c=>Math.round(c*9/5+32);
function temps(f,c){if(f==null&&c==null)return{f:null,ok:false};if(f==null)return{f:c2f(c),ok:false,fromC:true};if(c==null)return{f,ok:false};
 const near=(a,b)=>Math.abs(f2c(a)-b)<=1.01;if(near(f,c))return{f,ok:true};
 const cs=[c,-c,-(Math.abs(c)%10)];for(const x of cs)if(near(f,x))return{f,ok:true};for(const x of cs)if(near(-f,x))return{f:-f,ok:true};return{f,ok:false,clash:true}}

// ---- reader one: the exact letter shapes
// Spypoint prints the bar in one of two typefaces, so each letter can be compared with its known shape. This is quick, needs no signal,
// and doesn't mix up 1 and 7 or drop a 1 from 11 the way a general text reader does. Shapes start from the open-licensed fonts Oswald and Lato, the first tuned on real Spypoint bars.
// Each letter is a run of hex digits, 20 to a column, top to bottom, 0 black to f white.
const CH=20,FONTS=[{"0":"1135889999989987521025aceeeeeeeeeeedc9415beeeeeeeeeeeeefee939eedcccccccbcccdeed7ceea544444444446ade9ced71100000110138de9ced9443333333346ade9aeedccbbbbbbbbcdeed75beeeeeeeeeeeeeeeea315adeeeeeeeeeeeeca4112368999999999975210","1":"21244211000111111100127ba51000000000000015bed8433333333333424aeeecbbbbbbbbbbbbb78eeddeeeeeeeeeeeeee98deeeeeeeeeeeeeeeee959999999999999999996","2":"1246888301110014899626adeec51101126adee95beeeec5110138ceeee99eedcca41126adeeeee9ced95431147ceedcdee9ced711125adeed96bef9ceea6569ceeec933aee99eeddcdeeedb7313bee95beeeeeeeda52004bee926acdedca7410103add811357775310001026885","3":"11357741001114765320259cdd82000016ddca6249deee82000016eeeeb68deeec72111016deeed9aeeb763477731357adeaaed82118cdd611126bebbed9435beeeb63238dfb8eedcbcdefdecbbbdee95ceeeeeeddeeeedeeec727ceeeeda7beeeeedc831258ab9742379aba8520","4":"1001100001146763000010000001259cdec5000010001247aceeeec50000111358bdeedcded60000247adeeedb958ed610006bdeeedb96548dc744437eeeeeedcbbbceecbbb86eedeeeeeeeeeeeeeeea7eeeeeeeeeeeeeeeeeea599899999999beda99961222222111227dc6221111110001110137731100","5":"356555555552158742107cdcddddcdc717ddca517eeedeeedee816deeeb47eeeddddded527cddee87eed856ade8212348df97eec412aed5110028de97eec513bed844446bef97eec502adedccccdeee77eec4027bedeeeeeeda36aa930036bdeeeddc94133321000135777753200","6":"21245778999999875310236adeeeeeeeeeedca5238ceefeeefeeeeefeea57dfeedccefedccddeee99eec8667cec865679dfbaeea3226ceb411126ceb9eec7436cec754459dea7dfec945ceedcbbcdfe859deeb539dffeefffeb5259bdb526adeeeeeca622134642113689a986420","7":"364300100001111100018dd910000001000011218ee900000001122356968ed900012235689bcde98eea234679bddeeeeee98eec9abdeeeeeeeedcb78eeeeeffeeddcb9765428eedeedda975432110008cca975432100000000034333100010000000000","8":"11234443212456664210148bdddb868cdeeeca5149deeeeeddeeeeeeeeb58dedddddeeeeddcdeee8aed9788adeda75469dfabeb41125bed510126cebbec64447bed742237cea9eedcccdeeedb99acee95beeeeeeedeeeeeeeed626adeddca9bdeeeedc831246888632489aaa8520","9":"1147bccdca831269752015bdeeeeeed9317ddc614aeeeeeeeeed727eeec67eedba99acee936bdee99ed9311127dea3138dea9ee9310016ed92127cea7eec97778aeeb78acde95ceedddeeddddcddeed627beeeeeeeeeeeeded820148cdddcddedddb952010112455555554432100","/":"100000000011001235861000000000112468bcc71000000112379cdca862100011247acdca753210111357accca742100100358acdca7421100000009cdb974210100000000089631100000000000000",":":"10000138a821014897201000014ceb31016dea301000005ceb31015dea201001003897200139a820","-":"00000000001464100000000000000019e9100000000000000019fa200000000000000019fa200000000000000019fa200000000000000019e910000000000000001464100000","\u00b0":"1134542100100000000026accb941000000000006beccdea300000000000aeb758cd610000000000cd72139e810000000000cd71029e810000000000bea546be7100000000007cdbaceb41000000000037cdddb610000000000012466531000000000001","A":"100000111000001235621000000110124579abb410111112357abdeeeee51013579bdeeeeeddddd589cdeeeeeeeeceecc963deededddcba88dc41110deededca74323bc40100bdeeeeeedbaaadd84321568accdefeeeffedca9310235679bccceedeeed51000000134689bdeded520000000011223579ab4","P":"2111111111111111111088788888888888888872cededdddddddedddddc3ceeeeeeeeeeeeeeeeed4deeeeeddefeeddddddc5cec87668ced766666662ceb63347bdb200000000aeeba9aceea1000000007deeeeeefc61000000104bcdeffed930000000002469aba863100000000031244443211111111110","M":"9999aaaaaaaaaaaaaa93deeeeeeeeeedeeeeeee5deeeeeeddccccbbbccb4deeeedcb987544344431abceeeeedcb998653221445689abdeeeeedca99310011234568bdeeeeed51111123569acdeeeeed545678abcdddeeddca972acdddeeeecb876532220deeffeca977655554442eeeeeeeddeeddddeeec4ddeeeeeeeeeeeeeeeed589999999998889999983","F":"256666666666666666663cddddeddeeedeeddedc3deeeeeeeeeeeeeeeeec3deeeeedeeeeeeeeeeec4deb77779dea777777763de911116de6111001003de910005cd5001000004cd9100026730000000038850000011100000000","C":"00235666666666643100149cdeeeeeeeeeedb8304beffffffffffffffea29effeeeeeeeeeeeeffe7cfea877777777778bff9dfb31111111111115dfbdfb31100000001115dfbcfea876200004778befa9fffeec400018eeeffe75cffffd400018ffffea3159cddc400017dddb83000234541000035543100"},{"0":"0000123566665321000000137acddeeddca73100016beffffffffffeb61016cffecbaaaabceffc614cfda6432222346aefb48ed83100000000138ee7aea30000000000003beabe8100000000000018ebbe8100000000000018ebaea30000000000003bea8ee83100000000138ee74bfea7432222347aefb416cffecbaaaabceffc61015bdffffffffffda51000136acddeeddc96310000001235566553210000","1":"000146300000000000110003ad810000000004750029ee810000000017d9028dea300000000017ea16dfb4100000000017ea5cfea666666666666aea9effeddddddddddddefaaefffffffffffffffffa6999999999999999acea122222222222222228ea000000000000000017ea000000000000000017d900000000000000000475","2":"00011100000000000254002697100000000039c9039dea20000000039efa29efd82000000039effa6deb63000000039efffa9ec51000000028decdfabe92000000028dea6cface8100000028dea44cfabe910000038dea413cfaafb4100149dea4003cfa7eea6558beea40003cfa4bffdddefe9300003cfa15befffec83000003cfa0148abb8520000003ad900012321000000001464","3":"00012100000000353100002697100000018da610039dea200000029efc6129efd8200000015aefc46deb6200000000139ee89ec51000111000003beabe9200004861000019ebce8100016da2000018ebbe9100019ec3000029ebaeb41014cfd610015ce97eeb656bddeb5335bed64bffedeeb8cedbbdeea315beffec628dffffeb51014799841027bcdb841000011210000134432000","4":"00000000000367410000000000000149de9200000000000015beffa20000000000027ceddea2000000000139dec79ea20000000015aeea527ea2000000026ced83117ea200000038dec620017ea2000014adea5100017ea200005beea53222238eb422219efecaaaaaaacfdbaaa7afffffffffffffffffe97aaaaaaaaaabdfebaaa71222222222238eb422210000000000017da2000000000000000048510000","5":"0000000011000000363000112346751000018d923578abcdea2000019ed58deeeeeefb3000005de8afeca88cea2000002aeaafc5212ae910000018ebafb3002ae810000018ebafb3002ae920000029eaafb30029ec4000015ce8afb30017ee942125bed5afb30004bfec99acee92aea200016cffffffea306951000016adeedb830011100000013566531000","6":"000000000135666420000000000137adeedc941000000015adfffeefeb510000026ceffc988beeb3000038dfffb521138ee70014aeeded6100003bea026beeb9dc30000018eb28dfea46db30000017eb7dfd9316dc40000019ebaed72005dd7100004ce9ab620003cfc62124aed6651000018efda99ceea3110000004aeffeffeb4000000000149cdedc941000000000002466642000","7":"575100000000000000009ea20000000000000001afb30000000000000245afb300000000000148c9afb3000000000148cee9afb30000000137cefec6afb300000137befec941afb3000137befec95200afb30136adfec9520000afb326adfec952000000afc7adeed95200000000afedeed9520000000000affed9520000000000009dc9520000000000000046420000000000000000","8":"00011110000246653100013699851028cdedb62014adefec738dfffffd713aeeedeec9cecaabefc47dea657beeeb52238de79ea31015cfd610003aeabe7100029eb3000017ebcd6000018ea2000016ebbe7100029eb3000017eb9ea31015cfd610003aea6dea667beeeb52238de73aeeedeec9cecaabefb414adefec638dfffffd61013689841028cdedb62000011110000146653100","9":"00147998520000000000027beefed9300000000017dfeeeefe92000000234cfd9768cfd6100013988ed721115ce910015aeaaea2000029ea2026bee9be71000017ea227cfeb5be71000017d959dfd941be92000029dabeec72008ed610016deeeea510005cfc8668cfffd831000027dfeddeffeb62000000027beeeeec841000000000146898641000000000","/":"000000000000000000140000000000000001258c0000000000000137aded00000000001258bdeda700000000136aceec9521000001248bdeda7410000001369ceec9531000000247bdedb7420000000059ceec96310000000000bedb7421000000000000b963100000000000000042100000000000000000",":":"000000256300000026630000016dd92000017dd80000019efb300002affb0000016cd82000017cd800000015530000002552","-":"0000000001475100000000000000018da200000000000000019ea200000000000000019ea200000000000000019ea200000000000000019ea200000000000000019ea200000000000000015861000000","\u00b0":"0124542000000000000014acdc941000000000004becbceb4000000000008da435ad810000000000bc50015db20000000000cc30004cb30000000000bd51016da200000000008db546bd7100000000003aedcdda300000000000149ccc8400000000000000234320000000000000","A":"00000000000000000244000000000000001259b9000000000000147adeea0000000001258ceffed70000000136adeffec95200001258beffffc7420000136aceffecdea20000248bdffeca649e9200007cefedb852118e920000affda63100018e920000affd952100018e9200008defeda742018e920000259ceffec9549e92000000247bdefedbcea2000000001369ceffffc631000000001247bdeffdb8520000000001369ceffec6000000000001248bdff900000000000000136ac900000000000000001254","P":"577777777777777777759eeeeeeeeeeeeeeeeee9afffffffffffffffffeaafdbaaaaabdfdbaaaaa7aea3222224bea3222221ae92000002ae91000000ae92000002ae91000000aea2000003be910000009eb3000004ce810000007ed6100028ee610000005dfc63237cfc400000002aefdbbcefe81000000015befffffea300000000015adeeec9310000000000125676420000000000","M":"355555555555555555539dddddddddddddddddd9affffffeeeeeeeeeeee99efffca999999999999649dffd95211111111111026aefeb73100000000000137befda62000000000000148ceed951000000000000259deec84100000000000026adfeb73000000000000137befd93000000000000026cffc400000000000137befe93000000000026aefeb73000000000259deec84100000000148ceed94100000000137cefda5200000000136befeb6210000000004adffd952222222222219efffdba999999999996afffffffffffffffffea9dddddddddddddddddd835555555555555555543","F":"355555555555555555539dddddddddddddddddd9affffffffffffffffffaafecccccdefeccccccc8afb544446cea54444442aea200003ce810000000aea200003be810000000aea200003be810000000aea200003be810000000aea200003be810000000aea200003be810000000aea2000029b6100000009d92000012320000000046410000000000000000","C":"000001234554321000000000269bcddcb963100000149deffffffeda5100015beffeddddeffec61004bffda755557adffc5029efc6210000137cfe925dfc510000000016cfd58ee81000000000028ee8afc40000000000004cfabfb20000000000003bfbcfa20000000000002afbbfa20000000000002afbbfb30000000000003bfa9ed61000000000005de86dea2000000000029ed53aec400000000016dea215b9300000000005cb5001320000000000015410"}].map(f=>Object.entries(f).map(([c,h])=>{const d=Float32Array.from(h,v=>parseInt(v,16)/15);return{c,d,w:d.length/CH,e:d.reduce((a,v)=>a+v*v,0)}}));
// one bar as columns of 20 brightness values, sampled so that the letters are exactly 20 tall
function sample(g,W,H,x0,x1,y,h){const k=h/CH,n=Math.max(1,Math.round((x1-x0)/k)),L=new Float32Array(n*CH),r=Math.max(1,k);
 const axis=(o,m,max)=>{const out=[];for(let i=0;i<m;i++){const c=o+(i+.5)*k-.5,a=Math.max(0,Math.ceil(c-r)),b=Math.min(max-1,Math.floor(c+r)),w=[];let s=0;for(let j=a;j<=b;j++){const q=Math.max(0,1-Math.abs(j-c)/r);w.push(q);s+=q}out.push([a,w,s||1])}return out};
 const X=axis(x0,n,W),Y=axis(y,CH,H);const [ya,yb]=[Y[0][0],Y[CH-1][0]+Y[CH-1][1].length],col=new Float32Array(yb-ya+1);
 for(let i=0;i<n;i++){const [a,w,s]=X[i];for(let q=ya;q<yb;q++){let v=0;for(let j=0;j<w.length;j++)v+=g[q*W+a+j]*w[j];col[q-ya]=v/s}
  for(let c=0;c<CH;c++){const [a2,w2,s2]=Y[c];let v=0;for(let j=0;j<w2.length;j++)v+=col[a2-ya+j]*w2[j];L[i*CH+c]=v/s2/255}}
 return{L,n,k}}
// the best run of letters and gaps that explains the bar, and how much of the bar it leaves unexplained (fit: 0 is perfect)
function decode({L,n},F){const blank=new Float32Array(n);let all=0;for(let i=0;i<n;i++){let v=0;for(let c=0;c<CH;c++)v+=L[i*CH+c]**2;blank[i]=v;all+=v}
 const D=new Float64Array(n+1).fill(1e9),B=new Array(n+1),cost=(t,x)=>{let v=0;const d=t.d,o=x*CH;for(let j=0;j<d.length;j++){const q=L[o+j]-d[j];v+=q*q}return v};D[0]=0;
 for(let x=1;x<=n;x++){D[x]=D[x-1]+blank[x-1];B[x]=null;
  for(const t of F){const s=x-t.w;if(s<0||D[s]>=D[x])continue;const v=D[s]+cost(t,s)+.3;if(v<D[x]){D[x]=v;B[x]=t}}}
 const out=[];for(let x=n;x>0;){const t=B[x];if(!t){x--;continue}x-=t.w;out.push({c:t.c,x,w:t.w,cost:cost(t,x),e:t.e,t})}
 out.reverse();let text='',end=0;for(const o of out){if(end&&o.x-end>9)text+=' ';o.i=text.length;text+=o.c;end=o.x+o.w}
 // how close did any other digit come? Ink a narrower digit would leave uncovered counts against it.
 const digits=F.filter(t=>t.c>='0'&&t.c<='9');
 for(const o of out)if(o.c>='0'&&o.c<='9'){let m=1e9;for(const t of digits)if(t!==o.t){for(let x=Math.max(0,o.x-3);x<=Math.min(n-t.w,o.x+3);x++){let v=cost(t,x);for(let i=o.x;i<o.x+o.w;i++)if(i<x||i>=x+t.w)v+=blank[i];if(v<m)m=v}}o.lead=(m-o.cost)/o.e}
 return{text,letters:out,fit:all>1?D[n]/all:1,win:o=>L.slice(o.x*CH,(o.x+o.w)*CH)}}
function readShapes(g,W,H,bar){const h0=bar.b-bar.a+1,st=Math.max(1,h0/24),x1=Math.min(W,Math.round(h0*8)),clip=(l,h)=>{const v=new Uint8Array(g.length);for(let i=0;i<g.length;i++){const q=(g[i]-l)/Math.max(30,h-l);v[i]=q<=0?0:q>=1?255:q*255}return v};
 // white and black levels from this bar, so a dim or washed-out one reads the same
 const hist=new Uint32Array(256);let tot=0;for(let y=bar.a;y<=bar.b;y++)for(let x=0;x<W;x++){hist[g[y*W+x]]++;tot++}
 let hi=255,q=0;while(hi>90&&(q+=hist[hi])<tot*.03)hi--;let lo=0;q=0;while(lo<80&&(q+=hist[lo])<tot*.4)lo++;const v=clip(lo,hi);
 let x0=0;for(let x=0;x<W*.4;x++){let m=0;for(let y=bar.a+Math.round(h0*.3);y<=bar.b-Math.round(h0*.2);y++)m=Math.max(m,v[y*W+x]);if(m>150){x0=Math.max(0,x-Math.round(h0*.3));break}}
 let best=null;const tryAt=(F,y,h)=>{if(h<6||y<-2||y+h>H+2)return;const r=decode(sample(v,W,H,x0,Math.min(W,x0+Math.round(h0*5.6)),y,h),F);if(!best||r.fit<best.fit)best={fit:r.fit,F,y,h}};
 for(const F of FONTS)for(let a=-1;a<=4;a++)for(let b=-3;b<=1;b++)tryAt(F,bar.a+a*st,h0-a*st+b*st);
 const {F,y,h}=best;for(const a of [-.5,0,.5])for(const b of [-.5,0,.5])tryAt(F,y+a*st,h+b*st);
 // the date, time and temperatures sit in the left 60% of the bar; the moon and the logo come after
 let xe=x0;for(const f of layout(v,W,bar.a+Math.round(h0*.25),bar.b)){if(f.x1<x0)continue;if(f.x0>W*.6&&xe>x0+h*6)break;xe=f.x1}
 // letters that run into the edge of the picture may be cut off
 let edge=0;for(let x=0;x<Math.max(2,h0*.2);x++)for(let y=bar.a+Math.round(h0*.3);y<=bar.b;y++)edge=Math.max(edge,v[y*W+x]);
 const r=decode(sample(v,W,H,x0,Math.min(W,xe+Math.round(h*.4)),best.y,best.h),best.F);r.edge=edge>70;r.fitDate=best.fit;r.xe=xe;return r}
function shapeParse(r){const p=parseText(r.text);const lead=(a,b)=>Math.min(9,...r.letters.filter(o=>o.i>=a&&o.i<b&&o.lead!=null).map(o=>o.lead));
 p.fit=r.fitDate;p.edge=r.edge;p.twice=(r.text.match(/\d\d\/\d\d\/\d\d/g)||[]).length>1;const cut=p.cut;p.dateLead=p.date?lead(0,cut[0]):0;p.timeLead=p.time?lead(cut[0],cut[1]):0;p.tempLead=lead(cut[1],cut[2]);
 // letters that make no sense where AM or PM belongs mean this isn't one of the known typefaces
 const tail=r.text.slice(cut[1]).split('°')[0];p.junk=!!p.time&&p.h24&&/[A-Z:\/]/.test(tail);return p}

// ---- reader two: Tesseract, a general text reader. Used when the first can't make out the bar or isn't sure.
const PASSES=[{h:40,wide:1.25},{h:48,wide:1.15,cut:.5},{h:34,wide:1.4},{h:44,wide:1,cut:.62}];
const key=v=>v==null?null:String(v);
function tally(reads,k){const m=new Map();for(const r of reads){const v=r[k];if(v==null)continue;const e=m.get(key(v))||{v,n:0};e.n++;m.set(key(v),e)}
 const l=[...m.values()].sort((a,b)=>b.n-a.n);return{v:l[0]?l[0].v:null,n:l[0]?l[0].n:0,next:l[1]?l[1].n:0}}

async function open(blob){try{return await createImageBitmap(blob)}catch(e){}
 return new Promise((res,rej)=>{const u=URL.createObjectURL(blob),i=new Image();i.onload=()=>{URL.revokeObjectURL(u);res(i)};i.onerror=()=>{URL.revokeObjectURL(u);rej(new Error('photo'))};i.src=u})}
const size=b=>[b.width||b.naturalWidth,b.height||b.naturalHeight];

// was the photo itself in color, or the gray of a night flash?
function tone(b,W,H,top){const c=canvas(120,90),x=ctx(c);const y0=Math.max(0,top-W*.5);x.drawImage(b,0,y0,W,Math.max(1,top-y0),0,0,120,90);const d=x.getImageData(0,0,120,90).data;let s=0;
 for(let i=0;i<d.length;i+=4)s+=Math.max(d[i],d[i+1],d[i+2])-Math.min(d[i],d[i+1],d[i+2]);s/=120*90;return s<1.5?'gray':s>12?'color':'unsure'}

// Read one photo. Always resolves with what it could make out: {found, when, tempF, dateOk, timeOk, tempOk, how, ...}.
async function read(blob,{timeout=25000}={}){const b=await open(blob),[W,H]=size(b);if(!W||!H)throw new Error('photo');
 // work on a copy no wider than 2000: phones can't hold a full-size SD card photo on a canvas
 const s=Math.min(1,2000/W,4400/H),c=canvas(W*s,H*s);ctx(c).drawImage(b,0,0,c.width,c.height);
 const w=c.width,h=c.height;let g=gray(c),bars=findBars(g,w,h).slice(0,5);
 // nothing found: try once more with the brightness evened out, for a dim or washed-out picture
 if(!bars.length){const q=new Uint32Array(256);for(const v of g)q[v]++;let lo=0,hi=255,n=0;while(lo<120&&(n+=q[lo])<g.length*.01)lo++;n=0;while(hi>lo+40&&(n+=q[hi])<g.length*.002)hi--;if(lo>12||hi<200){g=g.map(v=>v<=lo?0:v>=hi?255:(v-lo)/(hi-lo)*255);bars=findBars(g,w,h).slice(0,5)}}
 const res={found:false,readable:false,when:null,tempF:null,strip:null,how:null,log:[]};
 res.tone=tone(c,w,h,bars.length?bars[0].a:h);if(!bars.length)return res;
 let best=null;const full=[];
 for(const bar of bars){const r=readShapes(g,w,h,bar),p=shapeParse(r);res.log.push(['shapes',bar.a,+r.fitDate.toFixed(3),p.text,+p.dateLead.toFixed(2),+p.timeLead.toFixed(2)]);
  if(p.junk)p.time=null;if((p.date||p.time)&&r.fitDate<.3){const q=(p.date?2:0)+(p.time?2:0)+(p.f!=null||p.c!=null?1:0)-r.fitDate;if(p.date&&p.time&&r.fitDate<.2)full.push(key(p.date)+key(p.time));if(!best||q>best.q)best={bar,p,q,xe:r.xe}}}
 res.two=new Set(full).size>1||!!(best&&best.p.twice);
 const sure=(p,l)=>!p.junk&&(p.fit<.08&&l>.04||p.fit<.17&&l>.12),clear=p=>p&&p.date&&p.time&&sure(p,p.dateLead)&&sure(p,p.timeLead);
 let reads=[],bar=best&&best.bar,p1=best&&best.p;
 // the text reader is a few MB, so it's only fetched when it's needed
 const heat=p1&&temps(p1.f,p1.c);if(!clear(p1)||heat.clash||heat.f==null){try{const list=bar?[bar]:bars.slice(0,3);await wait((async()=>{const wk=await worker();
   for(const br of list){const m=Math.max(1,Math.round(br.h*.1)),a=Math.max(0,br.a-m),e=Math.min(h-1,br.b+m),fields=layout(g,w,br.a,br.b).filter(f=>f.x1-f.x0>br.h*.25).slice(0,9);if(fields.length<2)continue;const got=[];
    for(const v of PASSES){const r=await wk.recognize(lineImage(c,{sx:0,sy:a,sh:e-a+1,r:1},fields,v)),p=parseText(r.data.text);got.push(p);res.log.push(['text',br.a,v.h,p.text]);
     if(got.length>=2&&!got.some(q=>q.date||q.time))break;
     const D=tally(got,'date'),T=tally(got,'time');if(D.n>=2&&T.n>=2&&D.n>D.next*2&&T.n>T.next*2)break;if(clear(p1)&&got.length>=2)break}
    if(got.some(q=>q.date||q.time)){reads=got;bar=br;break}}})(),timeout,'slow')}
  catch(e){res.noText=true;if(e.message==='slow')dropWorker()}}
 if(!bar)return res;
 // a close-up of the bar, from the date to the temperatures, to compare against
 {const m=Math.round(bar.h*.35),a=Math.max(0,bar.a-m),n=Math.min(h,bar.b+m+1)-a,x1=Math.min(w,best&&best.xe?best.xe+bar.h*2:w),z=Math.min(1,1000/x1),px=canvas(x1*z,n*z);ctx(px).drawImage(c,0,a,x1,n,0,0,px.width,px.height);res.found=true;res.strip=px.toDataURL('image/jpeg',.85)}
 // put the two readers together, one detail at a time
 const D=tally(reads,'date'),T=tally(reads,'time'),F=tally(reads,'f'),C=tally(reads,'c'),good=clear(p1),same=(a,b)=>a!=null&&key(a)===key(b);
 // when they differ, the letter shapes win on a Spypoint typeface, and the text reader wins on anything else
 let date,time;const known=p1&&p1.fit<.07,pick=(mine,t)=>mine==null?t.v:t.v==null||known||t.n<2?mine:t.v;
 date=pick(p1&&p1.date,D);time=pick(p1&&p1.time,T);
 // a clipped first digit gives months like 18: better blank than a guess
 if(p1&&p1.edge&&(p1.dayFirst||reads.some(r=>r.dayFirst)))date=null;
 const agree=(k,v)=>!!p1&&p1.fit<.3&&same(v,p1[k])&&reads.some(r=>same(r[k],v));
 res.dateOk=!!date&&(good||agree('date',date));res.timeOk=!!time&&(good||agree('time',time));
 // some things are never certain, however clear the letters are
 res.cut=!!(p1&&p1.edge);res.noAp=!!time&&time[0]>=1&&time[0]<=12&&!(p1&&key(p1.time)===key(time)&&!p1.h24)&&!reads.some(r=>key(r.time)===key(time)&&!r.h24);
 res.dayFirst=!!(p1&&p1.dayFirst)||reads.some(r=>r.dayFirst);if(res.dayFirst||res.cut||res.two)res.dateOk=false;if(res.noAp||res.two)res.timeOk=false;res.how=good?'shapes':reads.length?(p1&&(p1.date||p1.time)?'both':'text'):'shapes only';
 let t=p1&&(p1.f!=null||p1.c!=null)?temps(p1.f,p1.c):{f:null,ok:false};const t2=temps(F.v,C.v);
 if(!t.ok&&t2.ok)t=t2;else if(!t.ok&&t.f==null)t=t2;
 const two=t.f!=null&&t2.f===t.f&&!!p1&&(p1.f===t.f||t2.ok&&p1.c!=null&&Math.abs(p1.c)===Math.abs(C.v));
 res.tempF=t.f;res.tempBoth=!!t.ok;res.tempOk=t.f!=null&&!t.clash&&(two||good&&p1.tempLead>(t.ok?.03:.1));
 res.date=date;res.time=time;if(date&&time){res.readable=true;res.when=new Date(date[0],date[1]-1,date[2],time[0],time[1])}
 return res}
// ---- the checker. Runs on every photo, on what was read and again on anything a person changes.
// Compares the details with the bar, the photo itself, the file, the sun and the weather, and says what it could and couldn't confirm.
// Each line is {k, state, note}: 'ok' confirmed, 'look' needs a person to look, 'mine' typed in with nothing to check it against, 'none' not set.
const PHONE=/apple|samsung|google|motorola|oneplus|xiaomi|huawei/i;
function check({read:r,when,tempF,exifWhen,exifMake,sun,wx,now=Date.now()}){r=r||{};const out=[],t=when?+when:null,H=36e5,d=when||null;
 const own=!!(exifWhen&&exifMake&&!PHONE.test(exifMake)),file=t!=null&&own&&Math.abs(+exifWhen-t)<=2*6e4;
 const sameDate=!!(d&&r.date&&r.date[0]===d.getFullYear()&&r.date[1]===d.getMonth()+1&&r.date[2]===d.getDate()),sameTime=!!(d&&r.time&&r.time[0]===d.getHours()&&r.time[1]===d.getMinutes());
 const add=(k,state,note)=>out.push({k,state,note}),HARD='Hard to read. Compare it with the bar.',TWO='This picture has more than one info bar. Is this the right one?',
  dHard=r.two?TWO:r.cut?'The left edge of the bar looks cut off. Check the month.':r.dayFirst?'The month and day may be swapped. Check them.':HARD,tHard=r.two?TWO:r.noAp?'No AM or PM on the bar. Is this right?':HARD,DIFF='Different from the bar.',FILE='From the photo file, not the bar. Compare it with the photo.',BOTH='Matches the bar and the photo file.';
 // date
 if(t==null)add('Date','none',!r.found?"Couldn't find the info bar. Set it from the photo.":r.date?`The bar says ${r.date[1]}/${r.date[2]}/${r.date[0]}.`:"Couldn't read it. Set it from the bar above.");
 else if(t>now+15*6e4)add('Date','look',"That's in the future.");
 else if(exifWhen&&t>+exifWhen+2*H)add('Date','look',"That's after this picture was saved to the phone.");
 else if(now-t>400*24*H)add('Date','look',"That's more than a year ago.");
 else if(sameDate)add('Date',r.dateOk||file?'ok':'look',file?BOTH:r.dateOk?'Clear on the bar.':dHard);
 else if(r.date&&r.dateOk)add('Date','look',DIFF);
 else if(file)add('Date','look',FILE);
 else add('Date','mine','You set this one.');
 // time
 const up=t!=null&&sun&&sun.rise&&sun.set?Math.min(t-sun.rise,sun.set-t)/6e4:null,lit=r.tone==='gray'||r.tone==='color';
 if(t==null)add('Time','none',r.time?`The bar says ${r.time[0]%12||12}:${String(r.time[1]).padStart(2,'0')} ${r.time[0]<12?'AM':'PM'}.`:r.found?"Couldn't read it. Set it from the bar above.":'Set it from the photo.');
 else if(r.tone==='gray'&&up!=null&&up>75)add('Time','look','This is a gray night photo, but that time is full daylight. AM or PM?');
 else if(r.tone==='color'&&up!=null&&up<-75)add('Time','look','This is a daylight photo, but that time is dark. AM or PM?');
 else if(sameTime)add('Time',r.timeOk||file?'ok':'look',file?BOTH:r.timeOk?(lit&&up!=null?'Clear on the bar, and fits the light in the photo.':'Clear on the bar.'):tHard);
 else if(r.time&&r.timeOk)add('Time','look',DIFF);
 else if(file)add('Time','look',FILE);
 else add('Time','mine','You set this one.');
 // temperature
 const near=wx&&wx.tempF!=null?` The weather there was ${wx.tempF}°F.`:'';
 if(tempF==null)add('Temperature','none',r.tempF!=null?'Left blank.':(r.found?"Couldn't read it. ":'')+'Add it if you like.');
 else if(tempF<-60||tempF>130)add('Temperature','look',"That can't be right.");
 else if(near&&Math.abs(wx.tempF-tempF)>25)add('Temperature','look',`The weather there was ${wx.tempF}°F. Check the date and time too.`);
 else if(r.tempF===tempF)add('Temperature',r.tempOk?'ok':'look',r.tempOk?(r.tempBoth?'The °F and °C on the bar match.':'Clear on the bar.')+near:HARD);
 else if(r.tempF!=null&&r.tempOk)add('Temperature','look',DIFF);
 else add('Temperature','mine','You set this one.'+near);
 return out}
return{read,warm,check,parseText,temps,open,PHONE}})();
