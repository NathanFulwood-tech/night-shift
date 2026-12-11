"""Render roster headshots from the saved Night Shift Blender cast."""

from pathlib import Path

import bpy
from mathutils import Vector


def aim(obj, point):
    obj.rotation_euler = (point - obj.location).to_track_quat("-Z", "Y").to_euler()


def on_head(obj, pivot):
    while obj.parent:
        if obj.parent == pivot:
            return True
        obj = obj.parent
    return False


scene = bpy.context.scene
camera = scene.camera
camera.data.ortho_scale = 0.57
scene.render.resolution_x = 224
scene.render.resolution_y = 288
scene.render.image_settings.file_format = "PNG"
scene.cycles.samples = 24

cast = [collection for collection in scene.collection.children if collection.name.startswith("Night Shift: ")]
assert len(cast) == 8
output = Path.cwd() / "work" / "headshots"
output.mkdir(exist_ok=True)

lights = (
    ("Broad key", Vector((-1.2, -2.8, 1.6)), 180),
    ("Cool fill", Vector((1.5, -1.9, 0.45)), 85),
    ("Rear softbox", Vector((0.7, 1.3, 1.15)), 120),
)
for index, collection in enumerate(cast):
    for candidate in cast:
        candidate.hide_render = candidate != collection
    pivot = next(obj for obj in collection.objects if obj.type == "EMPTY" and obj.name.split(".")[0] == "head")
    head = pivot.matrix_world.translation
    top = max((obj.matrix_world @ vertex.co).z
              for obj in collection.objects if obj.type == "MESH" and on_head(obj, pivot)
              for vertex in obj.data.vertices)
    focus = Vector((head.x, head.y, top + 0.028 - camera.data.ortho_scale / 2))
    camera.location = focus + Vector((0, -7, 0.05))
    aim(camera, focus)
    for name, offset, energy in lights:
        lamp = bpy.data.objects[name]
        lamp.location = focus + offset
        lamp.data.energy = energy
        lamp.data.size = 1.5
        aim(lamp, focus)
    scene.render.filepath = str(output / f"{index}.png")
    bpy.ops.render.render(write_still=True)
