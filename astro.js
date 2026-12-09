const A=(()=>{const R=Math.PI/180,DAY=864e5,J1970=2440588,J2000=2451545,E=R*23.4397,{sin,cos,tan,asin,atan2,acos,PI}=Math;
const days=t=>t/DAY-.5+J1970-J2000;
const ra=(l,b)=>atan2(sin(l)*cos(E)-tan(b)*sin(E),cos(l));
const dec=(l,b)=>asin(sin(b)*cos(E)+cos(b)*sin(E)*sin(l));
const sid=(d,lw)=>R*(280.16+360.9856235*d)-lw;
const alt=(H,phi,dc)=>asin(sin(phi)*sin(dc)+cos(phi)*cos(dc)*cos(H));
const sun=d=>{const M=R*(357.5291+.98560028*d),L=M+R*(1.9148*sin(M)+.02*sin(2*M)+.0003*sin(3*M))+R*102.9372+PI;return{dec:dec(L,0),ra:ra(L,0)}};
const moon=d=>{const L=R*(218.316+13.176396*d),M=R*(134.963+13.064993*d),F=R*(93.272+13.229350*d),l=L+R*6.289*sin(M),b=R*5.128*sin(F);return{ra:ra(l,b),dec:dec(l,b),dist:385001-20905*cos(M)}};
const altOf=(f,t,lat,lng)=>{const d=days(t),c=f(d);return alt(sid(d,R*-lng)-c.ra,R*lat,c.dec)/R};
const sunAlt=(t,la,lo)=>altOf(sun,t,la,lo),moonAlt=(t,la,lo)=>altOf(moon,t,la,lo);
function illum(t){const d=days(t),s=sun(d),m=moon(d),sd=149598000,phi=acos(sin(s.dec)*sin(m.dec)+cos(s.dec)*cos(m.dec)*cos(s.ra-m.ra)),inc=atan2(sd*sin(phi),m.dist-sd*cos(phi)),ang=atan2(cos(s.dec)*sin(s.ra-m.ra),sin(s.dec)*cos(m.dec)-cos(s.dec)*sin(m.dec)*cos(s.ra-m.ra));return{fraction:(1+cos(inc))/2,phase:.5+.5*inc*(ang<0?-1:1)/PI}}
function phaseName(p){const n=[[.034,'New moon'],[.216,'Waxing crescent'],[.284,'First quarter'],[.466,'Waxing gibbous'],[.534,'Full moon'],[.716,'Waning gibbous'],[.784,'Last quarter'],[.966,'Waning crescent'],[1.01,'New moon']];return n.find(x=>p<x[0])[1]}
// events within the local calendar day of t
function day(t,lat,lng){const s=new Date(t);s.setHours(0,0,0,0);const t0=+s,step=5*6e4,N=24*12+1,out={};
 const scan=(fn,h,up,dn)=>{let p=fn(t0,lat,lng)-h;for(let i=1;i<N;i++){const ti=t0+i*step,v=fn(ti,lat,lng)-h;if(p<0&&v>=0&&out[up]==null)out[up]=ti-step*v/(v-p);if(p>=0&&v<0&&out[dn]==null)out[dn]=ti-step*v/(v-p);p=v}};
 scan(sunAlt,-.833,'sunrise','sunset');scan(moonAlt,-.3,'moonrise','moonset');
 return out}
// moon overhead (highest point) nearest to t, within 13 hours either side
function overhead(t,lat,lng){const step=5*6e4;let best=null,bd=1e15;let a=moonAlt(t-13*36e5-step,lat,lng),b=moonAlt(t-13*36e5,lat,lng);for(let ti=t-13*36e5+step;ti<=t+13*36e5;ti+=step){const c=moonAlt(ti,lat,lng);if(b>=a&&b>c&&Math.abs(ti-step-t)<bd){bd=Math.abs(ti-step-t);best=ti-step}a=b;b=c}return best}
function at(t,lat,lng){const dy=day(t,lat,lng),il=illum(t),r={phase:phaseName(il.phase),phaseVal:+il.phase.toFixed(3),lit:Math.round(il.fraction*100),moonUp:moonAlt(t,lat,lng)>-.3,sunrise:dy.sunrise||null,sunset:dy.sunset||null,moonrise:dy.moonrise||null,moonset:dy.moonset||null,overhead:overhead(t,lat,lng)};
 if(r.sunrise)r.sinceSunrise=Math.round((t-r.sunrise)/6e4);if(r.sunset)r.untilSunset=Math.round((r.sunset-t)/6e4);return r}
return{at,day,illum,sunAlt,moonAlt,phaseName}})();
