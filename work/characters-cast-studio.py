"""Optional Blender lineup scene for reviewing and editing the eight models."""

scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 24
scene.cycles.use_denoising = True
scene.render.resolution_x = 2048
scene.render.resolution_y = 820
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
world = bpy.data.worlds.new("Studio world")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (.65,.73,.81,1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = .55
scene.world = world

def point(obj, at):
    obj.rotation_euler = (Vector(at)-obj.location).to_track_quat("-Z","Y").to_euler()

for name,loc,power,colour,size in (
    ("Broad key",(1,-4,5.5),1120,(1,.91,.80),6),
    ("Cool fill",(6,-2.5,3.3),730,(.79,.87,1),5),
    ("Rear softbox",(3,2,4.2),1010,(1,.88,.78),7)
):
    data=bpy.data.lights.new(name,"AREA")
    data.energy=power
    data.color=colour
    data.shape="DISK"
    data.size=size
    lamp=bpy.data.objects.new(name,data)
    scene.collection.objects.link(lamp)
    lamp.location=loc
    point(lamp,(2.9,0,1.1))

bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.006))
floor=bpy.context.object
floor.name="Studio sweep"
floor.data.materials.append(base["material"]("#777b7c"))
bpy.ops.object.camera_add(location=(3.03,-12,2.23))
cam = bpy.context.object
scene.camera=cam
point(cam,(2.905,0,1.02))
cam.data.type="ORTHO"
cam.data.ortho_scale=7.1

roots = []
for rig in base["CATALOG"].values():
    pivots = {}
    for name, offset in rig["poses"].items():
        pivot = bpy.data.objects.new(name,None)
        pivot.empty_display_size = .03
        rig["collection"].objects.link(pivot)
        pivot.parent = pivots.get(rig["parents"][name])
        x,y,z = offset
        pivot.location = base["blender_point"]((x+(0 if pivot.parent else rig["display"]),y,z))
        pivots[name]=pivot
    for name, shapes in rig["details"].items():
        for shape,_ in shapes:
            shape.parent = pivots[name]
            shape.location = (0,0,0)
    hair = next((obj for obj in rig["collection"].objects if obj.name.startswith("Sculpted hair cap")),None)
    if hair is not None:
        hair.parent = pivots["head"]
        hair.location = (0,0,0)
    roots.append(pivots["pelvis"])
if os.environ.get("NIGHT_SHIFT_CAST_SAVE")=="1":
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT.parent/"outputs"/"Night Shift - Robber Cast.blend"), compress=True)
if os.environ.get("NIGHT_SHIFT_FACE_PREVIEW_ONLY")!="1":
    scene.render.filepath=str(OUT/"cast-studio-lineup.png")
    bpy.ops.render.render(write_still=True)

# Put the same heads on two rows with enough pixels to review their features.
for i,(key,rig) in enumerate(base["CATALOG"].items()):
    height = result[key]["height"]
    shift = Vector((i%4*.36-rig["display"],0,
                    1.95+(1-i//4)*.51-height))
    for obj in rig["collection"].objects:
        if obj.parent is None:
            obj.location += shift
    for name, shapes in rig["details"].items():
        if name not in ("head", "face"):
            for obj,_ in shapes:
                obj.hide_render = True
cam.location = (.54,-9,1.99)
point(cam,(.54,0,1.99))
cam.data.ortho_scale = 1.54
scene.render.resolution_x = 1600
scene.render.resolution_y = 1070
scene.render.filepath=str(OUT/"cast-portrait-review.png")
bpy.ops.render.render(write_still=True)

for root in roots:
    root.rotation_euler.z = math.radians(-89)
scene.render.filepath=str(OUT/"cast-profile-review.png")
bpy.ops.render.render(write_still=True)
