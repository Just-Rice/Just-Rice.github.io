/* ================= menus ================= */
let toastMsg='', toastUntil=0, menuOpen=true, resultTimer=0;
function toast(t){ toastMsg=t; toastUntil=performance.now()+2600; }
const overlay=(menu,result)=>{ $('menu').classList.toggle('hidden',!menu); $('result').classList.toggle('hidden',!result); document.body.classList.toggle('menuopen',menu||result); };
function openMenu(){
  paused=true; menuOpen=true; overlay(true,false);
  const canResume=started&&!S.crashed;
  $('bResume').classList.toggle('hidden',!canResume); $('menu').classList.toggle('paused',canResume);
}
function resume(){ paused=false; menuOpen=false; overlay(false,false); sound.init(); }
function start(mode){
  clearTimeout(resultTimer); sound.hush(); reset(mode); started=true; resume(); toastUntil=0; cam.from=null;
  if(mode==='crash') toast('Crash test · hold on');
  for(const k in keys) if(k!=='KeyR') keys[k]=false;
}
function showResult(title,msg,canContinue){
  $('rTitle').textContent=title; $('rText').textContent=msg;
  $('rCont').classList.toggle('hidden',!canContinue);
  $('result').classList.toggle('low',!canContinue);
  if(!canContinue) setTimeout(()=>{ if(S.crashed) toast(document.body.classList.contains('touching')?'Watching the wreck…':'Press R to fly again'); },1200);
  clearTimeout(resultTimer);
  resultTimer=setTimeout(()=>{ if(menuOpen) return; if(S.crashed||canContinue){ paused=true; overlay(false,true); } }, canContinue?500:5200);
}
function bindMenus(){
  document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{ b.blur(); start(b.dataset.mode); });
  $('bResume').onclick=e=>{ e.target.blur(); resume(); };
  $('bAssist').onclick=e=>{ assist=!assist; e.target.textContent='Flight assist: '+(assist?'ON':'OFF'); e.target.blur(); };
  $('bTime').onclick=e=>{ setTime(TIME===DAY?GOLD:DAY); e.target.textContent='Time: '+(TIME===DAY?'Day':'Sunset'); e.target.blur(); };
  $('rAgain').onclick=e=>{ e.target.blur(); start(S.mode); };
  $('rCont').onclick=e=>{ e.target.blur(); resume(); };
  $('rMenu').onclick=e=>{ e.target.blur(); openMenu(); };
  tap('bMenu',openMenu);
  tap('bCam',nextCam);
  tap('bMute',toggleMute);
}

/* ================= lighting presets ================= */
const DAY={sun:norm([.52,.50,.42]),sunCol:[2.75,2.55,2.25],sky:[.30,.43,.70],gnd:[.17,.15,.11],horizon:[.52,.66,.84],zenith:[.055,.18,.55],sel:[1,0],fog:1/15500,exp:.80};
const GOLD={sun:norm([.86,.17,.40]),sunCol:[4.3,2.05,.78],sky:[.23,.25,.44],gnd:[.13,.085,.065],horizon:[.88,.47,.25],zenith:[.05,.095,.31],sel:[0,1],fog:1/13500,exp:.86};
let TIME=DAY;
function setTime(t){ TIME=t; }

/* ================= camera ================= */
const cam={mode:0, names:['Chase view','Cockpit view','Tower view'], dir:[0,0,-1], up:[0,1,0], lift:0, orbit:0, from:null, a:0, target:[0,0,0]};
function nextCam(){
  cam.mode=(cam.mode+1)%3; cam.from=null; toast(cam.names[cam.mode]);
  if(cam.mode===0){ cam.dir=attitude(S.q).f; cam.up=[0,1,0]; cam.lift=null; }      // start behind the plane, not where we last were
}
// With a building or a tree at its back, the chase camera would sit inside it and lose the plane.
// Swing up and over, keeping the same distance, until there is a clear line to the aircraft.
function clearView(from,off,dt){
  const trees=[];
  if(S.onGround) treesNear(S.pos[0],S.pos[2],len(off)+6,(ch,i,o)=>{ trees.push(ch.data.subarray(o,o+4)); });
  const flat=[off[0],0,off[2]], run=len(flat), back=run>.1?mul(flat,1/run):[0,0,1], R=len(off), e0=Math.atan2(off[1],run);
  const swing=lift=>{ const e=Math.min(e0+lift,1.45); return add(mul(back,Math.cos(e)*R),[0,Math.sin(e)*R,0]); };
  const blocked=v=>{
    for(let k=1;k<=12;k++){
      const p=add(from,mul(v,k/12));
      if(insideSolid(p[0],p[1],p[2],.6)) return true;
      if(trees.some(t=>p[1]<t[1]+t[3]*.9 && Math.hypot(p[0]-t[0],p[2]-t[2])<t[3]*.22)) return true;
    }
    return false;
  };
  let need=0;
  while(need<1.4 && blocked(need?swing(need):off)) need+=.08;
  if(cam.lift==null) cam.lift=need;                                       // a fresh view starts where it should
  else cam.lift+=clamp((need-cam.lift)*(1-Math.exp(-(need>cam.lift?8:2)*dt)),-1.5*dt,3*dt);    // never a jump
  return cam.lift>.005 ? swing(cam.lift) : off;
}
// The chase view keeps the horizon level. Looking nearly straight up or down, "level" has no
// answer and used to flip the picture in one frame, so carry the last up across and roll back gently.
function chaseUp(prev,fwd,craftUp,dt){
  const flat=v=>sub(v,mul(fwd,dot(v,fwd)));
  let u=flat(prev); if(len(u)<.01) u=flat(craftUp); u=norm(u);
  const w=flat([0,1,0]);
  const weight=smooth(.2,.6,len(w))*smooth(0,.5,craftUp[1]);
  const turn=clamp(Math.atan2(dot(cross(u,w),fwd),dot(u,w))*(1-Math.exp(-8*dt*weight)),-2.6*dt,2.6*dt);
  return add(mul(u,Math.cos(turn)),mul(cross(fwd,u),Math.sin(turn)));
}
let W=0,Hh=0,DPR=1,view={vp:IDENT,eye:[0,0,0]}, scale=1;
function resize(){
  W=innerWidth; Hh=innerHeight; DPR=Math.min(devicePixelRatio||1,2);
  if(gl.isContextLost()) return;
  const g=Math.min(devicePixelRatio||1,SMALL?1.7:1.5)*scale;
  glc.width=Math.max(2,Math.round(W*g)); glc.height=Math.max(2,Math.round(Hh*g));
  hud.width=Math.round(W*DPR); hud.height=Math.round(Hh*DPR);
  makeTargets(glc.width,glc.height);
}
function startCrashCam(vel){
  const flat=[vel[0],0,vel[2]], d=len(flat)>1?norm(flat):attitude(S.q).f;
  cam.from={eye:[...view.eye],fwd:view.fwd?[...view.fwd]:[0,0,-1]};
  // stand off behind and to the side of the flight path, on the sunny side
  const base=Math.atan2(-d[0],-d[2]);
  const sunA=Math.atan2(TIME.sun[0],TIME.sun[2]);
  const pick=[base+.9,base-.9].sort((a,b)=>Math.cos(b-sunA)-Math.cos(a-sunA))[0];
  cam.a=pick; cam.target=add(FX.impact,[0,4,0]);
}
function camera(dt){
  const at=attitude(S.q); let eye,fwd,up=[0,1,0],fov=(W<Hh?74:58)*DEG;
  if(!started){
    cam.orbit+=dt*.1;
    eye=add(S.pos,[Math.sin(cam.orbit+2.4)*14,2.6,Math.cos(cam.orbit+2.4)*14]); fwd=norm(sub(add(S.pos,[0,.3,0]),eye));
    if(W>=1000){ const a=Math.atan(.46*Math.tan(fov/2)*W/Hh), c=Math.cos(a), s=Math.sin(a); fwd=[fwd[0]*c+fwd[2]*s, fwd[1], -fwd[0]*s+fwd[2]*c]; }
  } else if(S.crashed && cam.mode!==2){
    const t=FX.real;
    const cab=FX.bodies.find(b=>b.name==='cabin');
    const want=add(mul(add(FX.impact,cab?cab.p:FX.impact),.5),[0,3+smooth(.5,6,t)*5,0]);
    cam.target=add(cam.target,mul(sub(want,cam.target),1-Math.exp(-dt*1.6)));
    const a=cam.a+t*.075, dist=(20+smooth(0,6,t)*17)*(W<Hh?1.35:1);
    eye=add(FX.impact,[Math.sin(a)*dist, 6+smooth(0,6,t)*9, Math.cos(a)*dist]);
    for(let i=0;i<12;i++){ // stay clear of hills, trees and roofs
      const blocked=eye[1]<surfaceHeight(eye[0],eye[2])+3 || insideSolid(eye[0],eye[1],eye[2],2) ||
        [.35,.6,.85].some(k=>{ const p=add(cam.target,mul(sub(eye,cam.target),k)); return p[1]<surfaceHeight(p[0],p[2])+1 || insideSolid(p[0],p[1],p[2],.5) || treesNear(p[0],p[2],4,(ch,j,o)=>p[1]<ch.data[o+1]+ch.data[o+3]&&ch.data[o+6]===0); });
      if(!blocked) break; eye[1]+=4;
    }
    fwd=norm(sub(cam.target,eye));
    if(cam.from){ const k=smooth(0,.45,t); eye=add(mul(cam.from.eye,1-k),mul(eye,k)); fwd=norm(add(mul(cam.from.fwd,1-k),mul(fwd,k))); }
  } else if(cam.mode===1){
    eye=add(S.pos,qRot(S.q,[-.2,.74,.24])); fwd=qRot(S.q,norm([0,-.13,-1])); up=at.u; fov=(W<Hh?80:64)*DEG;
  } else if(cam.mode===2){
    eye=[175,AIRPORTS[0].elev+34,-40];
    for(const ap of AIRPORTS.slice(1)) if(Math.hypot(S.pos[0]-ap.x,S.pos[2]-ap.z)<Math.hypot(S.pos[0],S.pos[2])) eye=[ap.x-60,ap.elev+30,ap.z+90];
    const tg=S.crashed?add(FX.impact,[0,8,0]):S.pos, d=sub(tg,eye); fwd=norm(d); fov=clamp(2*Math.atan((S.crashed?38:16)/len(d)),5*DEG,55*DEG);
  } else {
    const k=1-Math.exp(-5*dt);
    cam.dir=norm(add(cam.dir,mul(sub(at.f,cam.dir),k)));
    const dist=W<Hh?18:14.5;
    const over=add(S.pos,[0,1.2,0]);
    eye=add(over,clearView(over,add(mul(cam.dir,-dist),[0,2.2,0]),dt));
    eye[1]=Math.max(eye[1],surfaceHeight(eye[0],eye[2])+1.5);
    fwd=norm(sub(over,eye));
    up=cam.up=chaseUp(cam.up,fwd,at.u,dt);
  }
  if(S.crashed && FX.shake>.01){
    const s=FX.shake*FX.shake*1.3*clamp(40/len(sub(FX.impact,eye)),0,1), t=FX.real*31;
    eye=add(eye,[Math.sin(t*1.9)*s,Math.sin(t*2.7+1)*s*.8,Math.sin(t*1.3+2)*s]);
    up=norm([up[0]+Math.sin(t*2.2)*s*.035,up[1],up[2]]);
  }
  return {eye,fwd,up,fov};
}

/* ================= frame ================= */
let T=0, propAng=0, shadowRT=null, TEX={}, gaugeTick=0;
function frustum(m){
  const row=i=>[m[i],m[4+i],m[8+i],m[12+i]], r3=row(3), out=[];
  for(let i=0;i<3;i++){ const r=row(i); out.push(r3.map((v,k)=>v+r[k]),r3.map((v,k)=>v-r[k])); }
  return out;
}
function visible(planes,min,max){
  for(const p of planes) if(p[0]*(p[0]>0?max[0]:min[0])+p[1]*(p[1]>0?max[1]:min[1])+p[2]*(p[2]>0?max[2]:min[2])+p[3]<0) return false;
  return true;
}
function common(p,eye,shadowMat){
  const t=TIME, fl=S.crashed&&FX.light>0?FX.light:0;
  const fp=FX.impact;
  p.use().f('uSun',t.sun).f('uSunCol',t.sunCol).f('uAmbSky',t.sky).f('uAmbGnd',t.gnd).f('uEye',eye).f('uHorizon',t.horizon).f('uZenith',t.zenith)
   .f('uFogD',t.fog).f('uTime',T).f('uFlashCol',2.8,1.15,.34).f('uFlashPos',fp[0],fp[1]+4,fp[2],fl).f('uScorch',FX.scorch).f('uScorchDir',FX.dir)
   .f('uLightSel',t.sel).t('uNoise',0,TEX.noise);
  if(shadowMat) p.m('uShadowMat',shadowMat).t('uShadow',1,shadowRT.t);
  return p;
}
function ortho(half,near,far){ return [1/half,0,0,0, 0,1/half,0,0, 0,0,-2/(far-near),0, 0,0,-(far+near)/(far-near),1]; }

const shardInst={};
function initShards(){
  const m=new Mesh(), c=[1,1,1];
  const a=[-.5,0,-.4],b=[.55,.1,-.1],d=[-.1,.4,.5],e=[.1,-.5,.15];
  m.tri(a,b,d,c); m.tri(a,e,b,c); m.tri(b,e,d,c); m.tri(a,d,e,c);
  shardInst.o=instanced(m,new Float32Array(200*16),true);
}
function updateShards(){
  const o=shardInst.o, n=Math.min(200,FX.shards.length);
  for(let i=0;i<n;i++){
    const s=FX.shards[i], x=qRot(s.q,[s.s[0],0,0]), y=qRot(s.q,[0,s.s[1]*2,0]), z=qRot(s.q,[0,0,s.s[2]]);
    o.data.set([x[0],y[0],z[0],s.p[0], x[1],y[1],z[1],s.p[1], x[2],y[2],z[2],s.p[2], s.col[0],s.col[1],s.col[2], s.heat>0?-Math.min(1,s.heat):.25],i*16);
  }
  if(n){ gl.bindBuffer(gl.ARRAY_BUFFER,o.ib); gl.bufferSubData(gl.ARRAY_BUFFER,0,o.data,0,n*16); }
  return n;
}
const bodyModel=b=>mMul(mModel(b.q,b.p),mT(mul(b.c,-1)));
const parked=[{p:[117,0,26],h:-1.45,paint:[.02,.10,.38,1]},{p:[117,0,81],h:-1.7,paint:[.02,.28,.12,1]},{p:[118,0,136],h:-1.5,paint:[.80,.38,.01,1]}];

function drawCasters(prog,propProg,treeProg,shadowVP,focus,surf,inside,nShards){
  prog.use().m('uVP',shadowVP).f('uEye',0,0,0);
  gl.bindVertexArray(Plane.vao);
  if(!S.crashed) drawAircraft(prog,mModel(S.q,S.pos),surf,propAng,null);
  else for(const b of FX.bodies) drawPart(prog,b.name,bodyModel(b));
  for(const k of parked) if(Math.hypot(k.p[0]-focus[0],k.p[2]-focus[2])<120) drawAircraft(prog,mModel(qEuler(k.h,0,0),[k.p[0],AIRPORTS[0].elev+P.gearH,k.p[2]]),null,.7,null);
  propProg.use().m('uVP',shadowVP);
  drawInst(Scene.fixtures);
  for(const h of Scene.houses) drawInst(h);
  if(nShards) drawInst(shardInst.o,nShards);
  treeProg.use().m('uVP',shadowVP).f('uFace',TIME.sun).f('uDir',1).f('uGrow',1).f('uScorch',FX.scorch).f('uTime',T).t('uTrees',0,TEX.trees);
  for(const ch of treeChunks){
    if(!ch.n||ch.max[0]<focus[0]-90||ch.min[0]>focus[0]+90||ch.max[2]<focus[2]-90||ch.min[2]>focus[2]+90) continue;
    gl.bindVertexArray(ch.vao); gl.drawArraysInstanced(gl.TRIANGLES,0,6,ch.n);
  }
}

function render(dt){
  const c=camera(dt), asp=W/Hh;
  const near=cam.mode===2&&started?6:S.crashed?1.5:2.2, far=60000;
  const proj=mPersp(c.fov,asp,near,far), vm=mLook(c.eye,c.fwd,c.up), vp=mMul(proj,vm);
  view={vp,eye:c.eye,fwd:c.fwd,fov:c.fov};
  const at=attitude(S.q);
  const surf=surfaceMatrices({roll:ctl.roll,pitch:ctl.pitch,yaw:ctl.yaw,flap:S.flapAng});
  const inside=started&&cam.mode===1&&!S.crashed;
  const nShards=S.crashed?updateShards():0;

  // ---- shadow map around the aircraft or the wreck
  const focus=S.crashed?FX.impact:S.pos;
  const half=S.crashed?38:inside?22:30;
  let lv=mLook(add(focus,mul(TIME.sun,500)),mul(TIME.sun,-1),[0,1,0]);
  const texel=2*half/SHADOW;   // snap to texels so shadows do not swim
  lv[12]=Math.round(lv[12]/texel)*texel; lv[13]=Math.round(lv[13]/texel)*texel;
  const sm=mMul(ortho(half,1,1100),lv);
  gl.bindFramebuffer(gl.FRAMEBUFFER,shadowRT.f); gl.viewport(0,0,SHADOW,SHADOW);
  gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,null);
  gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5,2);
  drawCasters(pPlaneDepth,pPropDepth,pTreeDepth,sm,focus,surf,inside,nShards);
  gl.disable(gl.POLYGON_OFFSET_FILL);

  // ---- main pass
  gl.bindFramebuffer(gl.FRAMEBUFFER,RT.msaa.f); gl.viewport(0,0,RT.msaa.w,RT.msaa.h);
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  const inv=mInv(mMul(proj,mLook([0,0,0],c.fwd,c.up)));
  gl.depthMask(false); gl.disable(gl.DEPTH_TEST);
  common(pSky,c.eye).m('uInv',inv); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES,0,3);
  gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
  const planes=frustum(vp);

  common(pTerr,c.eye,sm).m('uVP',vp).t('uHeight',2,Scene.heightTex).t('uGround',3,TEX.ground).t('uNormal',4,TEX.normal).t('uLight',5,TEX.light);
  for(const ch of Scene.chunks){
    if(!visible(planes,ch.min,ch.max)) continue;
    const dx=Math.max(ch.min[0]-c.eye[0],0,c.eye[0]-ch.max[0]), dz=Math.max(ch.min[2]-c.eye[2],0,c.eye[2]-ch.max[2]), dy=Math.max(c.eye[1]-ch.max[1],0);
    const d=Math.hypot(dx,dz,dy)*(c.fov/(58*DEG));
    const lod=Scene.lods[d<1500?0:d<3800?1:d<7500?2:3];
    pTerr.f('uChunk',ch.gx,ch.gz,6+lod.step*5);
    gl.bindVertexArray(lod.vao); gl.drawElements(gl.TRIANGLES,lod.n,gl.UNSIGNED_SHORT,0);
  }
  // water
  common(pWater,c.eye).m('uVP',vp).f('uCenter',Math.round(c.eye[0]/200)*200,Math.round(c.eye[2]/200)*200).f('uRipple',FX.ripple)
    .t('uWaves',2,TEX.waves).t('uHeight',3,Scene.heightTex).t('uLight',4,TEX.light);
  gl.bindVertexArray(Scene.water.vao); gl.drawElements(gl.TRIANGLES,Scene.water.n,gl.UNSIGNED_SHORT,0);
  // runways and apron, pulled toward the camera so they never fight the ground
  gl.enable(gl.POLYGON_OFFSET_FILL);
  common(pFlat,c.eye,sm).m('uVP',vp).f('uTint',1,1,1).f('uDecal',0);
  gl.polygonOffset(-2,-8);
  for(const r of Scene.runways){ pFlat.t('uTex',2,r.tex); gl.bindVertexArray(r.mesh.vao); gl.drawArrays(gl.TRIANGLES,0,r.mesh.n); }
  pFlat.t('uTex',2,Scene.asphalt).f('uTint',.42,.42,.43); gl.bindVertexArray(Scene.apron.vao); gl.drawArrays(gl.TRIANGLES,0,Scene.apron.n);
  gl.polygonOffset(-4,-16); pFlat.f('uDecal',1);
  for(const r of Scene.runways){ pFlat.t('uTex',2,r.num.tex); gl.bindVertexArray(r.num.mesh.vao); gl.drawArrays(gl.TRIANGLES,0,r.num.mesh.n); }
  pFlat.f('uDecal',0).f('uTint',1.9,1.25,.12); pFlat.t('uTex',2,Scene.asphalt); gl.bindVertexArray(Scene.lines.vao); gl.drawArrays(gl.TRIANGLES,0,Scene.lines.n);
  gl.disable(gl.POLYGON_OFFSET_FILL);

  // buildings
  common(pProp,c.eye,sm).m('uVP',vp).f('uEmit',0).t('uAtlas',2,TEX.atlas);
  drawInst(Scene.fixtures);
  for(const h of Scene.houses) drawInst(h);
  if(nShards) drawInst(shardInst.o,nShards);
  if(S.mode==='rings' && started) RINGS.forEach((r,i)=>{
    if(i<S.ring) return;
    const x=qRot(r.q,[r.R,0,0]), y=qRot(r.q,[0,r.R,0]), z=qRot(r.q,[0,0,r.R]);
    const col=i===S.ring?[1,.62,.03]:i===S.ring+1?[.95,.3,.02]:[.6,.2,.08];
    Scene.ring.data.set([x[0],y[0],z[0],r.p[0], x[1],y[1],z[1],r.p[1], x[2],y[2],z[2],r.p[2], col[0],col[1],col[2],0]);
    gl.bindBuffer(gl.ARRAY_BUFFER,Scene.ring.ib); gl.bufferSubData(gl.ARRAY_BUFFER,0,Scene.ring.data);
    pProp.f('uEmit',i===S.ring?.34+Math.sin(T*5)*.14:.12);   // the next ring glows
    drawInst(Scene.ring);
  });
  pProp.f('uEmit',0);

  // trees
  gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  common(pTree,c.eye,sm).m('uVP',vp).f('uDir',0).f('uFace',0,0,1).t('uTrees',2,TEX.trees).t('uTreesN',3,TEX.treesN).t('uLight',4,TEX.light);
  const zoom=Math.tan(29*DEG)/Math.tan(c.fov/2);
  for(const ch of treeChunks){
    if(!ch.n||!visible(planes,ch.min,ch.max)) continue;
    const dx=Math.max(ch.min[0]-c.eye[0],0,c.eye[0]-ch.max[0]), dz=Math.max(ch.min[2]-c.eye[2],0,c.eye[2]-ch.max[2]);
    const d=Math.hypot(dx,dz,Math.max(c.eye[1]-ch.max[1],0))/zoom;
    if(d>(SMALL?3600:5200)) continue;
    const frac=d<1100?1:d<2300?.55:.3;
    pTree.f('uGrow',d<1100?1:d<2300?1.22:1.5);
    gl.bindVertexArray(ch.vao); gl.drawArraysInstanced(gl.TRIANGLES,0,6,Math.ceil(ch.n*frac));
  }
  gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);

  // aircraft and wreckage
  common(pPlane,c.eye,sm).m('uVP',vp).t('uTex',2,TEX.plane).f('uPaint',0,0,0,0).f('uChar',0).f('uHeat',0).f('uAlpha',1);
  for(const k of parked) if(Math.hypot(k.p[0]-c.eye[0],k.p[2]-c.eye[2])<2500){ pPlane.f('uPaint',k.paint); drawAircraft(pPlane,mModel(qEuler(k.h,0,0),[k.p[0],AIRPORTS[0].elev+P.gearH,k.p[2]]),null,.7,null); }
  pPlane.f('uPaint',0,0,0,0);
  const model=mModel(S.q,S.pos);
  const fastProp=started && S.thr>.18 && !S.crashed;
  if(!paused && !S.crashed) propAng+=dt*(S.thr>.01?14+S.thr*60:0);
  const propSkip=new Set(fastProp?['prop']:[]);
  if(S.crashed){
    gl.bindVertexArray(Plane.vao);
    const heat=Math.max(.12,1-FX.t/45);
    for(const b of FX.bodies){ pPlane.f('uChar',b.char).f('uHeat',heat); drawPart(pPlane,b.name,bodyModel(b)); }
    pPlane.f('uChar',0).f('uHeat',0);
  } else if(!inside) drawAircraft(pPlane,model,surf,propAng,propSkip);

  if(inside){
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const cvp=mMul(mPersp(c.fov,asp,.08,60),vm);
    pPlane.m('uVP',cvp);
    drawAircraft(pPlane,model,surf,propAng,new Set(['cabin','tail','gearN','gearL','gearR','stab','elev','fin','rud',...(fastProp?['prop']:[])]));
    const o=Cockpit.frame, x=qRot(S.q,[1,0,0]), y=qRot(S.q,[0,1,0]), z=qRot(S.q,[0,0,1]);
    o.data.set([x[0],y[0],z[0],S.pos[0], x[1],y[1],z[1],S.pos[1], x[2],y[2],z[2],S.pos[2], 1,1,1,0]);
    gl.bindBuffer(gl.ARRAY_BUFFER,o.ib); gl.bufferSubData(gl.ARRAY_BUFFER,0,o.data);
    common(pProp,c.eye,sm).m('uVP',cvp).f('uEmit',0).t('uAtlas',2,TEX.atlas); drawInst(o);
    if(gaugeTick++%3===0){
      drawGauges({ias:len(S.vel)*KT,alt:(S.pos[1]-P.gearH)*FT,vs:S.vel[1]*196.85,pitch:at.pitch,roll:at.roll,hdg:at.hdg,rpm:S.thr*2000+700+len(S.vel)*6,flaps:FLAPS[S.flaps].deg});
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D,Cockpit.tex);
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,Cockpit.canvas); gl.generateMipmap(gl.TEXTURE_2D);
    }
    // the panel is positioned in aircraft space, so fold the aircraft transform into the view
    common(pPanel,c.eye).m('uVP',mMul(cvp,model)).t('uTex',2,Cockpit.tex);
    gl.bindVertexArray(Cockpit.panel); gl.drawArrays(gl.TRIANGLES,0,6);
  }
  if(fastProp){
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    gl.colorMask(true,true,true,false);
    const pv=inside?mMul(mPersp(c.fov,asp,.08,60),vm):vp;
    common(pDisc,c.eye).m('uVP',mMul(pv,mMul(model,mT(PROP_C)))).f('uA',inside?.10:.24).f('uAng',propAng*.37);
    gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES,0,6);
    gl.colorMask(true,true,true,true); gl.depthMask(true); gl.disable(gl.BLEND);
  }

  // ---- resolve, then soft particles against the depth buffer
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER,RT.msaa.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,RT.scene.f);
  gl.blitFramebuffer(0,0,RT.msaa.w,RT.msaa.h,0,0,RT.msaa.w,RT.msaa.h,gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT,gl.NEAREST);
  gl.bindFramebuffer(gl.FRAMEBUFFER,RT.fx.f);
  gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  cloudSprites(T,c.eye);
  FX.sprites(T);
  for(const l of Scene.lights){
    const d=Math.hypot(l[0]-c.eye[0],l[1]-c.eye[1],l[2]-c.eye[2]); if(d>5000) continue;
    const s=Math.max(l[6],d*.0045); sprite(3,l,s,s,0,l[3],l[4],l[5],TIME===GOLD?1.8:.8);
  }
  for(const ap of AIRPORTS) for(const end of [1,-1]){       // PAPI glide-path lights
    const s=end*(ap.len/2-270), side=-end*(ap.w/2+12);
    for(let i=0;i<4;i++){
      const u=side-end*i*7, p=ap.axis==='z'?[ap.x+u,ap.elev+1,ap.z+s]:[ap.x-s,ap.elev+1,ap.z+u];
      const d=sub(c.eye,p), ang=Math.atan2(d[1],Math.hypot(d[0],d[2]))/DEG, size=Math.max(1.8,len(d)*.006);
      sprite(3,p,size,size,0,...(ang>2.5+i*.333?[1,1,1]:[1,.04,.02]),2.4);
    }
  }
  { const l=Scene.lighthouse, on=Math.pow(Math.max(0,Math.sin(T*1.6)),12); sprite(3,l,10+on*60,10+on*60,0,1,.9,.55,.5+on*2); }
  if(!S.crashed && !inside){
    const L=(p,col,s,a)=>sprite(3,add(S.pos,qRot(S.q,p)),s,s,0,...col,a);
    L([-5.56,1.13,-.45],[1,.05,.03],.55,2.2); L([5.56,1.13,-.45],[.05,1,.2],.55,2.2);
    L([0,1.9,4.9],[1,.08,.04],.8,(T*1.1%1)<.09?5:.3);
    if((T%1.4)<.05||((T%1.4)>.16&&(T%1.4)<.2)){ L([-5.6,1.14,-.3],[1,1,1],2.2,3); L([5.6,1.14,-.3],[1,1,1],2.2,3); }
  }
  common(pFx,c.eye).m('uVP',vp).f('uRight',vm[0],vm[4],vm[8]).f('uUp',vm[1],vm[5],vm[9]).f('uNF',near,far)
    .t('uDepth',2,RT.scene.d).t('uBoomA',3,TEX.boomA).t('uBoomB',4,TEX.boomB).t('uBoomC',5,TEX.boomC).t('uPuff',6,TEX.puff).t('uPuffA',7,TEX.puffa).t('uFire',8,TEX.fire);
  flushSprites(c.eye);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D,null);

  // ---- bloom and tone mapping
  gl.disable(gl.BLEND); gl.bindVertexArray(null);
  let src=RT.scene;
  pDown.use();
  RT.bloom.forEach((b,i)=>{ gl.bindFramebuffer(gl.FRAMEBUFFER,b.f); gl.viewport(0,0,b.w,b.h); pDown.t('uTex',0,src.t).f('uPx',.75/src.w,.75/src.h).f('uFirst',i?0:1); gl.drawArrays(gl.TRIANGLES,0,3); src=b; });
  pUp.use(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE);
  for(let i=RT.bloom.length-2;i>=0;i--){ const b=RT.bloom[i], s=RT.bloom[i+1]; gl.bindFramebuffer(gl.FRAMEBUFFER,b.f); gl.viewport(0,0,b.w,b.h); pUp.t('uTex',0,s.t).f('uPx',1/s.w,1/s.h); gl.drawArrays(gl.TRIANGLES,0,3); }
  gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null); gl.viewport(0,0,glc.width,glc.height);
  let shock=[0,0,0,0];
  if(S.crashed && FX.real<1.4){
    const p=add(FX.impact,[0,3,0]), m=vp, cw=m[3]*p[0]+m[7]*p[1]+m[11]*p[2]+m[15];
    if(cw>1){ const sx=(m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12])/cw*.5+.5, sy=(m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13])/cw*.5+.5;
      const d=len(sub(p,c.eye)), world=Math.max(0,FX.t)*75+3, rad=world/d/(2*Math.tan(c.fov/2));
      shock=[sx,sy,rad,Math.max(0,1-FX.t/.9)]; }
  }
  pComp.use().t('uTex',0,RT.scene.t).t('uBloom',1,RT.bloom[0].t).f('uShock',shock).f('uAsp',asp).f('uExposure',TIME.exp*(S.crashed?1-.42*Math.exp(-FX.t*1.3):1))
    .f('uFlashAmt',S.crashed?Math.min(.6,FX.flash*.6):0).f('uHurt',S.crashed?Math.max(0,.28-FX.real*.25):0);
  gl.drawArrays(gl.TRIANGLES,0,3);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,null);
  gl.activeTexture(gl.TEXTURE0);
}

const pPanel=program(`in vec3 aPos; in vec2 aUV; uniform mat4 uVP; out vec2 vUV; void main(){ vUV=aUV; gl_Position=uVP*vec4(aPos,1.0); }`,
  COMMON+`in vec2 vUV; out vec4 o; uniform sampler2D uTex; void main(){ o=vec4(texture(uTex,vUV).rgb*(uAmbSky*0.9+uSunCol*0.3),1.0); }`,['aPos','aUV']);
const pDisc=program(`uniform mat4 uVP; out vec2 vP; void main(){ vec2 q=vec2(gl_VertexID==1||gl_VertexID==2||gl_VertexID==4?1.0:-1.0, gl_VertexID==2||gl_VertexID==4||gl_VertexID==5?1.0:-1.0); vP=q; gl_Position=uVP*vec4(q*1.0,-0.02,1.0); }`,
  COMMON+`in vec2 vP; out vec4 o; uniform float uA,uAng; void main(){ float r=length(vP); if(r>1.0||r<0.18) discard; float a=atan(vP.y,vP.x)+uAng; float blur=0.55+0.45*pow(abs(cos(a)),6.0);
    vec3 c=r>0.9?vec3(0.9,0.65,0.12):vec3(0.25,0.26,0.28); o=vec4(c*(uAmbSky+uSunCol*0.35),uA*blur*smoothstep(1.0,0.96,r)*(r>0.9?1.4:1.0)); }`);

/* ================= main loop ================= */
let last=performance.now(), acc=0, slow=0, fast=0;
function timeScale(t){ return t<.12?1:t<1.5?.32:t<2.6?lerp(.32,1,(t-1.5)/1.1):1; }
function frame(now){
  const raw=(now-last)/1000, dt=clamp(raw,0,.1); last=now;
  if(innerWidth!==W||innerHeight!==Hh) resize();      // phones can report the old size when they rotate
  if(!paused){
    readControls(dt);
    S.flapAng+=clamp(FLAPS[S.flaps].deg*DEG-S.flapAng,-dt*.5,dt*.5);
    acc+=dt;
    while(acc>=1/120){ step(1/120); acc-=1/120; }
  } else acc=0;
  if(!menuOpen){ T+=dt*(S.crashed?timeScale(FX.real):1); FX.update(dt*timeScale(FX.real),dt); }
  else if(!started) T+=dt;
  render(dt); drawHud(); sound.update();
  // lower the resolution if the device cannot keep up, raise it again when it can
  if(raw<.5 && document.visibilityState==='visible'){
    if(raw>1/27){ slow++; fast=0; } else if(raw<1/50){ fast++; slow=Math.max(0,slow-1); }      // leaves 30 fps low-power mode alone
    if(slow>45 && scale>.55){ scale=Math.max(.55,scale*.85); slow=0; resize(); }
    if(fast>600 && scale<1){ scale=Math.min(1,scale*1.12); fast=0; resize(); }
  }
  requestAnimationFrame(frame);
}

async function boot(){
  const load=$('load');
  const names=['ground','normal','light','plane','trees','treesN','boomA','boomB','boomC','fire','puff','puffa'];
  const [imgs,hb,fb,eb,ob,vb,ib]=await Promise.all([Promise.all(names.map(loadImg)),unz('height'),unz('forest'),unz('extra'),unz('houses'),unz('vtx'),unz('idx')]);
  const img=Object.fromEntries(names.map((n,i)=>[n,imgs[i]]));
  const hd=new Int16Array(hb);
  for(let j=0;j<=N;j++){ let v=0; for(let i=0;i<=N;i++){ v=(v+hd[j*(N+1)+i])<<16>>16; H[j*(N+1)+i]=v/16; } }
  initRings();
  TEX.ground=texture(img.ground,{srgb:true,aniso:8});
  TEX.normal=texture(img.normal,{aniso:4}); TEX.light=texture(img.light);
  TEX.plane=texture(img.plane,{srgb:true,aniso:4});
  TEX.trees=texture(img.trees,{srgb:true,maxLevel:5}); TEX.treesN=texture(img.treesN);
  for(const n of ['boomA','boomB','boomC']) TEX[n]=texture(img[n],{maxLevel:3});
  TEX.fire=texture(img.fire,{mip:false}); TEX.puff=texture(img.puff,{maxLevel:4}); TEX.puffa=texture(img.puffa,{maxLevel:4});
  TEX.noise=texture(noiseCanvasTex(),{repeat:true,aniso:4}); TEX.waves=texture(waveImage(),{repeat:true,aniso:4});
  TEX.atlas=texture(facadeAtlas(),{srgb:true,aniso:4});
  buildTerrainChunks();
  Scene.houses=buildHouses(new Int16Array(ob));
  Scene.fixtures=buildFixtures();
  for(const k of parked){      // the aeroplanes on the apron are solid too: a box for the wing, one for the body
    const top=AIRPORTS[0].elev+P.gearH+1.35;
    addSolid(k.p[0],k.p[2],k.h,5.6,1,top,null,0).what='plane';
    addSolid(k.p[0]-Math.sin(k.h)*1.2,k.p[2]+Math.cos(k.h)*1.2,k.h,.8,3.8,top,null,0).what='plane';
  }
  buildAirfields();
  buildTrees(new Uint8Array(fb),new Int16Array(eb));
  buildTreeBuffers(); buildRingMesh();
  buildPlane(vb,ib); buildCockpit();
  initParticles(); initClouds(); initShards();
  chart=document.createElement('canvas'); chart.width=chart.height=512; chart.getContext('2d').drawImage(img.ground,0,0,512,512);
  { const g=chart.getContext('2d'); g.globalCompositeOperation='destination-over';
    // water under the island on the moving map
    const im=g.getImageData(0,0,512,512); for(let j=0;j<512;j++) for(let i=0;i<512;i++){ if(H[j*(N+1)+i]<0){ const o=(j*512+i)*4; im.data[o]=36; im.data[o+1]=82; im.data[o+2]=128; } else { const o=(j*512+i)*4; for(let k=0;k<3;k++) im.data[o+k]=Math.min(255,im.data[o+k]*1.35); } } g.putImageData(im,0,0); }
  shadowRT=fbo(SHADOW,SHADOW,gl.DEPTH_COMPONENT24,gl.LINEAR);
  gl.bindTexture(gl.TEXTURE_2D,shadowRT.t);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
  resize(); addEventListener('resize',resize);
  reset('takeoff'); bindMenus();
  load.classList.add('hidden'); $('menu').classList.remove('hidden');
  window.frameOnce=()=>{ render(1/60); drawHud(); };
  window.sim={S,ctl,step,start,attitude,RINGS,FX,cam,get paused(){return paused;},set paused(v){paused=v;},setCam(m){cam.mode=m;},terrainHeight,treeChunks,solids,
    advance(sec){ for(let i=0;i<sec*60;i++){ const s=timeScale(FX.real); T+=s/60; FX.update(s/60,1/60); camera(1/60); } },
    setTime(g){ setTime(g?GOLD:DAY); }, gl};
  last=performance.now(); requestAnimationFrame(frame);
}
// phones can take the graphics away while the game is in the background; reload, from the saved copy if offline
glc.addEventListener('webglcontextlost',e=>{
  e.preventDefault(); paused=true;
  const l=$('load');
  l.innerHTML='<div class="card"><p>The graphics were interrupted.</p><button class="wide go">Reload</button></div>';
  l.querySelector('button').onclick=()=>location.reload();
  l.classList.remove('hidden');
});
glc.addEventListener('webglcontextrestored',()=>location.reload());
boot().catch(e=>{ console.error(e); $('load').classList.remove('hidden'); $('load').textContent='Could not start: '+e.message; });
