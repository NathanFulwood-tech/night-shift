"""Adapt the original Night Shift Blender rigs to the two supplied portraits.

Run Blender in background with -P work/characters-portraits.py. Front-of-face
colours are sampled locally into the sculpted mesh. The original photos are
never copied into the game. If a reference is absent, the sculpt uses a
hand-painted palette instead. The child asset is inherited unchanged.
"""
from collections import defaultdict
from pathlib import Path
import json
import math
import os

import bpy
from mathutils import Vector

OUT = Path(__file__).resolve().parent
BASE_SOURCE = OUT / 'characters3d.py'
BASE_JS = OUT / 'characters3d.js'
definitions = BASE_SOURCE.read_text().split('\nfor i,(key,profile) in enumerate(PROFILES.items()):',1)[0]
base = {'__file__': str(BASE_SOURCE)}
exec(compile(definitions,str(BASE_SOURCE),'exec'),base)
loft, oval, seam, span, panel = (base[name] for name in ('loft','oval','seam','span','panel'))
make_mesh = base['mesh']
game_point = base['game_point']
rounded = base['round_packed']
original_torso = base['torso']
original_arms = base['arms']
original_legs = base['legs']
PAINTED = {}

REFERENCES = {
    'blonde': Path(os.environ.get('NIGHT_SHIFT_BLONDE_PORTRAIT',
                   OUT / 'local-references' / 'blonde.png')),
    'beard': Path(os.environ.get('NIGHT_SHIFT_BEARD_PORTRAIT',
                  OUT / 'local-references' / 'beard.png'))
}
SAMPLES = {}
for key,path in REFERENCES.items():
    if path.is_file():
        image = bpy.data.images.load(str(path),check_existing=True)
        SAMPLES[key] = (image.size[0],image.size[1],tuple(image.pixels[:]))
        bpy.data.images.remove(image)

# Coordinates are facial landmarks in the original source photos.
LANDMARKS = {
    'blonde': (235, 108, [(.03,306),(.22,273),(.36,245),(.62,203),
                         (.80,174),(1.01,146),(1.23,109),(1.50,79),(1.88,40),(2.2,24)]),
    'beard': (235, 67, [(.03,262),(.22,247),(.36,209),(.62,186),
                       (.80,166),(1.01,154),(1.23,131),(1.50,107),(1.88,85),(2.2,71)])
}

COLOURS = {
    'black': '#1f2023', 'blacked': '#17181b', 'trim': '#2c2d30', 'webbing': '#25272b',
    'hardware': '#5b5852', 'blackbuckle': '#3b3b3e',
    'hairAsh': '#746453', 'hairBrown': '#8f775b', 'hairHoney': '#b19a73',
    'hairBuff': '#beab85', 'hairShade': '#594e42', 'hairWheat': '#c6b18a',
}

PROFILES = {}
for key,prior in base['PROFILES'].items():
    if key == 'child':
        continue
    p = dict(prior)
    p.update(cloth='#27282a' if key!='brute' else '#26282b', dark='#17181b', detail='#36373a',
             pants='#252625', pant_dark='#18191a', sole='#292a2a', shoes='#18191b')
    if key in ('runner','prowler'):
        p.update(shoulder=.178 if key=='runner' else .182, z=.112, head=.086,
                 skin='#c59477',shade='#a37157',hair='#a28b68')
    else:
        p.update(shoulder=.218,height=1.855,pelvis=.966,thigh=.435,shin=.388,
                 z=.137,head=.093,skin='#c69477',shade='#9d6e56',hair='#504a43')
    PROFILES[key]=p


def smooth(x):
    x = min(max(x,0),1)
    return x*x*(3-2*x)


def hex_rgb(palette):
    return tuple(int(palette[i:i+2],16)/255 for i in (1,3,5))


def pixel(texture,x,y):
    w,h,samples=texture
    u=max(0,min(w-2,x))
    v=max(0,min(h-2,h-1-y))
    i,j=int(u),int(v)
    fx,fy=u-i,v-j
    def at(a,b,c):
        return samples[(b*w+a)*4+c]
    return tuple((1-fy)*((1-fx)*at(i,j,c)+fx*at(i+1,j,c))+
                   fy*((1-fx)*at(i,j+1,c)+fx*at(i+1,j+1,c)) for c in range(3))


def face_tint(identity, p, x, y, frontness):
    photo = SAMPLES.get(identity)
    normalized_y = (y-.039)/p['head']
    src_x,half,anchors = LANDMARKS[identity]
    index=next((i for i in range(1,len(anchors)) if normalized_y<=anchors[i][0]),len(anchors)-1)
    lo,hi=anchors[index-1],anchors[index]
    ty=max(0,min(1,(normalized_y-lo[0])/(hi[0]-lo[0])))
    src_y=lo[1]* (1-ty) + hi[1]*ty
    u = x/(p['head']*.96)
    width = half * (1.032 if identity=='blonde' else 1.066)
    default = hex_rgb(p['skin'])
    if photo and frontness>.16 and normalized_y<1.96:
        sample = pixel(photo,src_x+u*width,src_y)
        blend = smooth((frontness-.15)/.64)*smooth((1.09-abs(u))/.22)*smooth((1.97-normalized_y)/.20)
        if identity=='beard' and normalized_y<.58:
            # Retain beard definition into the jaw silhouette.
            blend = min(1,blend*1.16)
        mix = tuple(c*(1-blend)+s*blend for c,s in zip(default,sample))
    else:
        mix = default
    value=tuple(max(0,min(255,round(c*255/5)*5)) for c in mix)
    return '#%02x%02x%02x' % value


def profile_interp(rings, level):
    for low,high in zip(rings,rings[1:]):
        if low[0]<=level<=high[0]:
            t=(level-low[0])/(high[0]-low[0])
            return [a*(1-t)+b*t for a,b in zip(low[1:],high[1:])]
    return rings[-1][1:]


def sculpt_face(p, identity):
    h=p['head']
    r=[
        (.012,.37,.44,.17),(.12,.57,.59,.132),(.31,.73,.74,.093),(.45,.84,.85,.062),
        (.67,.92,.93,.03),(.84,1,.98,.005),(1.01,.96,.99,.004),(1.19,.94,1.007,-.01),
        (1.42,.96,.98,-.023),(1.60,.942,.95,-.042),(1.78,.85,.88,-.07),
        (1.95,.68,.73,-.08),(2.10,.36,.43,-.092),(2.18,.035,.05,-.11)
    ]
    if identity=='beard':
        r=[(t,w*(1.11 if t<.73 else .998),d+(0.035 if .12<t<.67 else 0),z)
           for t,w,d,z in r]
    xs,zs,fronts=[],[],[]
    vertices,faces=[],[]
    angular,depth=62,43
    for row in range(depth):
        t=.012+(2.18-.012)*row/(depth-1)
        rw,rd,rc=profile_interp(r,t)
        y=.039+t*h
        for col in range(angular):
            angle=math.tau*col/angular
            x=math.cos(angle)*rw*h
            out=math.sin(angle)
            z=rc*h+out*rd*h
            if out>0:
                x_norm=x/h
                bridge=.155*math.exp(-(x_norm/.165)**2-((t-.81)/.29)**2)
                nose=.222*math.exp(-(x_norm/.235)**2-((t-.661)/.137)**2)
                lip=.054*math.exp(-(x_norm/.43)**4-((t-.37)/.115)**2)
                inset=.066*math.exp(-((abs(x_norm)-.4)/.28)**2-((t-1.01)/.11)**2)
                cheek=.029*math.exp(-((abs(x_norm)-.7)/.18)**2-((t-.82)/.2)**2)
                z+=out*max(.1,out)**3*h*(bridge+nose+lip-inset+cheek)
            vertices.append((x,y,z))
            fronts.append(max(0,out))
    for row in range(depth-1):
        for i in range(angular):
            j=(i+1)%angular
            faces.append((row*angular+i,(row+1)*angular+i,(row+1)*angular+j,row*angular+j))
    faces.append(tuple(range(angular)))
    faces.append(tuple(reversed(range((depth-1)*angular,depth*angular))))
    obj=make_mesh('head','Portrait sculpt with rounded cheekbones and articulated neck',vertices,faces,p['skin'])
    PAINTED[obj.name] = (identity,p,fronts)
    return obj


def ring_ear(x,y,z,h,skin,blonde,side):
    oval('head','Ear shape',(x,y,z),(h*.137,h*.246,h*.144),skin,13,8)
    oval('head','Ear fold',(x+side*h*.048,y,z+h*.061),(h*.067,h*.147,h*.068),'#9b6c54',10,6)
    if blonde and side==-1:
        rr=h*.151
        ring=[(x + .005, y-h*.17+math.sin(i*math.tau/12)*rr,
               z+h*.072+math.cos(i*math.tau/12)*rr) for i in range(13)]
        seam('head','Small gold hoop',ring,.0018,'#bf914f',6)


def long_hair(p):
    h=p['head']
    hair=[COLOURS[key] for key in ('hairShade','hairAsh','hairBrown','hairHoney','hairBuff','hairWheat')]
    loft('head','Low pony-length hair cap under the hat',
         [(.066,h*.83,h*.72,0,-.037),(.143,h*1.03,h*.93,0,-.024),
          (.211,h*.84,h*.88,0,-.018),(.232,h*.34,h*.55,0,-.01)],hair[1],27,.84,.035)
    for side in [-1,1]:
        for i in range(6):
            phase=i/6
            xroot=side*(.063 + .024*phase)
            zroot=.026-.087*phase
            length=(-.171-(i%3)*.028) + (.026 if side>0 else 0)
            xbase=(.126-.051*phase)*side
            zbase=.076-.105*phase
            rings=[
                (length,.004,.008,xbase+side*.005,zbase+.003),
                (length+.048,.014,.013,xbase,zbase),
                (-.048,.021,.017,xbase-side*.009,zbase-.004),
                (.023,.023,.017,xroot+side*.015,zroot+.012),
                (.097,.021,.019,xroot+side*.008,zroot),
                (.161,.018,.014,xroot,zroot-.012),
                (.195,.008,.009,xroot*.95,zroot-.016)
            ]
            loft('head','Tapered ash-blonde side lock',rings,hair[[4,3,5,3,2,1][i]],9,.87,.037)
            if i<4:
                guide=[(xbase-side*.004,length+.037,zbase+.013),(xbase-side*.014,-.057,zbase+.016),
                       (xroot+side*.012,.028,zroot+.025),(xroot+side*.008,.111,zroot+.020),
                       (xroot,.172,zroot+.002)]
                seam('head','Individual blonde strand',guide,.0027,hair[5 if i%2 else 3],5)
    for i in range(7):
        x=(i-3)*.022
        sweep=.010*math.sin(i*1.65)
        tip=-.187 - (i%4)*.018
        loft('head','Loose blonde layers at the back',
             [(tip,.005,.008,x*1.3,-.082+sweep),(tip+.042,.013,.015,x*1.38,-.119+sweep),
              (-.061,.028,.014,x*1.24,-.133+sweep),(.028,.025,.021,x*1.11,-.112+sweep),
              (.101,.025,.019,x,-.098+sweep*.50),(.172,.016,.013,x*.89,-.072)],hair[(i*7)%5+1],10,.84,.052)


def beanie(p):
    h=p['head']
    ribs=[(.150,h*.985,h*.942,0,-.012),(.164,h*1.105,h*1.02,0,-.014),
          (.191,h*1.155,h*1.053,0,-.018),(.212,h*1.104,h*1.04,-.003,-.02),
          (.236,h*.968,h*.95,-.006,-.022),(.259,h*.756,h*.85,-.008,-.028),
          (.275,h*.46,h*.61,-.01,-.030),(.280,h*.11,h*.27,-.01,-.033)]
    loft('head','Black knit beanie crown',ribs,'#262729',37,.9,.018)
    lower=[(.15,h*.991,h*.968,0,-.012),(.158,h*1.107,h*1.026,0,-.014),
           (.181,h*1.152,h*1.064,0,-.016),(.191,h*1.13,h*1.057,0,-.018)]
    loft('head','Folded rib band of the black beanie',lower,'#1a1b1d',40,.86,.018)
    for i in range(38):
        a=math.tau*i/38
        c,s=math.cos(a),math.sin(a)
        x=math.copysign(abs(c)**.86,c)*h
        z=math.copysign(abs(s)**.86,s)*h
        seam('head','Knitted beanie rib',
             [(x*1.09,.158,z*1.017-.014),(x*1.164,.179,z*1.075-.017),(x*1.13,.194,z*1.055-.020)],
             .0016,'#383a3c' if i%3==0 else '#2c2e30',5)


def salt_pepper(p):
    h=p['head']
    def ring_profile(row):
        return [
            (1.17,.91,.90,-.18),(1.31,.98,.967,-.092),(1.54,.99,.986,-.077),
            (1.755,.966,.973,-.07),(1.94,.774,.824,-.08),(2.11,.502,.59,-.087),(2.193,.14,.24,-.090)
        ][row]
    vertices=[]
    resolution,rows=63,7
    for j in range(rows):
        y,w,d,z=ring_profile(j)
        for i in range(resolution):
            a=math.tau*i/resolution
            fr=max(0,math.sin(a))
            recession=.37*fr+.11*fr*math.sin(3*a)**2
            fade=recession*(1-j/(rows-1))**2
            ridge=.014*math.sin(11*a+j)+.007*math.cos(24*a+j*.83)
            vertices.append((math.cos(a)*w*h*(1+ridge),.039+(y+fade)*h, (math.sin(a)*d+z)*h*(1+ridge)))
    greys=['#4a443d','#524c44','#5b554e','#70675c','#82796e','#958e80','#3d3733']
    by_color=defaultdict(list)
    for j in range(rows-1):
        for i in range(resolution):
            idx=(i+1)%resolution
            a=math.tau*i/resolution
            k=(8*i+17*j+i*j)%19
            light=abs(math.cos(a))*.54
            shade=int((k*.12+light*1.9+(2-j)*.13)%len(greys))
            by_color[greys[shade]].append((j*resolution+i,(j+1)*resolution+i,(j+1)*resolution+idx,j*resolution+idx))
    by_color[greys[1]].append(tuple(reversed(range((rows-1)*resolution,rows*resolution))))
    obj=make_mesh('head','Short receding salt-and-pepper hair',vertices,
                  [f for faces in by_color.values() for f in faces],greys[1])
    PAINTED[obj.name] = [(color,len(faces)) for color,faces in by_color.items()]


def handpaint(p, identity):
    h=p['head']
    y=.039
    brow='#775d49' if identity=='blonde' else '#5e4e42'
    eye='#9aa19a' if identity=='blonde' else '#625a4c'
    lip='#a46e67' if identity=='blonde' else '#834842'
    for side in [-1,1]:
        span('head','Raised eyebrow',(side*h*.17,y+h*1.25,h*.945),(side*h*.64,y+h*1.21,h*.77),h*.042,brow)
        oval('head','Iris',(side*h*.38,y+h*1.02,h*.934),(h*.078,h*.061,h*.018),eye,11,6)
        oval('head','Pupil',(side*h*.376,y+h*1.02,h*.95),(h*.033,h*.035,h*.012),'#352d29',9,6)
    seam('head','Lip crease',[(-h*.35,y+h*.37,h*.73),(0,y+h*.369,h*.82),(h*.35,y+h*.38,h*.73)],
         h*.033,lip)
    if identity=='beard':
        loft('head','Close-trimmed beard',[(.045,h*.42,h*.30,0,h*.26),(.056,h*.58,h*.48,0,h*.24),
             (.083,h*.76,h*.63,0,h*.20),(.116,h*.83,h*.32,0,h*.32)],'#5e5148',24,.87,.048)


def portrait_face(p):
    key=base['MODEL']['key']
    blonde=key in ('runner','prowler')
    identity='blonde' if blonde else 'beard'
    h=p['head']
    oval('head','Natural neck',(0,.011,-h*.1),(h*.47,.069,h*.455),p['shade'],18,9)
    sculpt_face(p,identity)
    for side in (-1,1):
        ring_ear(side*h*.94,.039+h*.78,-h*.13,h,p['skin'],blonde,side)
    if identity not in SAMPLES:
        handpaint(p,identity)
    if blonde:
        long_hair(p)
        beanie(p)
    else:
        salt_pepper(p)


def wardrobe_mesh(joint,name,vertices,faces,color,smooth=True):
    detail = {
        'Weather visibility stitching':'#353638','Reflective backpack seam':'#323338',
        'Webbing daypack':'#232527','Padded shoulder strap':'#202225',
        'Workwear yoke':'#3a3a3b','Canvas workwear label':'#424145',
        'Hood cord':'#38393a','Knitted cuff':'#1c1d20',
        'Palm':'#262726' if base['MODEL']['key']!='brute' else color,
        'Thumb':'#262726' if base['MODEL']['key']!='brute' else color,
    }
    new = detail.get(name,color)
    if name.startswith('Pack zip') or name.startswith('Padded shoulder'):
        new = '#333536'
    if name.startswith('Hood cord') or name.startswith('Workwear yoke'):
        new = '#2e3033'
    return make_mesh(joint,name,vertices,faces,new,smooth)


def portrait_torso(p):
    original_torso(p)
    is_blonde=base['MODEL']['key']!='brute'
    joint=base['MODEL']['poses']['upperArmL'][1]
    width=p['shoulder']
    dep=p['z']
    front=p['cloth']
    lift=.041 if is_blonde else .025
    # Additional collar layers, padded ribs, belt and cloth fasteners hold a
    # recognizably dark silhouette under both cool and warm game lights.
    loft('torso','Black folded storm-collar',
         [(joint+.04,width*.33,dep*.58,0,0),(joint+.064,width*.35,dep*.615,0,0),
          (joint+.094,width*.30,dep*.54,0,.002)],'#25272a',20,.87,.028)
    loft('torso','Black webbing belt',
         [(-.079,width*.85,dep*1.116,0,-.015),(-.070,width*.877,dep*1.153,0,-.013),
          (-.048,width*.859,dep*1.144,0,-.011)],'#202225',24,.74,.022)
    panel('torso','Dark anodized belt buckle',(0,-.062,dep*1.07),.056,.035,.021,'#3d3e40')
    panel('torso','Recessed buckle face',(0,-.062,dep*1.16),.033,.017,.010,'#292a2b')
    for sign in (-1,1):
        for i in range(4):
            z=lift+i*.044
            seam('torso','Panel stitched to the outer jacket',
                [(sign*width*.53,z,dep*.80),(sign*width*.73,z+.005,dep*.59),
                 (sign*width*.79,z+.011,dep*.36)],.0022,'#363737')
        panel('torso','Low profile jacket hip pocket',
              (sign*width*.68,-.037,dep*.64),.071 if is_blonde else .052,.084,.052,'#202123')
        if is_blonde:
            seam('torso','Dense chest webbing',
                 [(sign * width*.50,joint*1.04,.055),(sign*width*.42,joint*.82,dep*.92),
                  (sign * width*.28,joint*.61,dep*1.14),(sign*width*.24,.098,dep)],.008,'#181b1d')
            panel('torso','Chest-strap slide',(sign*width*.32,joint*.55,dep*1.08),.033,.040,.015,'#3b3c3d')
    if is_blonde:
        panel('torso','Small utility zip pocket',(-width*.48,.082,dep*.91),.063,.046,.011,'#303132')
    else:
        seam('torso','Raised bomber jacket seam',
             [(-width*.83,joint*.83,-dep*.66),(-width*.45,joint*.67,-dep*.99),
              (0,joint*.62,-dep*1.067),(width*.45,joint*.67,-dep*.99),
              (width*.83,joint*.83,-dep*.66)], .0049,'#323337')


def portrait_arms(p):
    original_arms(p)
    baseL=p['arm']
    width=p['shoulder']*.273
    for name,direction in [('L',1),('R',-1)]:
        arm=f'upperArm{name}'
        count=4 if base['MODEL']['key']!='brute' else 3
        for n in range(count):
            t=.34+.13*n
            f=direction*.045*t
            wr=width*(1.14-t*.24)
            seam(arm,'Layered black sleeve stitching',
                 [(f+direction*wr,-baseL*t,-wr*.25),
                  (f+direction*wr*.91,-baseL*t-.004,wr*.43),
                  (f+direction*wr*.57,-baseL*t-.006,wr*.82)],.0025,'#3c3e41')


def portrait_legs(p):
    original_legs(p)
    for suffix in 'LR':
        foot='foot'+suffix
        height=p['pelvis']-.027-p['thigh']-p['shin']
        foot_length=p['foot']
        ankle=p['shoulder']*.385*.66
        loft(foot,'Plain black boot collar',
             [(.012,ankle*.87,foot_length*.218,0,-.008),
              (.035,ankle*.86,foot_length*.203,0,-.010),
              (.054,ankle*.82,foot_length*.19,0,-.011)],'#1a1b1d',22,.84,.021)
        for i in range(5):
            grip_z=foot_length*(-.16+i*.166)
            span(foot,'Raised rubber welt',(-ankle*.87,-height+.016,grip_z),
                 (ankle*.87,-height+.016,grip_z+.005),.0033,'#333436',5)


def preview_colors(obj, colors):
    source=obj.data
    field = source.color_attributes.new(name='Surface paint', type='FLOAT_COLOR',domain='CORNER')
    def linear(c):
        return c / 12.92 if c<=.04045 else ((c+.055)/1.055)**2.4
    for face, color in zip(source.polygons,colors):
        rgb = tuple(linear(c) for c in hex_rgb(color)) + (1,)
        for loop in face.loop_indices:
            field.data[loop].color=rgb
    name='Blender vertex paint'
    paint=bpy.data.materials.get(name)
    if paint is None:
        paint=bpy.data.materials.new(name)
        paint.use_nodes=True
        shader=paint.node_tree.nodes.get('Principled BSDF')
        attr=paint.node_tree.nodes.new('ShaderNodeVertexColor')
        attr.layer_name=field.name
        paint.node_tree.links.new(attr.outputs.get('Color'),shader.inputs.get('Base Color'))
        shader.inputs['Roughness'].default_value=.84
    source.materials[0]=paint


def painted_faces(obj, tint, description):
    source=obj.data
    if isinstance(description,list):
        colors = [color for color,count in description for _ in range(count)]
    else:
        identity, p, frontness = description
        colors = []
        for poly in source.polygons:
            verts = [game_point(source.vertices[i].co) for i in poly.vertices]
            count = len(verts)
            x = sum(v[0] for v in verts)/count
            y = sum(v[1] for v in verts)/count
            zf = sum(frontness[i] for i in poly.vertices)/count
            colors.append(face_tint(identity,p,x,y,zf))
    if os.environ.get('NIGHT_SHIFT_PORTRAIT_PREVIEW')=='1':
        preview_colors(obj,colors)
    return colors


def export_model(model):
    scale=model['scale']
    out={'height':0,'grip':[rounded(x*scale) for x in model['grip']],'parts':[]}
    for name,pivot in model['poses'].items():
        by_color=defaultdict(list)
        for obj,color in model['details'][name]:
            src=obj.data
            src.calc_loop_triangles()
            description=PAINTED.get(obj.name)
            painted = painted_faces(obj,color,description) if description else None
            for triangle in src.loop_triangles:
                ink = painted[triangle.polygon_index] if painted else color
                by_color[ink].append((src,triangle))
        vertices,normals,groups=[],[],[]
        for color,triangles in by_color.items():
            start=len(vertices)//3
            for src,triangle in triangles:
                for vi,li in zip(triangle.vertices,triangle.loops):
                    v=src.vertices[vi]
                    out['height']=max(out['height'],(model['origins'][name][1]+v.co.z)*scale)
                    vertices.extend(rounded(c*scale) for c in game_point(v.co))
                    normals.extend(rounded(c) for c in game_point(src.corner_normals[li].vector))
            groups.append({'start':start,'count':len(vertices)//3-start,'color':color,'roughness':.84})
        out['parts'].append({'name':name,'parent':model['parents'][name],
            'pivot':[rounded(x*scale) for x in pivot],'vertices':vertices,'normals':normals,'groups':groups})
    out['height']=rounded(out['height'])
    return out


base['mesh']=wardrobe_mesh
base['face']=portrait_face
base['torso']=portrait_torso
base['arms']=portrait_arms
base['legs']=portrait_legs
original=json.loads(BASE_JS.read_text().split(' = ',1)[1].rstrip('\n;'))
result={'child':original['child']}
for index,(key,profile) in enumerate(PROFILES.items()):
    base['create_model'](key,profile,index*1.2)
    result[key]=export_model(base['CATALOG'][key])

target=OUT/'characters-portraits.js'
pending=target.with_suffix('.js.building')
pending.write_text('window.CharacterGeometry = '+json.dumps(result,separators=(',',':'))+';\n')
pending.replace(target)
print('Exported',target.name,target.stat().st_size,'bytes; portrait swatches:',list(SAMPLES))

if os.environ.get('NIGHT_SHIFT_PORTRAIT_PREVIEW')=='1':
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.cycles.samples=20
    scene.cycles.use_denoising=True
    scene.render.resolution_x=1340
    scene.render.resolution_y=670
    scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='PNG'
    scene.view_settings.view_transform='AgX'
    scene.view_settings.exposure=.24
    world=bpy.data.worlds.new('Evening studio')
    scene.world=world
    world.use_nodes=True
    world.node_tree.nodes['Background'].inputs[0].default_value=(.19,.24,.28,1)
    world.node_tree.nodes['Background'].inputs[1].default_value=.75

    def point(obj,target):
        obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()

    def light(name,location,power,color):
        data=bpy.data.lights.new(name,'AREA')
        data.energy=power
        data.size=4
        data.color=color
        obj=bpy.data.objects.new(name,data)
        scene.collection.objects.link(obj)
        obj.location=location
        point(obj,(1.2,0,1.3))

    light('Warm broadbox',(1.4,-3.5,3.35),414,(1,.88,.77))
    light('Blue kicker',(2.2,2.6,3.4),412,(.64,.79,1))
    bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.004))
    floor=bpy.context.object
    floor.data.materials.append(base['material']('#536167'))
    bpy.ops.object.camera_add(location=(1.18,-8,2.0))
    cam=bpy.context.object
    cam.data.type='ORTHO'
    cam.data.ortho_scale=4.00
    point(cam,(1.20,0,1.0))
    scene.camera=cam
    scene.render.filepath=str(OUT/'portraits-front.png')
    bpy.ops.render.render(write_still=True)
    cam.location=(1.45,-6,1.72)
    cam.data.ortho_scale=2.85
    point(cam,(1.22,0,1.43))
    scene.render.filepath=str(OUT/'portraits-close.png')
    bpy.ops.render.render(write_still=True)
