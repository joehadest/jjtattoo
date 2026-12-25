"""Sumi / JJ Tattoo. Execute in Blender using MCP or blender -b -P sumi.py.
Only this project's generated scene is touched. Coordinates refer to jeiel.jpeg.
"""
from pathlib import Path
from math import sin, cos, pi, radians
from mathutils import Vector
import bpy
import json
import struct
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "assets" / "3d"
OUT.mkdir(parents=True, exist_ok=True)
SCENE_NAME = "JJ Tattoo   /   Sumi"
TAG = "jj-sumi-plate-v1"
win = bpy.context.window
original = win.scene
previous = bpy.data.scenes.get(SCENE_NAME)
if previous and previous.get("generated-by") != TAG:
    raise ValueError("There is already a different Blender scene with this name")
scene = bpy.data.scenes.new(SCENE_NAME)
scene["generated-by"] = TAG
win.scene = scene
if previous:
    for ob in list(previous.objects):
        if ob.get("generated-by") == TAG:
            bpy.data.objects.remove(ob, do_unlink=True)
    if original == previous:
        original = scene
    bpy.data.scenes.remove(previous)
    scene.name = SCENE_NAME

def link(name, data, parent=None):
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj["generated-by"] = TAG
    obj.parent = parent
    return obj

def surface(name, color, metallic, rough):
    mat = bpy.data.materials.new(name)
    if mat.node_tree is None:
        mat.use_nodes = True
    shader = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Metallic'].default_value = metallic
    shader.inputs['Roughness'].default_value = rough
    mat.diffuse_color = (*color, 1)
    mat.metallic = metallic
    mat.roughness = rough
    return mat

ink = surface("Sumi / cromo negro", (0.079, 0.074, 0.070), 0.9, 0.15)
wire = surface("Agulha / aco escovado", (0.36, 0.34, 0.31), 0.97, 0.22)
rear = link("Verso", None)
front = link("Frente", None)
# x and y in the photograph, d positive towards the viewer.
def project(x, y, d):
    return Vector(((x - 470) / 100, -d / 100, (574 - y) / 100))

def catmull(track, k):
    i = min(max(0, int(k)), len(track) - 2)
    t = k - i
    pre, a, b, post = (track[min(max(0, i+j), len(track)-1)] for j in (-1, 0, 1, 2))
    return tuple(q + 0.5*t*((r-p) + t*((2*p-5*q+4*r-s) + t*(-p+3*q-3*r+s)))
                 for p, q, r, s in zip(pre, a, b, post))

class Strokes:
    def __init__(self, name, surface, layer):
        self.name = name
        self.material = surface
        self.layer = layer
        self.v = []
        self.f = []

    def sweep(self, track, fold=0.0, steps=16, sides=24):
        """Tapered asymmetric nib. Each knot supplies x,y,depth,width,thickness,twist."""
        count = steps * (len(track)-1)
        start = len(self.v)
        for i in range(count+1):
            t = i / steps
            x, y, depth, r, h, roll = catmull(track, t)
            o = project(x, y, depth)
            tangent = (project(*catmull(track,t+0.001)[:3]) -
                       project(*catmull(track,t-0.001)[:3])).normalized()
            a = tangent.cross(Vector((0,-1,0))).normalized()
            b = tangent.cross(a)
            roll = radians(roll)
            n = a*cos(roll) + b*sin(roll)
            m = b*cos(roll) - a*sin(roll)
            for j in range(sides):
                u = 2*pi*j/sides
                # Fluting runs lengthwise and follows the pull of the ink.
                w = 1 + fold*(0.115*sin(3*u+1.2*t) + 0.063*sin(5*u-0.93*t) + 0.022*sin(7*u+2.1*t))
                du = max(0.08, r) * (cos(u)*w + fold*0.032*sin(5*t+2*u))
                dv = max(0.08, h) * (sin(u)*w + fold*0.35*cos(2*u+0.55*t))
                self.v.append(tuple(o+(du*n+dv*m)/100))
            if i:
                s = start+(i-1)*sides
                for j in range(sides):
                    k = (j+1)%sides
                    self.f.append((s+j, s+k, s+sides+k, s+sides+j))
        stop = start+count*sides
        self.f.append(tuple(reversed(range(start, start+sides))))
        self.f.append(tuple(range(stop, stop+sides)))

    def drop(self, x, y, depth, radius, lean, stretch):
        a = radians(lean)
        vals = []
        for i in range(9):
            t = pi*(i/8-0.5)
            r = radius*cos(t)*(1-0.13*sin(t))
            q = radius*sin(t)*stretch
            vals.append((x+sin(a)*q, y-cos(a)*q, depth+q*0.13, r, r, 0))
        self.sweep(vals, 0.12, 2, 16)

    def finish(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.v, [], self.f)
        mesh.update()
        obj = link(self.name, mesh, self.layer)
        obj.data.materials.append(self.material)
        mesh.polygons.foreach_set('use_smooth', [True]*len(mesh.polygons))
        return obj

# The large open curl turns behind the jaw and emerges behind the pen.
curl = Strokes("Verso_Ink", ink, rear)
curl.sweep([
 (645,155,-320,0.2,0.2,0), (444,112,-265,10,6,15), (244,121,-232,28,16,36),
 (63,199,-162,56,24,65), (-63,317,-137,60,32,124), (-108,434,-192,48,39,161),
 (-99,534,-244,67,36,237), (-28,627,-292,53,27,282), (152,724,-325,37,13,279),
 (418,726,-355,18,7,337), (642,635,-382,0.2,0.2,454)
], 1, 20, 40)
curl.sweep([
 (-67,516,-229,0.2,0.2,0), (-141,424,-193,12,8,24), (-120,324,-148,13,6,88),
 (-47,224,-133,13,6,122), (28,147,-181,7,4,180), (109,99,-221,0.2,0.2,198)
], 0.64)
curl.sweep([
 (-87,439,-151,0.2,0.2,35), (-116,507,-126,17,9,57), (-204,592,-110,10,5,136),
 (-230,660,-123,7,5,167), (-206,731,-166,2.5,2,200), (-168,774,-224,0.1,0.1,217)
], 0.82)
curl.sweep([
 (987,-95,-240,0.15,0.15,45), (910,84,-144,46,24,138), (920,241,-184,48,21,192),
 (985,388,-285,82,39,245), (992,526,-322,73,25,283), (931,658,-391,44,29,347),
 (743,776,-375,18,12,354), (568,825,-267,0.12,0.12,435)
], 0.93, 16, 32)
curl.finish()

# A polished line of steel, cut like a needle point at both ends.
halo = Strokes("Verso_Steel", wire, rear)
halo.sweep([
 (582,47,-296,0.1,0.1,0),(326,77,-266,1.2,1.2,0),(92,169,-195,1.85,1.85,0),
 (-96,317,-153,2.45,2.45,0),(-192,490,-121,2.1,2.1,0),(-181,656,-115,1.6,1.6,0),
 (-76,783,-154,1.2,1.2,0),(157,862,-212,0.1,0.1,0)
],0,20,12)
halo.finish()

# Counterstroke crosses the subject in front of the lower glove.
splash = Strokes("Frente_Ink", ink, front)
splash.sweep([
 (172,1305,294,0.16,0.16,0),(258,1170,235,26,18,25),(461,1064,221,43,27,62),
 (692,966,172,46,28,111),(838,855,135,38,22,154),(926,715,160,51,27,211),
 (957,554,213,31,21,301),(940,386,259,11,6,363),(882,272,286,0.12,0.12,412)
],0.92,22,40)
splash.sweep([
 (303,1179,311,0.15,0.15,0),(446,1102,224,7,5,0),(674,1028,190,20,8,23),
 (800,931,135,24,17,103),(887,792,164,13,7,193),(880,527,202,0.18,0.18,222)
],0.68)
splash.sweep([
 (611,1018,177,0.15,0.15,0),(749,904,121,12,6,22),(807,806,103,9,5,98),
 (812,744,136,5,4,123),(794,686,198,0.22,0.22,211)
],0.79)
splash.sweep([
 (-289,1158,294,0.25,0.25,0),(-149,1068,264,38,16,58),(-27,907,221,50,28,32),
 (20,761,182,33,19,-47),(-5,638,143,20,11,-133),(-83,528,143,12,6,-208),
 (-98,450,138,0.25,0.25,-239)
],1,18,36)
splash.sweep([
 (-158,1059,202,0.2,0.2,0),(-26,931,187,14,7,90),(57,842,190,13,5,110),
 (82,763,236,4,3,156),(86,699,265,0.1,0.1,213)
],0.7)
splash.finish()

needle = Strokes("Frente_Steel", wire, front)
needle.sweep([
 (77,1167,345,0.1,0.1,0),(367,1108,247,1.6,1.6,0),(593,1028,215,2.3,2.3,0),
 (781,912,190,2.6,2.6,0),(919,768,108,2.1,2.1,0),(990,594,113,1,1,0),
 (987,432,199,0.1,0.1,0)
],0,20,12)
needle.finish()
splatter = Strokes("Frente_Drops", ink, front)
for p in [
 (-177,285,94,6,38,1.29),(-142,279,125,3,38,1.2),(-162,310,111,3,38,1.1),
 (-124,406,266,4,21,1.15),(-154,553,177,8.4,37,1.14),(-206,560,115,3.1,43,1.22),
 (-150,607,137,2.8,38,1.12),(-171,612,166,2.5,48,1.13),(-89,701,292,12,21,1.22),
 (-124,770,204,5.2,19,1.26),(-102,778,232,2.9,23,1.07),(-95,841,246,4,18,1.17),
 (46,635,174,5.7,-25,1.29),(62,668,151,3.4,-29,1.09),(69,917,187,8.9,44,1.18),
 (606,972,317,5.3,61,1.21),(633,947,280,2.6,35,1.2),(724,881,314,3.9,36,1.17),
 (764,792,248,6.6,26,1.16),(836,624,262,9.2,-12,1.24),(837,668,238,3.8,-26,1.23),
 (857,669,295,2,-21,1.15),(869,361,294,6,-29,1.23),(883,398,244,3.8,-28,1.18)
]:
    splatter.drop(*p)
splatter.finish()

world = bpy.data.worlds.new("Sumi / cyclorama")
scene.world = world
if world.node_tree is None:
    world.use_nodes = True
background = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
background.inputs[0].default_value = (0.024,0.023,0.02,1)
background.inputs[1].default_value = 0.8

def strip(name, pos, power, tint, width, height, angle):
    light = bpy.data.lights.new(name, 'AREA')
    light.shape = 'RECTANGLE'
    light.energy = power
    light.color = tint
    light.size = width
    light.size_y = height
    ob = link(name, light)
    ob.location = pos
    ob.rotation_euler = (-ob.location).to_track_quat('-Z','Y').to_euler()
    ob.rotation_euler.rotate_axis('Z', radians(angle))
    return ob

strip("01 / luz de trabalho", (-4,-6,-3.8), 2200, (1,0.83,0.67), 5,1.7,-28)
strip("02 / janela", (-8,-1,6), 3200, (1,0.96,0.87), 3,9,12)
strip("03 / bandeira", (3,1,9), 2400, (0.9,0.95,1), 2,9,60)
strip("04 / cinabrio", (7,2,-2), 3400, (1,0.048,0.020), 0.7,12,19)
strip("05 / recorte", (-9,2,0), 950, (1,0.042,0.015), 0.5,9,-14)
strip("06 / prata", (7,-4,1), 2200, (1,0.95,0.92), 2.8,9,-26)
strip("07 / reflexo", (0,4,-5), 2400, (0.9,0.91,1), 9,1,40)

def save_probe():
    """Project the rectangular fixtures to a linear HDR environment for Three."""
    width, height = 512, 256
    bpy.context.view_layer.update()
    lon, lat = np.meshgrid(((np.arange(width)+0.5)/width-0.5)*2*pi,
                           ((np.arange(height)+0.5)/height-0.5)*pi)
    rays = np.stack([np.cos(lon)*np.cos(lat),-np.sin(lon)*np.cos(lat),np.sin(lat)],axis=-1)
    env = np.full((height,width,4), (0.044,0.039,0.032,1), dtype=np.float32)
    for lamp in scene.objects:
        if lamp.type != 'LIGHT':
            continue
        source = lamp.data
        norm = np.array(lamp.location.normalized())
        dist = lamp.location.length
        axes = np.array(lamp.matrix_world.to_3x3())
        scale = dist / np.maximum(0.00001,rays @ norm)
        x = abs(rays @ axes[:,0])*scale
        y = abs(rays @ axes[:,1])*scale
        mask = np.clip((0.5*source.size-x)/0.12 + 0.5,0,1) * np.clip((0.5*source.size_y-y)/0.12 + 0.5,0,1)
        energy = source.energy*0.22 / (source.size*source.size_y*pi)
        env[:,:,:3] += np.array(source.color)*energy*mask[:,:,None]
    probe = bpy.data.images.new("Sumi / light probe",width,height,float_buffer=True)
    probe.pixels.foreach_set(env.ravel())
    probe.file_format = 'HDR'
    probe.filepath_raw = str(ROOT / 'art' / 'blender' / 'softboxes.hdr')
    probe.save()
    bpy.data.images.remove(probe)

save_probe()
cam = bpy.data.cameras.new("Capa / 1600")
cam.type = 'ORTHO'
cam.ortho_scale = 16
scene.camera = link("Capa / 1600", cam)
scene.camera.location = (0,-32,0)
scene.camera.rotation_euler.x = pi/2
scene.render.resolution_x = scene.render.resolution_y = 1600
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.filepath = "//sumi.png"
try:
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
except TypeError:
    print("Using default engine",scene.render.engine)
bpy.context.view_layer.update()

destination = OUT / 'sumi.glb'
bpy.ops.export_scene.gltf(filepath=str(destination), export_format='GLB',
    export_texcoords=False, export_lights=False, export_cameras=False,
    export_animations=False, export_normals=True, use_active_scene=True,
    export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=9,
    export_draco_position_quantization=14, export_draco_normal_quantization=12,
    export_copyright="JJ Tattoo / Sumi")
raw = destination.read_bytes()
doc = json.loads(raw[20:20+struct.unpack('<I',raw[12:16])[0]])
assert 'KHR_draco_mesh_compression' in doc['extensionsUsed']
print('GLB', len(raw), 'bytes /',len(doc['meshes']),'meshes /',
      sum(len(ob.data.vertices) for ob in scene.objects if ob.type=='MESH'),'vertices')
bpy.data.libraries.write(str(ROOT / 'art' / 'blender' / 'sumi-scene.blend'), {scene},
                         fake_user=True, compress=True)
win.scene = original
