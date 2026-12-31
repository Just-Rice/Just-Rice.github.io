/* ================= flight model ================= */
const P={mass:1100, S:16.2, rho:1.225, g:9.81, gearH:1.6};
const FLAPS=[{deg:0,cl:0,cd:0},{deg:15,cl:.25,cd:.018},{deg:30,cl:.5,cd:.05}];
const S={};                       // aircraft + session state
const ctl={pitch:0,roll:0,yaw:0};  // smoothed control surfaces
let assist=true;

function reset(mode){
  Object.assign(S,{mode, thr:0, flaps:0, brake:false, w:[0,0,0], crashed:false, stall:false, airTime:0, accY:0,
    ring:0, ringStart:null, ringTime:null, prevSide:null, landing:null, time:0, flown:false, alpha:0, gload:1, slip:0, prop:0, flapAng:0});
  FX.reset(); document.body.classList.remove('crashed');
  const e=AIRPORTS[0].elev;
  let hdg=0, pitch=0, speed=0, pos=[0,e+P.gearH,660];
  if(mode==='landing'){ pos=[0, e+P.gearH+Math.tan(3*DEG)*2600, 400+2600]; speed=33; pitch=-.012; S.thr=.28; S.flaps=2; }
  if(mode==='free'){ pos=[-1500,0,2900]; pos[1]=Math.max(380,surfaceHeight(pos[0],pos[2])+260); hdg=38*DEG; speed=52; pitch=.035; S.thr=.62; }
  if(mode==='crash'){ pos=[-95,e+125,1120]; speed=56; pitch=-.40; S.thr=1; }
  S.pos=pos; S.q=qEuler(hdg,pitch,0);
  S.safe = mode==='takeoff'||mode==='rings' ? {pos:[...pos],q:[...S.q]} : null; S.lastBump=-9;
  const gamma = mode==='landing' ? -3*DEG : mode==='crash' ? pitch : 0;
  S.vel=[Math.sin(hdg)*Math.cos(gamma)*speed, Math.sin(gamma)*speed, -Math.cos(hdg)*Math.cos(gamma)*speed];
  S.onGround = mode==='takeoff'||mode==='rings';
  S.airTime = S.onGround?0:10;
  S.flown = !S.onGround;
  ctl.pitch=ctl.roll=ctl.yaw=0;
  cam.dir=attitude(S.q).f; cam.up=[0,1,0]; cam.lift=null;
}

// Taxiing into something is a knock, not a fireball: below this speed, on the ground, the plane stops and rolls back.
const BUMP_SPEED=15;                                   // m/s, about 30 knots
const slowOnGround=()=>len(S.vel)<BUMP_SPEED && S.airTime<.6 && S.safe;
const slopeAt=(x,z)=>{ const h=terrainHeight(x,z); return Math.hypot(terrainHeight(x+8,z)-h, terrainHeight(x,z+8)-h)/8; };
const BUMPS={tree:'Bumped a tree', building:'Bumped a building', plane:'Bumped a parked plane', truck:'Bumped the fuel truck', pole:'Bumped the windsock', water:'That\u2019s water', slope:'Too steep here'};
const HIT={building:'a building', plane:'a parked plane', truck:'the fuel truck', pole:'the windsock'};
function bump(what){
  const v=[S.vel[0],0,S.vel[2]], sp=len(v), f=attitude(S.q).f;
  const back = sp>.3 ? mul(v,-1/sp) : norm([-f[0],0,-f[2]]);
  if(S.time-S.lastBump>1){
    if(what==='water'){ FX.splash(S.pos[0]-back[0]*2.5, S.pos[2]-back[2]*2.5); sound.splash(S.pos); } else sound.clank(S.pos,.7);
    toast(BUMPS[what]+' \u00b7 add power and steer away');
  }
  S.lastBump=S.time;
  S.pos=[...S.safe.pos]; S.q=[...S.safe.q]; S.vel=mul(back,clamp(sp*.35,2.5,4.5));
  S.w=[0,0,0]; S.thr=0; S.onGround=true; S.airTime=0; S.accY=0;
}

function crash(why,kind){
  if(S.crashed) return;
  S.crashed=true;
  const vel=[...S.vel], pos=[...S.pos];
  if(S.mode==='crash') why='Impact at '+Math.round(len(vel)*KT)+' knots. That one was on purpose.';
  if(!kind) kind=terrainHeight(pos[0],pos[2])<0?'water':'ground';
  FX.crash({pos,q:[...S.q],vel,kind});
  S.vel=[0,0,0]; S.w=[0,0,0]; S.thr=0;
  document.body.classList.add('crashed');
  startCrashCam(vel);
  sound.boom(FX.impact,1,kind==='water');
  showResult('Crashed', why, false);
}

function step(dt){
  if(S.crashed) return;
  S.time+=dt;
  const at=attitude(S.q), V=len(S.vel);
  const vb=qRot(qConj(S.q),S.vel);
  const alpha = V>2 ? Math.atan2(-vb[1],-vb[2]) : at.pitch;
  const beta = V>2 ? Math.asin(clamp(vb[0]/V,-1,1)) : 0;
  S.alpha=alpha; S.slip=beta;
  const ground=surfaceHeight(S.pos[0],S.pos[2]), agl=S.pos[1]-ground-P.gearH;
  const flap=FLAPS[S.flaps];

  // --- aerodynamics
  const aS=.28;
  const a=Math.abs(alpha)>Math.PI/2 ? 0 : alpha;
  let cl=.3+flap.cl+5*clamp(a,-.25,aS), cdStall=0;
  if(a>aS){ cl=Math.max(.55, .3+flap.cl+5*aS-(a-aS)*4.5); cdStall=(a-aS)*.9; }
  if(a<-.25) cl=Math.max(-.6, cl+(-.25-a)*3);
  if(agl<9) cl*=1+.07*(1-Math.max(agl,0)/9);       // ground effect
  const cd=.032+flap.cd+.053*cl*cl+cdStall+.35*beta*beta+(Math.abs(alpha)>.6?.6:0);
  const qS=.5*P.rho*V*V*P.S;
  let F=[0,0,0], lift=0;
  if(V>1){
    const vd=mul(vb,1/V);
    const ld=norm(cross([1,0,0],vd));
    lift=qS*cl;
    F=add(mul(ld,lift), mul(vd,-qS*cd));
    F[0]-=qS*.6*beta;
  }
  F[2]-=S.thr*Math.min(3200,100000/Math.max(V,1));
  const Fw=qRot(S.q,F);
  S.gload=lift/(P.mass*P.g);
  Fw[1]-=P.mass*P.g;
  const acc=mul(Fw,1/P.mass);
  S.accY=acc[1];

  // --- control inputs (with optional assist)
  let de=ctl.pitch, da=ctl.roll, dr=ctl.yaw;
  if(S.mode==='crash' && Math.abs(de)<.05) de=-.12;
  if(assist && !S.onGround){
    const bank=at.roll;
    if(Math.abs(da)<.05) da=clamp(-bank*1.1+S.w[2]*.25,-.45,.45);
    else if(Math.abs(bank)>50*DEG && da*bank>0) da*=clamp(1-(Math.abs(bank)-50*DEG)/(12*DEG),0,1) || -.1;
    if(Math.abs(bank)<65*DEG) de=clamp(de+.45*(1/Math.cos(bank)-1),-1,1);
  }
  const vr=V/50, eta=Math.min(vr*vr,2.2), damp=Math.max(vr,.3);
  const pitchAcc = eta*(4.2*de - 14*clamp(alpha-.045,-.5,.5)) - 5*damp*S.w[0];

  if(S.onGround){
    let e={p:at.pitch, h:at.hdg, r:at.roll};
    S.w[0]+=(pitchAcc - (e.p>.002?.95:0))*dt;
    e.p+=S.w[0]*dt;
    if(e.p<=0){ e.p=0; S.w[0]=Math.max(0,S.w[0]); }
    if(e.p>.24){ e.p=.24; S.w[0]=Math.min(0,S.w[0]); }
    e.r*=Math.exp(-7*dt);
    const steer=clamp(ctl.yaw+ctl.roll,-1,1);
    const turn=steer*(.75*clamp(Math.max(V/5, S.thr>.05?.45:0),0,1)/(1+V/14));   // with some power on, it can pivot from a standstill
    e.h+=turn*dt; S.w[1]=-turn; S.w[2]=0;
    S.q=qEuler(e.h,e.p,e.r);
  } else {
    // angular accelerations in body axes: x = pitch up, y = yaw left, z = roll left
    const p=-S.w[2], r=-S.w[1];
    let pAcc = eta*(4.8*da - .9*beta) - 4*damp*p;
    const rAcc = eta*(1.3*dr + 5.5*beta) - 2.2*damp*r;
    let qAcc=pitchAcc;
    if(alpha>aS){ qAcc-=(alpha-aS)*6; pAcc+=Math.sin(S.time*5.3)*(alpha-aS)*5; }
    S.w[0]+=qAcc*dt; S.w[1]+=-rAcc*dt; S.w[2]+=-pAcc*dt;
    const h=dt/2;
    S.q=qNorm(qMul(S.q,[S.w[0]*h,S.w[1]*h,S.w[2]*h,1]));
  }

  // --- integrate position
  S.vel=add(S.vel,mul(acc,dt));
  if(S.onGround){
    const na=attitude(S.q);
    const fh=norm([na.f[0],0,na.f[2]]), rh=[-fh[2],0,fh[0]];
    let fwd=dot(S.vel,fh), side=dot(S.vel,rh);
    const normal=Math.max(0,P.mass*P.g-lift)/P.mass;
    const mu=.02+(S.brake?.45:0)+(onRunway(S.pos[0],S.pos[2])?0:.06)+(fwd<-.1?.16:0);   // a roll backwards dies out quickly
    fwd=Math.sign(fwd)*Math.max(0,Math.abs(fwd)-mu*normal*dt);
    side*=Math.exp(-8*dt*clamp(normal/P.g*2,0,1));
    S.vel=[fh[0]*fwd+rh[0]*side, S.vel[1], fh[2]*fwd+rh[2]*side];
  }
  S.pos=add(S.pos,mul(S.vel,dt));
  contact(dt);
  if(!S.crashed) collide();
  // the last clear spot on dry, gentle ground: where a bump puts the plane back
  if(S.airTime>.6) S.safe=null;          // properly airborne, so that spot is old news
  if(!S.crashed && S.onGround && terrainHeight(S.pos[0],S.pos[2])>=.1 && slopeAt(S.pos[0],S.pos[2])<=.45) S.safe={pos:[...S.pos],q:[...S.q]};
  S.stall = !S.onGround && alpha>.235 && V>5;
  if(S.mode==='rings') rings();
}

function contact(dt){
  const x=S.pos[0], z=S.pos[2], terr=terrainHeight(x,z), ground=Math.max(0,terr);
  const floor=ground+P.gearH;
  const slope=Math.hypot(terrainHeight(x+8,z)-terr, terrainHeight(x,z+8)-terr)/8;
  if(terr<.1 && S.pos[1]<floor+1 && slowOnGround()) return bump('water');   // at taxi speed, roll right to the water's edge and stop
  // creeping onto ground too steep to stand on, whether or not the wheels have quite reached it
  if(slope>.45 && S.pos[1]<floor+1 && slowOnGround() && !onRunway(x,z)) return bump('slope');
  if(S.pos[1]<=floor){
    const at=attitude(S.q), vs=S.vel[1], rw=onRunway(x,z);
    if(terr<.5 && !slowOnGround()) return crash('You hit the water.','water');
    if(!S.onGround && S.airTime>.4){
      if(vs<-9) return crash('You dived into the ground.');
      if(vs<-5.5) return crash('You touched down at '+Math.round(-vs*196.85)+' feet per minute, too hard for the gear.');
      if(Math.abs(at.roll)>18*DEG) return crash('A wingtip hit the ground. Level the wings before touchdown.');
      if(at.pitch<-8*DEG) return crash('You hit nose first.');
      if(at.pitch>20*DEG) return crash('The tail hit the ground.');
    }
    if(!rw && slope>.16 && !slowOnGround()) return crash('You flew into the hillside.');
    if(!S.onGround && S.flown && S.airTime>1.5) touchdown(vs,rw);
    S.pos[1]=floor;
    if(vs<-2.2 && S.airTime>.4){ S.vel[1]=-vs*.22; S.airTime=0; }
    else if(S.vel[1]<0) S.vel[1]=0;
    if(!S.onGround){ S.onGround=true; S.w=[0,0,0]; }
    if(S.vel[1]<=0) S.airTime=0;
  } else if(S.onGround && S.pos[1]-floor<.25 && S.accY<=0 && S.vel[1]<=.35){
    S.pos[1]=floor; S.vel[1]=0;            // follow the ground while rolling
  } else {
    if(S.pos[1]-floor>.06) S.onGround=false;
    if(!S.onGround){
      S.airTime+=dt;
      if(S.airTime>2 && S.pos[1]-floor>8) S.flown=true;
    }
  }
  if(S.landing && S.onGround && !S.landing.shown && len(S.vel)<2){
    S.landing.shown=true;
    const l=S.landing;
    const title = !l.rw ? 'Down off the runway' : l.fpm<120?'Butter landing':l.fpm<300?'Smooth landing':l.fpm<600?'Firm landing':'Hard landing';
    let text='Touchdown at '+l.fpm+' ft/min'+(l.rw?', '+l.off.toFixed(1)+' m from the centreline of '+l.rw.name+'.':'.');
    if(S.ringTime!=null) text+=' Ring course time: '+fmt(S.ringTime)+'.';
    showResult(title,text,true);
  }
  if(S.landing && !S.onGround && S.pos[1]-floor>15) S.landing=null;   // took off again
}
function touchdown(vs,rw){
  const off = rw ? Math.abs(rw.axis==='z'?S.pos[0]-rw.x:S.pos[2]-rw.z) : 0;
  const fpm=Math.max(0,Math.round(-vs*196.85));
  if(!S.landing){ S.landing={fpm,off,rw,shown:false}; toast('Touchdown · '+fpm+' ft/min'); }
  sound.chirp();
}
function collide(){
  const [x,y,z]=S.pos;
  const fwd=attitude(S.q).f, right=qRot(S.q,[1,0,0]);
  // the body, the nose, and points along the whole wing, close enough together that a thin post cannot slip between
  for(const p of [S.pos, add(S.pos,mul(fwd,3)), ...[-4.8,-3.6,-2.4,-1.2,1.2,2.4,3.6,4.8].map(k=>add(S.pos,mul(right,k)))]){
    const s=insideSolid(p[0],p[1]-.8,p[2],.4);
    if(s){ const what=s.what||'building'; return slowOnGround() ? bump(what) : crash('You hit '+HIT[what]+'.','building'); }
  }
  // a banked wing can reach the ground while the wheels are still clear of it
  if(!S.onGround && S.airTime>.4){
    const up=qRot(S.q,[0,1,0]);
    for(const side of [5.4,-5.4]){
      const t=add(add(S.pos,mul(right,side)),mul(up,1.1));
      if(t[1]<surfaceHeight(t[0],t[2])-.15){ const wet=terrainHeight(t[0],t[2])<0; return crash(wet?'A wingtip caught the water.':'A wingtip hit the ground.', wet?'water':'ground'); }
    }
  }
  if(y-surfaceHeight(x,z)<26 && treesNear(x,z,9,(ch,i,o,d)=>d<ch.data[o+3]*.2+1.4 && y-1.2<ch.data[o+1]+ch.data[o+3]*.93))
    return slowOnGround() && y-surfaceHeight(x,z)<P.gearH+1.5 ? bump('tree') : crash('You clipped a tree.','tree');
}
function rings(){
  if(S.ringStart==null && len(S.vel)>3) S.ringStart=S.time;
  if(S.ring>=RINGS.length) return;
  const r=RINGS[S.ring], d=sub(S.pos,r.p), side=dot(d,r.n);
  if(S.prevSide!=null && S.prevSide<0 && side>=0 && len(sub(d,mul(r.n,side)))<r.R+2){
    S.ring++; S.prevSide=null; sound.ding();
    if(S.ring===RINGS.length){ S.ringTime=S.time-S.ringStart; toast('Course complete · '+fmt(S.ringTime)+' · now land'); }
    else toast('Ring '+S.ring+' of '+RINGS.length);
    return;
  }
  S.prevSide=side;
}
const fmt=t=>{ const d=Math.round(t*10); return Math.floor(d/600)+':'+(d%600/10).toFixed(1).padStart(4,'0'); };   // round first, so it never reads 0:60.0

/* ================= input ================= */
const keys={};
const touch={x:0,y:0,active:false,rud:0,brake:false};
const $=id=>document.getElementById(id);
let paused=true, started=false;

addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey) return;      // leave browser shortcuts such as Cmd+R alone
  if(!paused && ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
  keys[e.code]=true;
  if(e.repeat) return;
  if(e.code==='Escape'||e.code==='KeyP'){ paused&&started&&!S.crashed ? resume() : openMenu(); }
  if(e.code==='KeyC') nextCam();
  if(e.code==='KeyR' && started) start(S.mode);
  if(e.code==='KeyM') toggleMute();
  if(e.code==='KeyF') setFlaps(1);
  if(e.code==='KeyV') setFlaps(-1);
});
addEventListener('keyup',e=>{
  if(e.key==='Meta'){ for(const k in keys) keys[k]=false; }   // macOS drops other key releases while Cmd is held
  else keys[e.code]=false;
});
addEventListener('blur',()=>{ for(const k in keys) keys[k]=false; });
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden) return sound.wake();
  if(started && !paused) openMenu();
  sound.sleep();             // frames stop in the background, so nothing else would turn the engine down
});

function setFlaps(d){
  if(paused||S.crashed) return;
  const n=clamp(S.flaps+d,0,2);
  if(n!==S.flaps){ S.flaps=n; toast('Flaps '+FLAPS[n].deg+'°'); }
}
function drag(el,fn,end){
  let id=null;
  el.addEventListener('pointerdown',e=>{ e.preventDefault(); id=e.pointerId; try{el.setPointerCapture(id);}catch(_){} fn(e); });
  el.addEventListener('pointermove',e=>{ if(e.pointerId===id) fn(e); });
  const up=e=>{ if(e.pointerId!==id) return; id=null; end&&end(); };
  el.addEventListener('pointerup',up); el.addEventListener('pointercancel',up);
  el.addEventListener('lostpointercapture',up);      // the control can be hidden while a finger is still on it
}
// A browser only sends a click for the first finger down. With one on the stick, a second finger
// tapping a button gets none, so act on its release instead.
function tap(id,fn){
  const el=$(id); let finger=null, done=-1e9;
  el.addEventListener('pointerdown',e=>{ if(!e.isPrimary){ e.preventDefault(); finger=e.pointerId; } });
  el.addEventListener('pointerup',e=>{
    if(e.pointerId!==finger) return; finger=null;
    const r=el.getBoundingClientRect();
    if(e.clientX>=r.left-8 && e.clientX<=r.right+8 && e.clientY>=r.top-8 && e.clientY<=r.bottom+8){ done=performance.now(); fn(); }
  });
  el.addEventListener('pointercancel',e=>{ if(e.pointerId===finger) finger=null; });
  el.addEventListener('click',()=>{ el.blur(); if(performance.now()-done>400) fn(); });
}
drag($('stick'), e=>{
  const r=$('stick').getBoundingClientRect();
  let x=(e.clientX-r.left-r.width/2)/(r.width*.38), y=(e.clientY-r.top-r.height/2)/(r.height*.38);
  const l=Math.hypot(x,y); if(l>1){ x/=l; y/=l; }
  touch.x=x; touch.y=y; touch.active=true;
  $('knob').style.transform=`translate(${x*(r.width-64)/2}px,${y*(r.width-64)/2}px)`;
}, ()=>{ touch.x=touch.y=0; touch.active=false; $('knob').style.transform=''; });
drag($('thr'), e=>{ const r=$('thr').getBoundingClientRect(); if(!S.crashed) S.thr=clamp((r.bottom-e.clientY-8)/(r.height-16),0,1); });
function hold(id,on,off){ const el=$(id); drag(el,()=>{ el.classList.add('on'); on(); },()=>{ el.classList.remove('on'); off(); }); }
hold('rudL',()=>touch.rud=-1,()=>touch.rud=0);
hold('rudR',()=>touch.rud=1,()=>touch.rud=0);
hold('bBrake',()=>touch.brake=true,()=>touch.brake=false);
tap('bFlapD',()=>setFlaps(1));
tap('bFlapU',()=>setFlaps(-1));
if(matchMedia('(pointer: coarse)').matches) document.body.classList.add('touching');
addEventListener('touchstart',()=>document.body.classList.add('touching'),{passive:true});
document.addEventListener('gesturestart',e=>e.preventDefault());

const padsSeen=new Set();
function readControls(dt){
  const k=c=>keys[c]?1:0;
  let tp=k('ArrowDown')-k('ArrowUp'), tr=k('ArrowRight')-k('ArrowLeft'), ty=k('KeyD')-k('KeyA');
  let brake=!!(keys.KeyB||keys.Space||touch.brake);
  let thr=k('KeyW')-k('KeyS');
  const expo=v=>Math.sign(v)*Math.pow(Math.abs(v),1.5);
  let direct=false;
  if(touch.active){ tp=expo(touch.y); tr=expo(touch.x); direct=true; }
  if(touch.rud) ty=touch.rud;
  const pads=navigator.getGamepads ? [...navigator.getGamepads()].filter(p=>p) : [];
  const pad=pads.find(p=>p.mapping==='standard')||pads[0];
  // some devices report themselves as controllers with an axis stuck off centre: wait until the stick has read centred
  if(pad && Math.abs(pad.axes[0]||0)<.12 && Math.abs(pad.axes[1]||0)<.12) padsSeen.add(pad.id);
  if(pad && padsSeen.has(pad.id)){
    const std=pad.mapping==='standard';   // otherwise the other axes and buttons could be anything
    const dz=v=>Math.abs(v||0)<.12?0:v;
    if(dz(pad.axes[0])||dz(pad.axes[1])){ tr=expo(dz(pad.axes[0])); tp=expo(dz(pad.axes[1])); direct=true; }
    if(std && dz(pad.axes[3])) thr=-dz(pad.axes[3]);
    if(std && pad.buttons[4]&&pad.buttons[4].pressed) ty=-1;
    if(std && pad.buttons[5]&&pad.buttons[5].pressed) ty=1;
    if(pad.buttons[0]&&pad.buttons[0].pressed) brake=true;
  }
  const move=(c,t)=>{ const rate=direct?12:(t===0||t*c<0?6:2.6); return c+clamp(t-c,-rate*dt,rate*dt); };
  ctl.pitch=move(ctl.pitch,tp); ctl.roll=move(ctl.roll,tr); ctl.yaw=move(ctl.yaw,ty);
  if(!S.crashed) S.thr=clamp(S.thr+thr*.55*dt,0,1);
  S.brake=brake;
}

/* ================= sound ================= */
const sound={
  ac:null, muted:false,
  init(){
    if(this.ac){ this.ac.resume(); return; }
    const AC=window.AudioContext||window.webkitAudioContext; if(!AC) return;
    const ac=this.ac=new AC();
    const comp=ac.createDynamicsCompressor(); comp.threshold.value=-12; comp.ratio.value=8;
    // soft limiter after the compressor, so a close explosion saturates instead of crackling
    const pre=ac.createGain(); pre.gain.value=.5; const lim=ac.createWaveShaper(), curve=new Float32Array(2049);
    for(let i=0;i<curve.length;i++){ const x=(i/1024-1)*2, a=Math.abs(x); curve[i]=a<.7?x:Math.sign(x)*(.7+.27*Math.tanh((a-.7)/.27)); }
    lim.curve=curve; comp.connect(pre); pre.connect(lim); lim.connect(ac.destination);
    const out=this.out=ac.createGain(); out.gain.value=this.muted?0:.55; out.connect(comp);
    const lp=ac.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=420;
    this.eg=ac.createGain(); this.eg.gain.value=0; lp.connect(this.eg); this.eg.connect(out);
    this.o1=ac.createOscillator(); this.o1.type='sawtooth'; this.o1.connect(lp); this.o1.start();
    this.o2=ac.createOscillator(); this.o2.type='square'; this.o2.connect(lp); this.o2.start();
    const noise=(sec,fn)=>{ const b=ac.createBuffer(1,ac.sampleRate*sec,ac.sampleRate), d=b.getChannelData(0); for(let i=0;i<d.length;i++) d[i]=fn(i,d.length); return b; };
    this.noise=noise(4,()=>Math.random()*2-1);
    const loop=(buf,type,freq,q)=>{ const s=ac.createBufferSource(); s.buffer=buf; s.loop=true; const f=ac.createBiquadFilter(); f.type=type; f.frequency.value=freq; f.Q.value=q; const g=ac.createGain(); g.gain.value=0; s.connect(f); f.connect(g); g.connect(out); s.start(); return g; };
    this.wg=loop(this.noise,'bandpass',700,.6);
    let pop=0;
    this.fg=loop(noise(5,()=>{ if(Math.random()<.0009) pop=.4+Math.random(); pop*=.985; return (Math.random()*2-1)*(pop+.06); }),'lowpass',3200,.5);
    this.rv=ac.createConvolver(); this.rv.buffer=noise(3,(i,n)=>(Math.random()*2-1)*Math.pow(1-i/n,3.2));
    const rg=this.rg=ac.createGain(); rg.gain.value=.35; this.rv.connect(rg); rg.connect(out);
    this.hg=ac.createGain(); this.hg.gain.value=0; this.hg.connect(out);
    const horn=ac.createOscillator(); horn.type='square'; horn.frequency.value=480; horn.connect(this.hg); horn.start();
  },
  update(){
    if(!this.ac) return;
    const t=this.ac.currentTime, V=len(S.vel||[0,0,0]), live=!paused&&!S.crashed;
    const f=38+S.thr*62+V*.25;
    this.o1.frequency.setTargetAtTime(f,t,.1); this.o2.frequency.setTargetAtTime(f*.503,t,.1);
    this.eg.gain.setTargetAtTime(live?.14+S.thr*.2:0,t,S.crashed?.02:.1);
    this.wg.gain.setTargetAtTime(live?Math.min(.5,V*V/14000):0,t,.1);
    this.hg.gain.setTargetAtTime(live&&S.stall&&(S.time*5%1)<.55?.12:0,t,.01);
    const burning=S.crashed&&!menuOpen&&FX.fires.some(x=>x.fade>.1);
    this.fg.gain.setTargetAtTime(burning?.5/(1+this.dist(FX.impact)/45):0,t,.3);
  },
  dist(p){ return view.eye?len(sub(p,view.eye)):30; },
  live:new Set(),
  track(s){ this.live.add(s); s.onended=()=>this.live.delete(s); },
  // going to the background: drop the continuous sounds at once and stop the audio clock
  sleep(){
    if(!this.ac) return;
    const t=this.ac.currentTime;
    for(const g of [this.eg,this.wg,this.hg,this.fg]){ g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0,t); }
    this.ac.suspend();
  },
  wake(){ if(this.ac) this.ac.resume(); },
  // cut off crash and bump sounds that are still ringing or still on their way
  hush(){
    if(!this.ac) return;
    for(const s of this.live){ try{ s.stop(); }catch(_){} }
    this.live.clear();
    // and mute the echo until its tail has died away (building a new reverb each time piles up memory)
    const t=this.ac.currentTime, g=this.rg.gain; g.cancelScheduledValues(t); g.setValueAtTime(0,t); g.setValueAtTime(.35,t+3);
  },
  play(buf,when,dur,vol,type,f0,f1,dest){
    const ac=this.ac, s=ac.createBufferSource(), f=ac.createBiquadFilter(), g=ac.createGain();
    s.buffer=buf; f.type=type; f.frequency.setValueAtTime(f0,when); f.frequency.exponentialRampToValueAtTime(f1,when+dur);
    g.gain.setValueAtTime(0.0001,when); g.gain.exponentialRampToValueAtTime(vol,when+.012); g.gain.exponentialRampToValueAtTime(.001,when+dur);
    s.connect(f); f.connect(g); g.connect(this.out); if(dest) g.connect(dest); s.start(when,Math.random()); s.stop(when+dur+.05); this.track(s);
  },
  sweep(when,f0,f1,dur,vol){
    const ac=this.ac, o=ac.createOscillator(), g=ac.createGain();
    o.frequency.setValueAtTime(f0,when); o.frequency.exponentialRampToValueAtTime(f1,when+dur);
    g.gain.setValueAtTime(vol,when); g.gain.exponentialRampToValueAtTime(.001,when+dur);
    o.connect(g); g.connect(this.out); o.start(when); o.stop(when+dur); this.track(o);
  },
  // the sound arrives late when you are far away
  boom(p,power,water){
    if(!this.ac) return;
    const d=this.dist(p), when=this.ac.currentTime+Math.min(d/343,3), v=power*clamp(60/(30+d),.12,1.6);
    this.play(this.noise,when,.14,v*1.5,'highpass',1500,900);
    this.play(this.noise,when,2.8,v*2.2,'lowpass',1600,55,this.rv);
    this.play(this.noise,when+.06,1.3,v,'bandpass',420,110,this.rv);
    this.sweep(when,95,24,1.5,v*1.7); this.sweep(when+.02,55,19,2.2,v);
    if(water){ this.play(this.noise,when,2.2,v*1.3,'bandpass',2600,500,this.rv); this.play(this.noise,when+.7,1.6,v*.7,'highpass',1800,3000); }
  },
  clank(p,power){
    if(!this.ac) return;
    const d=this.dist(p), when=this.ac.currentTime+Math.min(d/343,2), v=power*clamp(18/(20+d),.03,.55), f=350+Math.random()*1600;
    this.play(this.noise,when,.22,v*2,'bandpass',f,f*.8,this.rv); this.sweep(when,f*.5,f*.46,.3,v*.25);
  },
  tone(freq,dur,vol,type){
    if(!this.ac) return; const t=this.ac.currentTime, o=this.ac.createOscillator(), g=this.ac.createGain();
    o.type=type||'sine'; o.frequency.value=freq; g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(.001,t+dur);
    o.connect(g); g.connect(this.out); o.start(t); o.stop(t+dur);
  },
  splash(p){ if(this.ac){ const t=this.ac.currentTime, v=.9*clamp(18/(20+this.dist(p)),.05,.55); this.play(this.noise,t,.5,v,'bandpass',2400,500,this.rv); this.play(this.noise,t+.08,.7,v*.5,'highpass',1800,3200); } },
  chirp(){ if(this.ac) this.play(this.noise,this.ac.currentTime,.25,.7,'bandpass',2200,1800); },
  ding(){ this.tone(880,.3,.3); this.tone(1320,.5,.2); }
};
// iOS can suspend audio after an interruption; the next tap or key wakes it
for(const ev of ['touchend','click','keydown']) addEventListener(ev,()=>{ if(sound.ac && !paused && sound.ac.state!=='running') sound.ac.resume(); });
function toggleMute(){
  sound.muted=!sound.muted;
  if(sound.out) sound.out.gain.value=sound.muted?0:.55;
  $('bMute').textContent=sound.muted?'Sound off':'Sound on';
}

