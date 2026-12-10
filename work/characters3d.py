"""Build and export the four original Night Shift characters in Blender.

Run /Applications/Blender.app/Contents/MacOS/Blender -b -P work/characters3d.py.
Shapes are modeled once in metre units. The script maps joint-relative Blender
geometry to the game's Y-up convention and triangulates it for the browser.
"""
from collections import defaultdict
from pathlib import Path
import json
import math
import os

import bpy
from mathutils import Vector

OUT = Path(__file__).parent
CATALOG = {}
MODEL = None
COLOR_MATERIALS = {}
TAU = math.tau

bpy.ops.wm.read_factory_settings(use_empty=True)


def blender_point(p):
    return (p[0], -p[2], p[1])


def game_point(p):
    return (p[0], p[2], -p[1])


def add(a, b):
    return tuple(x + y for x, y in zip(a, b))


def sub(a, b):
    return tuple(x - y for x, y in zip(a, b))


def material(color):
    if color not in COLOR_MATERIALS:
        m = bpy.data.materials.new(color)
        srgb = [int(color[i:i + 2], 16) / 255 for i in (1,3,5)]
        rgb = tuple(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in srgb)
        m.diffuse_color = (*rgb,1)
        m.use_nodes = True
        nt = m.node_tree
        p = nt.nodes.get('Principled BSDF')
        p.inputs['Base Color'].default_value = (*rgb,1)
        p.inputs['Roughness'].default_value = .84
        noise = nt.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = 218
        noise.inputs['Detail'].default_value = 2.2
        bump = nt.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = .14
        bump.inputs['Distance'].default_value = .010
        coords = nt.nodes.new('ShaderNodeTexCoord')
        nt.links.new(coords.outputs['Object'],noise.inputs['Vector'])
        nt.links.new(noise.outputs['Fac'],bump.inputs['Height'])
        nt.links.new(bump.outputs['Normal'],p.inputs['Normal'])
        COLOR_MATERIALS[color] = m
    return COLOR_MATERIALS[color]


def mesh(joint, name, vertices, faces, color, smooth=True):
    source = bpy.data.meshes.new(f'{MODEL["key"]} {name}')
    source.from_pydata([blender_point(v) for v in vertices], [], faces)
    source.update()
    obj = bpy.data.objects.new(name, source)
    obj.data.materials.append(material(color))
    MODEL['collection'].objects.link(obj)
    offset = MODEL['origins'][joint]
    scale = MODEL['scale']
    obj.location = blender_point((offset[0]*scale + MODEL['display'], offset[1]*scale, offset[2]*scale))
    obj.scale = (scale,scale,scale)
    if smooth:
        for face in source.polygons:
            face.use_smooth = True
    MODEL['details'][joint].append((obj, color))
    return obj


def loft(joint, name, rings, color, resolution=16, exponent=1, folds=0):
    """Loft rounded elliptical sections. Sections are (height, rx, rz, cx, cz)."""
    vertices = []
    for k,(y,rx,rz,cx,cz) in enumerate(rings):
        for i in range(resolution):
            angle = TAU * i / resolution
            wave = 1 + folds * (math.sin(angle*5 + k*1.52) + math.sin(angle*3-k*.83)*.56)
            c, s = math.cos(angle), math.sin(angle)
            vertices.append((cx+math.copysign(abs(c)**exponent,c)*rx*wave, y,
                             cz+math.copysign(abs(s)**exponent,s)*rz*wave))
    faces = []
    for k in range(len(rings)-1):
        for i in range(resolution):
            j=(i+1)%resolution
            faces.append((k*resolution+i,(k+1)*resolution+i,(k+1)*resolution+j,k*resolution+j))
    faces.append(tuple(range(resolution)))
    faces.append(tuple(reversed(range((len(rings)-1)*resolution,len(rings)*resolution))))
    return mesh(joint, name, vertices, faces, color)


def oval(joint, name, center, size, color, res=14, vertical=10, exponent=1):
    rings = []
    for k in range(vertical+1):
        angle = -.5*math.pi + math.pi*k/vertical
        rad = max(.02,math.cos(angle))
        rings.append((center[1]+math.sin(angle)*size[1],size[0]*rad,size[2]*rad,center[0],center[2]))
    return loft(joint,name,rings,color,res,exponent)


def span(joint, name, a, b, radius, color, res=6, r2=None):
    """A beveled cylindrical detail or seam between two points."""
    a,b = Vector(a),Vector(b)
    direction = (b-a).normalized()
    u = direction.cross(Vector((0,0,1)))
    if u.length < .001:
        u = direction.cross(Vector((0,1,0)))
    u.normalize()
    v = direction.cross(u)
    vertices=[]
    for k,(center,r) in enumerate(((a,radius),(b,r2 or radius))):
        for i in range(res):
            t = TAU*i/res
            p = center + r*(u*math.cos(t)+v*math.sin(t))
            vertices.append(tuple(p))
    faces=[(i,(i+1)%res,(i+1)%res+res,i+res) for i in range(res)]
    faces += [tuple(reversed(range(res))),tuple(range(res,res*2))]
    return mesh(joint,name,vertices,faces,color)


def seam(joint, name, path, radius, color, res=6):
    for i,(a,b) in enumerate(zip(path,path[1:])):
        span(joint, f'{name} {i+1}',a,b,radius,color,res)


def panel(joint,name,center,w,h,depth,color):
    x,y,z=center
    bevel=min(.015,w*.21,h*.21)
    return loft(joint,name,[(y-h/2,w/2-bevel,depth/2,x,z),
                            (y-h/2+bevel,w/2,depth/2,x,z),
                            (y+h/2-bevel,w/2,depth/2,x,z),
                            (y+h/2,w/2-bevel,depth/2,x,z)],color,12,.28)


PROFILES = {
    'child': dict(height=1.29, shoulder=.163, pelvis=.645, z=.103, chest=.18, head=.081,
                  arm=.213, fore=.192, thigh=.28, shin=.265, foot=.157, skin='#ad7759',
                  shade='#81513b', hair='#291f19', cloth='#bc873c', dark='#81532a',
                  detail='#e3b968', pants='#414e59', pant_dark='#313b45', sole='#9f9a8c', shoes='#46413d'),
    'runner': dict(height=1.755, shoulder=.196, pelvis=.914, z=.122, chest=.23, head=.087,
                   arm=.30, fore=.267, thigh=.407, shin=.383, foot=.224, skin='#89573a',
                   shade='#653c2a', hair='#241f21', cloth='#33535b', dark='#263e46',
                   detail='#668992', pants='#333d48', pant_dark='#292f37', sole='#555758', shoes='#292e32'),
    'brute': dict(height=1.902, shoulder=.243, pelvis=.986, z=.153, chest=.269, head=.099,
                  arm=.324, fore=.285, thigh=.442, shin=.404, foot=.247, skin='#b27b58',
                  shade='#714838', hair='#382b25', cloth='#714237', dark='#51342d',
                  detail='#9e6450', pants='#383137', pant_dark='#2a2529', sole='#514943', shoes='#342c29'),
    'prowler': dict(height=1.708, shoulder=.185, pelvis=.900, z=.109, chest=.217, head=.083,
                    arm=.289, fore=.259, thigh=.395, shin=.380, foot=.215, skin='#79513d',
                    shade='#593a2e', hair='#302821', cloth='#666442', dark='#454735',
                    detail='#888663', pants='#3b4237', pant_dark='#293328', sole='#54534b', shoes='#2b322a')
}


def joint(name,parent,pos):
    MODEL['parents'][name]=parent
    MODEL['poses'][name]=pos
    origin=MODEL['origins'].get(parent,(0,0,0))
    MODEL['origins'][name]=add(origin,pos)


def torso(p):
    shoulder_height=MODEL['poses']['upperArmL'][1]
    width, depth = p['shoulder'], p['z']
    base_color, shadow, detail = p['cloth'], p['dark'], p['detail']
    child = MODEL['key'] == 'child'
    hood = MODEL['key'] in ('child','prowler')
    loft('pelvis','Trouser waist and seat',
         [(-.091,width*.62,depth*.77,0,-.002),(-.068,width*.73,depth*.92,0,-.019),
          (-.018,width*.75,depth*.97,0,-.012),(.069,width*.62,depth*.83,0,.006)],
         p['pants'],18,.82,.012)
    loft('torso','Layered jacket',
         [(-.101,width*.82,depth*1.064,0,-.015),(-.081,width*.85,depth*1.085,0,-.017),
          (-.026,width*.77,depth*.975,0,-.008),(.067,width*.69,depth*.88,0,.002),
          (shoulder_height*.42,width*.77,depth,0,.004),
          (shoulder_height*.69,width*.88,depth*1.13,0,.005),
          (shoulder_height*.88,width*.98,depth*1.07,0,-.002),
          (shoulder_height,width*.95,depth*.89,0,-.012),
          (shoulder_height+.034,width*.74,depth*.67,0,-.014),
          (shoulder_height+.055,width*.32,depth*.53,0,-.009)],
         base_color,24,.83,.023)
    loft('torso','Woven hem seam',
         [(-.099,width*.828,depth*1.078,0,-.015),(-.080,width*.858,depth*1.103,0,-.017),
          (-.066,width*.839,depth*1.087,0,-.014)],shadow,24,.83,.009)
    loft('torso','Raised jacket collar',
         [(shoulder_height+.034,width*.35,depth*.62,0,-.003),
          (shoulder_height+.06,width*.35,depth*.55,0,.005),
          (shoulder_height+.080,width*.32,depth*.52,0,-.001)],
         shadow,18,.8)
    seam('torso','Zip tape',
         [(0,-.066,depth*1.001),(0,.048,depth*.97),(0,shoulder_height*.47,depth*1.035),
          (0,shoulder_height*.72,depth*1.19),(0,shoulder_height*.89,depth*1.08),(0,shoulder_height+.05,depth*.59)],
         .0044 if child else .0049,shadow)
    panel('torso','Zipper slider',(0,shoulder_height*.86,depth*1.12),.011,.022,.008,
          '#bdad92' if child else '#9e9c95')
    for side in (-1,1):
        x=side*width*.48
        oval('torso', 'Jacket pocket flap', (x,.023,depth*.83), (width*.175,.061,.023),
             base_color, 12, 6,.63)
        seam('torso','Pocket welt',
             [(x-side*.034,.069,depth*.92),(x,.063,depth*.891),(x+side*.034,.035,depth*.817)],
             .0028,shadow)
        seam('torso','Shoulder yoke seam',
             [(side*width*.25,shoulder_height+.035,-depth*.49),
              (side*width*.61,shoulder_height+.025,-depth*.63),
              (side*width*.88,shoulder_height-.005,-depth*.55)],
             .0032,detail)
        if not hood:
            seam('torso','Backside flannel seam',
                 [(side*width*.36,shoulder_height*.73,-depth*.96),(side*width*.59,shoulder_height*.45,-depth*.82),
                  (side*width*.52,-.03,-depth*.83)], .0028, shadow)
    if child:
        oval('torso','Folded rain hood',(0,shoulder_height*.88,-depth*.82),
             (width*.69,shoulder_height*.23,depth*.48),base_color,20,10,.8)
        seam('torso','Back hood binding',
             [(-width*.53,shoulder_height*1.005,-depth*.96),
              (-width*.4,shoulder_height*.865,-depth*1.23),
              (0,shoulder_height*.815,-depth*1.325),
              (width*.4,shoulder_height*.865,-depth*1.23),
              (width*.53,shoulder_height*1.005,-depth*.96)], .0041,detail)
        seam('torso','Raincoat rear vent',
             [(0,.005,-depth), (0,-.057,-depth*1.02),(0,-.087,-depth*1.05)], .0036,shadow)
    if MODEL['key']=='runner':
        loft('torso','Webbing daypack',
             [(shoulder_height*.29,width*.49,depth*.46,0,-depth*.97),
              (shoulder_height*.4,width*.57,depth*.62,0,-depth*1.02),
              (shoulder_height*.78,width*.57,depth*.68,0,-depth*1.08),
              (shoulder_height*.94,width*.49,depth*.56,0,-depth*.99),
              (shoulder_height*.99,width*.34,depth*.4,0,-depth*.96)],
             '#31383a',18,.62,.029)
        seam('torso','Pack zip from left to right',
             [(side*width*.45,shoulder_height*.71,-depth*(1.59+.07*(1-abs(side))))
              for side in (-1,-.5,0,.5,1)],.0031,'#677271')
        for side in (-1,1):
            seam('torso','Padded shoulder strap',
                 [(side*width*.48,shoulder_height*.98,-depth*.59),(side*width*.57,shoulder_height*1.06,0),
                  (side*width*.50,shoulder_height*.95,depth*.67),(side*width*.43,shoulder_height*.66,depth),
                  (side*width*.42,shoulder_height*.34,depth*.88)],.0105,'#303638')
    if MODEL['key']=='brute':
        seam('torso','Workwear yoke',
             [(-width*.84,shoulder_height*.74,-depth*.59),(-width*.53,shoulder_height*.66,-depth*.96),
              (0,shoulder_height*.62,-depth*1.11),(width*.53,shoulder_height*.66,-depth*.96),
              (width*.84,shoulder_height*.74,-depth*.59)], .0038,detail)
        panel('torso','Front work pocket',(-width*.38,shoulder_height*.61,depth*1.04),.080,.062,.009,shadow)
        panel('torso','Canvas workwear label',(-width*.38,shoulder_height*.65,depth*1.105),.026,.008,.005,'#ab927b')
    if MODEL['key']=='prowler':
        seam('torso','Hooded shoulder cap',
             [(-width*.65,shoulder_height*.85,-depth*.75),(0,shoulder_height*.74,-depth*1.07),
              (width*.65,shoulder_height*.85,-depth*.75)],.008,shadow)
        for side in (-1,1):
            seam('torso','Hood cord',
                 [(side*.036,shoulder_height+.025,depth*.69),
                  (side*.028,shoulder_height*.87,depth*1.06),
                  (side*.045,shoulder_height*.74,depth*1.15)],.0037,'#989478')


def face(p):
    h=p['head']
    skin, shade, hair = p['skin'],p['shade'],p['hair']
    child=MODEL['key']=='child'
    shape=[
        (.04,.44,.42,.17),(.13,.57,.52,.17),(.24,.75,.72,.12),(.43,.86,.88,.04),
        (.78,.91,.97,.018),(1.07,1,.99,0),(1.31,.98,1,-.035),
        (1.57,.94,.98,-.03),(1.83,.82,.85,-.065),(2.02,.58,.69,-.089),
        (2.13,.22,.31,-.105)
    ]
    y_offset=.041
    loft('head','Anatomical jaw and skull',
         [(y_offset+y*h,w*h,d*h,0,z*h) for y,w,d,z in shape],skin,26,.91)
    oval('head','Neck',(0,0,-h*.13),(h*.49,.077,h*.46), shade, 18, 9)
    for side in (-1,1):
        oval('head','Ear',(side*h*.94,y_offset+h*.77,-.008),(h*.184,h*.269,h*.153),skin,12,8)
        oval('head','Ear fold',(side*h*1.008,y_offset+h*.77,.0004),(h*.093,h*.161,h*.106),shade,9,7)
        if MODEL['key'] != 'prowler':
            oval('head','Lower cheek',(side*h*.49,y_offset+h*.61,h*.79),
                 (h*.26,h*.19,h*.16),skin,13,8)
        brow=[(side*h*.22,y_offset+h*1.141,h*.987),
              (side*h*.39,y_offset+h*1.167,h*.95),(side*h*.59,y_offset+h*1.163,h*.846)]
        seam('head','Brow ridge',brow,h*.057,hair)
        oval('head','Eyes', (side*h*.397,y_offset+h*1.013,h*.901),
             (h*.16,h*.065,h*.079),'#c6b8a5',12,6)
        oval('head','Iris',(side*h*.404,y_offset+h*1.013,h*.967),
             (h*.069,h*.061,h*.029),'#49362d',10,6)
        oval('head','Pupil',(side*h*.398,y_offset+h*1.013,h*.99),
             (h*.028,h*.042,h*.021),'#201b18',9,6)
        seam('head','Upper eyelid',
             [(side*h*.25,y_offset+h*1.031,h*.93),(side*h*.4,y_offset+h*1.074,h*.966),
              (side*h*.53,y_offset+h*1.034,h*.882)],h*.027,shade)
        oval('head','Nasal wing',(side*h*.123,y_offset+h*.558,h*1.018),
             (h*.11,h*.085,h*.074),skin,10,7)
    oval('head','Nose bridge',(0,y_offset+h*.803,h*.975),(h*.118,h*.243,h*.115),skin,14,8)
    oval('head','Nose tip',(0,y_offset+h*.625,h*1.074),(h*.145,h*.103,h*.177),skin,15,9)
    if MODEL['key']!='prowler':
        lip='#815444' if child else '#745049'
        seam('head','Mouth crease',[(-h*.26,y_offset+h*.32,h*.744),(0,y_offset+h*.301,h*.884),
                                    (h*.26,y_offset+h*.32,h*.744)],h*.030,lip)
        oval('head','Lower lip',(0,y_offset+h*.252,h*.807),(h*.176,h*.045,h*.057),lip,12,6)

    if child or MODEL['key']=='brute':
        profile=[(1.12,.57,.56,-.44),(1.23,.86,.89,-.235),(1.48,1.018,.971,-.061),
                 (1.77,.975,.974,-.039),(2.00,.795,.83,-.065),(2.16,.50,.56,-.126),
                 (2.21,.15,.23,-.135)]
        loft('head','Close cropped hair',
             [(y_offset+y*h,w*h,d*h,0,z*h) for y,w,d,z in profile],
             hair,27, .96,.037 if child else .015)
        if child:
            for i in range(8):
                x=(i-3.5)*h*.176
                oval('head','Swept fringe',
                     (x,y_offset+h*(1.59+i*.031),h*(.878-abs(i-3.6)*.028)),
                     (h*.139,h*(.283-abs(i-2)*.017),h*.13),hair if i%3 else '#352820',10,7)
        else:
            oval('head','Trimmed beard',(0,y_offset+h*.192,h*.606),(h*.66,h*.187,h*.24),
                 '#4e3830',19,8)
    elif MODEL['key']=='runner':
        loft('head','Seamed runner cap',
             [(y_offset+y*h,w*h,d*h,0,z*h) for y,w,d,z in
              [(1.27,.97,.98,-.016),(1.36,1.03,1.023,-.033),(1.73,.972,1.02,-.06),
               (1.94,.794,.85,-.096),(2.093,.59,.59,-.11),(2.166,.19,.24,-.13)]],
             '#353f47',24,.87,.028)
        oval('head','Low peak cap brim',(0,y_offset+h*1.321,h*.840),(h*1.011,h*.072,h*.62),
             '#303b43',22,6,.79)
        seam('head','Cap seam',[(-h*.11,y_offset+h*2.16,-h*.09),(0,y_offset+h*2.162,h*.02),
                               (h*.13,y_offset+h*2.11,h*.19)],.0027,'#53606a')
    else:
        loom=[
            (-.12,.73,.67,-.16),(.22,.93,.82,-.20),(.71,1.04,.79,-.30),
            (1.1,1.08,.83,-.24),(1.43,1.09,.96,-.11),(1.79,1.03,1.02,-.10),
            (2.02,.84,.92,-.10),(2.19,.48,.58,-.11),(2.24,.13,.24,-.14)]
        loft('head','Two-panel sheeting hood',
             [(y_offset+y*h,w*h,d*h,0,z*h) for y,w,d,z in loom],
             p['cloth'],25,.88,.035)
        seam('head','Hood center seam',[(0,y_offset+.07,-h*1.10),(0,y_offset+h*1.48,-h*1.11),
              (0,y_offset+h*1.96,-h*.94),(0,y_offset+h*2.22,-h*.34)],.003,p['detail'])
        loft('head','Cloth face covering',[(y_offset+y*h,w*h,d*h,0,z*h) for y,w,d,z in
             [(.15,.61,.42,.43),(.33,.75,.53,.43),(.65,.845,.58,.55),(.78,.82,.54,.52),
              (.84,.58,.52,.61)]], '#333f36',22,.85,.027)
        seam('head','Mask binding',[(-h*.60,y_offset+h*.745,h*.929),(0,y_offset+h*.864,h*1.15),
                                   (h*.60,y_offset+h*.745,h*.929)],.0033,'#526055')


def arms(p):
    child=MODEL['key']=='child'
    base=p['arm']
    fore=p['fore']
    weight=p['shoulder']
    r=weight*.273
    band='#5b6266' if MODEL['key']=='runner' else p['dark']
    for name, side in [('L',1),('R',-1)]:
        u,l = f'upperArm{name}',f'lowerArm{name}'
        shoulder=(side*weight*.893, MODEL['poses']['upperArmL'][1],-.011)
        offset=side*(.047 if child else .070)
        joint(u,'torso',shoulder)
        joint(l,u,(offset,-base,.012))
        loft(u,'Outer jacket sleeve',[
            (-base-.027,r*.76,r*.81,offset,.012),(-base+.026,r*.865,r*.91,offset*.79,.006),
            (-base*.66,r*.91,r*.89,offset*.59,.001),(-base*.41,r*1.02,r*1.055,offset*.36,-.004),
            (-base*.19,r*1.13,r*1.164,offset*.17,-.012),(-base*.043,r*1.075,r*1.123,0,-.012),
            (.036,r*.65,r*.66,-offset*.19,-.014)],p['cloth'],17,.86,.036)
        seam(u,'Outer sleeve seam',
             [(side*r*.76,-.04,-r*.69),(side*r*1.26,-base*.42,-r*.58),
              (offset+side*r*.57,-base*.81,-r*.64)],.0029,p['dark'])
        loft(l,'Independently articulated forearm sleeve',[
            (-fore+.008,r*.54,r*.56,offset*.30,.023),
            (-fore*.77,r*.65,r*.63,offset*.31,.013),
            (-fore*.55,r*.73,r*.81,offset*.22,.004),
            (-fore*.32,r*.865,r*.876,offset*.17,.002),
            (-fore*.15,r*.832,r*.846,offset*.07,-.005),
            (.018,r*.72,r*.78,0,.001)],p['cloth'],17,.90,.045)
        loft(l,'Knitted cuff',[
            (-fore-.006,r*.55,r*.58,offset*.30,.023),
            (-fore+.004,r*.60,r*.62,offset*.30,.023),
            (-fore+.035,r*.66,r*.651,offset*.31,.011)],band,15,.91,.035)
        hand_length=p['head']*(.62 if child else .84)
        hx=offset*.30
        hz=.031
        hy=-fore-hand_length*.37
        hand=p['skin'] if child or MODEL['key']=='brute' else '#3c4141'
        handshade=p['shade'] if hand==p['skin'] else '#303536'
        oval(l,'Palm',(hx,hy,hz),(r*.52,hand_length*.58,r*.49),hand,12,8,.69)
        oval(l,'Thumb',(hx-side*r*.45,hy-hand_length*.02,hz-.006),(r*.22,hand_length*.39,r*.223),hand,9,7)
        for i in range(3):
            crease_z=hz+r*.44
            px=hx+(i-1)*r*.25
            seam(l,'Knuckle crease',[(px,hy-hand_length*.27,crease_z),(px-side*.003,hy-hand_length*.40,crease_z-.003)],
                 .0017,handshade)
        if MODEL['key'] in ('child','runner'):
            span(u,'Weather visibility stitching',
                 (offset*.25+side*r*.80,-base*.33,-r*.53),(offset*.25+side*r*.85,-base*.44,-r*.50),
                 .0043,p['detail'])
    MODEL['grip']=[-abs(.30*(.047 if child else .070)),-fore-.029,.051]


def legs(p):
    child=MODEL['key']=='child'
    top=p['thigh']
    bottom=p['shin']
    r=p['shoulder']*.385
    foot=p['foot']
    hip=p['shoulder']*.45
    for name,side in [('L',1),('R',-1)]:
        thigh,shin,shoe=f'thigh{name}',f'shin{name}',f'foot{name}'
        joint(thigh,'pelvis',(side*hip,-.027,-.005))
        joint(shin,thigh,(side*.016,-top,.014))
        height=p['pelvis']-.027-top-bottom
        joint(shoe,shin,(side*.006,-bottom,-.009))
        loft(thigh,'Trouser thigh',[
            (-top-.027,r*.67,r*.80,side*.016,.018),(-top+.008,r*.795,r*.82,side*.013,.009),
            (-top*.72,r*.82,r*.919,side*.006,-.006),(-top*.43,r*.91,r*1.04,side*.004,-.009),
            (-top*.14,r*1.03,r*1.13,0,-.009),(.035,r*.84,r*.96,-side*.004,-.004)],
            p['pants'],18,.85,.03)
        loft(shin,'Trouser leg with knee folds',[
            (-bottom+.005,r*.56,r*.59,side*.006,-.01),(-bottom+.048,r*.64,r*.69,side*.005,-.009),
            (-bottom*.66,r*.75,r*.74,side*.006,-.012),(-bottom*.49,r*.81,r*.871,side*.003,-.017),
            (-bottom*.32,r*.861,r*.891,side*.002,-.019),(-bottom*.15,r*.805,r*.845,0,-.01),
            (-.004,r*.75,r*.83,0,.007),(.025,r*.67,r*.76,0,.011)],
            p['pants'],17,.85,.041)
        seam(thigh,'Side stitched trouser seam',[
            (side*r*.9,-.016,-r*.28),(side*r*.90,-top*.34,-r*.34),
            (side*(r*.80+.009),-top*.69,-r*.30),(side*(r*.7+.015),-top,-r*.18)],
            .0028,p['pant_dark'])
        seam(shin,'Calf side seam',[
            (side*r*.75,-.008,-r*.18),(side*(r*.78+.002),-bottom*.34,-r*.45),
            (side*(r*.70+.006),-bottom*.68,-r*.37),(side*(r*.51+.006),-bottom+.016,-r*.30)],
            .0025,p['pant_dark'])
        if MODEL['key'] in ('brute','prowler'):
            oval(thigh,'Cargo utility pocket',(side*r*.64,-top*.29,r*.59),
                 (r*.41,top*.19,r*.40),p['pant_dark'],12,8,.61)
            span(thigh,'Cargo pocket seam',(side*r*.27,-top*.205,r*.88),
                 (side*r*.88,-top*.22,r*.70),.0031,p['pants'])
        out=r*(.68 if child else .66)
        ground=-height
        loft(shoe,'Textured work shoe sole' if not child else 'Sneaker sole',[
            (ground,out*.93,foot*.464,0,foot*.188),
            (ground+.005,out,foot*.5,0,foot*.186),
            (ground+.018,out*1.01,foot*.495,0,foot*.184),
            (ground+.024,out*.97,foot*.478,0,foot*.181)],
            p['sole'],22,.79)
        loft(shoe,'Laced toe box',[
            (ground+.018,out*.94,foot*.47,0,foot*.18),
            (ground+.035,out,foot*.474,0,foot*.178),
            (ground+.056,out*.923,foot*.429,0,foot*.149),
            (ground+.073,out*.817,foot*.335,0,foot*.079),
            (ground+.090 if child else ground+.11,out*.776,foot*.233,0,foot*.001),
            (.034,out*.73,foot*.192,0,-foot*.031)],p['shoes'],22,.82,.026)
        for i in range(4):
            lace_y=ground+.063+i*(.004 if child else .006)
            lace_z=foot*(.35-i*.072)
            span(shoe,'Lace',(-out*.57,lace_y,lace_z),(out*.57,lace_y+.003,lace_z+.014),
                 .0027,p['sole'],5)
        panel(shoe,'Heel pull tab',(0,ground+(.079 if child else .112),-foot*.23),
              .026,.030,.008,p['sole'])


def create_model(key, profile, display):
    global MODEL
    collection=bpy.data.collections.new(f'Night Shift: {key.title()}')
    bpy.context.scene.collection.children.link(collection)
    MODEL={'key':key,'collection':collection,'display':display,'parents':{},
           'poses':{},'origins':{},'details':defaultdict(list),
           'scale':1.086 if key=='child' else 1}
    p=profile
    joint('pelvis',None,(0,p['pelvis'],0))
    joint('torso','pelvis',(0,.043,0))
    shoulder_y=p['height']-p['head']*2.69-.034 - p['pelvis']-.043
    joint('upperArmL','torso',(p['shoulder']*.893,shoulder_y,-.011))
    joint('head','torso',(0,p['height']-p['head']*2.47-p['pelvis']-.043,-.005))
    torso(p)
    face(p)
    arms(p)
    legs(p)
    CATALOG[key]=MODEL


def round_packed(coordinates):
    value=round(coordinates, 4)
    return value if value else 0


def export_model(model):
    scale=model['scale']
    result={'height':0, 'grip':[round_packed(x*scale) for x in model['grip']], 'parts':[]}
    for name,pivot in model['poses'].items():
        positions, normals, groups=[],[],[]
        by_color=defaultdict(list)
        for obj,color in model['details'][name]:
            by_color[color].append(obj)
        for color,objects in by_color.items():
            start=len(positions)//3
            for obj in objects:
                source=obj.data
                source.calc_loop_triangles()
                for triangle in source.loop_triangles:
                    for vertex_index,loop_index in zip(triangle.vertices,triangle.loops):
                        vert=source.vertices[vertex_index]
                        result['height']=max(result['height'],(model['origins'][name][1]+vert.co.z)*scale)
                        positions.extend(round_packed(x*scale) for x in game_point(vert.co))
                        normals.extend(round_packed(x) for x in game_point(source.corner_normals[loop_index].vector))
            groups.append({'start':start,'count':len(positions)//3-start,'color':color,'roughness':.84})
        result['parts'].append({'name':name,'parent':model['parents'][name],
            'pivot':[round_packed(x*scale) for x in pivot],
            'vertices':positions,'normals':normals,'groups':groups})
    result['height']=round_packed(result['height'])
    return result


for i,(key,profile) in enumerate(PROFILES.items()):
    create_model(key,profile,i*1.55)

result={key:export_model(model) for key,model in CATALOG.items()}
target=OUT/'characters3d.js'
pending=target.with_suffix('.js.building')
pending.write_text('window.CharacterGeometry = '+json.dumps(result,separators=(',',':'))+';\n')
pending.replace(target)
print('Exported',target.name,target.stat().st_size,'bytes')
for name,m in result.items():
    print(name, m['height'],len(m['parts']),sum(len(p['vertices'])//9 for p in m['parts']),'triangles')

if os.environ.get('NIGHT_SHIFT_SAVE_CHARACTER_SCENE') == '1':
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'characters3d.blend'))
