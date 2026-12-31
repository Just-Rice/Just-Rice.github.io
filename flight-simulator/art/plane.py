import bpy, bmesh, numpy as np, math, os, sys, json
from scipy.interpolate import PchipInterpolator as PI
V=[];F=[];FP=[]   # verts, faces, part per face. game axes: x right, y up, z back
PART={n:i for i,n in enumerate(['nose','cabin','tail','wingL','wingR','ailL','ailR','flapL','flapR','stab','elev','fin','rud','gearN','gearL','gearR','prop','strutL','strutR'])}
def addg(rows,part,closeu=True,cap0=True,cap1=True,partfn=None):
    """rows: list of rings (n,3)"""
    b=len(V); n=len(rows[0])
    for r in rows: V.extend(map(tuple,r))
    for i in range(len(rows)-1):
        for k in range(n if closeu else n-1):
            l=(k+1)%n; F.append((b+i*n+k,b+i*n+l,b+(i+1)*n+l,b+(i+1)*n+k)); FP.append(partfn(i,k) if partfn else PART[part])
    if cap0: F.append(tuple(b+k for k in range(n))[::-1]); FP.append(partfn(0,0) if partfn else PART[part])
    if cap1: F.append(tuple(b+(len(rows)-1)*n+k for k in range(n))); FP.append(partfn(len(rows)-2,0) if partfn else PART[part])
# ---------- fuselage
st=np.array([ # z, half width, bottom, top, exponent
 [-3.00,.30,-.30,.14,2.2],[-2.96,.40,-.40,.21,2.3],[-2.80,.48,-.49,.28,2.5],[-2.40,.535,-.56,.34,2.7],[-1.80,.57,-.61,.40,2.8],[-1.25,.60,-.64,.455,3.0],[-1.02,.61,-.65,.56,3.0],[-.75,.62,-.66,.79,3.1],[-.48,.625,-.66,.965,3.3],
 [-.2,.625,-.66,1.0,3.4],[.5,.62,-.645,1.0,3.3],[.95,.57,-.58,.955,3.0],[1.35,.49,-.48,.79,2.7],[1.8,.40,-.37,.60,2.5],[2.6,.29,-.22,.46,2.3],[3.4,.20,-.08,.39,2.2],[4.2,.125,.04,.345,2.1],[4.7,.07,.12,.31,2.0],[4.88,.03,.17,.27,2.0]])
fw,fb,ft,fe=[PI(st[:,0],st[:,i]) for i in range(1,5)]
def ring(z,n=72,s=1.0):
    w,b,t,e=fw(z),fb(z),ft(z),fe(z); a=np.arange(n)/n*2*np.pi+np.pi/n
    c,si=np.cos(a),np.sin(a); mid=(b+t)/2; hh=(t-b)/2
    x=np.sign(c)*np.abs(c)**(2/e)*w; y=np.sign(si)*np.abs(si)**(2/e)*hh
    k=np.clip((z+1.1)/.5,0,1)*np.clip((1.5-z)/.5,0,1); u=np.clip(y/hh,0,1); x=x*(1-.17*k*u**2)   # tumblehome
    return np.stack([x*s,mid+y*s,np.full(n,z)],1)
zs=np.unique(np.concatenate([np.linspace(-3,-2.7,7),np.linspace(-2.7,-1.3,15),np.linspace(-1.3,1.6,54),np.linspace(1.6,4.88,26)]))
r0=np.random.default_rng(2); j1=r0.integers(-2,3,36).repeat(2); j2=r0.integers(-3,4,36).repeat(2)
i1=int(np.argmin(abs(zs+1.22))); i2=int(np.argmin(abs(zs-1.12)))
pf=lambda i,k: PART['nose'] if i<i1+j1[k] else PART['cabin'] if i<i2+j2[k] else PART['tail']
addg([ring(z) for z in zs],None,partfn=pf)
# ---------- aerofoil surfaces
def foil(c0,c1,t,m,n=18):
    """section polygon for chord fraction c0..c1 (closed loop) thickness t camber m"""
    u=(1-np.cos(np.linspace(0,np.pi,n)))/2; x=c0+(c1-c0)*u
    yt=5*t*(.2969*np.sqrt(x)-.126*x-.3516*x**2+.2843*x**3-.1036*x**4); yc=m*4*x*(1-x)
    return np.concatenate([np.stack([x,yc+yt],1),np.stack([x,yc-yt],1)[::-1][1 if c1==1 else 0:]])
def wing(part,sd,xs,c0,c1,tip=False):
    rows=[]
    for x in xs:
        k=np.clip((x-2.8)/2.7,0,1); ch=1.58-.42*k; le=-.74+.10*k; y=.985+x*.028; th=.125-.015*k
        s=1.0
        if tip and x>5.25: s=math.sqrt(max(0,1-((x-5.25)/.27)**2))
        p=foil(c0,c1,th*max(s,.05),.022*s); zz=le+p[:,0]*ch
        if tip and x>5.25: zz=le+ch*.5+(p[:,0]-.5)*ch*(.80+.20*s)
        rows.append(np.stack([np.full(len(p),sd*x),y+p[:,1]*ch-(1-s)*.02,zz],1))
    addg(rows,part)
for sd,s in((-1,'L'),(1,'R')):
    X=np.concatenate([np.linspace(0.0 if sd>0 else .0,5.25,16),5.25+.27*np.sin(np.linspace(.2,1.5,7))])
    # inboard + aileron bay stop at 72% chord, the tip runs full chord
    wing('wing'+s,sd,np.linspace(0,5.06,16),0,.72)
    wing('wing'+s,sd,np.concatenate([[5.08],np.linspace(5.12,5.25,3),5.25+.268*np.sin(np.linspace(.2,1.5,7))]),0,1,True)
    wing('flap'+s,sd,np.linspace(.66,2.9,8),.728,1)
    wing('ail'+s,sd,np.linspace(2.94,5.04,8),.728,1)
    # strut
    a=np.array([sd*.57,-.5,-.12]);b=np.array([sd*2.75,.985,-.12]); rows=[]
    for t in np.linspace(0,1,6):
        p=foil(0,1,.32,0,9); d=(b-a)/np.linalg.norm(b-a); nr=np.array([-d[1]*sd,d[0]*sd,0]); c=a+(b-a)*t
        rows.append(np.array([c+nr*q[1]*.2+np.array([0,0,(q[0]-.4)*.2]) for q in p]))
    addg(rows,'strut'+s)
def surf(part,P0,P1,axis,c0,c1,th,n=7,round_=True):
    """symmetric surface between root (le,te,pos) and tip; axis 'x' or 'y'"""
    rows=[]; ts=np.concatenate([np.linspace(0,.94,n),[.97,.99,1.0]]) if round_ else np.linspace(0,1,n)
    for t in ts:
        s=math.sqrt(max(.01,1-((t-.94)/.0602)**2)) if (round_ and t>.94) else 1
        le=P0[0]+(P1[0]-P0[0])*t; te=P0[1]+(P1[1]-P0[1])*t; q=P0[2]+(P1[2]-P0[2])*t; ch=te-le
        p=foil(c0,c1,th*s,0,14); zz=le+ch*(.5+(p[:,0]-.5)*(.9+.1*s)); o=np.full(len(p),q)
        rows.append(np.stack([o,.235+p[:,1]*ch,zz],1) if axis=='x' else np.stack([p[:,1]*ch,o,zz],1))
    addg(rows,part)
for sd in(-1,1):
    surf('stab',(3.95,4.98,sd*.03),(4.2,4.92,sd*1.78),'x',0,.58,.10)
    surf('elev',(3.95,4.98,sd*.10),(4.2,4.92,sd*1.78),'x',.59,1,.10)
surf('fin',(3.35,5.02,.22),(4.42,5.22,1.82),'y',0,.60,.09)
surf('rud',(3.35,5.02,.24),(4.42,5.22,1.82),'y',.61,1,.09)
rows=[]  # dorsal fillet
for t in np.linspace(0,1,6):
    z=2.5+t*1.4; hgt=.02+.30*t**2; y0=float(ft(z))-.03; w=.035
    rows.append(np.array([[w,y0,z],[w*.6,y0+hgt*.7,z],[0,y0+hgt,z],[-w*.6,y0+hgt*.7,z],[-w,y0,z]]))
addg(rows,'tail')
# ---------- lathes and blobs
def ell(part,c,r,n=18,m=12,e=2.0,fz=None):
    rows=[]
    for i in range(m+1):
        a=-math.pi/2+math.pi*i/m; z=math.sin(a); s=max(math.cos(a),.02); q=np.arange(n)/n*2*np.pi
        cx=np.sign(np.cos(q))*np.abs(np.cos(q))**(2/e); cy=np.sign(np.sin(q))*np.abs(np.sin(q))**(2/e); k=fz(z) if fz else 1
        rows.append(np.stack([c[0]+cx*s*r[0]*k,c[1]+cy*s*r[1]*k,np.full(n,c[2]+z*r[2])],1))
    addg(rows,part)
def wheel(part,c,R,w):
    rows=[]
    for x,r in((-.5,.45),(-.5,.62),(-.46,.86),(-.3,.97),(0,1),(.3,.97),(.46,.86),(.5,.62),(.5,.45)):
        q=np.arange(28)/28*2*np.pi; rows.append(np.stack([np.full(28,c[0]+x*w),c[1]+np.cos(q)*r*R,c[2]+np.sin(q)*r*R],1))
    addg(rows,part)
def bar(part,a,b,r0,r1,n=10,fl=1.0):
    a=np.array(a,float);b=np.array(b,float);d=(b-a)/np.linalg.norm(b-a); u=np.cross(d,[0,0,1]); u=u/np.linalg.norm(u) if np.linalg.norm(u)>.1 else np.array([1.,0,0]); w=np.cross(d,u); q=np.arange(n)/n*2*np.pi
    addg([np.array([p+u*math.cos(t)*r+w*math.sin(t)*r*fl for t in q]) for p,r in((a,r0),(a+(b-a)*.5,(r0+r1)/2),(b,r1))],part)
pant=lambda z:1-.32*max(z,0)**1.6
for sd,s in((-1,'L'),(1,'R')):
    bar('gear'+s,(sd*.42,-.58,.36),(sd*1.24,-1.27,.44),.032,.022,8,3.0); wheel('gear'+s,(sd*1.27,-1.31,.44),.29,.17); ell('gear'+s,(sd*1.27,-1.24,.52),(.145,.21,.56),fz=pant,e=2.4)
bar('gearN',(0,-.5,-2.12),(0,-1.2,-2.2),.045,.035); wheel('gearN',(0,-1.34,-2.2),.26,.14); ell('gearN',(0,-1.27,-2.13),(.125,.19,.48),fz=pant,e=2.4)
# prop: spinner + two twisted blades around (0,-.08)
PY=-.08
rows=[]
for t in np.linspace(0,1,10):
    r=.205*math.sqrt(1-(1-t)**2.2) if t>0 else .012; q=np.arange(24)/24*2*np.pi; rows.append(np.stack([np.cos(q)*r,PY+np.sin(q)*r,np.full(24,-3.40+.38*t)],1))
addg(rows,'prop')
for sg in(1,-1):
    rows=[]
    for t in np.linspace(.12,1,14):
        r=t*.98; c=.17*(.55+1.1*t-1.05*t**2.2)*(1 if t<.93 else math.sqrt(max(.03,1-((t-.93)/.072)**2))); tw=math.radians(62-44*t); p=foil(0,1,.17-.09*t,.03,8)
        zz=(p[:,0]-.4)*c; yy=p[:,1]*c; rows.append(np.stack([sg*(zz*math.cos(tw)-yy*math.sin(tw)),np.full(len(p),PY+sg*r),-3.2+zz*math.sin(tw)+yy*math.cos(tw)],1))
    addg(rows,'prop')
# small fittings
bar('nose',(.22,-.55,-2.3),(.27,-.78,-2.2),.035,.032); bar('cabin',(0,1.05,.35),(0,1.38,.62),.012,.006,6); bar('tail',(0,.75,1.45),(0,1.02,1.62),.010,.005,6)
bar('wingL',(-3.2,.96,-.6),(-3.2,.9,-1.0),.012,.01,6); ell('fin',(0,1.86,4.86),(.03,.045,.05),8,6)
for sd,s in((-1,'L'),(1,'R')): ell('wing'+s,(sd*5.50,1.135,-.42),(.05,.03,.09),8,6)
for sd in(-1,1): bar('stab',(sd*.12,.235,4.05),(sd*.1,.235,4.06),.02,.02,5)
# ================= Blender: mesh, normals, unwrap, bakes
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
me=bpy.data.meshes.new('plane'); me.from_pydata(V,[],F); me.attributes.new('part','INT','FACE').data.foreach_set('value',FP)
bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
ob=bpy.data.objects.new('plane',me); sc.collection.objects.link(ob); bpy.context.view_layer.objects.active=ob; ob.select_set(True)
me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(38))
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62),island_margin=.0025,area_weight=.2); bpy.ops.object.mode_set(mode='OBJECT')
sc.render.engine='CYCLES'; sc.cycles.device='CPU'
RES=int(sys.argv[1]) if len(sys.argv)>1 else 2048
def bake(kind,socket=None,spp=1):
    im=bpy.data.images.new('b',RES,RES,alpha=False,float_buffer=True); im.colorspace_settings.name='Non-Color'
    m=bpy.data.materials.new('m'); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); o=nt.nodes.new('ShaderNodeOutputMaterial'); t=nt.nodes.new('ShaderNodeTexImage'); t.image=im; nt.nodes.active=t
    if socket: e=nt.nodes.new('ShaderNodeEmission'); nt.links.new(socket(nt),e.inputs[0]); nt.links.new(e.outputs[0],o.inputs[0])
    else: b=nt.nodes.new('ShaderNodeBsdfDiffuse'); nt.links.new(b.outputs[0],o.inputs[0])
    me.materials.clear(); me.materials.append(m); sc.cycles.samples=spp
    bpy.ops.object.bake(type=kind,margin=6,margin_type='EXTEND'); a=np.empty(RES*RES*4,np.float32); im.pixels.foreach_get(a); return a.reshape(RES,RES,4)[...,:3]
def spos(nt): n=nt.nodes.new('ShaderNodeNewGeometry'); return n.outputs['Position']
def snor(nt): n=nt.nodes.new('ShaderNodeNewGeometry'); return n.outputs['Normal']
def spart(nt): n=nt.nodes.new('ShaderNodeAttribute'); n.attribute_name='part'; return n.outputs['Fac']
pos=bake('EMIT',spos); nor=bake('EMIT',snor); part=np.rint(bake('EMIT',spart)[...,0]).astype(int)
w=bpy.data.worlds.new('w'); sc.world=w; w.light_settings.distance=1.2
ao=bake('AO',None,48)[...,0]
np.savez('assets/plane_bake.npz',pos=pos,nor=nor,part=part,ao=ao)
# ---------- export
me.calc_loop_triangles(); nt=len(me.loop_triangles); tl=np.empty(nt*3,int); me.loop_triangles.foreach_get('loops',tl); pl=np.empty(nt,int); me.loop_triangles.foreach_get('polygon_index',pl)
co=np.empty(len(me.vertices)*3); me.vertices.foreach_get('co',co); co=co.reshape(-1,3); lv=np.empty(len(me.loops),int); me.loops.foreach_get('vertex_index',lv)
cn=np.empty(len(me.loops)*3); me.corner_normals.foreach_get('vector',cn); cn=cn.reshape(-1,3); uv=np.empty(len(me.loops)*2); me.uv_layers[0].uv.foreach_get('vector',uv); uv=uv.reshape(-1,2)
fp=np.array(FP)[pl]
rec=np.concatenate([np.round(co[lv[tl]]*5000),np.repeat(fp,3)[:,None],np.round(cn[tl]*127),np.zeros((nt*3,1)),np.round(uv[tl]*65535)],1).astype(np.int64)
u,inv=np.unique(rec,axis=0,return_inverse=True); inv=inv.reshape(-1,3); order=np.argsort(fp,kind='stable'); inv=inv[order]; fps=fp[order]
buf=np.zeros(len(u),dtype=[('p','<i2',4),('n','i1',4),('t','<u2',2)]); buf['p']=u[:,:4]; buf['n']=u[:,4:8]; buf['t']=u[:,8:10]
assert len(u)<65536
buf.tofile('assets/plane.vtx'); inv.astype('<u2').tofile('assets/plane.idx')
rng={n:[int((fps<i).sum()*3),int((fps==i).sum()*3)] for n,i in PART.items()}
json.dump(dict(ranges=rng,nv=len(u),nt=nt),open('assets/plane.json','w')); print(len(u),'verts',nt,'tris')
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('assets/plane.blend'))
