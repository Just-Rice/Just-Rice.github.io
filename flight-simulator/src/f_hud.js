/* ================= readouts and guidance ================= */
const mapCv=$('map'), mapG=mapCv.getContext('2d');
let chart=null;
const ui={};   // last values written, so the page is only touched when something changes
const put=(id,v,prop='textContent')=>{ const k=id+prop; if(ui[k]!==v){ ui[k]=v; $(id)[prop]=v; } };
const show=(id,on)=>{ const k=id+'vis'; if(ui[k]!==on){ ui[k]=on; $(id).classList.toggle('hidden',!on); } };
function pill(id,text,kind){ put(id,text||''); put(id,'pill'+(text?(kind?' '+kind:''):' off'),'className'); }
const K=(...keys)=>keys.map(k=>'<kbd>'+k+'</kbd>').join('');
const hint=(keys,text)=>'<span>'+K(...keys)+text+'</span>';
const FLY=hint(['←','→'],'turn')+hint(['↓'],'climb')+hint(['↑'],'go down');
const km=d=>d>=950?(d/1000).toFixed(1)+' km':Math.round(d/10)*10+' m';

function minimap(at,target){
  const size=mapCv.clientWidth||150, px=Math.round(size*DPR);
  if(mapCv.width!==px){ mapCv.width=mapCv.height=px; }
  const g=mapG, cx=size/2, cy=size/2, r=size/2-2;
  g.setTransform(DPR,0,0,DPR,0,0); g.clearRect(0,0,size,size);
  g.save(); g.beginPath(); g.arc(cx,cy,r,0,7); g.fillStyle='#1f4f7c'; g.fill(); g.clip();
  const range=2800, k=r/range;
  const map=(x,z)=>{ const dx=x-S.pos[0], dz=z-S.pos[2], c=Math.cos(at.hdg), s=Math.sin(at.hdg);
    return [cx+(dx*c+dz*s)*k, cy+(-dx*s+dz*c)*k]; };
  g.save(); g.translate(cx,cy); g.rotate(-at.hdg); g.scale(k,k); g.drawImage(chart,-HALF-S.pos[0],-HALF-S.pos[2],2*HALF,2*HALF); g.restore();
  for(const ap of AIRPORTS){
    const a=ap.axis==='z'?map(ap.x,ap.z-ap.len/2):map(ap.x-ap.len/2,ap.z), b=ap.axis==='z'?map(ap.x,ap.z+ap.len/2):map(ap.x+ap.len/2,ap.z);
    g.strokeStyle='#fff'; g.lineWidth=5; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
  }
  if(S.mode==='rings') RINGS.forEach((o,i)=>{ if(i<S.ring) return; const p=map(o.p[0],o.p[2]); g.fillStyle=i===S.ring?'#ffd23f':'#ff8a50'; g.beginPath(); g.arc(p[0],p[1],i===S.ring?5.5:3,0,7); g.fill(); });
  if(target){    // dashed line to the current goal, pinned to the rim when far away
    const p=map(target[0],target[2]); let dx=p[0]-cx, dy=p[1]-cy; const d=Math.hypot(dx,dy), m=r-7; if(d>m){ dx*=m/d; dy*=m/d; }
    g.strokeStyle='#ffd23f'; g.lineWidth=2; g.setLineDash([5,4]); g.beginPath(); g.moveTo(cx,cy); g.lineTo(cx+dx,cy+dy); g.stroke(); g.setLineDash([]);
    g.fillStyle='#ffd23f'; g.beginPath(); g.arc(cx+dx,cy+dy,4.5,0,7); g.fill();
  }
  g.restore();
  g.strokeStyle='rgba(255,255,255,.8)'; g.lineWidth=2.5; g.beginPath(); g.arc(cx,cy,r,0,7); g.stroke();
  g.fillStyle='#ffd23f'; g.strokeStyle='#111'; g.lineWidth=1.2; g.beginPath(); g.moveTo(cx,cy-11); g.lineTo(cx+9,cy+10); g.lineTo(cx,cy+5); g.lineTo(cx-9,cy+10); g.closePath(); g.fill(); g.stroke();
  const nx=cx-Math.sin(at.hdg)*(r-10), ny=cy-Math.cos(at.hdg)*(r-10);
  g.fillStyle='#0c1b30'; g.beginPath(); g.arc(nx,ny,9,0,7); g.fill(); g.fillStyle='#fff'; g.font='800 12px sans-serif'; g.textAlign='center'; g.textBaseline='middle'; g.fillText('N',nx,ny+.5);
}
// which runway end is the plane lined up with, if any
function approach(at){
  if(S.onGround) return null;
  for(const ap of AIRPORTS) for(const end of [1,-1]){
    const s=ap.axis==='z'?S.pos[2]-ap.z:ap.x-S.pos[0], u=ap.axis==='z'?S.pos[0]-ap.x:S.pos[2]-ap.z;
    const aim=end*(ap.len/2-270), dist=(s-aim)*end;
    const rwHdg = ap.axis==='z' ? (end>0?0:Math.PI) : (end>0?Math.PI/2:-Math.PI/2);
    const dh=Math.atan2(Math.sin(at.hdg-rwHdg),Math.cos(at.hdg-rwHdg));
    if(dist>-60 && dist<5500 && Math.abs(u)<60+Math.max(dist,0)*.18 && Math.abs(dh)<50*DEG && S.pos[1]-ap.elev<600){
      const ang=Math.atan2(S.pos[1]-P.gearH-ap.elev,Math.max(dist,1))/DEG;
      return {ap, end, aim, ang, dist};
    }
  }
  return null;
}
const runwayPoint=(ap,s,u,y)=>ap.axis==='z'?[ap.x+u,y,ap.z+s]:[ap.x-s,y,ap.z+u];

/* ---------- markers drawn over the world ---------- */
function project(p){
  const m=view.vp, w=m[3]*p[0]+m[7]*p[1]+m[11]*p[2]+m[15];
  return [((m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12])/Math.abs(w)+1)/2*W, (1-(m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13])/Math.abs(w))/2*Hh, w];
}
function tag(x,y,label,bg,fg){
  ctx.font='800 15px -apple-system,Segoe UI,Roboto,sans-serif'; const w=ctx.measureText(label).width+24;
  ctx.fillStyle=bg; ctx.beginPath(); ctx.moveTo(x-w/2+14,y-37); ctx.arcTo(x+w/2,y-37,x+w/2,y-9,14); ctx.arcTo(x+w/2,y-9,x-w/2,y-9,14); ctx.arcTo(x-w/2,y-9,x-w/2,y-37,14); ctx.arcTo(x-w/2,y-37,x+w/2,y-37,14); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x-7,y-10); ctx.lineTo(x+7,y-10); ctx.lineTo(x,y); ctx.fill();
  ctx.fillStyle=fg; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(label,x,y-22.5);
}
function gates(ap){
  const list=[], slope=Math.tan(3*DEG);
  for(let d=170;d<=Math.min(ap.dist-60,1900);d+=170){
    const s=ap.aim+ap.end*d, y=ap.ap.elev+P.gearH+slope*d;
    const c=[[-15,-8],[15,-8],[15,8],[-15,8]].map(([u,v])=>project(runwayPoint(ap.ap,s,u,y+v)));
    if(c.every(q=>q[2]>25)) list.push(c);
  }
  ctx.lineJoin='round';
  for(let i=list.length-1;i>=0;i--){
    const near=i===list.length-1, a=.35+.6*(i+1)/list.length;
    ctx.beginPath(); list[i].forEach((q,k)=>k?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1])); ctx.closePath();
    ctx.strokeStyle=`rgba(5,40,20,${a*.55})`; ctx.lineWidth=near?7:5; ctx.stroke();
    ctx.strokeStyle=`rgba(76,224,143,${a})`; ctx.lineWidth=near?4:2.4; ctx.stroke();
  }
}
function pointer(p,label){
  const [sx,sy,w]=project(p);
  if(w>0 && sx>40 && sx<W-40 && sy>70 && sy<Hh-60){ tag(sx,sy,label,'#ffd23f','#2b2100'); return; }
  // off screen: a big arrow toward it
  let dx=sx-W/2, dy=sy-Hh/2; if(w<0){ dx=-dx; dy=-dy; if(Math.abs(dx)<W*.1) dx=W*(dx<0?-.5:.5); }
  const a=Math.atan2(dy,dx), x=W/2+Math.cos(a)*Math.min(W*.30,360), y=Hh*.45+Math.sin(a)*Hh*.22;
  ctx.save(); ctx.translate(x,y); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(30,0); ctx.lineTo(-6,-22); ctx.lineTo(-6,-9); ctx.lineTo(-26,-9); ctx.lineTo(-26,9); ctx.lineTo(-6,9); ctx.lineTo(-6,22); ctx.closePath();
  ctx.fillStyle='#ffd23f'; ctx.strokeStyle='#2b2100'; ctx.lineWidth=2.5; ctx.fill(); ctx.stroke(); ctx.restore();
  tag(x,y+66,label,'#ffd23f','#2b2100');
}

/* ---------- the one instruction shown at the top ---------- */
function coaching(ias,agl,ap){
  const t=document.body.classList.contains('touching');
  const c=(title,msg,keys='')=>({title,msg,keys});
  if(S.landing && !S.landing.shown && S.onGround && S.thr<.8) return c('Touched down','Slow to a stop',t?'':hint(['S'],'power off')+hint(['Space'],'brake'));
  if(S.onGround){
    const name=S.mode==='rings' && S.ring<RINGS.length?'Ring course':'Takeoff';
    if(S.thr<.8) return c(name+' · step 1 of 3',t?'Slide POWER to the top':'Full power',t?'':hint(['W'],'hold'));
    if(ias<60) return c(name+' · step 2 of 3','Stay on the runway',t?'':hint(['A','D'],'steer'));
    return c(name+' · step 3 of 3',t?'Pull the stick down to lift off':'Lift off now',t?'':hint(['↓'],'pull up'));
  }
  if(S.mode==='crash') return c('Crash test','Brace for impact');
  const slow=ias<55, fast=ap && ap.dist<2500 && ias>85;
  if(S.mode==='rings' && S.ring<RINGS.length) return c(`Ring ${S.ring+1} of ${RINGS.length} · ${fmt(S.ringStart==null?0:S.time-S.ringStart)}`,slow?'Too slow: add power':'Fly through the yellow ring',slow?hint(['W'],'more power'):FLY);
  if(ap && agl<14 && ap.dist<500) return c('Touchdown',t?'Power off, pull gently':'Power off, ease the nose up',t?'':hint(['S'],'power off')+hint(['↓'],'gently'));
  if(S.mode==='landing' || (ap && (S.mode!=='takeoff' || S.time>40))){
    if(ap) return c(`Landing · ${km(Math.max(ap.dist,0))} to go`, slow?'Too slow: add power':fast?'Too fast: less power':'Fly through the green gates', slow?hint(['W'],'more power'):fast?hint(['S'],'less power'):FLY);
    return c('Landing','Line up with the runway',FLY);
  }
  if(S.mode==='rings') return c('Course complete · '+fmt(S.ringTime||0),'Now land back on a runway',FLY);
  if(S.mode==='takeoff' && S.time<60 && agl<150) return c('Airborne','Climb gently, keep above 60 knots',FLY);
  if(S.time<9) return c(S.mode==='free'?'Free flight':'Airborne','Explore the island',FLY);
  return null;
}

function drawHud(){
  ctx.setTransform(DPR,0,0,DPR,0,0); ctx.clearRect(0,0,W,Hh);
  const root=$('ui');
  if(ui.crashed!==!!S.crashed){ ui.crashed=!!S.crashed; root.classList.toggle('crashed',ui.crashed); }
  const inCockpit=cam.mode===1; if(ui.cockpit!==inCockpit){ ui.cockpit=inCockpit; root.classList.toggle('cockpit',inCockpit); }
  if(!started) return;
  const toasting=performance.now()<toastUntil;
  show('toast',toasting); if(toasting) put('toast',toastMsg);
  if(S.crashed) return;
  const at=attitude(S.q), V=len(S.vel), ias=V*KT;
  const agl=Math.max(0,S.pos[1]-surfaceHeight(S.pos[0],S.pos[2])-P.gearH), vs=S.vel[1]*196.85;
  const ap=approach(at);
  const landingNow=ap && (S.mode==='landing' || (S.mode==='rings'?S.ring>=RINGS.length:S.mode==='free'||S.time>40));

  // goal markers
  let target=null, label='';
  if(S.mode==='rings' && S.ring<RINGS.length){
    const g=RINGS[S.ring]; target=g.p; label='Ring '+km(len(sub(g.p,S.pos)));
    pointer([g.p[0],g.p[1]+g.R+4,g.p[2]],km(len(sub(g.p,S.pos))));
  } else {
    let best=AIRPORTS[0]; for(const a of AIRPORTS) if(Math.hypot(a.x-S.pos[0],a.z-S.pos[2])<Math.hypot(best.x-S.pos[0],best.z-S.pos[2])) best=a;
    const aimEnd=ap?ap.aim:null, port=ap?ap.ap:S.mode==='landing'?AIRPORTS[0]:best;
    target=aimEnd!=null?runwayPoint(port,aimEnd,0,port.elev):[port.x,port.elev,port.z];
    const d=Math.hypot(target[0]-S.pos[0],target[2]-S.pos[2]);
    label=(port===AIRPORTS[0]?'Home':'East')+' runway '+km(d);
    if(!S.onGround){
      if(landingNow){ gates(ap); if(d>350){ const q=project([target[0],port.elev,target[2]]); if(q[2]>0 && q[0]>60 && q[0]<W-60) tag(q[0],q[1]-Math.min(46,9000/d+14),'RUNWAY','#fff','#0c1b30'); } }
      else if(S.mode==='landing' && d>350) pointer([target[0],port.elev+30,target[2]],'Runway');
    }
  }
  minimap(at,target); put('mapLbl',label);

  // coach card
  const msg=coaching(ias,agl,ap);
  show('coach',!!msg);
  if(msg){ put('coachTitle',msg.title); put('coachMsg',msg.msg); put('coachKeys',msg.keys,'innerHTML'); }

  // speed, with a plain verdict
  const approaching=S.mode==='landing'||landingNow, hi=approaching?82:118;
  put('spdVal',String(Math.round(ias)));
  if(ui.zoneHi!==hi){ ui.zoneHi=hi; const edges=[30,52,58,hi,140]; for(let i=0;i<4;i++){ const e=$('z'+i); e.style.left=(edges[i]-30)/1.1+'%'; e.style.width=(edges[i+1]-edges[i])/1.1+'%'; } }
  $('spdMark').style.left=clamp((ias-30)/1.1,0,100)+'%';
  if(S.onGround) pill('spdState',S.thr>.8&&ias>=60?'Lift off!':'');
  else if(ias<52) pill('spdState','Too slow','bad');
  else if(ias<58) pill('spdState','Slow','warn');
  else if(ias>hi+18) pill('spdState','Too fast','bad');
  else if(ias>hi) pill('spdState','Fast','warn');
  else pill('spdState','Good');

  // height above the ground
  const ft=agl*FT;
  put('hgtVal',String(ft<100?Math.round(ft):Math.round(ft/10)*10));
  if(S.onGround) pill('hgtState','On ground');
  else if(landingNow && ap.dist>150){ const low=ap.ang<2.5, high=ap.ang>3.6; pill('hgtState',low?'Low':high?'High':'On path',low?'bad':high?'warn':''); }
  else pill('hgtState','');
  put('trend',S.onGround?'':vs>300?'▲ climbing':vs<-900?'▼ dropping fast':vs<-200?'▼ going down':'● level');

  // power and flaps
  const pc=Math.round(S.thr*100), flaps=FLAPS[S.flaps].deg;
  put('powLbl',`Power ${pc}%`+(S.brake?' · brake on':'')+(assist?'':' · no assist'));
  put('flapLbl',`Flaps ${flaps}°  (F / V)`);
  $('powFill').style.width=pc+'%';
  $('thrFill').style.height=(S.thr*100)+'%';
  put('thrLbl',pc+'%'); put('flapNow','Flaps '+flaps+'°');

  // warnings
  let warn='';
  const sink=-S.vel[1];
  if(S.stall) warn=document.body.classList.contains('touching')?'STALL<small>Push the stick up</small>':'STALL<small>Press ↑ to lower the nose</small>';
  else if(!S.onGround && S.mode!=='crash' && sink>5 && agl/sink<4.5 && !(ap && ap.dist<600 && sink<7)) warn='PULL UP';
  show('warn',!!warn); if(warn) put('warn',warn,'innerHTML');
}
