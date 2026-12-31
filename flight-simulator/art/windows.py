import numpy as np
def sdpoly(px,py,poly):
    p=np.array(poly,float); d=np.full(px.shape,1e9); s=np.ones(px.shape)
    for i in range(len(p)):
        a=p[i];b=p[i-1]; ex=b[0]-a[0];ey=b[1]-a[1]; wx=px-a[0];wy=py-a[1]; t=np.clip((wx*ex+wy*ey)/(ex*ex+ey*ey),0,1)
        d=np.minimum(d,(wx-ex*t)**2+(wy-ey*t)**2); c1=py>=a[1];c2=py<b[1];c3=ex*wy>ey*wx
        s=np.where((c1&c2&c3)|(~c1&~c2&~c3),-s,s)
    return s*np.sqrt(d)
SCREEN=[(-1.17,.485),(-.99,.445),(-.46,.90),(-.46,1.3),(-1.4,1.3)]
DOORW=[(-.79,.36),(-.74,.31),(.20,.31),(.24,.35),(.24,.80),(.20,.84),(-.32,.84)]
REARW=[(.36,.35),(.40,.31),(.90,.36),(.94,.40),(.90,.76),(.86,.80),(.40,.84),(.36,.80)]
BACKW=[(1.06,.70),(1.06,1.2),(1.52,1.2),(1.52,.62)]
def win(z,y): # >0 inside glass (metres)
    r=np.full(z.shape,-1e9)
    for p,rd in((SCREEN,.0),(DOORW,.03),(REARW,.03),(BACKW,.0)): r=np.maximum(r,-(sdpoly(z,y,p)-rd))
    return r
