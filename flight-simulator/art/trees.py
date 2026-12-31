import bpy, math, random, os, numpy as np
from mathutils import Vector
os.makedirs('tr',exist_ok=True)
def build(kind,seed):
    random.seed(seed); V=[];F=[];C=[];N=[]
    def tri(p,col,nr):
        b=len(V); V.extend(p); F.append(tuple(range(b,b+len(p)))); C.append(col); N.append(nr)
    def limb(a,b,r0,r1,col,n=7):
        a=Vector(a);b=Vector(b);d=(b-a).normalized(); u=d.orthogonal().normalized(); w=d.cross(u)
        for i in range(n):
            t0=i/n*6.283;t1=(i+1)/n*6.283; o0=u*math.cos(t0)+w*math.sin(t0); o1=u*math.cos(t1)+w*math.sin(t1)
            tri([a+o0*r0,a+o1*r0,b+o1*r1,b+o0*r1],col,(o0+o1).normalized())
    bark=(.12,.085,.055)
    def vary(c,a=.25):
        k=1+random.uniform(-a,a); return (c[0]*k*random.uniform(.85,1.2),c[1]*k,c[2]*k*random.uniform(.8,1.15))
    if kind in('pine','fir'):
        base={'pine':(.052,.125,.052),'fir':(.040,.105,.062)}[kind]; R={'pine':.27,'fir':.21}[kind]
        limb((0,0,0),(0,0,.96),.022,.003,bark)
        nw=34 if kind=='fir' else 26
        for i in range(nw):
            t=i/(nw-1); z=.13+.84*t; rad=R*(1-t)**(.85 if kind=='fir' else .7)+.025
            rad*=random.uniform(.82,1.12)
            for j in range(9):
                a=j/9*6.283+i*1.7+random.uniform(-.3,.3); d=Vector((math.cos(a),math.sin(a),0)); side=Vector((-d.y,d.x,0))
                col=vary(base)
                for k in range(16):
                    u=(k+random.random())/16; droop=-.55*u*u*rad+.14*u*rad
                    p=Vector((0,0,z))+d*(u*rad)+Vector((0,0,droop))+side*random.uniform(-.3,.3)*rad*(1-u*.6)
                    s=.030*(1-.35*u)+.006
                    cc=vary(col,.18); tip=(cc[0]*(1+.7*u),cc[1]*(1+.55*u),cc[2]*(1+.2*u))
                    tri([p+side*s*.55,p-side*s*.55,p+d*s*1.5+Vector((0,0,-s*.6))],tip,(d*.75+Vector((0,0,.55+random.uniform(-.2,.2)))).normalized())
    else:
        base={'oak':(.085,.165,.040),'birch':(.150,.225,.048)}[kind]
        cz={'oak':.62,'birch':.64}[kind]; rx={'oak':.275,'birch':.22}[kind]; rz={'oak':.34,'birch':.35}[kind]
        tb=(.45,.43,.38) if kind=='birch' else bark
        limb((0,0,0),(0,0,cz),.030 if kind=='oak' else .018,.01,tb)
        clumps=[]
        for i in range(80 if kind=='oak' else 64):
            while True:
                v=Vector((random.uniform(-1,1),random.uniform(-1,1),random.uniform(-1,1)))
                if .35<v.length<1: break
            c=Vector((v.x*rx,v.y*rx,cz+v.z*rz)); clumps.append(c)
            if i%4==0: limb((0,0,cz-rz*.7+random.random()*.2),c,.010,.002,tb,5)
        for c in clumps:
            col=vary(base,.3); r=random.uniform(.05,.085)*(1 if kind=='oak' else .8)
            for k in range(150):
                o=Vector((random.gauss(0,1),random.gauss(0,1),random.gauss(0,1))).normalized()*r*random.uniform(.55,1.1); p=c+o
                nr=((p-Vector((0,0,cz))).normalized()*.65+o.normalized()*.5+Vector((0,0,.15))).normalized()
                a=Vector((random.gauss(0,1),random.gauss(0,1),random.gauss(0,1))).normalized(); b=a.orthogonal().normalized(); s=.0145
                tri([p+a*s,p+b*s*.55,p-a*s,p-b*s*.55],vary(col,.2),nr)
    return V,F,C,N
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=24; sc.cycles.use_denoising=False
sc.render.film_transparent=True; sc.render.resolution_x=256; sc.render.resolution_y=384; sc.view_settings.view_transform='Raw'; sc.render.filter_size=1.2
sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'
cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=1.02; co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); co.location=(0,-5,.5); co.rotation_euler=(math.pi/2,0,0); sc.camera=co
w=bpy.data.worlds.new('w'); sc.world=w; w.light_settings.distance=.14
def mat(mode):
    m=bpy.data.materials.new(mode); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); o=nt.nodes.new('ShaderNodeOutputMaterial'); e=nt.nodes.new('ShaderNodeEmission'); nt.links.new(e.outputs[0],o.inputs[0])
    at=nt.nodes.new('ShaderNodeAttribute'); at.attribute_name='col' if mode=='c' else 'nr'
    if mode=='c':
        ao=nt.nodes.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value=.13; ao.samples=8
        mr=nt.nodes.new('ShaderNodeMapRange'); mr.inputs['To Min'].default_value=.30; mr.inputs['To Max'].default_value=1.18; nt.links.new(ao.outputs['AO'],mr.inputs['Value'])
        mul=nt.nodes.new('ShaderNodeVectorMath'); mul.operation='SCALE'; nt.links.new(at.outputs['Vector'],mul.inputs[0]); nt.links.new(mr.outputs[0],mul.inputs['Scale'])
        g=nt.nodes.new('ShaderNodeGamma'); g.inputs['Gamma'].default_value=1/2.2; nt.links.new(mul.outputs[0],g.inputs['Color']); nt.links.new(g.outputs[0],e.inputs[0])
    else:
        nt.links.new(at.outputs['Vector'],e.inputs[0])
    return m
M={k:mat(k) for k in 'cn'}
for i,kind in enumerate(['pine','fir','oak','birch']):
    V,F,C,N=build(kind,10+i)
    me=bpy.data.meshes.new(kind); me.from_pydata([tuple(v) for v in V],[],F)
    ca=me.attributes.new('col','FLOAT_VECTOR','FACE'); ca.data.foreach_set('vector',[x for c in C for x in c])
    na=me.attributes.new('nr','FLOAT_VECTOR','FACE'); na.data.foreach_set('vector',[x for n in N for x in (n.x*.5+.5,n.z*.5+.5,-n.y*.5+.5)])
    ob=bpy.data.objects.new(kind,me); sc.collection.objects.link(ob)
    for k in 'cn':
        me.materials.clear(); me.materials.append(M[k]); sc.render.filepath=os.path.abspath(f'tr/{kind}_{k}.png'); bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(ob)
