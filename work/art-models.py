import math
import os
from pathlib import Path
import bpy
from mathutils import Matrix, Vector

OUT = Path(__file__).parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 12
scene.cycles.use_denoising = True
scene.render.resolution_x = 216
scene.render.resolution_y = 216
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.film_transparent = True
scene.view_settings.view_transform = 'AgX'

def track(obj, pos):
    obj.rotation_euler = (Vector(pos) - obj.location).to_track_quat('-Z', 'Y').to_euler()

bpy.ops.object.camera_add(location=(0, -1.5, 8.8))
cam = bpy.context.object
track(cam, (0, .04, .46))
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 1.94
scene.camera = cam
world = bpy.data.worlds.new('Night air')
scene.world = world
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (.12,.16,.24,1)
world.node_tree.nodes['Background'].inputs[1].default_value = .39

def light(name, pos, energy, color, size):
    data = bpy.data.lights.new(name,'AREA')
    data.shape = 'DISK'
    data.energy = energy
    data.color = color
    data.size = size
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = pos
    track(obj, (0,0,.5))

light('Overhead tungsten', (-2,-1,4), 275, (1,.72,.45), 2.8)
light('Cold window light', (1.7,1.7,3.1), 425, (.46,.69,1), 2.5)

def mat(name, rgb, rough=.75, noise=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*rgb,1)
    p.inputs['Roughness'].default_value = rough
    if noise:
        texture = nt.nodes.new('ShaderNodeTexNoise')
        texture.inputs['Scale'].default_value = 91
        bump = nt.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = noise
        bump.inputs['Distance'].default_value = .036
        tint = nt.nodes.new('ShaderNodeValToRGB')
        tint.color_ramp.elements[0].position = .22
        tint.color_ramp.elements[1].position = .86
        tint.color_ramp.elements[0].color = (*(v*(1-noise*.52) for v in rgb),1)
        tint.color_ramp.elements[1].color = (*(min(1,v*(1+noise*.36)) for v in rgb),1)
        nt.links.new(texture.outputs['Fac'], tint.inputs[0])
        nt.links.new(tint.outputs['Color'], p.inputs['Base Color'])
        nt.links.new(texture.outputs['Fac'], bump.inputs['Height'])
        nt.links.new(bump.outputs['Normal'], p.inputs['Normal'])
    return m

models = []
def egg(name, xyz, scales, material):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, location=xyz)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scales
    obj.data.materials.append(material)
    for face in obj.data.polygons:
        face.use_smooth = True
    models.append(obj)
    return obj

def limb(name, start, end, width, thickness, material):
    a, b = Vector(start), Vector(end)
    obj = egg(name, (a+b)*.5, (width,thickness,(b-a).length*.52+width*.32), material)
    obj.rotation_euler = (b-a).to_track_quat('Z','Y').to_euler()
    return obj

black = mat('Dark woven lining', (.035,.044,.048), .87, .46)
boots = mat('Rubber soles', (.022,.027,.030), .6, .16)
sole = mat('Pale sneaker soles', (.48,.43,.34), .86, .35)
zipper = mat('Brushed zipper', (.3,.27,.2), .29)
eye = mat('Eyes', (.027,.016,.013), .4)
palette = {
 'child':((.57,.029,.042),(.25,.46,.66),(.87,.57,.36),(.73,.49,.117)),
 'runner':((.09,.28,.34),(.09,.14,.18),(.38,.18,.095),(.051,.062,.069)),
 'bruiser':((.39,.105,.055),(.18,.11,.10),(.57,.32,.18),(.091,.044,.035)),
 'sneak':((.31,.29,.10),(.16,.17,.11),(.32,.15,.08),(.051,.043,.018))
}

def model(key, stance):
    child = key == 'child'
    scale = .78 if child else 1.13 if key == 'bruiser' else 1
    cloth, trousers, skin, hair = palette[key]
    coat = mat(key+' coat', cloth, .81, .37)
    cuffs = mat(key+' cuffs', tuple(v*.62 for v in cloth), .84, .3)
    pants = mat(key+' pants', trousers, .86, .45)
    face = mat(key+' skin', skin, .58, .09)
    crown = mat(key+(' hair' if child else ' cap'), hair, .77, .35)

    def ell(name, xyz, size, surface):
        return egg(name, [v*scale for v in xyz], [v*scale for v in size], surface)
    def segment(name, a, b, span, depth, surface):
        return limb(name, [v*scale for v in a], [v*scale for v in b], span*scale, depth*scale, surface)

    ell('Hips', (0,-.14,.57), (.22,.19,.17), pants)
    ell('Coat body', (0,.01,.80), (.265,.28,.24), coat)
    ell('Coat hem', (0,-.20,.74), (.205,.12,.14), cuffs)
    if child:
        ell('Jumper collar', (0,.07,.97), (.116,.118,.051), cuffs)
    else:
        ell('Stitched hood', (0,-.106,.968), (.193,.154,.088), cuffs)
        ell('Near zipper', (0,.239,.876), (.014,.022,.1), zipper)
    if key == 'runner':
        ell('Weatherproof rucksack', (0,-.12,.996), (.15,.185,.105), black)
        segment('Reflective backpack seam', (-.123,-.168,1.052),(.123,-.168,1.052),.013,.011,zipper)
    if key == 'bruiser':
        ell('Workwear back yoke', (0,-.08,1.013), (.184,.12,.042), cuffs)
    ell('Neck', (0,.122,.96), (.102,.102,.09), face)
    ell('Head', (0,.165,1.10), (.162,.188,.175) if child else (.143,.168,.165), face)
    ell('Crown', (0,.125,1.18), (.169,.187,.133) if child else (.149,.163,.129), crown)
    if child:
        for i in range(5):
            px = -.092 + .043*i
            ell('Hair strand', (px,.213+i%2*.012,1.247), (.031,.077,.025), crown)
    if not child and key != 'bruiser':
        ell('Cap visor',(0,.262,1.157),(.154,.124,.043), crown)
    if not child and key == 'sneak':
        ell('Face covering',(0,.255,1.049),(.127,.071,.087), black)
    for side in (-1,1):
        ell('Ear', (side*.139,.159,1.096), (.033,.048,.054), face)
        ell('Brow', (side*.056,.30,1.126), (.025,.02,.018), eye)
    ell('Nose', (0,.317,1.078), (.036,.046,.045), face)

    for side in (-1,1):
        swing = (stance*side) if abs(stance) < 2 else 0
        knee = (side*.135, -.17+swing*.17, .31)
        ankle = (side*.15, -.25+swing*.28, .093)
        if stance == 4 and side == 1:
            knee, ankle = (.16,.23,.49), (.20,.56,.53)
        segment('Thigh', (side*.115,-.155,.6), knee, .09,.086,pants)
        segment('Lower leg', knee, ankle, .071,.077,pants)
        ell('Sole', (ankle[0],ankle[1]+.052,.065),(.083,.152,.039), sole if child else boots)
        ell('Shoe', (ankle[0],ankle[1]+.052,.123),(.079,.149,.068), boots)
        elbow = (side*.34, -.014-swing*.155, .67)
        hand = (side*.36, .148-swing*.20, .61)
        if stance == 2 and side == 1:
            elbow, hand = (.41,.21,.78), (.33,.56,.85)
        if stance == 3:
            elbow, hand = (side*.38,.086,.78), (side*.48,-.13,.64)
        shoulder = (side*.217,.047,.85)
        segment('Sleeve', shoulder, elbow,.09,.103,coat)
        segment('Forearm', elbow, hand,.076,.076,cuffs)
        ell('Hand', hand,(.074,.082,.069),face)

for key in ('child',) if os.environ.get('NIGHT_SHIFT_CHILD_ONLY') == '1' else palette:
    for stance in (0,-1,1,2,3,4,5,6,7):
        model(key, 3 if stance >= 5 else stance)
        if stance >= 5:
            angle = (stance - 4) * .49
            center = Matrix.Translation(Vector((0,0,.54)))
            fall = Matrix.Rotation(angle if key == 'child' else -angle, 4, 'Y' if key == 'child' else 'X')
            sweep = center @ fall @ center.inverted()
            bpy.context.view_layer.update()
            for item in models:
                item.matrix_world = sweep @ item.matrix_world
        scene.render.filepath = str(OUT / f'art-{key}-{stance}.png')
        bpy.ops.render.render(write_still=True)
        for item in models:
            bpy.data.objects.remove(item, do_unlink=True)
        models.clear()
