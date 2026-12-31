import numpy as np, numba as nb, time
from scipy.ndimage import gaussian_filter, distance_transform_edt, zoom, map_coordinates
from PIL import Image
HALF=10000; G=1024; f32=np.float32
# ---------- noise identical in spirit to the first version, so the island keeps its shape
def hsh(ix,iz):
    ix=ix.astype(np.int64); iz=iz.astype(np.int64)
    h=(ix*374761393+iz*668265263+1013904223)&0xffffffff
    h=((h^(h>>13))*1274126177)&0xffffffff
    # signed >>> semantics match JS closely enough for terrain purposes
    return ((h^(h>>16))&0xffffffff)/4294967296
def vn(x,z):
    ix=np.floor(x); iz=np.floor(z); fx=x-ix; fz=z-iz; u=fx*fx*(3-2*fx); v=fz*fz*(3-2*fz)
    a=hsh(ix,iz);b=hsh(ix+1,iz);c=hsh(ix,iz+1);d=hsh(ix+1,iz+1)
    return (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v
def fbm(x,z,o):
    s=0;a=.5;n=0
    for i in range(o): s=s+a*vn(x,z); n+=a; a*=.5; x=x*2.03+17.1; z=z*2.03+9.7
    return s/n
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
AP=[dict(x=0,z=0,elev=12,len=1400,w=36,axis='z',fx=330,fz=860),dict(x=5200,z=-3800,elev=48,len=900,w=28,axis='x',fx=560,fz=180)]
RING=[[0,70,-1150],[0,160,-2200],[550,240,-3150],[1750,290,-3500],[2850,310,-2700],[3150,290,-1200],[2650,230,500],[1500,200,1900],[350,170,2900],[0,110,1900]]
c=np.linspace(-HALF,HALF,G+1); X,Z=np.meshgrid(c,c)   # row = z, col = x
wx=X+(fbm(X/1300+7,Z/1300+3,4)-.5)*700; wz=Z+(fbm(X/1300+27,Z/1300+19,4)-.5)*700
def seg(ax,az,bx,bz):
    dx=bx-ax;dz=bz-az; t=np.clip(((X-ax)*dx+(Z-az)*dz)/(dx*dx+dz*dz+1e-9),0,1); return np.hypot(X-ax-dx*t,Z-az-dz*t)
# keep-clear distance field: approaches, circuits and the ring course
clear=np.minimum(seg(0,-4200,0,5200),seg(1800,-3800,7600,-3800))
for a_,b_ in zip(RING[:-1],RING[1:]): clear=np.minimum(clear,seg(a_[0],a_[2],b_[0],b_[2])+150)
wob=(fbm(X/1500+61,Z/1500+23,4)-.5)*1400
open_=sm(500,2300,clear+wob)
base=(fbm(X/2600+3.1,Z/2600+1.7,6)-.44)*230+18
h=base*(.35+.65*open_)+(1-open_)*6
G2=lambda x,z,rx,rz,a:np.exp(-(((X-x)*np.cos(a)+(Z-z)*np.sin(a))/rx)**2-((-(X-x)*np.sin(a)+(Z-z)*np.cos(a))/rz)**2)
rng_=G2(-5200,-3600,2300,3900,.35)+1.0*G2(-2300,-6900,2600,1300,.15)+1.05*G2(7000,1300,1500,3300,-.25)+.75*G2(4300,4700,2300,1400,.5)+.55*G2(-5600,3900,1700,1500,.2)
mask=sm(.22,.95,rng_+(fbm(X/2300+31,Z/2300+7,4)-.5)*.75)*open_
r1=1-np.abs(2*fbm(wx/2100+11,wz/2100+5,6)-1); r2=1-np.abs(2*fbm(wx/900+41,wz/900+15,5)-1)
h+=mask*(np.power(np.clip(r1,0,1),1.7)*880+np.power(np.clip(r2,0,1),2)*170*mask+120)
# a bay south of the home field and a lake to the west
h-=95*G2(500,3300,1500,1250,0)*(1+.4*(fbm(X/700,Z/700,3)-.5)); h-=80*G2(-2500,700,900,1500,.4); wq=(fbm(X/600+5,Z/600+8,4)-.5)*1500; h-=75*np.exp(-((X-3400+wq)/750)**2-((Z+600-wq*.7)/1050)**2)
d=np.hypot(X,Z)/HALF+(fbm(X/1800+51,Z/1800+13,5)-.5)*.34
sea=sm(.70,.94,d); h=h*(1-sea)-45*sea
def constrain(h):
    for ap in AP:
        dx=np.maximum(np.abs(X-ap['x'])-ap['fx'],0); dz=np.maximum(np.abs(Z-ap['z'])-ap['fz'],0)
        dd=np.hypot(dx,dz); t=sm(0,650,dd+(fbm(X/420+9,Z/420+2,4)-.35)*900*sm(20,260,dd)); h=ap['elev']*(1-t)+h*t
        if ap['axis']=='z': al=np.abs(Z-ap['z'])-ap['len']/2; la=np.abs(X-ap['x'])
        else: al=np.abs(X-ap['x'])-ap['len']/2; la=np.abs(Z-ap['z'])
        cap=ap['elev']+np.maximum(0,al-200)*.018+np.maximum(0,la-(160+al*.1))*.3+np.maximum(0,al-4300)*.6+np.maximum(0,-al)*5
        k=25.; h=np.where(al>0,-k*np.logaddexp(-h/k,-(cap+18)/k),h)
        dd=np.hypot(dx,dz); t=sm(0,650,dd+(fbm(X/420+9,Z/420+2,4)-.35)*900*sm(20,260,dd)); h=ap['elev']*(1-t)+h*t
    return h
h=constrain(h).astype(np.float64)
# ---------- droplet erosion
@nb.njit(fastmath=True)
def erode(h,n,seed,cell):
    np.random.seed(seed); N=h.shape[0]; flow=np.zeros_like(h)
    R=2
    for it in range(n):
        x=np.random.random()*(N-3)+1; y=np.random.random()*(N-3)+1; dx=dy=0.0; sp=1.0; wa=1.0; sed=0.0
        if h[int(y),int(x)]<1: continue
        for s in range(90):
            i=int(x); j=int(y); u=x-i; v=y-j
            a=h[j,i];b=h[j,i+1];c=h[j+1,i];d=h[j+1,i+1]
            gx=((b-a)*(1-v)+(d-c)*v)/cell; gy=((c-a)*(1-u)+(d-b)*u)/cell; H=(a*(1-u)+b*u)*(1-v)+(c*(1-u)+d*u)*v
            dx=dx*.12-gx*.88; dy=dy*.12-gy*.88; l=np.sqrt(dx*dx+dy*dy)
            if l<1e-6: break
            dx/=l; dy/=l; x+=dx; y+=dy
            if x<1 or y<1 or x>=N-2 or y>=N-2: break
            i2=int(x);j2=int(y);u2=x-i2;v2=y-j2
            H2=(h[j2,i2]*(1-u2)+h[j2,i2+1]*u2)*(1-v2)+(h[j2+1,i2]*(1-u2)+h[j2+1,i2+1]*u2)*v2
            dh=H2-H; flow[j,i]+=wa
            cap=max(-dh/cell,.012)*sp*wa*9.0
            if sed>cap or dh>0:
                dep=min(dh,sed) if dh>0 else (sed-cap)*.28
                sed-=dep; h[j,i]+=dep*(1-u)*(1-v);h[j,i+1]+=dep*u*(1-v);h[j+1,i]+=dep*(1-u)*v;h[j+1,i+1]+=dep*u*v
            else:
                er=min((cap-sed)*.3,-dh)
                tot=0.0
                for q in range(-R,R+1):
                    for p in range(-R,R+1):
                        w=max(0.0,R+.5-np.sqrt(p*p+q*q)); tot+=w
                for q in range(-R,R+1):
                    for p in range(-R,R+1):
                        jj=j+q;ii=i+p
                        if 0<=jj<N and 0<=ii<N:
                            w=max(0.0,R+.5-np.sqrt(p*p+q*q))/tot; h[jj,ii]-=er*w
                sed+=er
            sp=np.sqrt(max(0.0,sp*sp-dh/cell*3.0)); wa*=.985
            if H2<0: break
    return flow
@nb.njit(parallel=True,fastmath=True)
def thermal(h,tal,n):
    N=h.shape[0]
    for t in range(n):
        o=h.copy()
        for j in nb.prange(1,N-1):
            for i in range(1,N-1):
                s=0.0
                for q,p in ((-1,0),(1,0),(0,-1),(0,1)):
                    d=h[j,i]-h[j+q,i+p]
                    if d>tal: s-=(d-tal)
                    elif d<-tal: s+=(-d-tal)
                o[j,i]+=s*.12
        h[:]=o
t0=time.time(); cell=2*HALF/G
flow=erode(h,600000,1,cell); thermal(h,cell*.95,6)
h=.75*h+.25*gaussian_filter(h,.8); h=constrain(h)
print('erosion',round(time.time()-t0),'s max',h.max())
# ---------- heights used by the game: 512 grid, 1/16 m steps
Hg=np.round(h[::2,::2]*16).clip(-45*16,32000).astype(np.int16)
Hg.tofile('assets/height.i16')
hq=zoom(Hg.astype(np.float64)/16,(G+1)/513,order=1); hs=h
# ---------- derived maps
gy,gx=np.gradient(hs,cell); nl=np.sqrt(gx*gx+gy*gy+1); ny=1/nl
@nb.njit(parallel=True,fastmath=True)
def shadow(h,sx,sy,sz,cell):
    N=h.shape[0]; o=np.ones_like(h); l=np.sqrt(sx*sx+sz*sz); dx=sx/l;dz=sz/l;sl=sy/l
    for j in nb.prange(N):
        for i in range(N):
            m=1.0; k=1.5; H=h[j,i]+2
            while k<260:
                x=i+dx*k;z=j+dz*k
                if x<0 or z<0 or x>=N-1 or z>=N-1: break
                a=int(x);b=int(z);u=x-a;v=z-b
                g=(h[b,a]*(1-u)+h[b,a+1]*u)*(1-v)+(h[b+1,a]*(1-u)+h[b+1,a+1]*u)*v
                r=H+sl*k*cell-g; m=min(m,.5+r/(k*cell*.035))
                if m<=0: m=0.0;break
                k+=1.0+k*.02
            o[j,i]=max(m,0)
    return o
@nb.njit(parallel=True,fastmath=True)
def ao(h,cell):
    N=h.shape[0];o=np.ones_like(h)
    for j in nb.prange(N):
        for i in range(N):
            s=0.0
            for q in range(12):
                a=q/12*6.2832;dx=np.cos(a);dz=np.sin(a);m=0.0;k=2.0
                while k<60:
                    x=int(i+dx*k);z=int(j+dz*k)
                    if x<0 or z<0 or x>=N or z>=N: break
                    m=max(m,(h[z,x]-h[j,i])/(k*cell)); k*=1.45
                s+=1-m/np.sqrt(1+m*m)
            o[j,i]=s/12
    return o
hw=np.maximum(hs,0)
SUNS={'day':(.52,.50,.42),'gold':(.86,.17,.40)}
sd=shadow(hw,*SUNS['day'],cell); sg=shadow(hw,*SUNS['gold'],cell); A=ao(hw,cell)
np.savez('assets/terr.npz',h=hs,flow=flow,sd=sd,sg=sg,ao=A)
# normals (rg) from the eroded surface
Image.fromarray(np.stack([(gx/nl*-.5+.5)*255,(gy/nl*-.5+.5)*255,np.zeros_like(gx)],-1)[:G,:G].clip(0,255).astype(np.uint8)).save('assets/normal.png')
Image.fromarray(np.stack([sd*255,sg*255,A*255],-1)[:G,:G].clip(0,255).astype(np.uint8)).save('assets/light.png')
print('maps',round(time.time()-t0))

pv=np.stack([np.where(hs<0,30,90),np.where(hs<0,80,130),np.where(hs<0,130,70)],-1).astype(float)
pv=np.where((hs>420)[...,None],[150,140,130],pv); pv=np.where((hs>700)[...,None],[240,243,250],pv)
Image.fromarray((pv*(.35+.65*sd[...,None])*(np.clip(.62+(-gx*.52-gy*.42+.5)/nl,0.2,1.4)[...,None]*.8)*A[...,None]).clip(0,255).astype(np.uint8)).save('terr_view.png')
