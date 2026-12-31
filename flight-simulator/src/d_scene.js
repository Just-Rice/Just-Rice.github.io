/* ================= procedural textures ================= */
function noiseCanvasTex(){
  const S=256, c=document.createElement('canvas'); c.width=c.height=S; const g=c.getContext('2d'), im=g.createImageData(S,S);
  const oct=(x,y,f,seed)=>{ const X=x*f/S, Y=y*f/S, i=X|0, j=Y|0, fx=X-i, fy=Y-j, u=fx*fx*(3-2*fx), v=fy*fy*(3-2*fy);
    const h=(a,b)=>hash((a%f)+seed,(b%f)+seed*7);
    return lerp(lerp(h(i,j),h(i+1,j),u),lerp(h(i,j+1),h(i+1,j+1),u),v); };
  for(let y=0;y<S;y++) for(let x=0;x<S;x++){
    const o=(y*S+x)*4;
    for(let k=0;k<4;k++){ let s=0,a=.5,f=[8,16,32,12][k]; for(let q=0;q<4;q++){ s+=a*oct(x,y,f,k*31+q*5+3); a*=.55; f*=2; } im.data[o+k]=clamp((s/.99-.5)*1.5+.5,0,1)*255; }
  }
  g.putImageData(im,0,0); return im;
}
function waveImage(){
  const S=256, c=document.createElement('canvas'); c.width=c.height=S; const g=c.getContext('2d'), im=g.createImageData(S,S);
  const W=[]; for(let i=0;i<34;i++){ const kx=Math.round((hash(i,61)*2-1)*(3+i*.5)), ky=Math.round((hash(i,63)*2-1)*(3+i*.5))||1; W.push([kx,ky,hash(i,65)*6.283,1/Math.pow(Math.hypot(kx,ky),.9)]); }
  for(let y=0;y<S;y++) for(let x=0;x<S;x++){
    let gx=0,gy=0; for(const [kx,ky,ph,a] of W){ const co=Math.cos((kx*x+ky*y)/S*6.28318+ph)*a; gx+=co*kx; gy+=co*ky; }
    const o=(y*S+x)*4; im.data[o]=clamp(gx*.09+.5,0,1)*255; im.data[o+1]=clamp(gy*.09+.5,0,1)*255; im.data[o+2]=255; im.data[o+3]=255;
  }
  return im;
}
function facadeAtlas(){
  // 4 cells: 0 house wall, 1 roof tiles, 2 corrugated metal, 3 office wall.  alpha 0 marks glass
  const c=document.createElement('canvas'); c.width=c.height=512; const g=c.getContext('2d');
  const speckle=(x0,y0,n,a)=>{ for(let i=0;i<n;i++){ g.fillStyle=hash(i,x0+y0)<.5?`rgba(0,0,0,${a})`:`rgba(255,255,255,${a})`; g.fillRect(x0+hash(i,91+x0)*254,y0+hash(i,93+y0)*254,2,2); } };
  const glass=(x,y,w,h)=>{ g.fillStyle='#f4f4f2'; g.fillRect(x-5,y-5,w+10,h+10); g.fillStyle='#2b3844'; g.fillRect(x,y,w,h); g.fillStyle='#f4f4f2'; g.fillRect(x+w/2-2,y,4,h); };
  g.fillStyle='#e8e6e2'; g.fillRect(0,0,256,256); speckle(0,0,2600,.07);
  for(const x of [28,104,180]) glass(x,48,48,58);
  glass(28,154,48,58); glass(180,154,48,58); g.fillStyle='#5a3b2b'; g.fillRect(106,146,44,110);
  g.fillStyle='rgba(0,0,0,.18)'; g.fillRect(0,236,256,20);
  g.fillStyle='#d8d8d8'; g.fillRect(256,0,256,256);
  for(let r=0;r<12;r++) for(let k=0;k<14;k++){ const x=256+k*20+(r%2)*10, y=r*22; g.fillStyle=`rgb(${200+hash(r,k)*55|0},${200+hash(r,k)*55|0},${200+hash(r,k)*55|0})`; g.fillRect(x,y,18,20); g.fillStyle='rgba(0,0,0,.35)'; g.fillRect(x,y+19,18,3); }
  g.fillStyle='#d5d7da'; g.fillRect(0,256,256,256); for(let x=0;x<256;x+=16){ g.fillStyle='rgba(0,0,0,.22)'; g.fillRect(x,256,5,256); g.fillStyle='rgba(255,255,255,.35)'; g.fillRect(x+7,256,3,256); } speckle(0,256,900,.1);
  g.fillStyle='#dcdad4'; g.fillRect(256,256,256,256); speckle(256,256,1500,.07);
  for(let r=0;r<4;r++) for(let k=0;k<5;k++) glass(270+k*49,272+r*62,30,38);
  const im=g.getImageData(0,0,512,512), d=im.data;
  for(let i=0;i<d.length;i+=4) if(d[i]===43&&d[i+1]===56&&d[i+2]===68) d[i+3]=0;
  return im;
}

/* ================= mesh builder for scenery: pos3 nor3 uv2 col3 ================= */
class Mesh{
  constructor(){ this.d=[]; this.n=0; }
  v(p,nr,uv,c){ this.d.push(p[0],p[1],p[2],nr[0],nr[1],nr[2],uv[0],uv[1],c[0],c[1],c[2]); this.n++; }
  tri(a,b,c,col,ua=[.95,.95],ub=ua,uc=ua){ const n=norm(cross(sub(b,a),sub(c,a))); this.v(a,n,ua,col); this.v(b,n,ub,col); this.v(c,n,uc,col); }
  // quad a,b,c,d anticlockwise; uv rect in atlas units [u0,v0,u1,v1] with a bottom-left
  quad(a,b,c,d,col,r){ const u=r?[[r[0],r[3]],[r[2],r[3]],[r[2],r[1]],[r[0],r[1]]]:[[.98,.98],[.98,.98],[.98,.98],[.98,.98]];
    this.tri(a,b,c,col,u[0],u[1],u[2]); this.tri(a,c,d,col,u[0],u[2],u[3]); }
  box(cx,cy,cz,sx,sy,sz,col,r,top){
    const p=(i,j,k)=>[cx+i*sx/2,cy+j*sy/2,cz+k*sz/2];
    this.quad(p(-1,-1,1),p(1,-1,1),p(1,1,1),p(-1,1,1),col,r);
    this.quad(p(1,-1,-1),p(-1,-1,-1),p(-1,1,-1),p(1,1,-1),col,r);
    this.quad(p(1,-1,1),p(1,-1,-1),p(1,1,-1),p(1,1,1),col,r);
    this.quad(p(-1,-1,-1),p(-1,-1,1),p(-1,1,1),p(-1,1,-1),col,r);
    this.quad(p(-1,1,1),p(1,1,1),p(1,1,-1),p(-1,1,-1),top||col);
    this.quad(p(-1,-1,-1),p(1,-1,-1),p(1,-1,1),p(-1,-1,1),col);
  }
  cyl(x,y,z,r0,r1,h,col,seg=12){
    for(let i=0;i<seg;i++){ const a=i/seg*6.2832,b=(i+1)/seg*6.2832, p=(t,r,yy)=>[x+Math.cos(t)*r,yy,z-Math.sin(t)*r];
      this.quad(p(a,r0,y),p(b,r0,y),p(b,r1,y+h),p(a,r1,y+h),col);
      this.tri([x,y+h,z],p(a,r1,y+h),p(b,r1,y+h),col); }
  }
}

/* ================= programs ================= */
const PROPVS=`in vec3 aPos,aNor; in vec2 aUV; in vec3 aCol; in vec4 i0,i1,i2,iData;
uniform mat4 uVP; out vec3 vW,vN,vC; out vec2 vUV; out vec4 vD; out vec3 vL;
void main(){
  vec4 p=vec4(aPos,1.0); vW=vec3(dot(i0,p),dot(i1,p),dot(i2,p));
  vN=vec3(dot(i0.xyz,aNor),dot(i1.xyz,aNor),dot(i2.xyz,aNor)); vC=aCol; vUV=aUV; vD=iData; vL=aPos;
  gl_Position=uVP*vec4(vW,1.0);
}`;
const PROP_ATTR=['aPos','aNor','aUV','aCol','i0','i1','i2','iData'];
const pProp=program(PROPVS,COMMON+SHADOWFN+`
in vec3 vW,vN,vC; in vec2 vUV; in vec4 vD; in vec3 vL; out vec4 o; uniform sampler2D uAtlas; uniform float uEmit;
void main(){
  vec3 V=normalize(uEye-vW); vec3 n=normalize(vN); if(dot(n,V)<0.0) n=-n;
  vec4 t=texture(uAtlas,vUV); vec3 alb=t.rgb*vC*vD.rgb; vec3 emit=vec3(0.0);
  float glass=1.0-smoothstep(0.1,0.9,t.a);
  if(vD.a>0.0){ float k=texture(uNoise,vL.xz*0.11+vL.yy*0.13).r; alb=mix(alb,vec3(0.012),clamp(vD.a*(1.5-k),0.0,0.95)); glass*=1.0-vD.a; }
  if(vD.a<0.0) emit=vec3(4.0,1.1,0.15)*(-vD.a)*texture(uNoise,vL.xy*1.3+vL.zz).g*1.8;
  float sh=shadowAt(vW,n)*cloudShade(vW);
  vec3 col=alb*(uSunCol*max(dot(n,uSun),0.0)*sh+mix(uAmbGnd,uAmbSky,n.y*0.5+0.5)+flashLight(vW,n));
  if(glass>0.0){ vec3 R=reflect(-V,n); col=mix(col,vec3(0.01,0.014,0.02)+skyBase(vec3(R.x,abs(R.y),R.z))*0.35+uSunCol*pow(max(dot(R,uSun),0.0),80.0)*sh,glass); }
  col+=emit+vC*vD.rgb*uEmit;
  o=vec4(fogged(col,vW),1.0);
}`,PROP_ATTR);
const pPropDepth=program(PROPVS,'out vec4 o; void main(){ o=vec4(1.0); }',PROP_ATTR);

const TREEVS=`in vec2 aQ; in vec4 iPos,iInfo; uniform mat4 uVP; uniform vec3 uEye,uFace; uniform vec4 uScorch; uniform float uDir,uGrow,uTime;
out vec3 vW,vRight,vUp,vFwd; out vec2 vUV; out vec4 vI;
void main(){
  vec3 base=iPos.xyz; float size=iPos.w*uGrow;
  vec3 to=uDir>0.5?uFace:uEye-base;
  vec3 fwd=normalize(vec3(to.x,0.0,to.z)+vec3(0.0001,0.0,0.0));
  vec3 right=vec3(fwd.z,0.0,-fwd.x);
  float tilt=uDir>0.5?0.0:clamp(to.y/length(to),0.0,1.0)*0.75;
  vec3 up=normalize(vec3(0.0,1.0,0.0)-fwd*tilt);
  if(iInfo.w>0.0){ vec2 away=normalize(base.xz-uScorch.xy+vec2(0.001)); up=normalize(up+vec3(away.x,0.0,away.y)*iInfo.w); size*=1.0-iInfo.z*0.18; }
  float sway=sin(uTime*1.3+base.x*0.21+base.z*0.17)*0.006*aQ.y*aQ.y;
  vW=base+right*((aQ.x+sway)*size*0.68)+up*(aQ.y*size);
  vUV=vec2((aQ.x+0.5+iInfo.x)/4.0,1.0-aQ.y); vRight=right; vUp=up; vFwd=fwd; vI=iInfo;
  gl_Position=uVP*vec4(vW,1.0);
}`;
const pTree=program(TREEVS,COMMON+SHADOWFN+`
in vec3 vW,vRight,vUp,vFwd; in vec2 vUV; in vec4 vI; out vec4 o; uniform sampler2D uTrees,uTreesN,uLight; uniform vec2 uLightSel;
void main(){
  vec4 t=texture(uTrees,vUV,-0.4);
  float a=clamp((t.a-0.42)/max(fwidth(t.a),0.03)+0.5,0.0,1.0); if(a<0.05) discard;
  vec3 nm=texture(uTreesN,vUV).rgb*2.0-1.0;
  vec3 n=normalize(vRight*nm.x+vUp*nm.y+vFwd*max(nm.z,0.1));
  vec3 alb=t.rgb*(0.78+vI.y*0.45)*vec3(1.0+vI.y*0.2,1.0,0.95);
  vec3 emit=vec3(0.0);
  if(vI.z>0.0){ float k=texture(uNoise,vUV*vec2(23.0,11.0)).g; alb=mix(alb,vec3(0.008),clamp(vI.z*1.4-k*0.3,0.0,0.96));
    emit=vec3(3.0,0.7,0.06)*smoothstep(0.66,0.8,texture(uNoise,vUV*vec2(31.0,13.0)+vec2(0.0,uTime*0.03)).b)*uScorch.w*vI.z; }
  vec2 g=(vW.xz+10000.0)/20000.0;
  float sh=dot(textureLod(uLight,g,0.0).rg,uLightSel)*cloudShade(vW)*shadowAt(vW,vFwd*2.0+uSun*2.0);
  vec3 V=normalize(uEye-vW);
  float dif=max(dot(n,uSun)*0.75+0.25,0.0), thru=pow(max(dot(-V,uSun),0.0),4.0)*0.6;
  vec3 col=alb*(uSunCol*(dif+thru)*sh+mix(uAmbGnd,uAmbSky,n.y*0.5+0.5)+flashLight(vW,n))+emit;
  o=vec4(fogged(col,vW),a);
}`,['aQ','iPos','iInfo']);
const pTreeDepth=program(TREEVS,'in vec2 vUV; out vec4 o; uniform sampler2D uTrees; void main(){ if(texture(uTrees,vUV).a<0.45) discard; o=vec4(1.0); }',['aQ','iPos','iInfo']);

const pTerr=program(`in vec3 aP; uniform mat4 uVP; uniform vec3 uChunk; uniform sampler2D uHeight; out vec3 vW;
void main(){
  ivec2 g=ivec2(uChunk.xy+aP.xy);
  float h=texelFetch(uHeight,g,0).r-aP.z*uChunk.z;
  vW=vec3(-10000.0+float(g.x)*${CELL.toFixed(6)},h,-10000.0+float(g.y)*${CELL.toFixed(6)});
  gl_Position=uVP*vec4(vW,1.0);
}`,COMMON+SHADOWFN+`
in vec3 vW; out vec4 o; uniform sampler2D uGround,uNormal,uLight; uniform vec2 uLightSel;
void main(){
  vec2 uv=(vW.xz+10000.0)/20000.0;
  vec3 alb=texture(uGround,uv).rgb;
  vec2 ne=texture(uNormal,uv).rg*2.0-1.0;
  vec3 n=vec3(ne.x,sqrt(max(1.0-dot(ne,ne),0.04)),ne.y);
  vec3 lm=texture(uLight,uv).rgb;
  float dist=length(vW-uEye), steep=1.0-n.y;
  float f1=clamp(1.0-dist/420.0,0.0,1.0), f2=clamp(1.0-dist/3200.0,0.0,1.0);
  float a=texture(uNoise,vW.xz/3.7).r, a2=texture(uNoise,vW.xz/0.93).g, b=texture(uNoise,vW.xz/29.0).g, c=texture(uNoise,vW.xz/230.0).b;
  alb*=1.0+((a-0.5)*0.62+(a2-0.5)*0.38)*f1+(b-0.5)*0.42*f2+(c-0.5)*0.26;
  alb*=mix(vec3(1.0),vec3(1.12,1.02,0.8),(texture(uNoise,vW.xz/13.0).r-0.5)*f1*1.6);
  vec2 p=vW.xz/41.0; float e=1.0/256.0;
  vec2 gr=vec2(texture(uNoise,p+vec2(e,0.0)).a-texture(uNoise,p-vec2(e,0.0)).a,texture(uNoise,p+vec2(0.0,e)).a-texture(uNoise,p-vec2(0.0,e)).a);
  n=normalize(n-vec3(gr.x,0.0,gr.y)*(0.8+steep*10.0)*f2);
  vec3 emit=vec3(0.0); scorch(alb,emit,vW);
  float sh=dot(lm.rg,uLightSel)*cloudShade(vW)*shadowAt(vW,n);
  vec3 amb=mix(uAmbGnd,uAmbSky,n.y*0.5+0.5)*mix(0.3,1.0,lm.b);
  vec3 col=alb*(uSunCol*max(dot(n,uSun),0.0)*sh+amb+flashLight(vW,n))+emit;
  o=vec4(fogged(col,vW),1.0);
}`,['aP']);

const pFlat=program(`in vec3 aPos; in vec2 aUV; uniform mat4 uVP; out vec3 vW; out vec2 vUV; void main(){ vW=aPos; vUV=aUV; gl_Position=uVP*vec4(aPos,1.0); }`,
COMMON+SHADOWFN+`
in vec3 vW; in vec2 vUV; out vec4 o; uniform sampler2D uTex,uLight; uniform vec2 uLightSel; uniform vec3 uTint; uniform float uDecal;
void main(){
  vec4 t=texture(uTex,vUV); if(uDecal>0.5){ if(t.a<0.5) discard; t.rgb=vec3(0.72,0.72,0.67); }   // runway numbers
  vec3 alb=t.rgb*uTint; vec3 emit=vec3(0.0);
  alb*=1.0+(texture(uNoise,vW.xz/1.9).g-0.5)*0.3*clamp(1.0-length(vW-uEye)/250.0,0.0,1.0);
  scorch(alb,emit,vW);
  vec3 n=vec3(0.0,1.0,0.0);
  float sh=cloudShade(vW)*shadowAt(vW,n);
  vec3 col=alb*(uSunCol*uSun.y*sh+uAmbSky+flashLight(vW,n))+emit;
  vec3 V=normalize(uEye-vW), R=reflect(-V,n);
  col+=skyBase(R)*pow(1.0-V.y,5.0)*0.22;
  o=vec4(fogged(col,vW),1.0);
}`,['aPos','aUV']);

const pWater=program(`in vec2 aP; uniform mat4 uVP; uniform vec2 uCenter; out vec3 vW; void main(){ vW=vec3(aP.x+uCenter.x,0.0,aP.y+uCenter.y); gl_Position=uVP*vec4(vW,1.0); }`,
COMMON+`
in vec3 vW; out vec4 o; uniform sampler2D uWaves,uHeight,uLight; uniform vec2 uLightSel; uniform vec3 uRipple;
void main(){
  vec2 p=vW.xz; vec2 uv=(p+10000.0)/20000.0;
  bool inside=all(greaterThan(uv,vec2(0.0)))&&all(lessThan(uv,vec2(1.0)));
  float h=inside?textureLod(uHeight,((p+10000.0)/${CELL.toFixed(6)}+0.5)/513.0,0.0).r:-45.0;
  float depth=max(-h,0.0), d=length(uEye-vW);
  vec2 w1=texture(uWaves,p/73.0+uTime*vec2(0.016,0.010)).rg*2.0-1.0;
  vec2 w2=texture(uWaves,p/19.0-uTime*vec2(0.022,0.033)).rg*2.0-1.0;
  vec2 w3=texture(uWaves,p/331.0+uTime*vec2(-0.004,0.004)).rg*2.0-1.0;
  vec2 s=w1*0.11+w2*0.09*clamp(1.0-d/1800.0,0.0,1.0)+w3*0.10;
  float foam=0.0;
  if(uRipple.z>=0.0){
    vec2 q=p-uRipple.xy; float r=length(q), t=uRipple.z, front=t*11.0;
    float a=sin((r-front)*1.3)*exp(-abs(r-front)*0.16)*exp(-t*0.22);
    s+=q/max(r,0.1)*a*0.55*step(r,front+4.0);
    foam=smoothstep(0.5,0.8,texture(uNoise,p/7.0).r+exp(-r*0.11)*exp(-t*0.06)*0.75-0.28)*exp(-r*0.07)*min(t*2.0,1.0);
  }
  vec3 n=normalize(vec3(s.x,1.0,s.y));
  vec3 V=(uEye-vW)/d; vec3 R=reflect(-V,n); R.y=abs(R.y);
  float F=0.02+0.98*pow(1.0-max(dot(n,V),0.0),5.0);
  float sh=(inside?dot(textureLod(uLight,uv,0.0).rg,uLightSel):1.0)*cloudShade(vW);
  vec3 body=mix(vec3(0.004,0.028,0.050),vec3(0.012,0.14,0.155),exp(-depth*0.13));
  body=mix(body,vec3(0.20,0.19,0.11),exp(-depth*0.9));
  body*=uAmbSky*1.1+uSunCol*(0.18+0.18*sh);
  body+=flashLight(vW,n)*0.06;
  vec3 col=mix(body,skyBase(R)*0.92,F);
  col+=uSunCol*(pow(max(dot(R,uSun),0.0),600.0)*9.0+pow(max(dot(R,uSun),0.0),60.0)*0.12)*sh*(0.3+F);
  col+=uFlashCol*uFlashPos.w*pow(max(dot(R,normalize(uFlashPos.xyz-vW)),0.0),30.0)/(1.0+length(uFlashPos.xyz-vW)*0.02)*0.6;
  float surf=smoothstep(1.5,0.0,depth)*smoothstep(0.5,0.78,texture(uNoise,p/11.0+uTime*vec2(0.01,0.006)).g+0.22*sin(depth*6.0-uTime*1.7));
  col=mix(col,vec3(0.62,0.66,0.68)*(uAmbSky+uSunCol*0.3*sh),clamp(surf*0.85+foam,0.0,1.0));
  if(uScorch.z>0.0&&uRipple.z>=0.0){ float r=length(p-uScorch.xy)/(uScorch.z*1.3); col*=mix(1.0,0.35,smoothstep(1.0,0.2,r+texture(uNoise,p/6.0).r-0.5)); }
  o=vec4(fogged(col,vW),1.0);
}`,['aP']);

const pSky=program(`out vec2 vP; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.0-1.0; vP=p; gl_Position=vec4(p,0.0,1.0); }`,
COMMON+`
in vec2 vP; out vec4 o; uniform mat4 uInv;
void main(){
  vec4 q=uInv*vec4(vP,1.0,1.0); vec3 d=normalize(q.xyz/q.w);
  vec3 c=skyBase(d);
  float s=max(dot(d,uSun),0.0);
  if(d.y>0.0){
    vec2 p=d.xz/(d.y+0.09);
    float n=texture(uNoise,p*vec2(0.045,0.11)+uTime*0.00035).r*0.62+texture(uNoise,p*vec2(0.17,0.45)).g*0.38;
    float k=smoothstep(0.50,0.85,n)*smoothstep(0.015,0.22,d.y)*0.6;
    c=mix(c,uSunCol*(0.22+0.3*pow(s,8.0))+uAmbSky*0.75,k);
  }
  c+=uSunCol*(smoothstep(0.99993,0.99996,s)*18.0+pow(s,1400.0)*0.9);
  o=vec4(c,1.0);
}`);

/* ================= scene construction ================= */
const Scene={};
function instanced(mesh,insts,dynamic){
  const vb=buffer(new Float32Array(mesh.d)), ib=buffer(insts,gl.ARRAY_BUFFER,dynamic?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);
  const a=[[vb,0,3,gl.FLOAT,false,44,0],[vb,1,3,gl.FLOAT,false,44,12],[vb,2,2,gl.FLOAT,false,44,24],[vb,3,3,gl.FLOAT,false,44,32]];
  for(let i=0;i<4;i++) a.push([ib,4+i,4,gl.FLOAT,false,64,i*16,1]);
  return {vao:vao(a),n:mesh.n,count:insts.length/16,ib,data:insts};
}
// 3x4 affine rows + tint/char
function affine(out,o,x,y,z,yaw,sx=1,sy=sx,sz=sx,tint=[1,1,1],ch=0){
  const c=Math.cos(yaw), s=Math.sin(yaw);
  out.set([c*sx,0,-s*sz,x, 0,sy,0,y, s*sx,0,c*sz,z, tint[0],tint[1],tint[2],ch],o*16);
}
function drawInst(o,count=o.count){ if(!count) return; gl.bindVertexArray(o.vao); gl.drawArraysInstanced(gl.TRIANGLES,0,o.n,count); }

const HOUSE_DIM=[[9,7,4.4,2.6],[11,8,5.6,3.0],[15,8,4.0,2.8],[15,13,11,0],[17,11,5.5,3.8]];
const HWALL=[[[.93,.90,.83],[.80,.86,.92],[.95,.95,.93]],[[.72,.38,.28],[.85,.62,.45],[.66,.42,.34]],[[.92,.82,.62],[.72,.78,.68],[.90,.90,.88]],[[.86,.83,.76],[.70,.73,.78],[.78,.56,.44]],[[.62,.16,.12],[.55,.20,.14],[.42,.36,.30]]];
const HROOF=[[.55,.18,.13],[.20,.22,.27],[.36,.22,.16],[.30,.31,.33],[.48,.50,.53]];
function houseMesh(t){
  const [w,d,h,rh]=HOUSE_DIM[t], m=new Mesh(), W=[1,1,1], roof=HROOF[t];
  const wall=t===3?[.502,.502,.998,.998]:[.002,.002,.498,.498];
  const roofUV=[.502,.002,.998,.498];
  // walls (tinted per instance)
  const x=w/2,z=d/2, y0=-1.5;
  const side=(a,b,n)=>{ for(let i=0;i<n;i++){ const p=k=>[lerp(a[0],b[0],k/n),lerp(a[1],b[1],k/n)]; const P=p(i),Q=p(i+1);
    m.quad([P[0],0,P[1]],[Q[0],0,Q[1]],[Q[0],h,Q[1]],[P[0],h,P[1]],W,wall); m.quad([P[0],y0,P[1]],[Q[0],y0,Q[1]],[Q[0],0,Q[1]],[P[0],0,P[1]],[.5,.48,.45]); } };
  const nx=Math.max(1,Math.round(w/8)), nz=Math.max(1,Math.round(d/8));
  side([-x,z],[x,z],nx); side([x,z],[x,-z],nz); side([x,-z],[-x,-z],nx); side([-x,-z],[-x,z],nz);
  if(rh){
    const o=.45, r=(c)=>[c[0]*.999,c[1],c[2]];
    const e=h-.12, top=h+rh;
    m.quad([-x-o,e,z+o],[x+o,e,z+o],[x+o,top,0],[-x-o,top,0],r(roof),roofUV);
    m.quad([x+o,e,-z-o],[-x-o,e,-z-o],[-x-o,top,0],[x+o,top,0],r(roof),roofUV);
    for(const s of [-1,1]) m.tri([s*x,h,s*z],[s*x,h,-s*z],[s*x,top,0],[.94,.92,.88]);
    m.box(w*.22,h+rh*.75,-d*.12,.8,rh*.9,.8,[.45,.22,.17]);
  } else {
    m.quad([-x,h,z],[x,h,z],[x,h,-z],[-x,h,-z],roof);
    for(const s of [-1,1]){ m.box(0,h+.35,s*(z-.15),w,.7,.3,[.75,.73,.68]); m.box(s*(x-.15),h+.35,0,.3,.7,d,[.75,.73,.68]); }
    m.box(w*.2,h+.8,d*.1,3,1.6,3,[.55,.56,.58]);
  }
  return m;
}
function addSolid(x,z,yaw,hw,hd,top,house,idx){ const s={x,z,c:Math.cos(yaw),s:Math.sin(yaw),hw,hd,top,house,idx}; solids.push(s); return s; }

function buildHouses(raw){
  const byType=[[],[],[],[],[]];
  for(let i=0;i<raw.length;i+=4){
    const x=raw[i]/1.6, z=raw[i+1]/1.6, yaw=raw[i+2]/1000, v=raw[i+3]&0xffff, t=Math.min(4,(v/1000)|0), rnd=(v%1000)/999;
    const y=Math.min(terrainHeight(x-4,z-4),terrainHeight(x+4,z+4),terrainHeight(x,z));
    if(y<3) continue;
    byType[t].push({x,y,z,yaw,rnd});
  }
  return byType.map((list,t)=>{
    const d=new Float32Array(list.length*16);
    list.forEach((h,i)=>{
      const sy=t===3?.75+h.rnd*.7:.92+h.rnd*.18;
      affine(d,i,h.x,h.y,h.z,h.yaw,1,sy,1,HWALL[t][(h.rnd*2.99)|0]);
      const D=HOUSE_DIM[t]; addSolid(h.x,h.z,h.yaw,D[0]/2,D[1]/2,h.y+(D[2]+D[3]*.7)*sy,t,i);
    });
    return instanced(houseMesh(t),d,true);
  });
}

function buildFixtures(){
  const m=new Mesh(), e=AIRPORTS[0].elev, metal=[.002,.502,.498,.998], wall=[.002,.002,.498,.498];
  // hangars with curved roofs, doors facing the apron
  const hangar=(cx,cz,len,span,col,roof)=>{
    const R=span/2, base=e+4.5, seg=12, x0=cx-len/2, x1=cx+len/2;
    m.quad([x0,e,cz+R],[x1,e,cz+R],[x1,base,cz+R],[x0,base,cz+R],col,metal);
    m.quad([x1,e,cz-R],[x0,e,cz-R],[x0,base,cz-R],[x1,base,cz-R],col,metal);
    m.quad([x1,e,cz+R],[x1,e,cz-R],[x1,base,cz-R],[x1,base,cz+R],col,metal);
    m.quad([x0,e,cz-R],[x0,e,cz+R],[x0,base,cz+R],[x0,base,cz-R],col,metal);
    for(let i=0;i<seg;i++){
      const p=k=>[cz+Math.cos(k/seg*Math.PI)*R, base+Math.sin(k/seg*Math.PI)*R*.42];
      const [za,ya]=p(i), [zb,yb]=p(i+1);
      m.quad([x0,ya,za],[x1,ya,za],[x1,yb,zb],[x0,yb,zb],roof,metal);
      m.tri([x0,base,cz],[x0,ya,za],[x0,yb,zb],col); m.tri([x1,base,cz],[x1,yb,zb],[x1,ya,za],col);
    }
    for(let k=-2;k<=2;k++) m.quad([x0-.12,e,cz+k*span*.17-span*.08],[x0-.12,e,cz+k*span*.17+span*.075],[x0-.12,e+4.2,cz+k*span*.17+span*.075],[x0-.12,e+4.2,cz+k*span*.17-span*.08],[.30,.36,.45],metal);
    addSolid(cx,cz,0,len/2,R,base+R*.42,null,0);
  };
  hangar(222,110,32,30,[.80,.83,.86],[.55,.62,.72]); hangar(222,155,32,30,[.86,.84,.78],[.50,.55,.58]); hangar(222,200,32,30,[.74,.79,.84],[.64,.22,.18]);
  // control tower
  m.cyl(175,e,-40,4.2,3.4,22,[.90,.89,.85],10); m.cyl(175,e+22,-40,6,6.2,.8,[.55,.55,.55],10);
  m.cyl(175,e+22.8,-40,5,5.9,3.4,[.10,.20,.28],10); m.cyl(175,e+26.2,-40,6.6,5.4,1,[.72,.16,.13],10); m.cyl(175,e+27.2,-40,.12,.08,5,[.3,.3,.3],6);
  for(let i=0;i<10;i++){ const a=i/10*6.283; m.box(175+Math.cos(a)*5.5,e+24.5,-40+Math.sin(a)*5.5,.18,3.4,.18,[.85,.85,.85]); }
  addSolid(175,-40,0,6,6,e+30,null,0);
  // terminal
  m.box(150,e+2.5,-120,16,5,34,[.92,.90,.84],wall,[.45,.2,.16]); m.box(150,e+5.3,-120,18,.6,36,[.55,.20,.16]); addSolid(150,-120,0,8,17,e+6,null,0);
  // fuel tanks, truck, windsock, light poles
  for(const z of [250,262]){ m.cyl(190,e,z,3.2,3.2,4.5,[.93,.93,.95],14); addSolid(190,z,0,3.2,3.2,e+4.5,null,0); }
  m.box(112,e+1.3,190,2.6,1.6,6,[.85,.72,.15]); m.box(112,e+1.5,185.6,2.6,2,2,[.88,.88,.9]); for(const x of [110.7,113.3]) for(const z of [185.6,188,192]) m.box(x,e+.5,z,.5,1,1,[.05,.05,.05]);
  addSolid(112,188.8,0,1.35,4.2,e+2.5,null,0).what='truck';
  m.cyl(-55,e,420,.14,.1,6.5,[.8,.8,.8],6); addSolid(-55,420,0,.3,.3,e+6.5,null,0).what='pole';
  for(let i=0;i<5;i++) m.cyl(-55+i*.75,e+6.1-i*.09,420,.5-i*.06,.45-i*.06,.45,i%2?[.95,.95,.95]:[1,.35,.05],8);
  // east strip hut
  const E=AIRPORTS[1].elev; m.box(5080,E+2.5,-3718,22,5,14,[.82,.80,.74],wall); m.box(5080,E+5.4,-3718,24,.8,16,[.45,.25,.18]); addSolid(5080,-3718,0,11,7,E+6,null,0);
  // lighthouse on the south-west coast
  let lx=-4300, lz=4300; while(terrainHeight(lx,lz)<6 && Math.hypot(lx,lz)>100){ lx*=.985; lz*=.985; }
  const ly=terrainHeight(lx,lz);
  for(let i=0;i<5;i++) m.cyl(lx,ly-1+i*7,lz,4.6-i*.4,4.2-i*.4,7,i%2?[.75,.10,.08]:[.95,.95,.93],14);
  m.cyl(lx,ly+34,lz,3,3,.6,[.2,.2,.22],14); m.cyl(lx,ly+34.6,lz,1.8,1.8,2.6,[.95,.85,.45],10); m.cyl(lx,ly+37.2,lz,2.4,.2,2,[.2,.2,.22],10);
  addSolid(lx,lz,0,5,5,ly+40,null,0); Scene.lighthouse=[lx,ly+36,lz];
  const d=new Float32Array(16); affine(d,0,0,0,0,0);
  return instanced(m,d);
}

function runwayCanvas(ap){
  const PXW=256, PXL=ap.len>1000?4096:2048, W=ap.w+8, L=ap.len;
  const c=document.createElement('canvas'); c.width=PXW; c.height=PXL; const g=c.getContext('2d');
  const X=u=>(u+W/2)/W*PXW, Y=s=>(s+L/2)/L*PXL, rect=(u,s,w,l,col)=>{ g.fillStyle=col; g.fillRect(X(u-w/2),Y(s-l/2),w/W*PXW,l/L*PXL); };
  g.fillStyle='#6a6a60'; g.fillRect(0,0,PXW,PXL);
  rect(0,0,ap.w,L,'#3b3d41');
  for(let i=0;i<9000;i++){ const v=hash(i,7); g.fillStyle=v<.5?'rgba(0,0,0,.10)':'rgba(255,255,255,.055)'; g.fillRect(X((hash(i,11)-.5)*ap.w),hash(i,13)*PXL,1+hash(i,17)*5,1+hash(i,19)*3); }
  for(let s=-L/2+40;s<L/2;s+=37){ rect(0,s,ap.w,.14,'rgba(10,10,10,.45)'); }
  for(const u of [-ap.w/6,ap.w/6]) rect(u,0,.12,L,'rgba(10,10,10,.35)');
  for(const end of [1,-1]) for(let i=0;i<260;i++){ const u=(hash(i,23+end)<.5?-1:1)*(1.4+hash(i,29)*2.2), s=end*(L/2-200-Math.pow(hash(i,31),1.5)*230); rect(u,s,.35,6+hash(i,37)*22,'rgba(8,8,8,.16)'); }
  const white='#dcdcd6';
  for(let s=-L/2+105;s<L/2-105;s+=50) rect(0,s,.9,28,white);
  for(const u of [-ap.w/2+1.2,ap.w/2-1.2]) rect(u,0,.8,L-4,white);
  for(const [end,num] of [[1,ap.nums[0]],[-1,ap.nums[1]]]){
    for(let k=0;k<4;k++) for(const sd of [-1,1]) rect(sd*(2.6+k*ap.w*.095),end*(L/2-19),1.8,26,white);
    for(const sd of [-1,1]){ rect(sd*ap.w*.25,end*(L/2-270),4.4,42,white); for(const s of [140,200,350,420]) for(let k=0;k<2;k++) rect(sd*(ap.w*.2+k*2.2),end*(L/2-s),1.2,22,white); }
  }
  return c;
}
function asphaltCanvas(){
  const c=document.createElement('canvas'); c.width=c.height=256; const g=c.getContext('2d');
  g.fillStyle='#8a8b8c'; g.fillRect(0,0,256,256);
  for(let i=0;i<5000;i++){ g.fillStyle=hash(i,3)<.5?'rgba(0,0,0,.12)':'rgba(255,255,255,.09)'; g.fillRect(hash(i,5)*254,hash(i,9)*254,2,2); }
  g.strokeStyle='rgba(0,0,0,.3)'; g.strokeRect(0,0,256,256);
  return c;
}
// runway numbers get their own sharp texture: the runway itself only has a few texels per metre lengthwise
function numberDecals(ap,T){
  const c=document.createElement('canvas'); c.width=512; c.height=256; const g=c.getContext('2d');
  g.fillStyle='#fff'; g.textAlign='center'; g.textBaseline='middle'; g.font='bold 176px Arial,Helvetica,sans-serif';
  ap.nums.forEach((num,i)=>{ g.save(); g.translate(128+i*256,128); g.scale(1,16/22*1.7); g.fillText(num,0,0); g.restore(); });
  const quads=[1,-1].map((end,i)=>{
    const sc=end*(ap.len/2-50), u0=i*.5, u1=u0+.5, a=end>0?[u0,0]:[u1,1], b=end>0?[u0,1]:[u1,0], d=end>0?[u1,1]:[u0,0], e=end>0?[u1,0]:[u0,1];
    return [[...T(-8,sc-11),...a],[...T(-8,sc+11),...b],[...T(8,sc+11),...d],[...T(8,sc-11),...e]];
  });
  return {mesh:flatMesh(quads),tex:texture(c,{aniso:16})};
}
function flatMesh(quads){   // [x0,z0,x1,z1,y, uv corners]
  const d=[];
  for(const q of quads){ const [a,b,c,e]=q; for(const v of [a,b,c,a,c,e]) d.push(...v); }
  const b=buffer(new Float32Array(d));
  return {vao:vao([[b,0,3,gl.FLOAT,false,20,0],[b,1,2,gl.FLOAT,false,20,12]]),n:d.length/5};
}
function buildAirfields(){
  Scene.runways=AIRPORTS.map(ap=>{
    const W=ap.w+8, L=ap.len, y=ap.elev+.05;
    const T=(u,s)=>ap.axis==='z'?[ap.x+u,y,ap.z+s]:[ap.x-s,y,ap.z+u];
    const quads=[];
    for(let k=0;k<20;k++){ const s0=-L/2+k*L/20, s1=s0+L/20, v0=k/20, v1=(k+1)/20;
      quads.push([[...T(-W/2,s0),0,v0],[...T(-W/2,s1),0,v1],[...T(W/2,s1),1,v1],[...T(W/2,s0),1,v0]]); }
    return {mesh:flatMesh(quads),tex:texture(runwayCanvas(ap),{srgb:true,aniso:16}),num:numberDecals(ap,T)};
  });
  const e=AIRPORTS[0].elev;
  const flat=(x0,z0,x1,z1,y)=>{ const v=(x,z)=>[x,e+y,z,x/12,z/12]; return [v(x0,z0),v(x0,z1),v(x1,z1),v(x1,z0)]; };
  Scene.apron=flatMesh([flat(76,-135,188,268,.035), flat(22,-70,76,-50,.04), flat(22,210,76,230,.04)]);
  const lines=[flat(22,-60.25,100,-59.75,.07), flat(22,219.75,100,220.25,.07), flat(99.75,-60,100.25,220,.07)];
  for(let i=0;i<5;i++) lines.push(flat(100,-2+i*55,122,-1.5+i*55,.07));
  Scene.lines=flatMesh(lines);
  Scene.asphalt=texture(asphaltCanvas(),{srgb:true,repeat:true,aniso:8});
  // lights: [x,y,z,r,g,b,size]
  Scene.lights=[];
  for(const ap of AIRPORTS){
    for(let s=-ap.len/2;s<=ap.len/2;s+=50) for(const u of [-ap.w/2-1.6,ap.w/2+1.6]){
      const p=ap.axis==='z'?[ap.x+u,ap.elev+.45,ap.z+s]:[ap.x-s,ap.elev+.45,ap.z+u];
      Scene.lights.push([...p,1,.78,.35,.8]);
    }
    for(const end of [1,-1]) for(let u=-ap.w/2;u<=ap.w/2;u+=4){
      const s=end*(ap.len/2+1.5), p=ap.axis==='z'?[ap.x+u,ap.elev+.35,ap.z+s]:[ap.x-s,ap.elev+.35,ap.z+u];
      Scene.lights.push([...p,.15,1,.3,.8]);
    }
  }
}

function buildTerrainChunks(){
  Scene.lods=[1,2,4,8].map(step=>{
    const n=32/step, v=[], idx=[];
    for(let j=0;j<=n;j++) for(let i=0;i<=n;i++) v.push(i*step,j*step,0);
    const at=(i,j)=>j*(n+1)+i;
    for(let j=0;j<n;j++) for(let i=0;i<n;i++) idx.push(at(i,j),at(i,j+1),at(i+1,j), at(i+1,j),at(i,j+1),at(i+1,j+1));
    const edge=(list)=>{ const base=v.length/3; list.forEach(([i,j])=>v.push(i*step,j*step,1));
      for(let k=0;k<n;k++){ const a=at(...list[k]), b=at(...list[k+1]); idx.push(a,b,base+k, b,base+k+1,base+k); } };
    const r=[...Array(n+1).keys()];
    edge(r.map(i=>[i,0])); edge(r.map(i=>[i,n])); edge(r.map(j=>[0,j])); edge(r.map(j=>[n,j]));
    return {vao:vao([[buffer(new Float32Array(v)),0,3,gl.FLOAT,false,12,0]],buffer(new Uint16Array(idx),gl.ELEMENT_ARRAY_BUFFER)),n:idx.length,step};
  });
  Scene.chunks=[];
  for(let cz=0;cz<16;cz++) for(let cx=0;cx<16;cx++){
    let lo=1e9,hi=-1e9;
    for(let j=cz*32;j<=cz*32+32;j++) for(let i=cx*32;i<=cx*32+32;i++){ const h=H[j*(N+1)+i]; if(h<lo)lo=h; if(h>hi)hi=h; }
    if(hi<-4) continue;
    Scene.chunks.push({gx:cx*32,gz:cz*32,min:[-HALF+cx*CSIZE,lo,-HALF+cz*CSIZE],max:[-HALF+(cx+1)*CSIZE,hi,-HALF+(cz+1)*CSIZE]});
  }
  const t=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,t);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R16F,N+1,N+1,0,gl.RED,gl.FLOAT,H);
  for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D,k,v);
  Scene.heightTex=t;
  // water grid, dense near the camera
  const G=80, wv=[], wi=[], f=i=>{ const u=i/G*2-1; return Math.sign(u)*(Math.abs(u)**3*52000+Math.abs(u)*3000); };
  for(let j=0;j<=G;j++) for(let i=0;i<=G;i++) wv.push(f(i),f(j));
  for(let j=0;j<G;j++) for(let i=0;i<G;i++){ const a=j*(G+1)+i; wi.push(a,a+G+1,a+1, a+1,a+G+1,a+G+2); }
  Scene.water={vao:vao([[buffer(new Float32Array(wv)),0,2,gl.FLOAT,false,8,0]],buffer(new Uint16Array(wi),gl.ELEMENT_ARRAY_BUFFER)),n:wi.length};
}
function buildTreeBuffers(){
  const q=buffer(new Float32Array([-.5,0, .5,0, .5,1, -.5,0, .5,1, -.5,1]));
  for(const ch of treeChunks){
    if(!ch.n) continue;
    ch.buf=buffer(ch.data,gl.ARRAY_BUFFER,gl.DYNAMIC_DRAW);
    ch.vao=vao([[q,0,2,gl.FLOAT,false,8,0],[ch.buf,1,4,gl.FLOAT,false,32,0,1],[ch.buf,2,4,gl.FLOAT,false,32,16,1]]);
    let lo=1e9,hi=-1e9, x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;
    for(let i=0;i<ch.n;i++){ const o=i*TREE_F, d=ch.data; lo=Math.min(lo,d[o+1]); hi=Math.max(hi,d[o+1]+d[o+3]); x0=Math.min(x0,d[o]); x1=Math.max(x1,d[o]); z0=Math.min(z0,d[o+2]); z1=Math.max(z1,d[o+2]); }
    ch.min=[x0-6,lo,z0-6]; ch.max=[x1+6,hi,z1+6];
  }
}
function buildRingMesh(){
  const m=new Mesh(), r=.05, P=(a,b)=>[(1+r*Math.cos(b))*Math.cos(a),(1+r*Math.cos(b))*Math.sin(a),r*Math.sin(b)];
  for(let i=0;i<48;i++) for(let j=0;j<8;j++){ const a=i/48*6.2832,a2=(i+1)/48*6.2832,b=j/8*6.2832,b2=(j+1)/8*6.2832;
    m.quad(P(a,b),P(a2,b),P(a2,b2),P(a,b2),i%4<2?[1,1,1]:[.55,.55,.55]); }
  Scene.ring=instanced(m,new Float32Array(16),true);
}
