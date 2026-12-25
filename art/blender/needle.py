"""An original rotary pen, modeled in millimetres. Standalone editorial plate."""
from pathlib import Path
from math import cos, sin, pi, radians
import bpy
from mathutils import Matrix

base = Path(__file__).resolve().parent
name = 'JJ Tattoo   /   Ritual'
tag = 'jj-ritual-study'
window = bpy.context.window
restore = window.scene
previous = bpy.data.scenes.get(name)
if previous and not previous.get(tag):
    raise ValueError("A different scene already has that name")
scene = bpy.data.scenes.new(name)
scene[tag] = True
window.scene = scene
if previous:
    for ob in list(previous.objects):
        if ob.get(tag):
            bpy.data.objects.remove(ob,do_unlink=True)
    if previous == restore:
        restore = scene
    bpy.data.scenes.remove(previous)
    scene.name = name

def link(name, item, parent=None):
    ob = bpy.data.objects.new(name,item)
    ob[tag] = True
    scene.collection.objects.link(ob)
    ob.parent = parent
    return ob

def material(name, color, metal, rough, transmission=0.0):
    mat = bpy.data.materials.new(name)
    if mat.node_tree is None:
        mat.use_nodes = True
    shader = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    for slot, value in [('Base Color',(*color,1)),('Metallic',metal),('Roughness',rough),('Transmission Weight',transmission)]:
        shader.inputs[slot].default_value = value
    mat.diffuse_color = (*color,1)
    return mat

black = material('Sumi / anodizado',(.023,.022,.021),.84,.245)
lid = material('Sumi / corpo',(.038,.036,.033),.88,.28)
steel = material('Sumi / inox',(.51,.48,.41),.995,.175)
graphite = material('Sumi / grafite',(.105,.102,.098),.92,.235)
paint = material('Sumi / marca',(.71,.63,.51),.55,.32)
red = material('Sumi / laca',(.43,.022,.012),.4,.24)
poly = material('Sumi / cartucho',(.21,.205,.192),.024,.15,.87)
dark_poly = material('Sumi / ponteira',(.012,.011,.01),.23,.18)
liquid = material('Sumi / pigmento',(.006,.005,.005),.38,.09)
pen = link('JJ / Rotativa',None)
pen.rotation_euler = (Matrix.Rotation(radians(-29),4,'Y') @ Matrix.Rotation(radians(19),4,'Z')).to_euler()
pen.location.z = -.46
pen.location.x = -.24

def obj(name, verts, faces, mat, smooth=True):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    mesh.materials.append(mat)
    if smooth:
        mesh.polygons.foreach_set('use_smooth',[True]*len(mesh.polygons))
    return link(name, mesh, pen)

def xyz(x,r,angle):
    return ((x-75)*.1,r*cos(angle)*.1,r*sin(angle)*.1)

def lathe(name,mat,track,N=144, close=True, detail=None):
    v,f=[],[]
    for i,(x,r) in enumerate(track):
        for j in range(N):
            a=2*pi*j/N
            radius = r+(detail(x,a) if detail else 0)
            v.append(xyz(x,radius,a))
            if i<len(track)-1 or close:
                k,upper=(j+1)%N, (i+1)%len(track)
                f.append((i*N+j,i*N+k,upper*N+k,upper*N+j))
    return obj(name,v,f,mat)

def collar(name, start, end, radius, bevel, mat, inner=0.2):
    b=bevel
    return lathe(name,mat,[
        (start,inner),(start,radius-b),(start+b*.25,radius-.29*b),
        (start+b,radius),(end-b,radius),(end-b*.25,radius-.29*b),
        (end,radius-b),(end,inner)
    ])

# Taper in the exposed bundle. No straight cap on the working point.
for i in range(5):
    s=lathe('Agulha %02d'%i, steel, [(0.1,.007),(.7,.09),(2.8,.18),(25,.18),(25,.001)],24)
    s.location.y=cos(i*2*pi/5)*.025
    s.location.z=sin(i*2*pi/5)*.025
lathe('Gota',liquid,[(-1.5,.01),(-1.45,.38),(-1.2,.68),(-.85,.76),(-.42,.71),(.12,.46),(.76,.37),(.7,.03)],64)
lathe('Canal',graphite,[(4,.57),(4,.92),(8,1.5),(13,1.7),(14,2.3),(31,2.5),(31,.58)])
lathe('Tubo transparente',poly,[
    (2.8,.6),(2.8,1),(3.1,1.16),(8.2,1.99),(12,3.3),(15,5.8),(16,6.2),
    (22,6.2),(22.3,6.08),(24,5.7),(29,5.7),(29,4.6),(18,4.6),(16,4.3),
    (13,2.4),(9,1.35),(4,.66)
])
lathe('Reservatorio',dark_poly,[(13,3.1),(13.6,3.65),(18,4.82),(23,4.82),(23,2.65),(13,2.3)])
collar('Vedacao interna',18,19.6,4.88,.2,red,2.5)
collar('Bucha',22,29.5,6.4,.35,graphite,4.1)
for i in range(3):
    collar('Borda da bucha',23+i*1.6,23.6+i*1.6,6.68,.2,black,5.9)
collar('Lacre',27.7,30.2,8.8,.28,red,5.9)
collar('Encaixe',29.1,33.8,10.9,.4,steel,6.8)
lathe('Nariz',black,[
 (30,9.8),(30,11.1),(30.3,11.9),(32.4,14.8),(33.6,15.78),
 (34.8,16),(37.1,16),(37.5,15.3),(37.5,10)
])
collar('Filete',36.8,37.24,16.02,.13,graphite,14.8)
collar('Estrutura do grip',35,78,14.2,.19,black)
# Machined grooves with alternating diamonds, individually cut in the mesh.
def knurl(x,a):
    u=abs((x*.6+a*32/pi)%1-.5)
    v=abs((x*.6-a*32/pi)%1-.5)
    return -.41*max(0,max(u,v)-.18)*3.1
for i in range(5):
    x=37.7+i*7.12
    r=[16.25,16.05,15.8,15.95,16.22][i]
    p=[(x,14),(x,r-.8),(x+.1,r-.45),(x+.42,r-.11)]
    p+=[(x+.54+5.2*j/32,r) for j in range(33)]
    p+=[(x+5.9,r-.1),(x+6.2,r-.38),(x+6.34,r-.76),(x+6.34,14)]
    lathe('Manopla / %02d'%i,black,p,448,detail=knurl)
    collar('Entalhe / %02d'%i,x+6.48,x+6.96,15,.125,graphite,13.9)
collar('Apoio',73.1,76.4,16.28,.5,black)
collar('Aro frisado',76.2,77.1,15.72,.22,steel)
collar('Indicador cinabrio',77,78.65,15.65,.19,red)
collar('Regulador',78.57,86.2,16.11,.39,lid)
collar('Fio polido',85.7,86,16.13,.08,steel,14)
collar('Junta',86,88.2,14,.1,dark_poly)
collar('Barril',87,119,15.35,.5,black)
collar('Aro de transicao',118.2,119.5,15.12,.19,graphite)
collar('Base',119.34,123.8,15.4,.42,black)
collar('Segundo aro',123.7,124.2,15.22,.08,red)
def channels(x,a):
    return -.38*(.5+.5*cos(46*a))**2
lathe('Ventilacao',lid,[(124.15,14),(124.15,15.06),(124.45,15.4),(124.63,15.42),
    (129.1,15.42),(129.4,15.4),(129.68,15.05),(129.68,14)],460,detail=channels)
lathe('Motor',black,[(129.6,.1),(129.6,14.9),(129.87,15.2),(130.2,15.3),(149.0,15.3),
    (150.2,15.1),(151.4,14.25),(151.7,13.54),(151.7,.1)])
collar('Fundo',151.7,152.2,13.37,.18,graphite)
collar('Tampa',152.1,152.8,12.4,.25,black)

def strip_mesh(name, marks, r, mat):
    v,f=[],[]
    for x,width,a,da in marks:
        i=len(v)
        v.extend([xyz(x,r,a),xyz(x,r,a+da),xyz(x+width,r,a+da),xyz(x+width,r,a)])
        f.append((i,i+1,i+2,i+3))
    return obj(name,v,f,mat,False)
strip_mesh('Tracos de precisao',[(79.4,3.7 if i%5==0 else 1.8,2*pi*i/75,.014) for i in range(75)],16.123,paint)
strip_mesh('Guia de ajuste',[(88.2,3.2,pi-.026,.052)],15.379,red)

def applique(form, x0, x1, z0, z1, r, mat):
    # Cylindrical projection on the front-facing barrel.
    pts=[]
    for px,pz in form:
        x=x0+px*(x1-x0)/78
        z=z0+pz*(z1-z0)/72
        pts.append(xyz(x,r,pi-z/r))
    return obj('JJ / marca',pts,[tuple(range(len(pts)))],mat,False)
for shift in [0,30]:
    outline=[(4,16),(22,3),(32,5),(40,2),(35,10),(35,47),(16,63),(0,54),(10,44),(22,50),(22,14),(15,12)]
    # Separate, narrow sectors conform to the cylinder.
    for j in range(12):
        def clip(points, edge, sign):
            result=[]
            for k,a in enumerate(points):
                b=points[(k+1)%len(points)]
                ina=(a[1]-edge)*sign>=0
                inb=(b[1]-edge)*sign>=0
                if ina: result.append(a)
                if ina != inb: result.append((a[0]+(b[0]-a[0])*(edge-a[1])/(b[1]-a[1]),edge))
            return result
        sector=clip(clip(outline,j*6,1),j*6+6,-1)
        if len(sector)>=3:
            applique([(x+shift,z+(4 if shift else 0)) for x,z in sector],95,111,7.3,-7.3,15.395,paint)

world=bpy.data.worlds.new('Luz de papel')
scene.world=world
if world.node_tree is None: world.use_nodes=True
node=next(n for n in world.node_tree.nodes if n.type=='BACKGROUND')
node.inputs[0].default_value=(.26,.225,.17,1)
node.inputs[1].default_value=.55

def area(name, pos, w, h, power, color, twist):
    lamp=bpy.data.lights.new(name,'AREA')
    lamp.shape='RECTANGLE'
    lamp.color=color
    lamp.energy=power
    lamp.size=w
    lamp.size_y=h
    light=link(name,lamp)
    light.location=pos
    light.rotation_euler=(-light.location).to_track_quat('-Z','Y').to_euler()
    light.rotation_euler.rotate_axis('Z',radians(twist))

area('Teto',(-2,-4,9),18,3,2350,(1,.91,.8),-15)
area('Colmeia',(-9,-1,2),3,10,1220,(1,.96,.90),-36)
area('Faixa',(5,3,8),14,1.6,2600,(1,.89,.75),54)
area('Laca',(4,2,-5),17,1.4,2400,(1,.075,.025),-6)
area('Rebatedor',(7,-7,-2),2,13,1350,(.94,.96,1),-59)
area('Agulha',(-7,-2,-5),5,1.1,510,(1,.9,.8),11)
cam=bpy.data.cameras.new('JJ / mesa')
cam.type='ORTHO'
cam.ortho_scale=15.44
scene.camera=link('Pen / cover',cam)
scene.camera.location=(0,-36,0)
scene.camera.rotation_euler.x=pi*.5
scene.render.resolution_x=1600
scene.render.resolution_y=1030
scene.render.resolution_percentage=100
scene.render.film_transparent=True
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGBA'
try:
    scene.render.engine='CYCLES'
    scene.cycles.samples=40
    scene.cycles.use_denoising=True
except TypeError:
    print(scene.render.engine)
scene.render.filepath='//ritual.png'
bpy.context.view_layer.update()
bpy.data.libraries.write(str(base/'ritual-scene.blend'),{scene},fake_user=True,compress=True)
print('Ritual:',len(scene.objects),'objects')
window.scene=restore
