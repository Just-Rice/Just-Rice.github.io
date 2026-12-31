/* ================= WebGL2 helpers ================= */
const glc=document.getElementById('gl'), hud=document.getElementById('hud'), ctx=hud.getContext('2d');
const gl=glc.getContext('webgl2',{antialias:false,alpha:false,depth:false,stencil:false,powerPreference:'high-performance'});
if(!gl){ document.body.innerHTML='<div id="err">This browser could not start WebGL 2, which the simulator needs. Try a current Safari or Chrome with hardware acceleration on.</div>'; throw new Error('no webgl2'); }
const HDR=!!(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'));
const ANISO=gl.getExtension('EXT_texture_filter_anisotropic');
const SMALL=matchMedia('(pointer: coarse)').matches;
const SHADOW=SMALL?1536:2048;

function program(vs,fs,attrs){
  const p=gl.createProgram();
  const head='#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;\n';
  for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
    const s=gl.createShader(type); gl.shaderSource(s,head+src); gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)+'\n'+src);
    gl.attachShader(p,s);
  }
  (attrs||[]).forEach((a,i)=>gl.bindAttribLocation(p,i,a));
  gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const loc={}, L=n=>n in loc?loc[n]:(loc[n]=gl.getUniformLocation(p,n));
  return {
    p,
    use(){ gl.useProgram(p); return this; },
    f(n,a,b,c,d){ const l=L(n); if(l===null) return this;
      if(a.length!==undefined){ [null,null,()=>gl.uniform2fv(l,a),()=>gl.uniform3fv(l,a),()=>gl.uniform4fv(l,a)][a.length](); }
      else if(b===undefined) gl.uniform1f(l,a); else if(c===undefined) gl.uniform2f(l,a,b); else if(d===undefined) gl.uniform3f(l,a,b,c); else gl.uniform4f(l,a,b,c,d);
      return this; },
    m(n,v){ const l=L(n); if(l!==null) gl.uniformMatrix4fv(l,false,v); return this; },
    t(n,unit,tex){ const l=L(n); if(l!==null){ gl.uniform1i(l,unit); gl.activeTexture(gl.TEXTURE0+unit); gl.bindTexture(gl.TEXTURE_2D,tex); } return this; }
  };
}
function texture(src,o={}){
  const t=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D,0,o.srgb?gl.SRGB8_ALPHA8:gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,src);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,o.repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,o.repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,o.mip===false?gl.LINEAR:gl.LINEAR_MIPMAP_LINEAR);
  if(o.mip!==false){ if(o.maxLevel) gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,o.maxLevel); gl.generateMipmap(gl.TEXTURE_2D); }
  if(o.aniso&&ANISO) gl.texParameterf(gl.TEXTURE_2D,ANISO.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(o.aniso,gl.getParameter(ANISO.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  return t;
}
function buffer(data,target=gl.ARRAY_BUFFER,usage=gl.STATIC_DRAW){ const b=gl.createBuffer(); gl.bindBuffer(target,b); gl.bufferData(target,data,usage); return b; }
// vertex array from [buffer, location, size, type, normalised, stride, offset, divisor]
function vao(attrs,index){
  const v=gl.createVertexArray(); gl.bindVertexArray(v);
  for(const [buf,loc,size,type,nrm,stride,off,div] of attrs){
    gl.bindBuffer(gl.ARRAY_BUFFER,buf); gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc,size,type,nrm,stride,off); if(div) gl.vertexAttribDivisor(loc,div);
  }
  if(index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,index);
  gl.bindVertexArray(null); return v;
}

/* ================= shared shader code ================= */
const COMMON=`
uniform vec3 uSun,uSunCol,uAmbSky,uAmbGnd,uEye,uHorizon,uZenith,uFlashCol;
uniform vec4 uFlashPos,uScorch; uniform vec2 uScorchDir; uniform float uFogD,uTime;
uniform sampler2D uNoise;
vec3 skyBase(vec3 d){
  float y=clamp(d.y,0.0,1.0);
  vec3 c=mix(uHorizon,uZenith,pow(y,0.46));
  float s=max(dot(d,uSun),0.0);
  return c+uSunCol*(pow(s,5.0)*0.05+pow(s,48.0)*0.10)*(1.0-y*0.6);
}
vec3 fogged(vec3 col,vec3 w){
  vec3 v=w-uEye; float d=length(v);
  float hf=exp(-max((w.y+uEye.y)*0.5,0.0)/700.0);
  float f=1.0-exp(-pow(d*uFogD*(0.45+0.55*hf),1.3));
  vec3 fc=skyBase(normalize(vec3(v.x,max(v.y,0.0)*0.3+d*0.02,v.z)));
  return mix(col,fc,clamp(f,0.0,1.0));
}
vec3 flashLight(vec3 w,vec3 n){
  if(uFlashPos.w<=0.0) return vec3(0.0);
  vec3 L=uFlashPos.xyz-w; float d2=dot(L,L);
  return uFlashCol*(uFlashPos.w/(1.0+d2/55.0))*(max(dot(n,L*inversesqrt(d2+0.01)),0.0)*0.8+0.2);
}
float cloudShade(vec3 w){
  return 1.0-0.45*smoothstep(0.54,0.72,textureLod(uNoise,(w.xz+uTime*vec2(7.0,3.0))/5200.0,0.0).r);
}
void scorch(inout vec3 alb,inout vec3 emit,vec3 w){
  if(uScorch.z<=0.0) return;
  vec2 d=w.xz-uScorch.xy; if(dot(d,d)>uScorch.z*uScorch.z*14.0) return;
  float al=dot(d,uScorchDir), la=dot(d,vec2(-uScorchDir.y,uScorchDir.x));
  al=al>0.0?al*0.42:al;
  float r=length(vec2(al,la))/uScorch.z;
  float n=texture(uNoise,w.xz/11.0).r*0.6+texture(uNoise,w.xz/2.6).g*0.4;
  float m=smoothstep(1.25,0.3,r+(n-0.5)*1.5);
  alb=mix(alb,vec3(0.010,0.008,0.007)*(0.4+n*1.8),m*0.95);
  float e=smoothstep(0.60,0.80,texture(uNoise,w.xz/1.9+vec2(uTime*0.006,0.0)).b)*smoothstep(0.85,0.1,r+(n-0.5))*uScorch.w;
  emit+=vec3(3.2,0.75,0.07)*e*(0.7+0.3*sin(uTime*6.0+n*40.0));
}`;
const SHADOWFN=`
uniform sampler2DShadow uShadow; uniform mat4 uShadowMat;
float shadowAt(vec3 w,vec3 n){
  vec4 p=uShadowMat*vec4(w+n*0.07,1.0); vec3 q=p.xyz*0.5+0.5;
  if(q.x<=0.0||q.x>=1.0||q.y<=0.0||q.y>=1.0||q.z>=1.0) return 1.0;
  float s=0.0,t=1.25/${SHADOW}.0;
  for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) s+=textureLod(uShadow,vec3(q.xy+vec2(i,j)*t,q.z-0.00018),0.0);
  vec2 e=abs(q.xy*2.0-1.0);
  return mix(s/9.0,1.0,smoothstep(0.86,1.0,max(e.x,e.y)));
}`;

/* ================= render targets ================= */
const RT={};
function fbo(w,h,fmt,filter){
  const t=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,t);
  gl.texStorage2D(gl.TEXTURE_2D,1,fmt,w,h);
  for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,filter],[gl.TEXTURE_MAG_FILTER,filter],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D,k,v);
  const f=gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER,f);
  const depth=fmt===gl.DEPTH_COMPONENT24;
  gl.framebufferTexture2D(gl.FRAMEBUFFER,depth?gl.DEPTH_ATTACHMENT:gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
  return {f,t,w,h};
}
function makeTargets(w,h){
  for(const k of ['msaa','scene','fx']) if(RT[k]) gl.deleteFramebuffer(RT[k].f);
  if(RT.rb) RT.rb.forEach(r=>gl.deleteRenderbuffer(r));
  if(RT.scene){ gl.deleteTexture(RT.scene.t); gl.deleteTexture(RT.scene.d); RT.bloom.forEach(b=>{ gl.deleteFramebuffer(b.f); gl.deleteTexture(b.t); }); }
  const fmt=HDR?gl.RGBA16F:gl.RGBA8, samples=Math.min(4,gl.getParameter(gl.MAX_SAMPLES));
  const rb=(f)=>{ const r=gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER,r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,f,w,h); return r; };
  const c=rb(fmt), d=rb(gl.DEPTH_COMPONENT24); RT.rb=[c,d];
  const m=gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER,m);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,c);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,d);
  RT.msaa={f:m,w,h};
  const s=fbo(w,h,fmt,gl.LINEAR), dt=fbo(w,h,gl.DEPTH_COMPONENT24,gl.NEAREST);
  gl.deleteFramebuffer(dt.f);
  const resolve=gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER,resolve);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,s.t,0);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,dt.t,0);
  RT.scene={f:resolve,t:s.t,d:dt.t,w,h}; RT.fx={f:s.f,w,h};   // fx pass has colour only, so it can read the depth
  RT.bloom=[]; let bw=w, bh=h;
  for(let i=0;i<5;i++){ bw=Math.max(1,bw>>1); bh=Math.max(1,bh>>1); RT.bloom.push(fbo(bw,bh,fmt,gl.LINEAR)); }
}
const POSTVS=`out vec2 vUV; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); vUV=p; gl_Position=vec4(p*2.0-1.0,0.0,1.0); }`;
const pDown=program(POSTVS,`in vec2 vUV; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx; uniform float uFirst;
void main(){
  vec3 c=vec3(0.0); float ws=0.0;
  for(int i=-1;i<=1;i+=2) for(int j=-1;j<=1;j+=2){
    vec3 s=texture(uTex,vUV+vec2(i,j)*uPx).rgb;
    float w=uFirst>0.5?1.0/(1.0+max(s.r,max(s.g,s.b))*0.25):1.0; c+=s*w; ws+=w;
  }
  c/=ws; if(uFirst>0.5) c=min(max(c-vec3(1.15),vec3(0.0)),vec3(3.5));
  o=vec4(min(c,vec3(40.0)),1.0);
}`);
const pUp=program(POSTVS,`in vec2 vUV; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx;
void main(){
  vec3 c=texture(uTex,vUV).rgb*4.0;
  for(int i=-1;i<=1;i+=2){ c+=(texture(uTex,vUV+vec2(i,0)*uPx).rgb+texture(uTex,vUV+vec2(0,i)*uPx).rgb)*2.0;
    c+=texture(uTex,vUV+vec2(i,i)*uPx).rgb+texture(uTex,vUV+vec2(i,-i)*uPx).rgb; }
  o=vec4(c/16.0,1.0);
}`);
const pComp=program(POSTVS,`in vec2 vUV; out vec4 o; uniform sampler2D uTex,uBloom; uniform vec4 uShock; uniform float uAsp,uFlashAmt,uExposure,uHurt;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0); }
void main(){
  vec2 uv=vUV; float ring=0.0;
  if(uShock.w>0.0){
    vec2 d=(uv-uShock.xy)*vec2(uAsp,1.0); float r=length(d);
    ring=exp(-pow((r-uShock.z)/0.028,2.0))*uShock.w;
    uv-=d/max(r,0.001)*ring*0.035/vec2(uAsp,1.0);
  }
  vec3 c=texture(uTex,uv).rgb;
  if(ring>0.01){ c.r=texture(uTex,uv+vec2(ring*0.0025,0.0)).r; c.b=texture(uTex,uv-vec2(ring*0.0025,0.0)).b; }
  c+=texture(uBloom,uv).rgb*0.11;
  c=aces(c*uExposure);
  c=pow(c,vec3(1.0/2.2));
  c=mix(c,c*c*(3.0-2.0*c),0.18);
  vec2 q=vUV-0.5; float v=dot(q,q);
  c*=1.0-v*0.34;
  c=mix(c,vec3(0.55,0.04,0.0),uHurt*smoothstep(0.1,0.5,v));
  c=mix(c,vec3(1.0,0.93,0.78),uFlashAmt);
  c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-0.5)/255.0;
  o=vec4(c,1.0);
}`);
