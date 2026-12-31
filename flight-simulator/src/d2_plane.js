/* ================= the aircraft ================= */
const PVS=`in vec3 aPos,aNor; in vec2 aUV; uniform mat4 uVP,uM; out vec3 vW,vN,vL; out vec2 vUV;
void main(){ vec4 w=uM*vec4(aPos*${(1/1).toFixed(1)},1.0); vW=w.xyz; vN=mat3(uM)*aNor; vL=aPos; vUV=aUV; gl_Position=uVP*w; }`;
const pPlane=program(PVS,COMMON+SHADOWFN+`
in vec3 vW,vN,vL; in vec2 vUV; out vec4 o; uniform sampler2D uTex; uniform vec4 uPaint; uniform float uChar,uHeat,uAlpha;
void main(){
  vec4 t=texture(uTex,vUV); vec3 alb=t.rgb; float m=t.a*255.0;
  float glass=1.0-smoothstep(10.0,30.0,abs(m-130.0)), metal=1.0-smoothstep(8.0,22.0,abs(m-190.0)), matte=1.0-smoothstep(8.0,20.0,abs(m-215.0));
  if(uPaint.a>0.0){ float red=clamp((alb.r-max(alb.g,alb.b)*1.6)*6.0,0.0,1.0); alb=mix(alb,uPaint.rgb*(alb.r*1.8),red); }
  vec3 V=normalize(uEye-vW); vec3 n=normalize(vN); float back=0.0;
  if(dot(n,V)<-0.12&&!gl_FrontFacing){ n=-n; back=1.0; alb=vec3(0.035,0.033,0.03); glass=0.0; metal=0.0; }
  float rough=mix(mix(0.30,0.34,metal),0.75,max(matte,back)); rough=mix(rough,0.07,glass);
  vec3 emit=vec3(0.0);
  if(uChar>0.0){
    float k=texture(uNoise,vL.xz*0.23+vL.yy*0.31).r, k2=texture(uNoise,vL.xy*0.9+vL.zz*0.7).g;
    float c=clamp(uChar*1.9-k*1.1,0.0,1.0);
    alb=mix(alb,vec3(0.014,0.012,0.011)*(0.5+k2*1.4),c); rough=mix(rough,0.8,c); glass*=1.0-c; metal*=1.0-c*0.8;
    float edge=smoothstep(0.62,0.78,texture(uNoise,vL.xz*0.8+vL.yx*0.6+vec2(uTime*0.012,0.0)).b)*c;
    emit=vec3(3.4,0.8,0.06)*edge*uHeat*(0.65+0.35*sin(uTime*9.0+k*31.0));
  }
  float sh=shadowAt(vW,n)*cloudShade(vW);
  float ndl=max(dot(n,uSun),0.0), ndv=max(dot(n,V),0.001);
  vec3 Hh=normalize(V+uSun); float ndh=max(dot(n,Hh),0.0), a2=max(pow(rough,4.0),0.0004);
  float D=a2/(3.14159*pow(ndh*ndh*(a2-1.0)+1.0,2.0));
  vec3 f0=mix(vec3(0.045),alb*1.4,metal);
  vec3 Fr=f0+(1.0-f0)*pow(1.0-max(dot(Hh,V),0.0),5.0);
  vec3 spec=min(D*Fr*0.22,vec3(8.0));
  vec3 amb=mix(uAmbGnd,uAmbSky,n.y*0.5+0.5);
  vec3 col=alb*(1.0-metal*0.85)*(uSunCol*ndl*sh+amb)+spec*uSunCol*ndl*sh;
  vec3 R=reflect(-V,n);
  vec3 env=R.y>0.0?skyBase(R):mix(uHorizon*0.5,uAmbGnd*0.9,clamp(-R.y*5.0,0.0,1.0));
  float fres=pow(1.0-ndv,5.0);
  col+=env*(f0+(1.0-f0)*fres*0.75)*(1.0-rough*0.9)*mix(1.0,1.7,glass)*(1.0-back);
  col+=alb*flashLight(vW,n)+emit;
  o=vec4(fogged(col,vW),uAlpha);
}`,['aPos','aNor','aUV']);
const pPlaneDepth=program(PVS,'out vec4 o; void main(){ o=vec4(1.0); }',['aPos','aNor','aUV']);

const Plane={parts:{},names:[]};
function buildPlane(vtxBuf,idxBuf){
  // vertex: int16 xyz (x5000), int16 part, int8 normal, uint16 uv
  const n=PLANE_INFO.nv, i16=new Int16Array(vtxBuf), i8=new Int8Array(vtxBuf), u16=new Uint16Array(vtxBuf), idx=new Uint16Array(idxBuf);
  const d=new Float32Array(n*8);
  for(let i=0;i<n;i++){
    const o=i*16, f=i*8;
    d[f]=i16[o/2]/5000; d[f+1]=i16[o/2+1]/5000; d[f+2]=i16[o/2+2]/5000;
    d[f+3]=i8[o+8]/127; d[f+4]=i8[o+9]/127; d[f+5]=i8[o+10]/127;
    d[f+6]=u16[o/2+6]/65535; d[f+7]=1-u16[o/2+7]/65535;
  }
  const vb=buffer(d), ib=buffer(idx,gl.ELEMENT_ARRAY_BUFFER);
  Plane.vao=vao([[vb,0,3,gl.FLOAT,false,32,0],[vb,1,3,gl.FLOAT,false,32,12],[vb,2,2,gl.FLOAT,false,32,24]],ib);
  for(const [name,[start,count]] of Object.entries(PLANE_INFO.ranges)){
    const lo=[1e9,1e9,1e9], hi=[-1e9,-1e9,-1e9];
    for(let k=start;k<start+count;k++) for(let a=0;a<3;a++){ const v=d[idx[k]*8+a]; if(v<lo[a])lo[a]=v; if(v>hi[a])hi[a]=v; }
    Plane.parts[name]={start,count,c:mul(add(lo,hi),.5),e:mul(sub(hi,lo),.5)};
    Plane.names.push(name);
  }
}
const mT=(p)=>[1,0,0,0, 0,1,0,0, 0,0,1,0, p[0],p[1],p[2],1];
function hinge(p0,p1,ang){ const a=norm(sub(p1,p0)); return mMul(mT(p0),mMul(mModel(qAxis(a[0],a[1],a[2],ang),[0,0,0]),mT(mul(p0,-1)))); }
const HINGE={
  ailL:[[-5.04,1.126,.229],[-2.94,1.067,.387]], ailR:[[2.94,1.067,.387],[5.04,1.126,.229]],
  flapL:[[-2.9,1.066,.398],[-.66,1.004,.398]], flapR:[[.66,1.004,.398],[2.9,1.066,.398]],
  elev:[[-1.7,.235,4.62],[1.7,.235,4.62]], rud:[[0,.24,4.37],[0,1.82,4.91]]
};
// left hinge axes are written so the axis always points +x
const PROP_C=[0,-.08,-3.2];
function surfaceMatrices(state){
  const m={};
  m.ailL=hinge(HINGE.ailL[0],HINGE.ailL[1], state.roll*.34);
  m.ailR=hinge(HINGE.ailR[0],HINGE.ailR[1],-state.roll*.34);
  m.flapL=hinge(HINGE.flapL[0],HINGE.flapL[1],state.flap);
  m.flapR=hinge(HINGE.flapR[0],HINGE.flapR[1],state.flap);
  m.elev=hinge(HINGE.elev[0],HINGE.elev[1],-state.pitch*.38);
  m.rud=hinge(HINGE.rud[0],HINGE.rud[1],state.yaw*.4);
  return m;
}
function drawPart(prog,name,model){ const p=Plane.parts[name]; prog.m('uM',model); gl.drawElements(gl.TRIANGLES,p.count,gl.UNSIGNED_SHORT,p.start*2); }
// whole aircraft; skip = set of part names
function drawAircraft(prog,model,surf,prop,skip){
  gl.bindVertexArray(Plane.vao);
  for(const name of Plane.names){
    if(skip&&skip.has(name)) continue;
    let m=model;
    if(surf&&surf[name]) m=mMul(model,surf[name]);
    if(name==='prop') m=mMul(model,hinge(PROP_C,add(PROP_C,[0,0,1]),prop));
    drawPart(prog,name,m);
  }
}

/* ================= cockpit interior ================= */
const Cockpit={};
function buildCockpit(){
  const m=new Mesh(), dark=[.035,.038,.042], trim=[.10,.10,.11], seat=[.16,.12,.09];
  const bar=(a,b,w)=>{ const d=norm(sub(b,a)), s=norm(cross(d,[0,0,1])), t=cross(d,s);
    const c=(p,i,j)=>add(p,add(mul(s,i*w),mul(t,j*w)));
    for(const [i,j,k,l] of [[-1,-1,1,-1],[1,-1,1,1],[1,1,-1,1],[-1,1,-1,-1]]) m.quad(c(a,i,j),c(a,k,l),c(b,k,l),c(b,i,j),dark); };
  for(const s of [-1,1]){
    bar([s*.60,.40,-1.02],[s*.55,.985,-.47],.028);        // windscreen post
    bar([s*.62,.30,-1.02],[s*.62,.30,.9],.035);           // sill
    bar([s*.56,.99,-.47],[s*.56,.99,.8],.035);            // roof rail
    bar([s*.62,.30,.28],[s*.56,.99,.28],.025);            // door post
    m.quad([s*.64,-.5,-1.0],[s*.64,-.5,.9],[s*.64,.30,.9],[s*.64,.30,-1.0],trim);
  }
  bar([-.56,.985,-.47],[.56,.985,-.47],.035);
  m.box(0,.405,-.83,1.24,.035,.34,dark);                   // glare shield
  m.box(0,.388,-.665,1.24,.05,.025,trim);
  m.box(0,.56,-.9,.008,.0,.0,dark);
  m.box(0,.455,-.90,.05,.06,.05,trim);                      // compass
  m.quad([-.64,-.5,-.70],[.64,-.5,-.70],[.64,-.04,-.70],[-.64,-.04,-.70],dark);
  m.quad([-.64,1.01,-.47],[-.64,1.01,.9],[.64,1.01,.9],[.64,1.01,-.47],trim);
  for(const s of [-.27,.27]) m.box(s,-.05,.55,.42,.5,.1,seat);
  const d=new Float32Array(16); affine(d,0,0,0,0,0);
  Cockpit.frame=instanced(m,d,true);
  const c=Cockpit.canvas=document.createElement('canvas'); c.width=1024; c.height=352; Cockpit.g=c.getContext('2d');
  drawGauges({ias:0,alt:0,vs:0,pitch:0,roll:0,hdg:0,rpm:0,flaps:0});
  Cockpit.tex=texture(c,{srgb:true});
  const q=[[-.62,-.04,-.695,0,1],[.62,-.04,-.695,1,1],[.62,.385,-.695,1,0],[-.62,.385,-.695,0,0]];
  const v=[]; for(const i of [0,1,2,0,2,3]) v.push(...q[i]);
  const b=buffer(new Float32Array(v));
  Cockpit.panel=vao([[b,0,3,gl.FLOAT,false,20,0],[b,1,2,gl.FLOAT,false,20,12]]);
}
function drawGauges(s){
  const g=Cockpit.g; g.fillStyle='#1b1d21'; g.fillRect(0,0,1024,352);
  const dial=(x,y,label,draw)=>{
    g.save(); g.translate(x,y);
    g.fillStyle='#35383e'; g.beginPath(); g.arc(0,0,80,0,7); g.fill();
    g.fillStyle='#0a0b0d'; g.beginPath(); g.arc(0,0,72,0,7); g.fill();
    draw();
    g.fillStyle='#9aa0a8'; g.font='bold 13px sans-serif'; g.textAlign='center'; g.fillText(label,0,34);
    g.restore();
  };
  const ticks=(n,a0,sweep,labels)=>{ g.strokeStyle='#e8e8e8'; g.fillStyle='#e8e8e8'; g.font='bold 14px sans-serif'; g.textAlign='center'; g.textBaseline='middle';
    for(let i=0;i<=n;i++){ const a=a0+sweep*i/n; g.lineWidth=2; g.beginPath(); g.moveTo(Math.sin(a)*62,-Math.cos(a)*62); g.lineTo(Math.sin(a)*70,-Math.cos(a)*70); g.stroke();
      if(labels&&labels[i]!==undefined) g.fillText(labels[i],Math.sin(a)*49,-Math.cos(a)*49); } };
  const needle=(a,len,w,col='#fff')=>{ g.strokeStyle=col; g.lineWidth=w; g.lineCap='round'; g.beginPath(); g.moveTo(-Math.sin(a)*12,Math.cos(a)*12); g.lineTo(Math.sin(a)*len,-Math.cos(a)*len); g.stroke(); g.fillStyle='#555'; g.beginPath(); g.arc(0,0,6,0,7); g.fill(); };
  dial(232,90,'AIRSPEED',()=>{
    for(const [a,b,col] of [[45,85,'#eee'],[55,130,'#2ab34a'],[130,160,'#e8c21c']]){ g.strokeStyle=col; g.lineWidth=a===45?3:6; g.beginPath(); const r=a===45?60:66; g.arc(0,0,r,a/180*5.2-1.57,b/180*5.2-1.57); g.stroke(); }
    ticks(9,0,5.2,['0','20','40','60','80','100','120','140','160','180']); needle(clamp(s.ias,0,180)/180*5.2,60,4); });
  dial(512,90,'',()=>{
    g.save(); g.beginPath(); g.arc(0,0,72,0,7); g.clip(); g.rotate(-s.roll); const off=s.pitch/DEG*2.4;
    g.fillStyle='#3d86d8'; g.fillRect(-120,-220+off,240,220); g.fillStyle='#8a5a32'; g.fillRect(-120,off,240,220);
    g.strokeStyle='#fff'; g.lineWidth=2; for(let d=-30;d<=30;d+=10){ const y=off-d*2.4, w=d?16:110; g.beginPath(); g.moveTo(-w,y); g.lineTo(w,y); g.stroke(); }
    g.restore(); g.strokeStyle='#ffd23f'; g.lineWidth=5; g.beginPath(); g.moveTo(-40,0); g.lineTo(-14,0); g.lineTo(0,9); g.lineTo(14,0); g.lineTo(40,0); g.stroke(); });
  dial(792,90,'ALTITUDE ft',()=>{ ticks(10,0,6.2832*0.9999,['0','1','2','3','4','5','6','7','8','9']); needle(s.alt/10000*6.2832,38,6); needle((s.alt%1000)/1000*6.2832,62,3); });
  dial(232,262,'VERT SPEED',()=>{ ticks(8,-4.71-0,6.2832*.75,['2','1.5','1','.5','0','.5','1','1.5','2']); needle(-1.57+clamp(s.vs,-2000,2000)/2000*2.356,60,4); });
  dial(512,262,'HEADING',()=>{ g.save(); g.rotate(-s.hdg); g.fillStyle='#e8e8e8'; g.font='bold 17px sans-serif'; g.textAlign='center'; g.textBaseline='middle';
    for(let i=0;i<12;i++){ const a=i/12*6.2832; g.save(); g.rotate(a); g.fillText(['N','3','6','E','12','15','S','21','24','W','30','33'][i],0,-54); g.restore(); } g.restore();
    g.fillStyle='#ffd23f'; g.beginPath(); g.moveTo(0,-34); g.lineTo(9,8); g.lineTo(0,2); g.lineTo(-9,8); g.fill(); });
  dial(792,262,'RPM x100',()=>{ ticks(7,-2.4,4.8,['0','5','10','15','20','25','30','35']); needle(-2.4+s.rpm/3500*4.8,60,4,'#ff8b5c'); });
  g.textAlign='center'; g.font='bold 20px sans-serif';
  g.fillStyle='#9aa0a8'; g.fillText('FLAPS',72,150); g.fillStyle='#8fd0ff'; g.font='bold 36px sans-serif'; g.fillText(s.flaps+'°',72,190);
  g.fillStyle='#25282e'; g.fillRect(900,40,96,272); g.fillStyle='#9aa0a8'; g.font='bold 14px sans-serif';
  ['COM 118.30','NAV 110.50','XPDR 1200'].forEach((t,i)=>{ g.fillStyle='#07090b'; g.fillRect(906,56+i*66,84,34); g.fillStyle='#ffa940'; g.fillText(t,948,78+i*66); });
}
