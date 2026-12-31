import bpy, math, os, sys
bpy.ops.wm.open_mainfile(filepath=os.path.abspath('assets/plane.blend')); sc=bpy.context.scene; ob=bpy.data.objects['plane']; me=ob.data
m=bpy.data.materials.new('p'); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']
t=nt.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(os.path.abspath('assets/plane_rgb.png')); nt.links.new(t.outputs[0],b.inputs['Base Color']); b.inputs['Roughness'].default_value=.28; b.inputs['Coat Weight'].default_value=.6
me.materials.clear(); me.materials.append(m)
ob.rotation_euler=(math.pi/2,0,0)   # game y-up -> blender z-up
bpy.ops.mesh.primitive_plane_add(size=80,location=(0,0,-1.6)); g=bpy.context.object; gm=bpy.data.materials.new('g'); gm.use_nodes=True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.12,.12,.13,1); gm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.6; g.data.materials.append(gm)
w=bpy.data.worlds.new('w'); w.use_nodes=True; sc.world=w; s=w.node_tree.nodes.new('ShaderNodeTexSky'); print([i.identifier for i in s.bl_rna.properties['sky_type'].enum_items]); s.sun_elevation=.6; s.sun_rotation=2.2; w.node_tree.links.new(s.outputs[0],w.node_tree.nodes['Background'].inputs[0]); w.node_tree.nodes['Background'].inputs[1].default_value=.11
c=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',c); sc.collection.objects.link(co); sc.camera=co; c.lens=50
from mathutils import Vector
sc.render.engine='CYCLES'; sc.cycles.samples=32; sc.cycles.use_denoising=True; sc.render.resolution_x=960; sc.render.resolution_y=540; sc.view_settings.view_transform='AgX'
for i,p in enumerate([(7.5,9.5,2.2),(-8,-10,3.2)]):
    co.location=p; co.rotation_euler=(Vector((0,-.6,0))-Vector(p)).to_track_quat('-Z','Y').to_euler(); sc.render.filepath=os.path.abspath(f'shot{i}.png'); bpy.ops.render.render(write_still=True)
