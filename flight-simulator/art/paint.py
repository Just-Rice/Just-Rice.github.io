import numpy as np, heapq, json
from scipy.ndimage import zoom, gaussian_filter, distance_transform_edt
from scipy.spatial import cKDTree
from PIL import Image, ImageDraw
import re
src=open('terrain.py').read(); exec(src[:src.index("c=np.linspace(-HALF")])   # noise helpers + airport constants
D=np.load('assets/terr.npz'); P=2048; HALF=10000
c=(np.arange(P)+.5)/P*2*HALF-HALF; X,Z=np.meshgrid(c,c)
up=lambda a:zoom(a[:-1,:-1] if a.shape[0]==1025 else a,P/1024,order=1)
h=up(D['h']); ao=up(D['ao']); flow=up(np.log1p(gaussian_filter(D['flow'],.6))); cell=2*HALF/P
gy,gx=np.gradient(gaussian_filter(h,1.2),cell); sl=np.hypot(gx,gy)
rng=np.random.default_rng(4)
px=lambda x:(x+HALF)/(2*HALF)*P
# ---------- towns and roads
TOWNS=[(2500,1130,420,70,.2),(3700,-5150,430,60,-.3),(-3300,-1700,380,48,.6),(-800,6250,300,26,.1),(980,-1150,190,20,.35),(6100,-2300,260,24,.0)]
hc=D['h'][:-1,:-1].reshape(256,4,256,4).mean((1,3)); g=2*HALF/256
gz_,gx_=np.gradient(hc,g); cost=1+np.hypot(gx_,gz_)*45+np.where(hc<3,60,0)+rng.random(hc.shape)*.8
def route(a,b):
    s=(int((a[1]+HALF)/g),int((a[0]+HALF)/g)); e=(int((b[1]+HALF)/g),int((b[0]+HALF)/g)); dist={s:0}; prev={}; q=[(0,s)]
    while q:
        d,u=heapq.heappop(q)
        if u==e: break
        if d>dist[u]: continue
        for i in(-1,0,1):
            for j in(-1,0,1):
                v=(u[0]+i,u[1]+j)
                if (i or j) and 0<=v[0]<256 and 0<=v[1]<256:
                    # never cross a runway strip
                    x=v[1]*g-HALF; z=v[0]*g-HALF
                    if (abs(x)<130 and abs(z)<1050) or (abs(x-5200)<750 and abs(z+3800)<110): continue
                    nd=d+cost[v]*(1.414 if i and j else 1)
                    if nd<dist.get(v,1e18): dist[v]=nd; prev[v]=u; heapq.heappush(q,(nd,v))
    p=[e]
    while p[-1]!=s: p.append(prev[p[-1]])
    p=np.array(p[::-1],float); pts=np.stack([(p[:,1]+.5)*g-HALF,(p[:,0]+.5)*g-HALF],1)
    k=np.ones(5)/5; q=np.pad(pts,((2,2),(0,0)),'edge'); pts=np.stack([np.convolve(q[:,i],k,'valid') for i in(0,1)],1); pts[0]=a[:2]; pts[-1]=b[:2]; return pts
home=(215,330); east=(5080,-3690)
roads=[route(home,TOWNS[0]),route(TOWNS[0],TOWNS[5]),route(east,TOWNS[1]),route(east,TOWNS[5]),route(home,TOWNS[4]),route(TOWNS[4],TOWNS[2]),route(TOWNS[4],TOWNS[1]),route(TOWNS[0],TOWNS[3])]
SS=2; rd=Image.new('L',(P*SS,P*SS)); dr=ImageDraw.Draw(rd)
for r in roads: dr.line([(px(x)*SS,px(z)*SS) for x,z in r],fill=255,width=2,joint='curve')
houses=[]; townm=np.zeros((P,P))
for (tx,tz,R,n,a) in TOWNS:
    ca,sa=np.cos(a),np.sin(a); T=lambda u,v:(tx+u*ca-v*sa,tz+u*sa+v*ca)
    townm=np.maximum(townm,np.clip(1.15-np.hypot(X-tx,Z-tz)/R+(fbm(X/160,Z/160,2)-.5)*.6,0,1))
    step=92; k=int(R/step)
    for i in range(-k,k+1):
        L=np.sqrt(max(R*R-(i*step)**2,0))*.92
        if L<50: continue
        for f in (0,1):
            p,q=((-L,i*step),(L,i*step)) if f==0 else ((i*step,-L),(i*step,L)); dr.line([tuple(px(w)*SS for w in T(*p)),tuple(px(w)*SS for w in T(*q))],fill=215,width=2)
        for s in (-1,1):
            u=-L+22
            while u<L-14:
                if abs(((u+step/2)%step)-step/2)>17:
                    x,z=T(u+rng.uniform(-3,3),i*step+s*rng.uniform(19,23)); y=D['h'][int((z+HALF)/19.53125),int((x+HALF)/19.53125)]
                    dc=np.hypot(x-tx,z-tz)/R
                    if y>4 and rng.random()<.93-.35*dc and not(abs(x)<170 and abs(z)<2400) and not(abs(z+3800)<140 and abs(x-5200)<2300):
                        houses.append((x,z,a+(0 if s>0 else np.pi),3 if (dc<.36 and rng.random()<.5) else int(rng.integers(0,3)),rng.random()))
                u+=rng.uniform(21,30)
# isolated farms beside the roads
for r in roads:
    for i in range(6,len(r)-6,5):
        if rng.random()<.6:
            t=r[i+1]-r[i]; t/=np.hypot(*t)+1e-6; s=rng.choice([-1,1]); x,z=r[i]+np.array([-t[1],t[0]])*s*rng.uniform(32,60); y=D['h'][int((z+HALF)/19.53),int((x+HALF)/19.53)]
            if y>4 and not(abs(x)<220 and abs(z)<2600) and not(abs(z+3800)<200 and abs(x-5200)<2600):
                an=np.arctan2(t[1],t[0]); houses.append((x,z,an,int(rng.integers(0,3)),rng.random())); 
                if rng.random()<.7: houses.append((x-t[1]*s*34+t[0]*12,z+t[0]*s*34+t[1]*12,an+.1,4,rng.random()))
roadm=np.asarray(rd.resize((P,P),Image.BOX),np.float32)/255
rdist=distance_transform_edt(roadm<.25)*cell
print('houses',len(houses))
# ---------- land use masks
apm=np.zeros((P,P),bool); near=np.full((P,P),1e9)
for ap in AP:
    dx=np.maximum(np.abs(X-ap['x'])-(150 if ap['axis']=='z' else ap['len']/2+80),0); dz=np.maximum(np.abs(Z-ap['z'])-(150 if ap['axis']=='x' else ap['len']/2+80),0); near=np.minimum(near,np.hypot(dx,dz))
for ap in AP:
    al=(np.abs(Z-ap['z']) if ap['axis']=='z' else np.abs(X-ap['x']))-ap['len']/2; la=np.abs(X-ap['x']) if ap['axis']=='z' else np.abs(Z-ap['z'])
    apm|=(al>-50)&(al<2300)&(la<140+al*.09)
fn=fbm(X/900+5,Z/900+2,5)
farm=sm(.075,.045,sl)*sm(4,9,h)*sm(130,85,h)*sm(.50,.44,fn)*(near>20)*(townm<.12)
forest=sm(.47,.53,fn+(fbm(X/170,Z/170,3)-.5)*.16)*sm(5,11,h)*sm(560,430,h+(fbm(X/300,Z/300,3)-.5)*160)*sm(.85,.6,sl)
forest*=(near>25)*(~apm)*(townm<.2)*(rdist>14)
# ---------- fields: jittered, rotated plots
ca,sa=np.cos(.35),np.sin(.35); w1=(fbm(X/800,Z/800,2)-.5)*500; U=(X*ca+Z*sa+w1); V=(-X*sa+Z*ca+w1*.6)
gu,gv=np.meshgrid(np.arange(-60,61),np.arange(-80,81)); seeds=np.stack([gu*230+rng.uniform(-70,70,gu.shape),gv*170+rng.uniform(-45,45,gu.shape)],-1).reshape(-1,2)
tr=cKDTree(seeds*[1,1.25]); dd,ii=tr.query(np.stack([U,V*1.25],-1).reshape(-1,2),k=2,workers=2); dd=dd.reshape(P,P,2); ii=ii[:,0].reshape(P,P)
PAL=np.array([[92,116,52],[112,128,58],[168,150,84],[186,168,98],[122,98,68],[70,100,44],[136,140,72],[104,122,62],[150,138,84]],float)
pr=np.random.default_rng(9); pc=PAL[pr.integers(0,len(PAL),len(seeds))]*(1+pr.uniform(-.08,.08,(len(seeds),1))); pa=pr.uniform(0,np.pi,len(seeds))
field=pc[ii]; th=pa[ii]; rows=np.sin((U*np.cos(th)+V*np.sin(th))*2*np.pi/27); field=field*(1+.055*rows[...,None])
hedge=sm(9,4,dd[...,1]-dd[...,0])
field=field*(1-hedge[...,None]*.75)+np.array([48,66,34])*hedge[...,None]*.75
n1=fbm(X/60,Z/60,4)-.5; n2=fbm(X/420+9,Z/420,4)-.5; n3=gaussian_filter(rng.random((P,P))-.5,.6)*1.2
mix=lambda a,b,t:a*(1-t[...,None])+b*t[...,None]
grass=mix(np.broadcast_to(np.array([98,118,58.]),(P,P,3)),np.array([138,134,80.]),np.clip(.4+n2*1.8+sm(60,350,h)*.35,0,1))
C=grass*(1+n1[...,None]*.35)
C=mix(C,np.array([116,108,82.]),sm(260,460,h+n1*160)*.65)          # high moor
C=mix(C,field,farm)
fc=np.array([44,64,33.])*(1+n1[...,None]*.5+n3[...,None]*.35)
C=mix(C,fc,np.clip(forest*1.1,0,1)*.92)
strata=np.sin(h*.16+fbm(X/240,Z/240,3)*9)*.5+.5
rock=mix(np.broadcast_to(np.array([104,97,90.]),(P,P,3)),np.array([142,133,121.]),strata*.6)*(1+n1[...,None]*.45+n3[...,None]*.12)*(.72+.4*ao[...,None])
rk=np.clip(sm(.42,.68,sl+n1*.22)+sm(520,640,h+n1*200),0,1); C=mix(C,rock,rk)
scree=np.array([128,120,108.]); C=mix(C,scree*(1+n3[...,None]*.12),sm(1.8,3.6,flow)*sm(.12,.35,sl)*sm(80,250,h)*.55)
snow=sm(560,760,h+n1*230-gy*110)*sm(1.35,.75,sl+n1*.3); C=mix(C,np.array([236,241,248.])*(1+n1[...,None]*.05),snow)
beach=sm(4.6,2.2,h+n1*2.2)*sm(.35,.16,sl); C=mix(C,np.array([204,188,146.])*(1+n3[...,None]*.05+n1[...,None]*.12),beach); C=mix(C,np.array([112,106,96.])*(1+n1[...,None]*.5),sm(9,3,h)*sm(.2,.4,sl))
C=mix(C,np.array([132,124,92.])*(1+n1[...,None]*.5+n3[...,None]*.18),townm*.55)
wet=sm(1.2,.1,h); C=C*(1-.42*wet[...,None])
C=mix(C,np.array([102,98,92.]),np.clip(roadm*1.25,0,1)*(h>0.5))
mow=(near<260); stripe=np.sign(np.sin(X*2*np.pi/52)); C=np.where((near<1)[...,None],C*0+np.array([96,122,56.])*(1+.035*stripe[...,None]+n1[...,None]*.16),C)
m=(forest.reshape(512,4,512,4).mean((1,3))*15).round().clip(0,15).astype(np.uint8); (m[:,::2]|(m[:,1::2]<<4)).tofile('assets/forest.u4')
# hedgerow / garden trees
ex=[]
cand=np.argwhere((hedge>.5)&(farm>.6)); cand=cand[rng.permutation(len(cand))[:3200]]
for j,i in cand: ex.append((X[j,i],Z[j,i]))
cand=np.argwhere((townm>.25)&(roadm<.1)&(h>4)); cand=cand[rng.permutation(len(cand))[:1500]]
ht=cKDTree(np.array(houses)[:,:2])
for j,i in cand:
    if ht.query((X[j,i],Z[j,i]))[0]>13: ex.append((X[j,i],Z[j,i]))
ex=[e for e in ex if not apm[int(px(e[1])),int(px(e[0]))] and near[int(px(e[1])),int(px(e[0]))]>30]
# soft contact shadows under houses and single trees
sh=Image.new('L',(P*2,P*2)); ds=ImageDraw.Draw(sh)
def blob(x,z,r,v):
    cx,cy=px(x-r*.55)*2,px(z-r*.45)*2; rr=r/cell*2; ds.ellipse([cx-rr,cy-rr,cx+rr,cy+rr],fill=v)
for hh in houses: blob(hh[0],hh[1],13,150)
for e in ex: blob(e[0],e[1],7,120)
sh=gaussian_filter(np.asarray(sh.resize((P,P),Image.BOX),np.float32)/255,.8)
C=C*(1-.55*sh[...,None])
Image.fromarray(C.clip(0,255).astype(np.uint8)).save('assets/ground.webp',quality=90,method=6)
np.round(np.array(ex)*1.6).astype(np.int16).tofile('assets/extra.i16')
Hs=np.array(houses); np.stack([Hs[:,0]*1.6,Hs[:,1]*1.6,(Hs[:,2]%(2*np.pi))*1000,Hs[:,3]*1000+Hs[:,4]*999],1).round().astype(np.int16).tofile('assets/houses.i16')
print('extra trees',len(ex))
lit=(np.clip((-gx*.52-gy*.42+.5)/np.sqrt(1+sl*sl),0,1)*up(D['sd'])*.85+.28)*ao
o=C*lit[...,None]; o[h<0]=np.array([28,70,105.])+np.clip(h[h<0][:,None]+12,0,12)*np.array([4,8,6.])
Image.fromarray(o.clip(0,255).astype(np.uint8)).save('ground_view.png')
