import numpy as np, numba as nb, sys, time, os
from scipy.fft import dctn, idctn
from scipy.ndimage import gaussian_filter, zoom
kind=sys.argv[1]; scale=float(sys.argv[2])
f32=np.float32
if kind=='boom': W,H=13.0,15.4; NF=64; SUB=2; DT=1/32
else: W,H=3.6,7.2; NF=36; SUB=2; DT=1/40
nx=ny=int(round(168*scale)) if kind=='boom' else int(round(84*scale)); h=W/nx; nz=int(round(H/h))
print(nx,ny,nz,'h',h,flush=True)
rng=np.random.default_rng(3)

@nb.njit(fastmath=True,inline='always')
def tri(a,x,y,z):
    n0,n1,n2=a.shape
    x=min(max(x,0.0),n0-1.001); y=min(max(y,0.0),n1-1.001); z=min(max(z,0.0),n2-1.001)
    i=int(x); j=int(y); k=int(z); fx=x-i; fy=y-j; fz=z-k
    c00=a[i,j,k]*(1-fx)+a[i+1,j,k]*fx; c10=a[i,j+1,k]*(1-fx)+a[i+1,j+1,k]*fx
    c01=a[i,j,k+1]*(1-fx)+a[i+1,j,k+1]*fx; c11=a[i,j+1,k+1]*(1-fx)+a[i+1,j+1,k+1]*fx
    return (c00*(1-fy)+c10*fy)*(1-fz)+(c01*(1-fy)+c11*fy)*fz
@nb.njit(fastmath=True,inline='always')
def vel(u,v,w,x,y,z): # cell-centred index coords
    return tri(u,x+.5,y,z),tri(v,x,y+.5,z),tri(w,x,y,z+.5)
@nb.njit(parallel=True,fastmath=True)
def adv(a,u,v,w,c,ox,oy,oz):  # semi-lagrangian RK2; (ox..) offset of sample in cell coords
    o=np.empty_like(a); n0,n1,n2=a.shape
    for i in nb.prange(n0):
        for j in range(n1):
            for k in range(n2):
                x=i-ox; y=j-oy; z=k-oz
                p,q,r=vel(u,v,w,x,y,z)
                p,q,r=vel(u,v,w,x-.5*c*p,y-.5*c*q,z-.5*c*r)
                o[i,j,k]=tri(a,x-c*p+ox,y-c*q+oy,z-c*r+oz)
    return o
@nb.njit(parallel=True,fastmath=True)
def mac(a,f,b,u,v,w,c,ox,oy,oz):  # maccormack correction with clamp
    o=np.empty_like(a); n0,n1,n2=a.shape
    for i in nb.prange(n0):
        for j in range(n1):
            for k in range(n2):
                x=i-ox; y=j-oy; z=k-oz
                p,q,r=vel(u,v,w,x,y,z)
                p,q,r=vel(u,v,w,x-.5*c*p,y-.5*c*q,z-.5*c*r)
                X=min(max(x-c*p+ox,0.0),n0-1.001);Y=min(max(y-c*q+oy,0.0),n1-1.001);Z=min(max(z-c*r+oz,0.0),n2-1.001)
                I=int(X);J=int(Y);K=int(Z)
                lo=1e9;hi=-1e9
                for d in range(8):
                    t=a[I+(d&1),J+((d>>1)&1),K+(d>>2)]
                    lo=min(lo,t);hi=max(hi,t)
                o[i,j,k]=min(max(f[i,j,k]+.5*(a[i,j,k]-b[i,j,k]),lo),hi)
    return o
def advect(a,u,v,w,c,off,mc=True):
    f=adv(a,u,v,w,c,*off)
    if not mc: return f
    b=adv(f,u,v,w,-c,*off)
    return mac(a,f,b,u,v,w,c,*off)
ex=(2-2*np.cos(np.pi*np.arange(nx)/nx)).astype(f32)[:,None,None]; ey=(2-2*np.cos(np.pi*np.arange(ny)/ny)).astype(f32)[None,:,None]; ez=(2-2*np.cos(np.pi*np.arange(nz)/nz)).astype(f32)[None,None,:]
L=ex+ey+ez; L[0,0,0]=1
def project(u,v,w,src):
    u[0]=u[-1]=0; v[:,0]=v[:,-1]=0; w[:,:,0]=0; w[:,:,-1]=0
    d=(np.diff(u,axis=0)+np.diff(v,axis=1)+np.diff(w,axis=2)) - src*h
    d-=d.mean()
    P=dctn(d,type=2,norm='ortho',workers=2); P/=-L; P[0,0,0]=0
    p=idctn(P,type=2,norm='ortho',workers=2).astype(f32)
    u[1:-1]-=np.diff(p,axis=0); v[:,1:-1]-=np.diff(p,axis=1); w[:,:,1:-1]-=np.diff(p,axis=2)
def confine(u,v,w,eps):
    uc=.5*(u[1:]+u[:-1]); vc=.5*(v[:,1:]+v[:,:-1]); wc=.5*(w[:,:,1:]+w[:,:,:-1])
    g=lambda a,ax: np.gradient(a,h,axis=ax)
    ox=g(wc,1)-g(vc,2); oy=g(uc,2)-g(wc,0); oz=g(vc,0)-g(uc,1)
    m=np.sqrt(ox*ox+oy*oy+oz*oz); gx,gy,gz=g(m,0),g(m,1),g(m,2); l=np.sqrt(gx*gx+gy*gy+gz*gz)+1e-3
    gx/=l;gy/=l;gz/=l
    e=eps*h
    fx=e*(gy*oz-gz*oy); fy=e*(gz*ox-gx*oz); fz=e*(gx*oy-gy*ox)
    u[1:-1]+=DT*.5*(fx[1:]+fx[:-1]); v[:,1:-1]+=DT*.5*(fy[:,1:]+fy[:,:-1]); w[:,:,1:-1]+=DT*.5*(fz[:,:,1:]+fz[:,:,:-1])
u=np.zeros((nx+1,ny,nz),f32); v=np.zeros((nx,ny+1,nz),f32); w=np.zeros((nx,ny,nz+1),f32)
T=np.zeros((nx,ny,nz),f32); S=T.copy(); F=T.copy()
X=((np.arange(nx)+.5)*h-W/2)[:,None,None].astype(f32); Y=((np.arange(ny)+.5)*h-W/2)[None,:,None].astype(f32); Z=((np.arange(nz)+.5)*h)[None,None,:].astype(f32)
def noise3(seed,sig):
    r=np.random.default_rng(seed).standard_normal((nx,ny,nz)).astype(f32); r=gaussian_filter(r,sig/h,mode='wrap'); return r/r.std()
N1=noise3(1,.28); N2=noise3(2,.1)
C=(.5,.5,.5)
blobs=[]
if kind=='boom':
    blobs.append((0,0,.7,1.0,(0,0,5.5),0,.12))
    for i in range(11):
        a=i/11*6.283+rng.uniform(-.25,.25); r=rng.uniform(.5,1.3); s=rng.uniform(3,8.5); blobs.append((np.cos(a)*r,np.sin(a)*r,rng.uniform(.35,.9),rng.uniform(.38,.62),(np.cos(a)*s,np.sin(a)*s,rng.uniform(1.0,8.0)),rng.uniform(0,.08),rng.uniform(.14,.26)))
if blobs:
    mx=np.mean([b[4][0] for b in blobs[1:]]); my=np.mean([b[4][1] for b in blobs[1:]])
    blobs=[blobs[0]]+[(b[0],b[1],b[2],b[3],(b[4][0]-mx,b[4][1]-my,b[4][2]),b[5],b[6]) for b in blobs[1:]]
os.makedirs('gas',exist_ok=True)
frames=[]; t=0; t0=time.time()
def shade(S,T,F):
    # orthographic view along +y (camera at -y). returns 8 channels
    k=(4.2 if kind=='boom' else 1.3); sig=k*S*h
    T_=np.clip(T,0,None)
    def trans(ax,rev):
        a=np.flip(sig,ax) if rev else sig
        c=np.cumsum(a,axis=ax)-.5*a
        if rev: c=np.flip(c,ax)
        return .62*np.exp(-c)+.30*np.exp(-.32*c)+.16*np.exp(-.10*c)
    view=np.exp(-(np.cumsum(sig,1)-.5*sig)); wgt=(view*(1-np.exp(-sig)))
    alpha=wgt.sum(1); out=[]
    for ax,rev in ((0,True),(2,True),(1,False),(0,False),(2,False),(1,True)):  # right, top, front, left, bottom, back
        out.append((wgt*trans(ax,rev)).sum(1)/np.maximum(alpha,1e-3))
    em=np.clip((T_-.22)/.95,0,None)**2.0
    dens=.5+S
    e=(view*em*h*1.5).sum(1)
    return np.stack(out+[alpha,e]).astype(np.float16)
warm=0 if kind=='boom' else 90
for n in range(-warm,NF*SUB):
    if kind=='boom':
        for (bx,by,bz,r,vel_,on,off) in blobs:
            if on<=t<off:
                d=np.sqrt((X-bx-vel_[0]*(t-on)*.4)**2+(Y-by-vel_[1]*(t-on)*.4)**2+(Z-bz)**2); m=(d<r*(1+.22*N1)); a=1-np.exp(-DT*22)
                F[m]+=a*(1.5-F[m]); T[m]+=a*(1.4-T[m]); S[m]+=a*.12
                mm=m.astype(f32)
                u[1:-1]+=.5*(mm[1:]+mm[:-1])*a*(vel_[0]-u[1:-1]); v[:,1:-1]+=.5*(mm[:,1:]+mm[:,:-1])*a*(vel_[1]-v[:,1:-1]); w[:,:,1:-1]+=.5*(mm[:,:,1:]+mm[:,:,:-1])*a*(vel_[2]-w[:,:,1:-1])
        burnk,cool,beta,soot,exp_=1.5,.62,5.6,.95,2.3; eps=7.5*np.exp(-t*.55)+1.2
    else:
        d=np.sqrt(X*X+Y*Y); wob=noise_t=np.roll(N1,(n*3)%nz,axis=2)
        m=(d<.78*(1+.3*wob))&(Z<.34); F[m]+=.35*(1.25-F[m]); T[m]+=.35*(1.0-T[m]); S[m]+=.02
        burnk,cool,beta,eps,soot,exp_=2.6,1.9,8.5,7.0,.5,.8
    b=np.minimum(F,burnk*DT*np.clip(T*1.5,0,1.2)*np.sqrt(np.clip(F,0,None)+.02)); F-=b; T+=b*1.5; S+=b*soot
    T-=DT*cool*(np.clip(T,0,None)**2.6*.55+.32*T); np.clip(T,0,3,out=T)
    S*=(1-DT*(.16 if kind=='boom' else 1.3))
    if kind=='fire':
        fade=np.clip((Z-H*.72)/(H*.28),0,1); T*=1-.25*fade; S*=1-.3*fade; w[:,:,:-1]*=1-.12*fade
    fz=beta*T-.35*S; w[:,:,1:-1]+=DT*.5*(fz[:,:,1:]+fz[:,:,:-1])
    if t<1.0 and kind=='boom':
        k=3.2*DT*np.clip(T,0,1); u[1:-1]+=k[1:]*N2[1:]; v[:,1:-1]+=k[:,1:]*np.roll(N2,31,0)[:,1:]; w[:,:,1:-1]+=k[:,:,1:]*np.roll(N2,57,1)[:,:,1:]
    confine(u,v,w,eps)
    project(u,v,w,b/DT*exp_)
    c=DT/h
    T=advect(T,u,v,w,c,(0,0,0)); S=advect(S,u,v,w,c,(0,0,0)); F=advect(F,u,v,w,c,(0,0,0))
    un=advect(u,u,v,w,c,(.5,0,0)); vn=advect(v,u,v,w,c,(0,.5,0)); wn=advect(w,u,v,w,c,(0,0,.5)); u,v,w=un,vn,wn
    t+=DT
    if n>=0 and n%SUB==SUB-1:
        frames.append(shade(S,T,F)); 
        if len(frames)%8==0: print(len(frames),round(time.time()-t0),'s Tmax',round(float(T.max()),2),'S',round(float(S.max()),2),'wmax',round(float(w.max()),1),flush=True)
np.save(f'gas/{kind}_{scale}.npy',np.stack(frames))
