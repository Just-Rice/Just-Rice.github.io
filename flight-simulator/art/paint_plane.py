import numpy as np, json
from PIL import Image, ImageDraw, ImageFont
from windows import *
import sys; sys.path.insert(0,'.')
B=np.load('assets/plane_bake.npz'); pos,nor,part,ao=B['pos'],B['nor'],B['part'],B['ao']
R=pos.shape[0]; x,y,z=pos[...,0],pos[...,1],pos[...,2]; ax=np.abs(x)
P=['nose','cabin','tail','wingL','wingR','ailL','ailR','flapL','flapR','stab','elev','fin','rud','gearN','gearL','gearR','prop','strutL','strutR']; ID={n:i for i,n in enumerate(P)}
is_=lambda *n:np.isin(part,[ID[i] for i in n])
WHITE=np.array([238,240,242.]);RED=np.array([186,24,26.]);NAVY=np.array([22,36,72.]);BLACK=np.array([24,25,27.]);METAL=np.array([178,182,188.]);GLASS=np.array([16,24,30.])
C=np.broadcast_to(WHITE,pos.shape).copy(); M=np.full((R,R),255.)   # material: 255 paint, 190 metal, 130 glass, 215 rubber/matte
aa=lambda d,w=.004:np.clip(d/w+.5,0,1)
def put(col,m,mat=None):
    global C,M
    m=np.clip(m,0,1); C=C*(1-m[...,None])+np.asarray(col)*m[...,None]
    if mat is not None: M=M*(1-m)+mat*m
fus=is_('nose','cabin','tail'); smf=lambda a,b,t:(lambda q:q*q*(3-2*q))(np.clip((t-a)/(b-a),0,1))
# sweeping stripes along the fuselage
yc=-.16+.42*smf(-1.2,4.3,z)+.05*np.sin(np.clip((z+3)/4,0,1)*3.14); hw=.115-.055*smf(0,4.4,z)+.10*smf(-1.2,-3.0,z)
put(RED,fus*aa(hw-np.abs(y-yc))); put(NAVY,fus*aa(.020-np.abs(y-(yc-hw-.052)))); put(NAVY,fus*aa(.010-np.abs(y-(yc+hw+.034))))
put(NAVY,fus*aa((yc-hw-.30-.05*smf(-2,2,z))-y)*(1-smf(1.0,3.6,z)))
# cowl: matte anti-glare panel, intakes, lamp
put(np.array([38,40,44.]),is_('nose')*aa(.30-ax)*aa(y-.16)*aa(z+2.86)*(nor[...,1]>.5),215)
fr=is_('nose')&(z<-2.93)
for sx in(-1,1): put(BLACK,fr*aa(1-np.hypot((x-sx*.235)/.105,(y+.02)/.075),.06),215)
put(BLACK,fr*aa(1-np.hypot(x/.14,(y+.225)/.045),.06),215); put(np.array([235,240,245.]),fr*aa(1-np.hypot(x/.06,(y+.225)/.035),.06),130)
# lifting surfaces
wingy=is_('wingL','wingR','ailL','ailR'); put(RED,wingy*aa(ax-4.75-(z+.1)*.22)); put(NAVY,wingy*aa(.03-np.abs(ax-4.66-(z+.1)*.22)))
put(RED,is_('stab','elev')*aa(ax-1.32-(z-4.4)*.18)); put(NAVY,is_('stab','elev')*aa(.02-np.abs(ax-1.265-(z-4.4)*.18)))
ff=is_('fin','rud'); d=y-(.62+(z-4.3)*.42); put(RED,ff*aa(d)); put(NAVY,ff*aa(.025-np.abs(d+.06))); put(WHITE,ff*aa(.02-np.abs(d-.52)))
put(METAL,(is_('wingL','wingR')&(ax>.7))*aa(.018-(z+.735-.10*np.clip((ax-2.8)/2.7,0,1))),190)   # polished leading edge
# registration + fin emblem, drawn once and projected on both sides
f=lambda s:ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-BoldOblique.ttf',s)
def decal(txt,z0,z1,y0,y1,col,mask,flip):
    W,H=1600,int(1600*(y1-y0)/(z1-z0)); im=Image.new('L',(W,H)); d=ImageDraw.Draw(im); s=H; 
    while d.textlength(txt,font=f(s))>W*.96: s-=4
    d.text((W/2,H/2),txt,font=f(s),fill=255,anchor='mm'); a=np.asarray(im)/255.
    u=(z-z0)/(z1-z0); u=1-u if flip else u; v=(y1-y)/(y1-y0); ok=(u>0)&(u<1)&(v>0)&(v<1)
    t=np.zeros((R,R)); t[ok]=a[(v[ok]*(H-1)).astype(int),(u[ok]*(W-1)).astype(int)]; put(col,t*mask)
decal('N36FS',1.55,2.85,.235,.46,NAVY,fus&(x>.03),True); decal('N36FS',1.55,2.85,.235,.46,NAVY,fus&(x<-.03),False)
# --- structure: panel lines, rivets, doors, hinges
line=np.zeros((R,R)); rv=np.zeros((R,R))
def ln(d,mask,w=.0035): 
    global line; line=np.maximum(line,mask*np.clip(1-np.abs(d)/w,0,1))
def riv(d,s,mask,pitch=.045):
    global rv; q=np.hypot(d,((s/pitch)%1-.5)*pitch); rv=np.maximum(rv,mask*np.clip(1.4-q/.0042,0,1))
for zz in(-2.62,-1.27,-.42,.30,1.05,1.62,2.25,2.95,3.65,4.3): ln(z-zz,fus); riv(z-zz-.022,y+ax,fus); riv(z-zz+.022,y+ax,fus)
ln(y+.02,is_('nose')*(z>-2.62),.004); 
for yy in(-.45,.02,.24): riv(y-yy,z,fus*(z>-1.27))
door=sdpoly(z,y,[(-.86,.27),(-.84,-.42),(.20,-.42),(.30,-.30),(.30,.86),(-.36,.88)]); ln(door,is_('cabin')*(ax>.3),.0055)
hn=is_('cabin')*(ax>.4)*aa(.055-np.abs(z-.16))*aa(.012-np.abs(y-.08)); put(METAL,hn,190)
wg=is_('wingL','wingR')
for xx in np.arange(.62,5.2,.505): ln(ax-xx,wg,.003); riv(ax-xx-.02,z,wg*(ax>.5)); riv(ax-xx+.02,z,wg*(ax>.5))
for zz in(-.45,-.12,.2): riv(z-zz,ax,wg*(ax>.5))
fuel=wg*(nor[...,1]>.5); dd=np.hypot(ax-1.25,z+.25); ln(dd-.055,fuel,.005); put(METAL,fuel*aa(.045-dd),190)
cs=is_('ailL','ailR','flapL','flapR')
for xx in np.arange(.7,5.1,.11): ln(ax-xx,cs,.0028)
for xx in np.arange(.2,1.7,.13): ln(ax-xx,is_('elev'),.0028)
for yy in np.arange(.4,1.8,.14): ln(y-yy,is_('rud'),.0028)
for xx in(.5,.95,1.4): riv(ax-xx,z,is_('stab'))
C*=(1-.62*line[...,None])*(1-.22*rv[...,None])
# --- glass
g=win(z,y); cab=is_('nose','cabin','tail')*(z>-1.3)*(z<1.6)
frame=cab*aa(g+.028); put(np.array([206,208,212.]),frame*(1-aa(g))*(.9)); ln(g+.028,cab,.004)
put(GLASS,cab*aa(g),130); put(np.array([44,60,70.]),cab*aa(g)*np.clip((y-.62)*1.6,0,.6)*(z>-.5))
C*=(1-.5*(cab*np.clip(1-np.abs(g+.028)/.0045,0,1))[...,None])
# --- gear, prop, struts
def wheelc(cx,cy,cz,Rw,m):
    r=np.hypot(y-cy,z-cz); w=m*(np.abs(ax-cx)<.095)*(r<Rw+.012); return r,w
for cx,cy,cz,Rw,m in((1.27,-1.31,.44,.29,is_('gearL','gearR')),(0,-1.34,-2.2,.26,is_('gearN'))):
    r,w=wheelc(cx,cy,cz,Rw,m); tyre=w*(r>.13)*(y<cy-.02); put(np.array([30,30,31.]),tyre,215); put(METAL*.8,w*(r<=.16)*(np.abs(ax-cx)>.055),190)
    pant=m*(~(tyre>0)); hy=y-cy; put(RED,pant*aa(.018+.02*(z-cz)-np.abs(hy-.05-.12*(z-cz))))
leg=is_('gearL','gearR')*(y>-1.05); put(WHITE*.95,leg)
bl=is_('prop'); rr=np.hypot(x,y+.08); blade=bl*(rr>.17)*(z>-3.36); put(np.array([44,45,48.]),blade,215); put(np.array([232,186,38.]),blade*aa(rr-.86)*aa(.95-rr)); put(np.array([232,232,232.]),blade*aa(rr-.95)); put(RED,bl*(1-np.clip(blade,0,1)),255)
# exhaust, soot, light wear, lamps
ex=is_('nose')*(y<-.545)*(ax>.2)*(ax<.32)*(z>-2.35)*(z<-2.15); put(np.array([92,84,78.]),ex,190)
soot=fus*np.exp(-((x-.24)/.12)**2)*smf(-.38,-.62,y)*smf(-2.3,-2.0,z)*np.exp(-np.clip(z+2.2,0,None)/1.3); C*=(1-.55*soot[...,None])
rng=np.random.default_rng(1)
from scipy.ndimage import map_coordinates
gr=rng.random((48,48,48)); nz3=lambda k:map_coordinates(gr,[(x*k)%47,(y*k)%47,(z*k)%47],order=1,mode='wrap')
grime=nz3(2.3)*.6+nz3(9)*.4; C*=(1-.10*np.clip((grime-.45)*2.4,0,1)*(M>240))[...,None]
C*=(1-.12*np.clip(-nor[...,1],0,1)*np.clip(grime*1.6-.4,0,1))[...,None]
nav=wg*(ax>5.46)*(z<-.33)*(y>1.10); put([200,20,20],nav*(x<0),130); put([20,170,70],nav*(x>0),130); put([190,20,16],is_('fin')*(y>1.825)*(z>4.8)*(z<4.92),130)
C*=(.42+.58*np.clip(ao*1.12,0,1)**1.1)[...,None]
img=np.concatenate([C.clip(0,255),M[...,None].clip(0,255)],-1).astype(np.uint8)[::-1]
Image.fromarray(img[...,:3]).save('assets/plane_rgb.png'); Image.fromarray(img[...,3]).save('assets/plane_mat.png')
Image.fromarray(img,'RGBA').save('assets/plane_tex.webp',quality=84,alpha_quality=80,method=6,exact=True)
import os; print(os.path.getsize('assets/plane_tex.webp')//1024,'KB')
