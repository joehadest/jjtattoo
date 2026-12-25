"""Open an isolated library in factory mode. Save a native .blend and transparent plates."""
import bpy
import sys
from pathlib import Path

if not bpy.app.background:
    raise RuntimeError("Use Blender -b --factory-startup -P art/blender/plates.py")
base = Path(__file__).parent
name = 'ritual' if 'ritual' in sys.argv else 'sumi'
with bpy.data.libraries.load(str(base/(name+'-scene.blend'))) as (src, dst):
    dst.scenes = src.scenes
scene = dst.scenes[0]
old = bpy.context.scene
bpy.context.window.scene = scene
bpy.data.scenes.remove(old)
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        view = area.spaces.active
        view.overlay.show_overlays = False
        view.region_3d.view_perspective = 'CAMERA'
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(base/(name+'.blend')),compress=True)
if name == 'ritual':
    scene.render.filepath = str(base/'ritual.png')
    bpy.ops.render.render(write_still=True)
for layer in (['Frente','Verso'] if name == 'sumi' else []):
    for obj in scene.objects:
        if obj.type == 'MESH':
            obj.hide_render = not obj.name.startswith(layer)
    scene.render.filepath = str(base/(layer.lower()+'.png'))
    bpy.ops.render.render(write_still=True)
