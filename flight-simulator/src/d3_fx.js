/* ================= particles: smoke, fire, explosion, sparks, lights ================= */
const PSTRIDE=16;
const pFx=program(`in vec2 aQ; in vec3 iPos; in vec4 iSize,iCol,iMisc;
uniform mat4 uVP; uniform vec3 uRight,uUp,uEye;
out vec3 vW,vR,vU,vF; out vec2 vUV; out vec4 vCol,vMisc; out float vZ,vDist,vPush; flat out int vType;
void main(){
  int type=int(iSize.w+0.5);
  vec3 view=normalize(iPos-uEye+vec3(0.0,0.0001,0.0));
  vec3 R,U,pos; vec2 q=aQ;
  if(type==4||type==6){
    U=normalize(iCol.rgb); R=normalize(cross(view,U));
    pos=iPos+R*q.x*iSize.x+U*q.y*iSize.y;
  } else {
    if(type==2){ U=normalize(vec3(0.0,1.0,0.0)-view*view.y*0.55); R=normalize(cross(view,U)); q.y+=0.46; }
    else if(type==1){ U=normalize(mix(uUp,vec3(0.0,1.0,0.0),0.65)); R=normalize(cross(view,U)); U=cross(R,view)*0.35+U*0.65; }
    else { float c=cos(iSize.z),s=sin(iSize.z); R=uRight*c+uUp*s; U=uUp*c-uRight*s; }
    pos=iPos+R*q.x*iSize.x+U*q.y*iSize.y;
  }
  vUV=aQ+0.5; if(iMisc.z>0.5) vUV.x=1.0-vUV.x;
  vR=R; vU=U; vF=-view; vW=pos; vCol=iCol; vMisc=iMisc; vType=type; vDist=distance(pos,uEye);
  vPush=type==1?iSize.x*0.22:type==2?iSize.x*0.3:0.0;
  gl_Position=uVP*vec4(pos,1.0); vZ=gl_Position.w;
}`,COMMON+`
in vec3 vW,vR,vU,vF; in vec2 vUV; in vec4 vCol,vMisc; in float vZ,vDist,vPush; flat in int vType; out vec4 o;
uniform sampler2D uDepth,uBoomA,uBoomB,uBoomC,uPuff,uPuffA,uFire; uniform vec2 uNF;
float six(vec3 A,vec3 B,vec3 L){ vec3 s=L*L; return s.x*(L.x>0.0?A.r:B.r)+s.y*(L.y>0.0?A.g:B.g)+s.z*(L.z>0.0?A.b:B.b); }
vec3 fireRamp(float e){ e=max(e-0.045,0.0)*1.047; return vec3(pow(e,1.75),pow(e,2.5)*0.45,pow(e,5.0)*0.2)*5.2; }
void main(){
  float d=texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).r;
  float zs=2.0*uNF.x*uNF.y/(uNF.y+uNF.x-(d*2.0-1.0)*(uNF.y-uNF.x));
  float softD=vType==1?5.0:vType==2?2.0:vType==3?0.6:vType==4?0.15:vType==6?0.35:vType==7?3.0:clamp(vDist*0.04,1.2,12.0);
  float fade=clamp((zs-(vZ-vPush))/softD,0.0,1.0);
  if(fade<=0.0) discard;
  vec3 L=vec3(dot(uSun,vR),dot(uSun,vU),dot(uSun,vF)); if(vMisc.z>0.5) L.x=-L.x;
  vec2 q=vUV-0.5; float r=length(q)*2.0;
  if(vType==3){ float i=exp(-r*r*7.0)+exp(-r*r*40.0)*2.0; o=vec4(vCol.rgb*i*vCol.a*fade,0.0); return; }
  if(vType==4){ float i=max(1.0-abs(q.x)*2.0,0.0)*smoothstep(0.0,0.7,vUV.y); o=vec4(fireRamp(vMisc.y)*i*vCol.a*fade,0.0); return; }
  if(vType==5){ float a=smoothstep(1.0,0.2,r)*vCol.a*fade; o=vec4(fogged(vCol.rgb*(uAmbSky+uSunCol*0.35),vW)*a,a); return; }
  if(vType==6){ float x=max(1.0-abs(q.x)*2.0,0.0), a=x*smoothstep(0.0,0.55,vUV.y)*smoothstep(1.0,0.82,vUV.y)*vCol.a*fade; o=vec4(fogged(vec3(0.82,0.89,0.95)*(uAmbSky+uSunCol*0.42),vW)*a,a); return; }   // thrown water
  if(vType==7){ float a=pow(max(1.0-r,0.0),1.4)*vCol.a*fade; o=vec4(fogged(vCol.rgb*(uAmbSky+uSunCol*0.38),vW)*a,a); return; }   // mist
  if(vType==1){
    float f=vMisc.x, f0=floor(f), f1=min(f0+1.0,63.0), t=f-f0;
    vec2 st=clamp(vec2(vUV.x,1.0-vUV.y),vec2(0.004),vec2(0.996));
    vec2 c0=(vec2(mod(f0,8.0),floor(f0/8.0))+st)/8.0, c1=(vec2(mod(f1,8.0),floor(f1/8.0))+st)/8.0;
    vec2 dx=dFdx(st)/8.0, dy=dFdy(st)/8.0;
    vec3 A=mix(textureGrad(uBoomA,c0,dx,dy).rgb,textureGrad(uBoomA,c1,dx,dy).rgb,t);
    vec3 B=mix(textureGrad(uBoomB,c0,dx,dy).rgb,textureGrad(uBoomB,c1,dx,dy).rgb,t);
    vec2 C=mix(textureGrad(uBoomC,c0,dx,dy).rg,textureGrad(uBoomC,c1,dx,dy).rg,t);
    float a=C.r*vCol.a*fade;
    float amb=(A.g+B.g+A.b+B.b)*0.25;
    vec3 col=vCol.rgb*(uSunCol*six(A,B,L)*1.15+uAmbSky*(amb*1.1+0.1)+uAmbGnd*0.3);
    vec3 emit=fireRamp(C.g)*vMisc.y*vCol.a*fade;
    if(a<0.004&&emit.r<0.01) discard;
    o=vec4(fogged(col,vW)*a+emit,a); return;
  }
  if(vType==2){
    float f=vMisc.x, f0=floor(f), f1=mod(f0+1.0,24.0), t=f-f0;
    vec2 st=clamp(vec2(vUV.x,1.0-vUV.y),vec2(0.006),vec2(0.994));
    vec2 c0=(vec2(mod(f0,8.0),floor(f0/8.0))+st)/vec2(8.0,3.0), c1=(vec2(mod(f1,8.0),floor(f1/8.0))+st)/vec2(8.0,3.0);
    vec2 C=mix(textureLod(uFire,c0,0.0).rg,textureLod(uFire,c1,0.0).rg,t);
    float a=C.r*vCol.a*fade*0.4;
    o=vec4(vec3(0.02)*a+fireRamp(min(C.g*vCol.r*1.15,1.0))*vMisc.y*vCol.a*fade,a); return;
  }
  float v=vMisc.x;
  vec2 st=clamp(vec2(vUV.x,1.0-vUV.y),vec2(0.01),vec2(0.99));
  vec3 A=texture(uPuff,vec2((v+st.x)/4.0,st.y*0.5)).rgb, B=texture(uPuff,vec2((v+st.x)/4.0,0.5+st.y*0.5)).rgb;
  float a=texture(uPuffA,vec2((v+st.x)/4.0,st.y)).r*vCol.a*fade;
  a*=smoothstep(softD*0.2,softD*2.0+vMisc.w,vDist);
  if(a<0.004) discard;
  float amb=(A.g+B.g+A.b+B.b)*0.25;
  float fwd=pow(max(dot(-vF,uSun),0.0),6.0);
  vec3 col=vCol.rgb*(uSunCol*(six(A,B,L)*1.1+fwd*0.25)+uAmbSky*(amb*0.9+0.3)+uAmbGnd*0.45+flashLight(vW,vF)*0.55);
  o=vec4(fogged(col,vW)*a,a);
}`,['aQ','iPos','iSize','iCol','iMisc']);

const PB={max:4000,data:new Float32Array(4000*PSTRIDE),sorted:new Float32Array(4000*PSTRIDE),n:0,dist:new Float32Array(4000),order:[]};
function initParticles(){
  const q=buffer(new Float32Array([-.5,-.5, .5,-.5, .5,.5, -.5,-.5, .5,.5, -.5,.5]));
  PB.buf=buffer(PB.sorted.byteLength,gl.ARRAY_BUFFER,gl.DYNAMIC_DRAW);
  PB.vao=vao([[q,0,2,gl.FLOAT,false,8,0],[PB.buf,1,3,gl.FLOAT,false,64,0,1],[PB.buf,2,4,gl.FLOAT,false,64,12,1],[PB.buf,3,4,gl.FLOAT,false,64,28,1],[PB.buf,4,4,gl.FLOAT,false,64,44,1]]);
}
// type, position, width, height, rotation, rgba, frame, k, flip, extra
function sprite(type,p,w,h,rot,r,g,b,a,frame=0,k=0,flip=0,extra=0){
  if(PB.n>=PB.max||a<=0.003) return;
  const d=PB.data, o=PB.n*PSTRIDE;
  d[o]=p[0]; d[o+1]=p[1]; d[o+2]=p[2]; d[o+3]=w; d[o+4]=h; d[o+5]=rot; d[o+6]=type;
  d[o+7]=r; d[o+8]=g; d[o+9]=b; d[o+10]=a; d[o+11]=frame; d[o+12]=k; d[o+13]=flip; d[o+14]=extra;
  PB.n++;
}
function flushSprites(eye){
  const d=PB.data, n=PB.n, order=PB.order; order.length=n;
  for(let i=0;i<n;i++){ const o=i*PSTRIDE; order[i]=i; PB.dist[i]=(d[o]-eye[0])**2+(d[o+1]-eye[1])**2+(d[o+2]-eye[2])**2; }
  order.sort((a,b)=>PB.dist[b]-PB.dist[a]);
  for(let i=0;i<n;i++){ const s=order[i]*PSTRIDE; for(let k=0;k<PSTRIDE;k++) PB.sorted[i*PSTRIDE+k]=d[s+k]; }
  gl.bindBuffer(gl.ARRAY_BUFFER,PB.buf); gl.bufferSubData(gl.ARRAY_BUFFER,0,PB.sorted,0,n*PSTRIDE);
  gl.bindVertexArray(PB.vao); gl.drawArraysInstanced(gl.TRIANGLES,0,6,n);
  PB.n=0;
}

const CLOUDS=[];
function initClouds(){
  for(let i=0;i<95;i++){
    const x=(hash(i,201)*2-1)*HALF*1.5, z=(hash(i,203)*2-1)*HALF*1.5, y=900+hash(i,207)*380, big=.6+hash(i,209)*1.1;
    const puffs=[];
    for(let k=0;k<11;k++){
      const a=hash(i,k+211)*6.283, r=Math.sqrt(hash(i,k+213))*230*big, s=(120+hash(i,k+229)*150)*big*(1-r/(600*big));
      puffs.push([Math.cos(a)*r, hash(i,k+223)*55*big+s*.14, Math.sin(a)*r*.7, s, hash(i,k+231)*.5-.25, (hash(i,k+233)*4)|0]);
    }
    CLOUDS.push({x,y,z,puffs});
  }
}
function cloudSprites(t,eye){
  for(const c of CLOUDS){
    const x=((c.x+t*4+HALF*1.5)%(HALF*3))-HALF*1.5;
    const dx=x-eye[0], dz=c.z-eye[2]; if(dx*dx+dz*dz>24000**2) continue;
    for(const p of c.puffs) sprite(0,[x+p[0],c.y+p[1],c.z+p[2]],p[3]*1.25,p[3],p[4], .92,.93,.95,.86, p[5],0,0,40);
  }
}

/* ================= the crash ================= */
const rnd=(a=1,b=0)=>b+Math.random()*(a-b);
const rndDir=()=>{ let v; do{ v=[rnd(1,-1),rnd(1,-1),rnd(1,-1)]; }while(len(v)>1||len(v)<.05); return norm(v); };
const FX={
  on:false,t:0,real:0,puffs:[],sparks:[],bodies:[],shards:[],fires:[],booms:[],
  scorch:[0,0,0,0],dir:[1,0],ripple:[0,0,-1],water:false,impact:[0,0,0],shake:0,flash:0,charred:[],houses:[],
  reset(){
    this.on=false; this.t=this.real=0; this.puffs.length=this.sparks.length=this.bodies.length=this.shards.length=this.fires.length=this.booms.length=0;
    this.scorch=[0,0,0,0]; this.ripple=[0,0,-1]; this.shake=0; this.flash=0;
    for(const [ch,o] of this.charred){ ch.data[o+6]=0; ch.data[o+7]=0; gl.bindBuffer(gl.ARRAY_BUFFER,ch.buf); gl.bufferSubData(gl.ARRAY_BUFFER,o*4,ch.data,o,TREE_F); }
    for(const [h,i] of this.houses){ h.data[i*16+15]=0; gl.bindBuffer(gl.ARRAY_BUFFER,h.ib); gl.bufferSubData(gl.ARRAY_BUFFER,i*64,h.data,i*16,16); }
    this.charred.length=this.houses.length=0;
  },
  puff(o){ if(this.puffs.length>900) this.puffs.shift(); this.puffs.push(Object.assign({age:0,life:6,s0:1,s1:6,rot:rnd(6.28),vr:rnd(.25,-.25),a:.6,col:[.1,.095,.09],drag:.6,rise:1.5,wind:1,v:[0,0,0],variant:(Math.random()*4)|0,fadeIn:.25},o)); },
  spark(p,v,life,heat){ if(this.sparks.length<900) this.sparks.push({p:[...p],v,life,age:0,heat}); },

  crash({pos,q,vel,kind}){
    this.on=true; this.t=this.real=0;
    const speed=len(vel), power=clamp(.62+speed/85,.75,1.35);
    const water=this.water=kind==='water';
    const gy=surfaceHeight(pos[0],pos[2]);
    const hit=this.impact=[pos[0], kind==='building'?pos[1]-1:gy, pos[2]];
    const flat=[vel[0],0,vel[2]], fs=len(flat);
    const dir=fs>1?mul(flat,1/fs):[0,0,-1];
    this.dir=[dir[0],dir[2]];
    this.scorch=[hit[0],hit[2],.01,1]; this.scorchR=kind==='building'?5:water?7:8.5*power;
    this.power=power; this.shake=1; this.flash=1;
    if(water) this.ripple=[hit[0],hit[2],0];

    // the airframe breaks into its parts
    const surf={};
    for(const name of Plane.names){
      const part=Plane.parts[name], off=qRot(q,part.c);
      const p=add(pos,off); p[1]=Math.max(p[1],surfaceHeight(p[0],p[2])+Math.min(part.e[1],.4)+.1);
      const out=norm(add(add(off,mul(rndDir(),1.4)),[0,.6,0]));
      const heavy=name==='cabin'?0.35:name==='nose'?0.55:1;
      let v=add(mul(vel,rnd(.42,.16)*(name==='cabin'?.6:1)), mul(out,rnd(15,5)*power*heavy));
      v[1]=Math.abs(v[1])*.6+rnd(9,3)*heavy;
      if(kind==='building'){ v[0]*=-.3; v[2]*=-.3; }
      if(water){ v=mul(v,.55); }
      const e=[Math.max(part.e[0],.08),Math.max(part.e[1],.08),Math.max(part.e[2],.08)];
      const inertia=(e[0]*e[0]+e[1]*e[1]+e[2]*e[2])/3+.05;
      this.bodies.push({name,p,q:[...q],v,w:mul(rndDir(),rnd(9,2)*heavy/(1+Math.max(...e)*.35)),e,inertia,c:part.c,rest:0,asleep:false,char:rnd(.55,.2),sunk:0,clank:0});
    }
    // small fragments of skin and structure
    const cols=[[.85,.86,.88],[.85,.86,.88],[.55,.03,.03],[.05,.07,.16],[.35,.36,.38],[.03,.03,.03]];
    for(let i=0;i<170;i++){
      const d=rndDir(); d[1]=Math.abs(d[1]);
      const v=add(mul(d,rnd(26,4)*power), mul(vel,rnd(.45,.05)));
      this.shards.push({p:add(hit,[rnd(1,-1),rnd(1.6,.3),rnd(1,-1)]),v,q:qNorm([rnd(1,-1),rnd(1,-1),rnd(1,-1),rnd(1,-1)]),w:mul(rndDir(),rnd(18,3)),
        s:[rnd(.5,.06),rnd(.05,.012),rnd(.3,.05)],col:cols[(Math.random()*cols.length)|0],heat:i%3===0?rnd(1.4,.5):0,asleep:false});
    }
    for(let i=0;i<420;i++){
      const d=rndDir(); d[1]=Math.abs(d[1])*1.2;
      this.spark(add(hit,[0,1,0]), add(mul(d,rnd(48,6)*power),mul(vel,rnd(.3))), rnd(2.2,.35), rnd(1,.55));
    }
    // fireballs: the main blast, then fuel tanks cooking off
    const at=(dx,dz,dy=0)=>{ const x=hit[0]+dx, z=hit[2]+dz; return [x,(kind==='building'?hit[1]:surfaceHeight(x,z))+dy,z]; };
    const boom=(p,size,delay,extra)=>this.booms.push(Object.assign({p,size:size*power,delay,t:0,flip:Math.random()<.5,started:false},extra));
    const k=water?.62:1;
    boom(at(dir[0]*1.5,dir[2]*1.5),2.35*k,0,{main:true});
    boom(at(rnd(5,-5),rnd(5,-5),.2),1.35*k,.12);
    boom(at(dir[0]*7+rnd(3,-3),dir[2]*7+rnd(3,-3)),1.5*k,.55);
    if(!water){ boom(at(rnd(9,-9),rnd(9,-9)),.95,1.35); boom(at(dir[0]*3+rnd(4,-4),dir[2]*3+rnd(4,-4)),1.15,3.1); }

    // black soot billowing around the fireball
    if(!water) for(let i=0;i<30;i++){
      const a=rnd(6.28), r=rnd(5,1.5);
      this.puff({p:at(Math.cos(a)*r,Math.sin(a)*r,rnd(5,.8)),v:[Math.cos(a)*rnd(7,2)+vel[0]*.06,rnd(11,3),Math.sin(a)*rnd(7,2)+vel[2]*.06],
        life:rnd(9,5),s0:rnd(3,1.5),s1:rnd(12,7),a:rnd(.75,.5),col:[.028,.025,.023],drag:.85,rise:.7,wind:1,fadeIn:rnd(1.1,.35)});
    }
    // ground dust or spray thrown out in a ring
    for(let i=0;i<54;i++){
      const a=i/54*6.283+rnd(.2), sp=rnd(30,12)*power;
      this.puff({p:at(Math.cos(a)*2,Math.sin(a)*2,.8),v:[Math.cos(a)*sp,rnd(3,.5),Math.sin(a)*sp],life:rnd(4.5,2),s0:water?1:2,s1:water?rnd(6,3):rnd(10,6),a:water?.24:.5,
        col:water?[.85,.89,.92]:[.30,.23,.15],drag:2.6,rise:-.2,wind:.4,fadeIn:.05,mist:water});
    }
    if(water){
      // a tall column and a low crown of thrown water, with soft mist hanging behind them
      const drop=(o,v,life,w,al)=>this.puffs.push({drop:true,p:o,v,age:0,life,s0:w,s1:w,a:al,col:[1,1,1],drag:.3,rise:-9.8,wind:0,rot:0,vr:0,variant:0,fadeIn:0});
      for(let i=0;i<380;i++){ const a=rnd(6.28), r=Math.pow(Math.random(),.6)*3, out=rnd(7)*r/3;
        drop(at(Math.cos(a)*r,Math.sin(a)*r,.3),[Math.cos(a)*out+vel[0]*rnd(.16),rnd(33,7)*power*(1-r/6),Math.sin(a)*out+vel[2]*rnd(.16)],rnd(3.6,1.4),rnd(.3,.09),rnd(.8,.35)); }
      for(let i=0;i<360;i++){ const a=rnd(6.28), sp=rnd(17,8)*power;
        drop(at(Math.cos(a)*2.6,Math.sin(a)*2.6,.25),[Math.cos(a)*sp+vel[0]*.08,rnd(13,5),Math.sin(a)*sp+vel[2]*.08],rnd(2,.8),rnd(.26,.08),rnd(.75,.3)); }
      for(let i=0;i<80;i++){ const a=rnd(6.28), r=rnd(3);
        this.puff({mist:true,p:at(Math.cos(a)*r,Math.sin(a)*r,.5),v:[Math.cos(a)*rnd(7),rnd(21,2)*power,Math.sin(a)*rnd(7)],life:rnd(3.6,1.7),s0:1,s1:rnd(7,3),a:rnd(.3,.14),col:[.84,.89,.94],drag:.8,rise:-4,wind:.4,fadeIn:.08}); }
    } else {
      for(let i=0;i<34;i++){ const d=rndDir(); d[1]=Math.abs(d[1]);
        this.puff({p:at(rnd(2,-2),rnd(2,-2),.5),v:add(mul(d,rnd(20,6)),[dir[0]*speed*.12,6,dir[2]*speed*.12]),life:rnd(3,1.4),s0:.8,s1:rnd(5,2.5),a:.8,col:[.16,.11,.07],drag:1.6,rise:-5,wind:.3,fadeIn:.03}); }
    }
    // lasting fires
    const hot=water?['wingL','wingR','cabin']:['cabin','nose','wingL','wingR','tail','fin'];
    for(const b of this.bodies) if(hot.includes(b.name)) this.fires.push({body:b,size:b.name==='cabin'?3.4:b.name==='nose'?2.4:1.8,born:rnd(.6,.2),life:water?rnd(14,8):1e9,phase:rnd(24),smoke:b.name==='cabin'||b.name==='nose'?1:.45,acc:0});
    const spots=water?6:16;
    for(let i=0;i<spots;i++){
      const along=rnd(16,-4), side=rnd(1,-1)*(3+Math.max(along,0)*.35);
      const p=at(dir[0]*along-dir[2]*side, dir[2]*along+dir[0]*side);
      if(kind!=='building'&&!water&&terrainHeight(p[0],p[2])<.3) continue;
      this.fires.push({p,size:rnd(2.3,.8),born:rnd(1.6,.2),life:water?rnd(12,5):rnd(90,20),phase:rnd(24),smoke:i%4===0?.6:0,acc:rnd(1)});
    }
    // scorch and bend nearby trees, blacken buildings
    treesNear(hit[0],hit[2],19*power,(ch,i,o,d)=>{
      if(Math.abs(ch.data[o+1]-hit[1])>14) return false;
      const k=1-d/(19*power); ch.data[o+6]=clamp(k*1.8,0,1); ch.data[o+7]=k*.55;
      gl.bindBuffer(gl.ARRAY_BUFFER,ch.buf); gl.bufferSubData(gl.ARRAY_BUFFER,o*4,ch.data,o,TREE_F);
      this.charred.push([ch,o]);
      if(d<11&&this.fires.length<34&&Math.random()<.5) this.fires.push({p:[ch.data[o],ch.data[o+1]+ch.data[o+3]*.3,ch.data[o+2]],size:rnd(2.6,1.4),born:rnd(2.5,.8),life:rnd(30,12),phase:rnd(24),smoke:.3,acc:0});
      return false;
    });
    for(const s of solids) if(s.house!==null && Math.hypot(s.x-hit[0],s.z-hit[2])<18){
      const h=Scene.houses[s.house], i=s.idx; h.data[i*16+15]=.85; gl.bindBuffer(gl.ARRAY_BUFFER,h.ib); gl.bufferSubData(gl.ARRAY_BUFFER,i*64,h.data,i*16,16); this.houses.push([h,i]);
    }
  },

  update(dt,realDt){
    if(!this.on){ this.drift(realDt); return; }
    this.real+=realDt; this.t+=dt; const t=this.t;
    this.shake*=Math.exp(-realDt*2.1);
    if(this.ripple[2]>=0) this.ripple[2]+=dt;
    this.scorch[2]=this.scorchR*smooth(0,.45,t); this.scorch[3]=Math.max(0,1-t/70);
    let light=2.8*Math.exp(-t*2.3);
    for(const b of this.booms){
      if(t<b.delay) continue;
      if(!b.started){ b.started=true; if(b.delay>.2){ this.shake=Math.max(this.shake,.45); this.flash=Math.max(this.flash,.35); sound.boom(b.p,.6);
        for(let i=0;i<60;i++){ const d=rndDir(); d[1]=Math.abs(d[1]); this.spark(add(b.p,[0,1.5,0]),mul(d,rnd(30,8)),rnd(1.5,.3),rnd(1,.6)); } } }
      b.t=t-b.delay; if(b.delay>.2) light+=1.4*Math.exp(-b.t*3);
    }
    this.booms=this.booms.filter(b=>b.t<7.5);
    this.flash*=Math.exp(-realDt*14);
    let firePower=0;
    for(const f of this.fires){
      const age=t-f.born; if(age<0) continue;
      if(f.body){ f.p=add(f.body.p,[0,-.3,0]); }
      const fade=smooth(0,.7,age)*(1-smooth(f.life-5,f.life,age)); f.fade=fade*(1-.45*smooth(25,80,age))*(f.body&&this.water?1-smooth(0,1,f.body.sunk):1);
      if(f.fade<=.02) continue;
      firePower+=f.size*f.fade;
      const moving=f.body&&!f.body.asleep&&len(f.body.v)>4;
      f.acc+=dt*(moving?16:f.smoke*2.6);
      while(f.acc>1){ f.acc-=1;
        const trail=moving;
        this.puff({p:add(f.p,[rnd(.5,-.5),trail?.3:f.size*1.1,rnd(.5,-.5)]),v:trail?mul(rndDir(),1.2):[rnd(.6,-.6),rnd(4.5,3),rnd(.6,-.6)],
          life:trail?rnd(3,1.8):rnd(15,9),s0:f.size*(trail?.6:.9),s1:f.size*(trail?2.6:6.5),a:(trail?.55:.62)*(f.smoke||.3+.3)*f.fade+.12,
          col:this.water?[.12,.12,.13]:[.055,.05,.048],drag:.25,rise:trail?.6:.55,wind:trail?.5:1,fadeIn:trail?.05:.9});
      }
      if(Math.random()<dt*f.size*2.2*f.fade) this.spark(add(f.p,[rnd(.8,-.8),rnd(1.5,.3),rnd(.8,-.8)]),[rnd(1.5,-1.5),rnd(7,2.5),rnd(1.5,-1.5)],rnd(2,.6),rnd(.75,.45));
    }
    light+=Math.min(2.2,firePower*.11)*(.82+.18*Math.sin(t*17)+.1*Math.sin(t*41));
    this.light=light;

    // particles
    this.drift(dt);
    for(const s of this.sparks){
      s.age+=dt; s.v[1]-=9.8*dt; const k=Math.exp(-.45*dt); s.v[0]*=k; s.v[1]*=k; s.v[2]*=k;
      for(let i=0;i<3;i++) s.p[i]+=s.v[i]*dt;
      const g=surfaceHeight(s.p[0],s.p[2]);
      if(s.p[1]<g){ if(this.water&&terrainHeight(s.p[0],s.p[2])<0){ s.age=s.life; } else { s.p[1]=g; s.v[1]=-s.v[1]*.35; s.v[0]*=.6; s.v[2]*=.6; } }
    }
    this.sparks=this.sparks.filter(s=>s.age<s.life);
    const steps=Math.max(1,Math.ceil(dt/(1/120))), h=dt/steps;
    for(let i=0;i<steps;i++) for(const b of this.bodies) this.body(b,h);
    for(const b of this.bodies){ b.char=Math.min(1,b.char+dt*.28); b.clank-=dt; }
    for(const s of this.shards){
      s.heat=Math.max(0,s.heat-dt*.16);
      if(s.asleep) continue;
      s.v[1]-=9.8*dt; const k=Math.exp(-.35*dt); s.v[0]*=k; s.v[1]*=k; s.v[2]*=k;
      for(let i=0;i<3;i++) s.p[i]+=s.v[i]*dt;
      s.q=qNorm(qMul([s.w[0]*dt/2,s.w[1]*dt/2,s.w[2]*dt/2,1],s.q));
      const wet=terrainHeight(s.p[0],s.p[2])<0, g=surfaceHeight(s.p[0],s.p[2])+.03;
      if(wet&&s.p[1]<0){ s.v=mul(s.v,Math.exp(-6*dt)); s.v[1]=Math.max(s.v[1],-.35); s.w=mul(s.w,.9); if(s.p[1]<-3) s.asleep=true; continue; }
      if(!wet&&s.p[1]<g){ s.p[1]=g; if(Math.abs(s.v[1])<2){ s.asleep=true; s.q=qAxis(0,1,0,rnd(6.28)); } else { s.v[1]=-s.v[1]*.32; s.v[0]*=.62; s.v[2]*=.62; s.w=mul(s.w,.6); } }
    }
  },

  // smoke, dust and spray
  drift(dt){
    const wind=[2.4,0,1.1];
    for(const p of this.puffs){
      p.age+=dt; const k=Math.exp(-p.drag*dt);
      for(let i=0;i<3;i++) p.v[i]=wind[i]*p.wind+(p.v[i]-wind[i]*p.wind)*k;
      p.v[1]+=p.rise*dt; if(p.rise>0) p.v[1]=Math.min(p.v[1],7);
      for(let i=0;i<3;i++) p.p[i]+=p.v[i]*dt;
      p.rot+=p.vr*dt;
      const g=surfaceHeight(p.p[0],p.p[2]); if(p.p[1]<g+.2){ if(p.drop) p.age=p.life; else { p.p[1]=g+.2; p.v[1]=Math.abs(p.v[1])*.2; } }
    }
    this.puffs=this.puffs.filter(p=>p.age<p.life);
  },
  // a small splash for wheels meeting water at taxi speed
  splash(x,z){
    for(let i=0;i<60;i++){ const a=rnd(6.28), r=rnd(2.5), sp=rnd(4,1);
      this.puffs.push({drop:true,p:[x+Math.cos(a)*r,.3,z+Math.sin(a)*r],v:[Math.cos(a)*sp,rnd(6,2),Math.sin(a)*sp],age:0,life:rnd(1.4,.6),s0:rnd(.14,.06),s1:.1,a:rnd(.7,.35),col:[1,1,1],drag:.3,rise:-9.8,wind:0,rot:0,vr:0,variant:0,fadeIn:0}); }
    for(let i=0;i<10;i++){ const a=rnd(6.28);
      this.puff({mist:true,p:[x+Math.cos(a)*2,.4,z+Math.sin(a)*2],v:[Math.cos(a)*2,rnd(3,1),Math.sin(a)*2],life:rnd(1.8,.9),s0:.6,s1:rnd(3,1.6),a:rnd(.3,.15),col:[.84,.89,.94],drag:.8,rise:-3,wind:.3,fadeIn:.08}); }
  },

  // rigid box with contact at its eight corners
  body(b,dt){
    if(b.asleep) return;
    b.v[1]-=9.81*dt;
    const air=Math.exp(-.12*dt); b.v=mul(b.v,air);
    b.p=add(b.p,mul(b.v,dt));
    b.q=qNorm(add4(b.q,qMul([b.w[0]*dt/2,b.w[1]*dt/2,b.w[2]*dt/2,0],b.q)));
    let pen=0, touching=0, wet=0;
    for(let i=0;i<8;i++){
      const r=qRot(b.q,[(i&1?1:-1)*b.e[0],(i&2?1:-1)*b.e[1],(i&4?1:-1)*b.e[2]]);
      const x=add(b.p,r), terr=terrainHeight(x[0],x[2]);
      if(terr<0){ if(x[1]<0) wet++; if(x[1]>terr) continue; }
      const g=Math.max(terr,terr<0?terr:0);
      if(x[1]>=g) continue;
      touching++; pen=Math.max(pen,g-x[1]);
      const n=terrainNormal(x[0],x[2]), vc=add(b.v,cross(b.w,r)), vn=dot(vc,n);
      if(vn>=0) continue;
      const rn=cross(r,n), j=-(1+(vn<-3?.28:0))*vn/(1+dot(rn,rn)/b.inertia);
      let imp=mul(n,j);
      const vt=sub(vc,mul(n,vn)), st=len(vt);
      if(st>.01){ const tg=mul(vt,-1/st), rt=cross(r,tg), jt=Math.min(st/(1+dot(rt,rt)/b.inertia), j*.62); imp=add(imp,mul(tg,jt)); }
      b.v=add(b.v,mul(imp,.55)); b.w=add(b.w,mul(cross(r,imp),.55/b.inertia));
      if(vn<-5&&b.clank<=0){ b.clank=.3; sound.clank(x,Math.min(1,-vn/15));
        this.puff({p:[x[0],g+.3,x[2]],v:[rnd(2,-2),rnd(3,1),rnd(2,-2)],life:rnd(2.5,1),s0:.6,s1:rnd(4,2),a:.45,col:[.28,.22,.15],drag:1.8,rise:-.3,fadeIn:.04}); }
    }
    if(pen>0){ b.p[1]+=Math.min(pen,.25); b.w=mul(b.w,Math.exp(-1.6*dt)); b.v=mul(b.v,Math.exp(-.7*dt)); }
    if(wet){
      // float for a while, then take on water and sink
      b.sunk+=dt*.07;
      const lift=(wet/8)*(16-clamp(b.sunk-.25,0,1)*7.4);
      b.v[1]+=lift*dt; b.v=mul(b.v,Math.exp(-2.6*dt*wet/8)); b.w=mul(b.w,Math.exp(-2*dt*wet/8));
      if(b.p[1]<-5) b.asleep=true;
    }
    const s=insideSolid(b.p[0],b.p[1],b.p[2],.2);
    if(s){
      const dx=b.p[0]-s.x, dz=b.p[2]-s.z, u=dx*s.c+dz*s.s, v=-dx*s.s+dz*s.c;
      const top=s.top-b.p[1], pu=s.hw+.2-Math.abs(u), pv=s.hd+.2-Math.abs(v);
      if(top<Math.min(pu,pv)){ b.p[1]=s.top+.2; b.v[1]=Math.abs(b.v[1])*.3; b.v[0]*=.8; b.v[2]*=.8; }
      else { const n=pu<pv?[Math.sign(u)*s.c,0,Math.sign(u)*s.s]:[-Math.sign(v)*s.s,0,Math.sign(v)*s.c]; const vn=dot(b.v,n); b.p=add(b.p,mul(n,Math.min(pu,pv))); if(vn<0) b.v=sub(b.v,mul(n,1.35*vn)); }
    }
    if(touching && len(b.v)<.7 && len(b.w)<.9) b.rest+=dt; else b.rest=0;
    if(b.rest>.45) b.asleep=true;
  },

  sprites(t){
    for(const b of this.booms){
      if(!b.started) continue;
      const a=b.t, f=Math.min(63,a<.75?a*24:18+(a-.75)*12);
      const fade=1-smooth(4.2,7.4,a), grow=(1+Math.max(0,a-3.5)*.07)*smooth(-.05,.12,a);
      const w=13*b.size*grow, h=15.4*b.size*grow, gray=.025+smooth(1.5,6,a)*.05;
      sprite(1,[b.p[0],b.p[1]+h*.5-1.3+Math.max(0,a-3)*1.6,b.p[2]],w,h,0, gray,gray*.95,gray*.9,fade, f, 1.05-smooth(.7,1.9,a)*.8, b.flip?1:0);
      if(a<1.2) sprite(3,add(b.p,[0,3*b.size,0]),30*b.size,30*b.size,0, 1,.45,.1, Math.exp(-a*6)*.8);
    }
    for(const f of this.fires){
      if(!f.p||!(f.fade>.02)||this.t<f.born) continue;
      const w=f.size*1.15, h=f.size*2.3*(.85+.15*Math.sin(this.t*5+f.phase));
      const fr=(this.t*20+f.phase)%24;
      sprite(2,[f.p[0],f.p[1]-.25,f.p[2]],w,h,0, 1,1,1,f.fade, fr,1.05, f.phase>12?1:0);
      sprite(2,[f.p[0]+f.size*.28,f.p[1]-.3,f.p[2]-f.size*.15],w*.7,h*.66,0, .92,1,1,f.fade*.9, (fr+11)%24,1, f.phase>12?0:1);
      sprite(3,[f.p[0],f.p[1]+f.size*.6,f.p[2]],f.size*5,f.size*5,0, 1,.42,.08,.16*f.fade);
    }
    for(const p of this.puffs){
      const k=p.age/p.life;
      if(p.drop){ const v=len(p.v)||1; sprite(6,p.p,p.s0,Math.max(p.s0*1.6,v*.075),0,p.v[0]/v,p.v[1]/v,p.v[2]/v,p.a*(1-k*k)); continue; }
      const s=lerp(p.s0,p.s1,1-Math.pow(1-k,1.8)), a=p.a*smooth(0,p.fadeIn,p.age)*(1-smooth(.45,1,k));
      sprite(p.mist?7:0,p.p,s,s,p.rot,...p.col,a,p.variant);
    }
    for(const s of this.sparks){
      const v=len(s.v), l=Math.max(.14,v*.035), k=1-s.age/s.life;
      sprite(4,s.p,.09,l,0, s.v[0]/(v||1),s.v[1]/(v||1),s.v[2]/(v||1), Math.min(1,k*2), 0, s.heat*(.5+.5*k));
    }
  }
};
function add4(a,b){ return [a[0]+b[0],a[1]+b[1],a[2]+b[2],a[3]+b[3]]; }
