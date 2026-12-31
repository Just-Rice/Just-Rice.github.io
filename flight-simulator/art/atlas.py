import numpy as np, os
from PIL import Image
from scipy.ndimage import zoom, gaussian_filter
def load(n): return np.load(f'gas/{n}.npy').astype(np.float32)   # (frames, 8, x, z)
def img(a): return a.transpose(1,0)[::-1]      # (rows top->bottom, x)
def fr(a,w,h,edge=.06,bot=False):
    a=np.asarray(Image.fromarray(a.astype(np.float32),'F').resize((w,h),Image.LANCZOS))
    X=np.linspace(0,1,w)[None,:]; Y=np.linspace(0,1,h)[:,None]
    f=np.clip(np.minimum(X,1-X)/edge,0,1)*np.clip(Y/edge,0,1)*(np.clip((1-Y)/(edge*.5),0,1) if bot else 1)
    return a,f
# ---- explosion: 64 frames 8x8, three layers
a=load('boom_1.0'); FW,FH=160,192; A=np.zeros((FH*8,FW*8,3)); B=A.copy(); C=A.copy()
for i in range(64):
    ch=[img(a[i,k]) for k in range(8)]; al,f=fr(ch[6],FW,FH); al=np.clip(al*f,0,1)
    lit=[fr(np.clip(c,0,1.08),FW,FH)[0] for c in ch[:6]]; e=fr(ch[7],FW,FH)[0]*f
    r,c=divmod(i,8); s=(slice(r*FH,(r+1)*FH),slice(c*FW,(c+1)*FW))
    for t,ks in((A,(0,1,2)),(B,(3,4,5))):
        for j,k in enumerate(ks): t[s+(j,)]=np.clip(lit[k]*np.clip(al*8,0,1),0,1)
    C[s+(0,)]=al; C[s+(1,)]=np.clip(1-np.exp(-np.clip(e,0,None)*1.6),0,1)
for n,t in(('boomA',A),('boomB',B),('boomC',C)): Image.fromarray((t*255+.5).astype(np.uint8)).save(f'assets/{n}.webp',quality=80,method=6)
# ---- looping ground fire: take 24 frames, crossfade the ends
a=load('fire_1.0'); n=len(a); N=24; FW,FH=96,192
def get(i):
    al,f=fr(img(a[i,6]),FW,FH,.08); e,_=fr(img(a[i,7]),FW,FH,.08); return np.clip(al*f,0,1),np.clip(1-np.exp(-np.clip(e*f,0,None)*.9),0,1)
F=np.zeros((FH*3,FW*8,3)); start=n-N-8
for i in range(N):
    al,e=get(start+i)
    if i>=N-8:
        t=(i-(N-8)+1)/9; al2,e2=get(start-8+(i-(N-8))); al=al*(1-t)+al2*t; e=e*(1-t)+e2*t
    r,c=divmod(i,8); s=(slice(r*FH,(r+1)*FH),slice(c*FW,(c+1)*FW)); F[s+(0,)]=al; F[s+(1,)]=e
Image.fromarray((F*255+.5).astype(np.uint8)).save('assets/fire.webp',quality=82,method=6)
# ---- a soft puff (6-way) for trailing smoke and dust: from late explosion shape
N_=128; rng=np.random.default_rng(8)
g=np.linspace(-1,1,96); X,Y,Z=np.meshgrid(g,g,g,indexing='ij')
def nz(s): v=gaussian_filter(rng.standard_normal((96,96,96)),s,mode='wrap'); return v/v.std()
n1,n2=nz(7),nz(3)
out=[]
P=np.zeros((N_*2,N_*4,3)); Q=P.copy()
for v in range(4):
    R=np.sqrt(X**2+Y**2+Z**2)
    d=np.clip((.72+.14*np.roll(n1,v*23,0)+.09*np.roll(n2,v*31,1)-R)*3.2,0,1)*np.clip((.97-R)*6,0,1)
    sig=d*(2/96)*5.5
    def tr(ax,rev):
        s=np.flip(sig,ax) if rev else sig; c=np.cumsum(s,ax)-.5*s
        if rev: c=np.flip(c,ax)
        return .62*np.exp(-c)+.30*np.exp(-.32*c)+.16*np.exp(-.10*c)
    w=np.exp(-(np.cumsum(sig,1)-.5*sig))*(1-np.exp(-sig)); al=w.sum(1)
    ch=[(w*tr(ax,rev)).sum(1)/np.maximum(al,1e-3) for ax,rev in((0,True),(2,True),(1,False),(0,False),(2,False),(1,True))]
    res=lambda m:np.asarray(Image.fromarray(img(m).astype(np.float32),'F').resize((N_,N_),Image.LANCZOS))
    al_=np.clip(res(al),0,1); s=(slice(0,N_),slice(v*N_,(v+1)*N_)); s2=(slice(N_,2*N_),slice(v*N_,(v+1)*N_))
    for j in range(3):
        P[s+(j,)]=np.clip(res(ch[j]),0,1); P[s2+(j,)]=np.clip(res(ch[3+j]),0,1)
    Q[s+(0,)]=al_
# rows: 0 = (right,top,front) 1 = (left,bottom,back); alpha in separate sheet
Image.fromarray((np.clip(P,0,1)*255).astype(np.uint8)).save('assets/puff.webp',quality=84,method=6)
Image.fromarray((np.clip(Q[:N_],0,1)*255).astype(np.uint8)).save('assets/puffa.webp',quality=84,method=6)
for f in sorted(os.listdir('assets')): print(f,os.path.getsize('assets/'+f)//1024)
