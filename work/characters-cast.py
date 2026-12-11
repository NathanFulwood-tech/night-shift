"""Model the eight turnaround-based robbers, preserving the Night Shift joint layout.

Run from any directory with Blender -b -P work/characters-cast.py.
Set NIGHT_SHIFT_CAST_REFERENCES to the folder containing the supplied turnaround sheets.
Only baked head textures and geometry are exported from the turnaround sheets.
"""
from pathlib import Path
from array import array
from base64 import b64encode
import json
import math
import os
import struct
import sys
import tempfile
import zlib

import bpy
from mathutils import Vector

OUT = Path(__file__).resolve().parent
sys.path.insert(0, str(OUT))
from characters_turnarounds import TURNAROUNDS

reference_dir = Path(os.environ.get("NIGHT_SHIFT_CAST_REFERENCES", Path.home() / "Desktop"))
base_file = OUT / "characters3d.py"
base = {"__file__": str(base_file)}
exec(compile(base_file.read_text().split("\nfor i,(key,profile) in enumerate(PROFILES.items()):", 1)[0],
             str(base_file), "exec"), base)
loft, oval, span, seam, panel, mesh = (base[name] for name in ("loft", "oval", "span", "seam", "panel", "mesh"))
joint, game_point, rounded = (base[name] for name in ("joint", "game_point", "round_packed"))

# Wardrobe, rig and hair for each turnaround.
CAST = {
    "goggles": dict(fit="runner", hair="straight", hair_color="#352923",
                    colour="#70408f", trim="#becc3c", trousers="#302934", boots="#684095",
                    hat="#61315f", gear="goggles", style="vest", gloves="#c4c63b"),
    "blueprint": dict(fit="prowler", hair="long", hair_color="#bc9f68",
                      colour="#286ca3", trim="#c9d2d0", trousers="#303845", boots="#d19b26",
                      gear="blueprint", style="bomber", gloves="#352b24"),
    "coral": dict(fit="runner", hair="waves", hair_color="#815437",
                  colour="#c8544a", trim="#ed9181", trousers="#343437", boots="#d76558",
                  gear="satchel", style="puffer", gloves="#d39b25"),
    "overalls": dict(fit="brute", hair="short", hair_color="#573c2c",
                     colour="#246778", trim="#9ab6b0", trousers="#246778", boots="#a57431",
                     hat="#743044", gear="sack", style="bib", gloves="#d6a518"),
    "trench": dict(fit="prowler", hair="bob", hair_color="#583a28",
                   colour="#ba882f", trim="#e0ad54", trousers="#3a5261", boots="#a84931",
                   hat="#634477", gear="lens", style="coat"),
    "green-cap": dict(fit="brute", hair="short", hair_color="#5f514c",
                      colour="#a08a62", trim="#ac6646", trousers="#49372b", boots="#a93733",
                      hat="#317050", gear="rope", style="vest"),
    "periscope": dict(fit="runner", hair="bun", hair_color="#3d2b24",
                      colour="#a9316b", trim="#98b845", trousers="#303242", boots="#a73269",
                      gear="periscope", style="track", gloves="#383238"),
    "orange-vest": dict(fit="brute", hair="shaved", hair_color="#73584c",
                        colour="#c67132", trim="#3587ac", trousers="#3e5641", boots="#2d2a29",
                        gear="radio", style="vest"),
}

INK = "#292829"
CREAM = "#e1d9c7"
ZIP = "#a8a49a"
LEATHER = "#5c4331"
MATERIALS = {}


def blend(a, b, mix):
    return "#" + "".join(f"{round(int(a[k:k+2], 16)*(1-mix)+int(b[k:k+2], 16)*mix):02x}" for k in (1,3,5))


def model():
    return base["MODEL"]


def face_colour_image(path):
    image = bpy.data.images.load(str(path))
    w, h = image.size
    pixels = image.pixels[:]
    bpy.data.images.remove(image)
    def read(x, y):
        x, y = min(w-2,max(0,x)), min(h-2,max(0,h-1-y))
        a, b = int(x), int(y)
        u, v = x-a, y-b
        i = (b*w+a)*4
        return tuple((pixels[i+c]*(1-u)+pixels[i+4+c]*u)*(1-v)
                     +(pixels[i+4*w+c]*(1-u)+pixels[i+4*w+4+c]*u)*v for c in range(3))
    return read


def eased(start, end, t):
    t = max(0, min(1, (t-start)/(end-start)))
    return t*t*(3-2*t)


def tint(rgb):
    return "#" + "".join(f"{max(0,min(255,round(v*255))):02x}" for v in rgb)


def vertex_paint(obj, shades):
    name = "Reference colour"
    field = obj.data.color_attributes.new(name=name, type="BYTE_COLOR", domain="POINT")
    for entry, color in zip(field.data, shades):
        entry.color_srgb = (*color, 1)
    if name not in MATERIALS:
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        shader = mat.node_tree.nodes.get("Principled BSDF")
        attr = mat.node_tree.nodes.new("ShaderNodeVertexColor")
        attr.layer_name = name
        mat.node_tree.links.new(attr.outputs["Color"], shader.inputs["Base Color"])
        shader.inputs["Roughness"].default_value = .79
        MATERIALS[name] = mat
    obj.data.materials[0] = MATERIALS[name]


def face_projector(p):
    key = model()["key"]
    design = TURNAROUNDS[key]
    read = face_colour_image(reference_dir/f"{design['front']}.jpeg")
    side = read if design["profile"]==design["front"] else face_colour_image(reference_dir/f"{design['profile']}.jpeg")
    skin = read(*design["skin"])
    p["skin"] = tint(skin)
    traced = design["rows"]
    unit = (traced[0][0]-design["eyes"])/1.04
    side_eye_y = traced[7][2]
    side_unit = (traced[0][2]-side_eye_y)/1.04
    width = max(row[1] for row in traced)
    direction = design.get("direction",1)
    # Use photo-space proportions inside the front UV and trace the corresponding
    # silhouette in orthogonal space. The base of the ear is the depth reference.
    rings = [(.02+(traced[0][0]-y)/unit,y,w,side_y,
              min(1.36,max(.30,direction*(side_x-design["ear"])/side_unit)),side_x)
             for y,w,side_y,side_x in traced]
    final = rings[-1]
    if final[0] > 2.12:
        rings = [row for row in rings if row[0]<=2.12]
        final = rings[-1]
    for level,fraction in ((1.88,.89),(2.04,.69),(2.16,.31),(2.24,.025)):
        if level > rings[-1][0]:
            previous = rings[-1]
            rings.append((level, final[1],min(width*fraction,previous[2]*.77),final[3],
                          min(fraction*.78,previous[4]*.78),final[5]))
    print(f"{key}: fitted {design['front']} front and {design['profile']} profile",flush=True)
    return design,rings,width,skin,read,side


def sample_ring(rings,t):
    index = next(i for i in range(len(rings)-1) if t<=rings[i+1][0]+1e-8)
    a,b = rings[index:index+2]
    lo,hi = rings[max(0,index-1)],rings[min(len(rings)-1,index+2)]
    span = b[0]-a[0]
    q = (t-a[0])/span
    values = [u+(v-u)*q for u,v in zip(a[1:],b[1:])]
    for column in (2,4):
        y0,y1 = a[column],b[column]
        tangent0 = (b[column]-lo[column])/(b[0]-lo[0])*span
        tangent1 = (hi[column]-a[column])/(hi[0]-a[0])*span
        y = (2*q**3-3*q*q+1)*y0+(q**3-2*q*q+q)*tangent0+(-2*q**3+3*q*q)*y1+(q**3-q*q)*tangent1
        values[column-1] = max(min(y0,y1),min(max(y0,y1),y))
    return values


def bake_face(p, projection):
    design,rings,_,skin,read,side = projection
    size = 480
    beard_colour = (.31,.23,.19) if model()["key"]!="orange-vest" else (.23,.16,.13)
    columns = []
    for col in range(size):
        angle = -math.pi/2+math.tau*(col+.5)/size
        u, front = math.cos(angle), math.sin(angle)
        front_mix = eased(.26,.73,front)*(1-eased(.89,1,abs(u)))
        side_mix = eased(.05,.35,front)*(1-eased(.53,.80,front))
        columns.append((u,front,front_mix,side_mix))
    pixels = bytearray()
    for row in range(size):
        t = .02 + 2.22*(1-(row+.5)/size)
        yf, wf, ys, _, side_x = sample_ring(rings,t)
        visible = eased(.005,.11,t)*(1-eased(rings[-4][0]-.02,2.18,t))
        if p["hat"]:
            visible *= 1-eased(1.58,1.83,t)
        pixels.append(0)
        for u,front,front_mix,side_mix in columns:
            value = skin
            if p["hair"]=="shaved":
                stubble = (1-eased(.26,.86,front))*eased(1.24,1.80,t)*.46
                value = tuple(a+(b-a)*stubble for a,b in zip(value,(.49,.39,.33)))
            if p["fit"]=="brute":
                w = (1-eased(.53,.75,t))*eased(-.31,.42,front)*.92
                value = tuple(a+(b-a)*w for a,b in zip(value,beard_colour))
            if side_mix and visible:
                side_fraction = .16+.79*front
                sx = design["ear"]+(side_x-design["ear"])*side_fraction
                sample = side(sx,ys)
                # A profile contributes the cheek and beard, with the hair and background
                # kept separate. The front view provides both eyes and the nose.
                weight = side_mix*visible*.72*eased(.008,.105,sample[0]-sample[1])
                value = tuple(a+(b-a)*weight for a,b in zip(value,sample))
            if front_mix and visible:
                sample = read(design["center"]+u*wf,yf)
                weight = front_mix*visible
                value = tuple(a+(b-a)*weight for a,b in zip(value,sample))
            pixels.extend(round(c*255) for c in value)
    def chunk(name, payload):
        return struct.pack(">I",len(payload))+name+payload+struct.pack(">I",zlib.crc32(name+payload))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR",struct.pack(">IIBBBBB",size,size,8,2,0,0,0))
            + chunk(b"IDAT",zlib.compress(pixels,7)) + chunk(b"IEND",b""))


def face_material(obj, image_data, points):
    uv = obj.data.uv_layers.new(name="Head UV")
    for loop in obj.data.loops:
        uv.data[loop.index].uv = points[loop.vertex_index]
    key = model()["key"]
    with tempfile.TemporaryDirectory(dir=OUT) as directory:
        path = Path(directory) / f"{key}-head.png"
        path.write_bytes(image_data)
        image = bpy.data.images.load(str(path))
        image.pack()
    mat = bpy.data.materials.new(f"{key} portrait surface")
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    texture = mat.node_tree.nodes.new("ShaderNodeTexImage")
    texture.image = image
    mat.node_tree.links.new(texture.outputs["Color"],shader.inputs["Base Color"])
    shader.inputs["Roughness"].default_value = .87
    obj.data.materials[0] = mat


def sculpt_face(p, projection):
    h = p["head"]
    _, traces, width, _, _, _ = projection
    rows, columns = 76, 96
    vertices, faces, points = [], [], []
    for row in range(rows):
        t = .02+2.22*row/(rows-1)
        _, traced_width, _, profile, _ = sample_ring(traces,t)
        rx = max(.021,traced_width/width)
        back = -.24-.64*eased(.03,1.0,t)+.84*eased(1.65,2.25,t)
        face_base = .68+.20*eased(.09,1.23,t)-.81*eased(1.79,2.25,t)
        if p["hair"]=="shaved" and t>1.46:
            dome = max(.025, math.sqrt(max(0,1-((t-1.32)/.92)**2)))
            weight = eased(1.46,1.66,t)
            rx += (.97*dome-rx)*weight
            back += ((-.06-.84*dome)-back)*weight
            face_base += ((-.06+.91*dome)-face_base)*weight
            profile += (face_base-profile)*weight
        for col in range(columns):
            angle = -math.pi/2+math.tau*col/(columns-1)
            x = math.cos(angle)*rx
            front = math.sin(angle)
            z = (face_base+back)*.5 + front*(face_base-back)*.5
            width_of_relief = .28+.34*(1-eased(.27,.65,t))+.37*eased(1.16,1.62,t)
            ridge = (profile-face_base)*math.exp(-(x/width_of_relief)**2)
            socket = -.101*math.exp(-((abs(x)-.44)/.26)**2-((t-1.06)/.13)**2)
            lid = .069*math.exp(-((abs(x)-.44)/.188)**4-((t-1.064)/.070)**2)
            cheek = .053*math.exp(-((abs(x)-.64)/.22)**2-((t-.85)/.19)**2)
            z += max(front,0)**3*(ridge+socket+lid+cheek)
            vertices.append((x*h,.032+t*h,z*h))
            points.append((col/(columns-1),row/(rows-1)))
    for row in range(rows-1):
        for col in range(columns-1):
            a, b = row*columns+col, row*columns+col+1
            faces.append((a,a+columns,b+columns,b))
    faces.extend([tuple(range(columns-1)),tuple(reversed(range((rows-1)*columns, rows*columns-1)))])
    obj = mesh("face", "Colour-sculpted face", vertices, faces, p["skin"])
    image_data = bake_face(p, projection)
    face_material(obj,image_data,points)
    p["face_texture"] = image_data
    p["face_uv"] = points
    p["face_mesh"] = obj


def ellipse(j, name, x, y, z, rx, ry, radius, color):
    steps, sides = 38, 10
    vertices, faces = [], []
    for i in range(steps):
        a = math.tau*i/steps
        for k in range(sides):
            b = math.tau*k/sides
            vertices.append((x+(rx+radius*math.cos(b))*math.cos(a),
                             y+(ry+radius*math.cos(b))*math.sin(a),z+radius*math.sin(b)))
    for i in range(steps):
        j2 = (i+1)%steps
        for k in range(sides):
            k2 = (k+1)%sides
            faces.append((i*sides+k,j2*sides+k,j2*sides+k2,i*sides+k2))
    mesh(j,name,vertices,faces,color)


def hair_and_hat(p):
    h = p["head"]
    hair = p["hair"]
    color = p["hair_color"]
    long = hair in ("long", "straight", "waves")
    crown = 2.30
    crest = .032+h*crown
    azimuth, vertical = 70, 30
    vertices, faces = [], []
    for row in range(vertical+1):
        t = row/vertical
        for i in range(azimuth):
            a = math.tau*i/azimuth
            f = math.sin(a)
            x = math.cos(a)
            front = eased(.18,.98,f)
            part = math.exp(-((x-.075)/.35)**2)
            front_hem = 1.73+.19*part if hair!="bun" else 1.78+.15*part
            extent = (-.91 if hair=="long" else -.62 if long else
                      .12 if hair=="bob" else -.10 if hair=="bun" else .79)
            hem = extent*(1-front)+front_hem*front
            curled = hair in ("waves","bob","bun")
            hem += (1-front)*(.12 if curled else .045)*math.cos(a*8)
            level = crown+(hem-crown)*t
            # Above the temples the hair lies close to the skull. Length and wave are
            # introduced below the temples to keep the hairline smooth.
            radial = max(.018,math.sqrt(max(0,1-((level-1.08)/(crown-1.08))**2))) if level>1.08 else 1
            fall = 1-eased(.14,1.03,level)
            ripple = math.sin(a*31+t*4.3)*.016
            sway = fall*math.sin(t*11+a*5)*(.081 if curled else .016)
            taper = 1-fall*(.13+.06*math.cos(a*14))
            width = h*(1.05 if hair=="short" else 1.112)
            vertices.append((x*width*radial*taper*(1+ripple+sway),
                             .032+h*level,-.007+f*radial*h*(1.18+ripple+sway)))
    for row in range(vertical):
        for col in range(azimuth):
            a,b = row*azimuth+col,row*azimuth+(col+1)%azimuth
            faces.append((a,b,b+azimuth,a+azimuth))
    if hair!="shaved":
        cap = mesh("head","Sculpted hair cap",vertices,faces,color)
    if hair not in ("shaved","short"):
        shades = []
        dark = blend(color,"#24170e",.24)
        lights = blend(color,"#f0c490",.22 if hair=="long" else .28)
        for i, (_,y,_) in enumerate(vertices):
            a = math.tau*(i%azimuth)/azimuth
            factor = .28 + .18*math.sin(a*23+(i//azimuth)*.20)**2
            if hair in ("waves","bob"):
                factor += (1-eased(-.10,.14,y))*.41
            c = blend(dark,lights,factor)
            shades.append(tuple(int(c[k:k+2],16)/255 for k in (1,3,5)))
        vertex_paint(cap, shades)
        p["hair_mesh"] = cap
        p["hair_shades"] = shades
        if long:
            for side in (-1,1):
                wave = .015 if hair=="waves" else .006
                drop = .245 if hair=="long" else .169
                for i in range(3):
                    dx = side*(h*.84+i*.008)
                    y0 = .032+h*1.74-i*.007
                    rings = []
                    for k in range(15):
                        t = 1-k/14
                        width = (.011-.00065*i)*max(.06,math.sin(math.pi*(.10+t*.9))**.55)
                        rings.append((y0-(drop+i*.006)*t,width,width*.68,
                                      dx+side*wave*math.sin(t*5),
                                      h*(.24+t*.48)+i*.003))
                    highlight = i*.035 if hair!="straight" else i*.016
                    loft("head","Tapered face-framing lock",rings,blend(color,"#d9b681",highlight),11)
        if hair == "bun":
            oval("head","Half-up top knot",(0,crest+.008,-h*.54),(.049,.046,.044),color,22,14)
            for i in range(7):
                a = i*.85
                seam("head","Twisted bun lock",[(.044*math.cos(a+t), crest+.012+.031*math.sin(t),
                    -h*.54+.039*math.sin(a+t)) for t in (0,.3,.65,1)],.005,blend(color,"#986f50",i%3*.13),6)
    if p["hat"]:
        hat = p["hat"]
        levels = [(h*t+.040, rx*h, rz*h, 0, -.008) for t,rx,rz in
                  [(1.44,1.08,1.04),(1.56,1.19,1.16),(1.73,1.21,1.18),
                   (1.84,1.205,1.17),(2.01,1.12,1.09),(2.22,.94,.90),
                   (2.41,.71,.70),(2.52,.42,.42),(2.55,.029,.029)]]
        loft("head","Knitted beanie crown",levels,hat,48,1,.009)
        cuff = blend(hat,"#111019",.12)
        loft("head","Turn-up knit cuff",[(y,rx*1.021,rz*1.031,x,z) for y,rx,rz,x,z in levels[:4]],
             cuff,48,1,.008)
        for i in range(36):
            a = math.tau*i/36
            c = blend(cuff,"#ddddce",.11 if i%2 else .05)
            path = [(math.cos(a)*rx*1.024,y,math.sin(a)*rz*1.031-.008) for y,rx,rz,_,_ in levels[:4]]
            seam("head","Knit cuff rib",path,.00145,c,4)
        if p["gear"]=="goggles":
            border = []
            for y,rx,rz,_,_ in levels[:4]:
                for i in range(37):
                    a = math.pi*.70 + math.pi*1.60*i/36
                    border.append((math.cos(a)*rx*1.048,y,math.sin(a)*rz*1.060-.008))
            faces = [(row*37+i,(row+1)*37+i,(row+1)*37+i+1,row*37+i+1)
                     for row in range(3) for i in range(36)]
            mesh("head","Lime side and rear knit trim",border,faces,p["trim"])
    if p["gear"] in ("goggles","satchel"):
        for side in (-1,1):
            x = side*h*.48
            y = .032+h*(2.0 if p["gear"]=="goggles" else 1.77)
            z = h*(1.043 if p["gear"]=="goggles" else .88)
            rim = "#3c3939" if p["gear"]=="goggles" else "#252529"
            ellipse("head","Raised eyewear rim",x,y,z,h*.395,h*.248,.0065,rim)
            if p["gear"]=="goggles":
                oval("head","Amber goggle lenses",(x,y,z+.003),(h*.327,h*.198,.012),"#ae8d39",23,11)
                span("head","Lens reflection",(x-h*.19,y+.010,z+.011),(x+h*.055,y+.013,z+.015),.0026,"#edce76")
            span("head","Raised eyewear side strap",(x*1.76,y,z-.006),(side*h*1.06,y-.031,-h*.04),.009,rim)
        span("head","Eyewear bridge",(-h*.14,y,z),(h*.14,y,z),.006,rim)


def head(p):
    projection = face_projector(p)
    joint("face","head",(0,0,0))
    h = p["head"]
    loft("head","Neck",[(y*h,r*h,r*.93*h,0,z*h) for y,r,z in [(-.29,.59,-.06),(.12,.58,-.12),(.65,.49,-.28)]],
         p["skin"],20)
    sculpt_face(p, projection)
    for side in (-1,1):
        oval("head","Ear",(side*h*.96,.032+h*.86,-h*.032),(h*.149,h*.23,h*.127),p["skin"],13,10)
        concha = blend(p["skin"],"#6c3e32",.26)
        oval("head","Ear concha",(side*h*1.075,.032+h*.865,-h*.020),(h*.047,h*.123,h*.071),concha,13,10)
        oval("head","Ear tragus",(side*h*1.076,.032+h*.836,h*.067),(h*.036,h*.050,h*.035),p["skin"],11,8)
        if p["gear"] in ("satchel","periscope","blueprint"):
            ellipse("head","Gold hoop",side*h*1.02,.032+h*.68,-.002,h*.07,h*.107,.0024,"#cb9a51")
        frame = projection[0].get("glasses")
        if frame:
            tint = "#998678" if frame=="clear" else "#452b22"
            seam("head","Eyeglass temple arm",[(side*h*.94,.032+h*1.15,h*.44),
                 (side*h*1.02,.032+h*1.09,h*.18),(side*h*1.025,.032+h*.99,-h*.28),
                 (side*h*1.00,.032+h*.90,-h*.39)],.0032,tint,8)
    hair_and_hat(p)
    fitted_width = projection[2]
    eye_to_chin = projection[0]["rows"][0][0]-projection[0]["eyes"]
    height_fit = min(1.27,max(1.12,eye_to_chin/(1.04*fitted_width)*.88))
    for name in ("head","face"):
        for obj,_ in model()["details"][name]:
            for v in obj.data.vertices:
                v.co.x *= .89
                v.co.y *= .95
                v.co.z *= height_fit
            obj.data.update()


def section(j,name,y0,y1,profile,c,opening,puff):
    """Cut a rounded clothing section open at the front."""
    steps = 32
    start = math.pi/2+opening
    end = math.pi/2+math.tau-opening
    verts, faces = [], []
    for t in (0,.10,.24,.44,.64,.83,.94,1):
        y = y0+(y1-y0)*t
        _,w,d,_,_ = profile(y)
        bulge = 1 + math.sin(t*math.pi)*puff
        for i in range(steps+1):
            a = start+(end-start)*i/steps
            x,z = math.cos(a),math.sin(a)
            verts.append((math.copysign(abs(x)**.86,x)*w*1.13*bulge, y,
                          math.copysign(abs(z)**.86,z)*d*1.15*bulge))
    for row in range(7):
        for i in range(steps):
            a = row*(steps+1)+i
            faces.append((a,a+steps+1,a+steps+2,a+1))
    mesh(j,name,verts,faces,c)


def torso(p):
    w,d = p["shoulder"],p["z"]
    y = model()["poses"]["upperArmL"][1]
    cloth, trim, style = p["colour"],p["trim"],p["style"]
    lo = -.077
    striped = style!="track"
    loft("pelvis","Waist and seat",[(-.092,w*.63,d*.78,0,-.012),(-.062,w*.77,d*.88,0,-.01),
         (.043,w*.65,d*.90,0,0),(.071,w*.62,d*.82,0,0)],p["pants"],22,.81,.02)
    core = [(-.077,w*.70,d*.88,0,0),(-.022,w*.72,d*.90,0,0),(.059,w*.69,d*.908,0,0),
            (y*.48,w*.82,d,0,0),(y*.79,w*.99,d*.96,0,0),(y*.99,w*.93,d*.83,0,0),
            (y+.030,w*.68,d*.63,0,0),(y+.056,w*.38,d*.51,0,.001)]
    def at(height):
        low, high = next((a,b) for a,b in zip(core,core[1:]) if a[0]-1e-8<=height<=b[0]+1e-8)
        t=(height-low[0])/(high[0]-low[0])
        return (height, *(u+(v-u)*t for u,v in zip(low[1:],high[1:])))
    if striped:
        for i in range(14):
            bottom, top = [core[0][0]+(core[-1][0]-core[0][0])*a/14 for a in (i,i+1)]
            loft("torso","Knit stripe",[at(bottom),*(r for r in core if bottom<r[0]<top),at(top)],
                 INK if i%2==0 or i==13 else CREAM,26,.91)
    else:
        loft("torso","Fitted track jacket",core,cloth,26,.82,.018)
        for side in (-1,1):
            panel("torso","Dark track side panel",(side*w*.72,y*.42,d*.13),.048,y*.85,d*1.51,INK)

    if style=="bib":
        panel("torso","Denim bib",(0,y*.32,d*.89),w*1.66,y*.80,d*.48,cloth)
        panel("torso","Bib patch pocket",(0,y*.33,d*1.17),w*.93,y*.35,.022,blend(cloth,trim,.15))
        for side in (-1,1):
            x=side*w*.61
            panel("torso","Overall front suspender",(x,y*.82,d*.85),.039,y*.43,.027,cloth)
            panel("torso","Brass overall clasp",(x,y*.72,d*1.03),.046,.040,.012,"#a98553")
            panel("torso","Overall rear suspender",(x*.67,y*.60,-d*.83),.045,y*.81,.036,cloth)
    elif style!="track":
        segments = 4 if style in ("puffer","vest") else 2
        opening = .34 if style=="vest" else .30
        for i in range(segments):
            bottom = lo+(y+.027-lo)*i/segments
            top = lo+(y+.027-lo)*(i+1)/segments
            shell = trim if p["gear"]=="rope" and i==segments-1 else cloth
            section("torso","Quilted outer shell" if segments==4 else "Jacket outer shell",
                    bottom,top,at,shell,opening,.058 if segments==4 else .018)
        if style=="coat":
            for side in (-1,1):
                panel("pelvis","Trench coat lower panel",(side*w*.64,-.128,d*.20),w*.57,.29,d*1.61,cloth)
                panel("pelvis","Trench coat flap pocket",(side*w*.74,-.116,d*1.04),.60*w,.107,.024,trim)
        for side in (-1,1):
            x = side*w*.60
            panel("torso","Jacket pocket",(x,.016,d*.87),w*.53,.099,.030,blend(cloth,INK,.10))
            panel("torso","Jacket pocket flap",(x,.059,d*.99),w*.55,.025,.014,blend(cloth,trim,.20))
            oval("torso","Pocket snap",(x,.058,d*1.061),(.007,.007,.005),ZIP,8,5)
            raw = [(side*at(t)[1]*1.13*math.sin(opening)**.86,t,
                    at(t)[2]*1.17*math.cos(opening)**.86)
                   for t in (lo+.002,.042,y*.48,y*.79,y*.99,y+.026)]
            seam("torso","Coat opening binding",raw,.006,blend(cloth,trim,.30),6)
            if style in ("bomber","coat","puffer"):
                span("torso","Turned lapel",(side*w*.22,y+.05,d*.52),(side*w*.58,y*.75,d*.86),.017,cloth,8,.010)
    else:
        span("torso","Track jacket zip",(0,lo+.012,d*.93),(0,y*.87,d*1.02),.004,ZIP)
        panel("torso","Track jacket slider",(0,y*.80,d*1.06),.014,.023,.009,ZIP)

    belt = trim if p["gear"] in ("radio","periscope") else LEATHER
    loft("pelvis","Utility belt",[(.006,w*.75,d*.91,0,0),(.017,w*.78,d*.97,0,0),
                                (.053,w*.76,d*.995,0,0),(.059,w*.74,d*.96,0,0)],belt,24,.83)
    panel("pelvis","Buckle",(0,.035,d*1.002),.064,.038,.018,ZIP)
    if p["gear"] in ("radio","periscope","goggles"):
        for side in (-1,1):
            panel("pelvis","Belt pouch",(side*w*.74,-.005,d*.70),.081,.112,.062,belt)
            panel("pelvis","Belt pouch flap",(side*w*.74,.019,d*.98),.077,.034,.019,blend(belt,ZIP,.1))
            oval("pelvis","Pouch rivet",(side*w*.74,.017,d*1.07),(.006,.006,.004),ZIP,8,6)
    gear(p)


def pack(p, colour):
    w,d = p["shoulder"],p["z"]
    y = model()["poses"]["upperArmL"][1]
    panel("torso","Rounded backpack case",(0,y*.40,-d*1.10),w*1.44,y*.82,.17,colour)
    panel("torso","Backpack front pocket",(0,y*.20,-d*1.77),w*1.04,y*.30,.048,blend(colour,ZIP,.10))
    panel("torso","Backpack pocket flap",(0,y*.34,-d*1.83),w*1.09,.039,.040,colour)
    for side in (-1,1):
        x = side*w*.70
        seam("torso","Shoulder straps",[(x,.075,d*.83),(x,y*.69,d*.87),(x*.77,y+.039,-d*.13),
             (x*.73,y*.75,-d*1.19)],.019,colour)
        panel("torso","Pack strap adjuster",(x,y*.42,d*.994),.040,.025,.012,ZIP)
    if p["gear"]=="periscope":
        x,z = w*.65,-d*1.71
        seam("torso","Yellow periscope",[(x,.079,z),(x,y+.042,z),(x+.019,y+.071,z),
             (x+.062,y+.071,z)],.022,"#d7aa32",12)
        span("torso","Red periscope bezel",(x+.049,y+.071,z),(x+.086,y+.071,z),.035,"#b8483c",18)
        span("torso","Periscope blue lens",(x+.082,y+.071,z),(x+.090,y+.071,z),.025,"#547d83",18)
    else:
        span("torso","Rolled map across pack",(-w*.62,y*.65,-d*1.64),(w*.62,y*.65,-d*1.64),.036,"#a49573",17)


def gear(p):
    w,d = p["shoulder"],p["z"]
    y = model()["poses"]["upperArmL"][1]
    item = p["gear"]
    if item in ("goggles","periscope"):
        pack(p,"#50405b" if item=="goggles" else "#29282a")
    if item in ("rope","goggles","lens"):
        for i in range(3):
            ellipse("pelvis","Coiled utility rope",w*.74+i*.008,-.09,.068+i*.011,
                    .042,.079,.0042,"#ab9169")
    if item=="radio":
        x = -w*.59
        panel("pelvis","Radio handset",(x,-.017,d*1.03),.061,.111,.038,"#3081a8")
        panel("pelvis","Radio LCD",(x,.011,d*1.225),.037,.021,.007,"#405e57")
        span("pelvis","Radio antenna",(x+.012,.030,d*1.03),(x+.010,.118,d*1.01),.004,INK)
    if item in ("radio","rope"):
        for i in range(2 if item=="radio" else 1):
            x = -w*.72 if item=="rope" else w*.64+i*.062
            span("pelvis","Plunger handle",(x,.067,.089),(x+.019,-.122,.110),.010,"#a88760")
            oval("pelvis","Red rubber suction cup",(x+.019,-.123,.110),(.042,.027,.038),"#a84538",18,10)
    if item=="lens":
        x = -w*.67
        ellipse("pelvis","Magnifying glass brass bezel",x,-.032,d*1.11,.041,.048,.006,"#b2955c")
        oval("pelvis","Glazed magnifying lens",(x,-.032,d*1.106),(.037,.044,.008),"#84968f",21,10)
        span("pelvis","Magnifier wooden handle",(x,-.064,d*1.11),(x-.020,-.163,d*1.081),.012,LEATHER)
    if item=="blueprint":
        x = w*.77
        span("pelvis","Rolled blueprint",(x-.035,-.150,d*.98),(x+.018,.081,d*.99),.029,"#467da8",16)
        span("pelvis","Printed map edge",(x-.026,-.107,d*1.254),(x+.008,.051,d*1.273),.0016,"#acc4d6")
        span("pelvis","Map retaining band",(x-.006,-.046,d*.986),(x-.003,-.031,d*.987),.031,"#b69650",14)
        span("pelvis","Brass flashlight",(-x,-.136,d*.90),(-x,-.013,d*.90),.020,"#bd9331",14)
        span("pelvis","Light bezel",(-x,-.024,d*.90),(-x,.001,d*.90),.028,ZIP,14)
    if item=="satchel":
        panel("pelvis","Crossbody toolkit",(w*.74,-.073,d*.41),.143,.196,.104,INK)
        panel("pelvis","Toolkit flap",(w*.74,-.027,d*.83),.133,.057,.030,"#52483d")
        seam("torso","Crossbody webbing",[(-w*.69,y+.013,d*.55),(-w*.46,y*.77,d*1.03),
            (0,y*.42,d*1.08),(w*.39,.031,d*1.01),(w*.72,-.072,d*.66)],.017,INK)
        panel("torso","Sling bag slide buckle",(-w*.30,y*.65,d*1.13),.047,.040,.014,ZIP)
    if item=="sack":
        oval("pelvis","Canvas drawstring sack",(-w*.87,-.099,d*.48),(.066,.107,.057),"#b7a385",20,14,.83)
        span("pelvis","Sack drawstring",(-w*.87,-.014,d*.48),(-w*.87,.007,d*.48),.027,"#7a6350",13)


def arms(p):
    w, length, fore = (p[k] for k in ("shoulder","arm","fore"))
    stripe = p["style"] in ("vest","bib")
    y = model()["poses"]["upperArmL"][1]
    glove = p.get("gloves", p["skin"])
    for suffix, side in (("L",1),("R",-1)):
        u,l = f"upperArm{suffix}",f"lowerArm{suffix}"
        joint(u,"torso",(side*w*.893,y,-.011))
        offset = .070*side
        joint(l,u,(offset,-length,.012))
        for name,total,r,x0,x1 in ((u,length,w*.31,0,offset),(l,fore,w*.243,0,offset*.31)):
            count = 7 if stripe else (3 if p["style"]=="puffer" else 1)
            for k in range(count):
                high,low = -total*k/count,-total*(k+1)/count
                camber = .92 if name==u else .82
                ink = (INK if k%2==0 else CREAM) if stripe else p["colour"]
                puff = 1.10 if p["style"]=="puffer" else 1.035
                def ring(height, fullness):
                    t = -height/total
                    taper = 1 - (.15 if name==u else .05)*eased(.76,1,t)
                    radius = r*(1-(1-camber)*t)*fullness*taper
                    return (height,radius,radius*.97,x0+(x1-x0)*t,.012*t)
                rings = [
                    ring(low-.002,.98),ring(low*.77+high*.23,puff),
                    ring(low*.29+high*.71,puff),ring(high+.002,.98)]
                if name==u and k==0:
                    rings.extend([ring(.024,.79),ring(.042,.47)])
                loft(name,"Articulated sleeve section",rings,ink,18,.91,.017)
            if p["style"]=="track":
                for z in (-.013,.009):
                    span(name,"Track sleeve stripe",(side*r*.998,-.018,z),
                         (x1+side*r*camber*.96,-total+.021,z+.012),.004,CREAM,5)
        radius=w*.165
        loft(l,"Knitted sleeve cuff",[
            (-fore-.016,radius,radius,offset*.31,.012),(-fore+.016,radius*1.05,radius*1.05,offset*.30,.012)
        ],INK if stripe or p["style"]=="bomber" else p["colour"],16)
        oval(l,"Hand",(offset*.31,-fore-.045,.017),(radius,.045,radius*.58),glove,16,11,.77)
        oval(l,"Thumb",(offset*.31-side*radius*.82,-fore-.044,.021),(radius*.39,.031,.014),glove,11,8)
        if p.get("gloves") and p["style"]!="bib":
            for i in range(4):
                x = offset*.31+(i-1.5)*radius*.44
                oval(l,"Exposed fingertips",(x,-fore-.080+(i%3)*.002,.016),(.006,.015,.008),p["skin"],8,6)
        if p["gear"]=="periscope":
            oval(l,"Lime elbow guard",(side*w*.19,-.025,-w*.205),(.033,.051,.025),p["trim"],14,7,.66)
    model()["grip"]=[-.021,-fore-.029,.051]


def legs(p):
    base["original_legs"](p)
    for side, suffix in ((-1,"R"),(1,"L")):
        thigh, shin = "thigh"+suffix, "shin"+suffix
        bottom = p["shin"]
        r = p["shoulder"]*.385
        style = p["style"]
        if style=="track":
            for j,length in ((thigh,p["thigh"]),(shin,bottom)):
                span(j,"Magenta outseam",(side*r*.90,-.017,.006),(side*r*.82,-length+.022,.014),.012,p["colour"])
                span(j,"Cream outseam pinstripe",(side*r*.954,-.025,.013),(side*r*.87,-length+.029,.018),.003,CREAM)
        if style in ("puffer","bib","vest"):
            pad = p["trousers"] if style=="bib" else blend(p["trousers"],INK,.32)
            panel(shin,"Stitched knee patch",(0,-.051,r*.75),r*1.34,.110,.037,pad)
        if p["gear"]=="blueprint":
            for obj, _ in model()["details"][shin]:
                for vertex in obj.data.vertices:
                    if vertex.co.z < -bottom+.227:
                        vertex.co.x *= .82
                        vertex.co.y *= .82
            loft(shin,"Tall yellow rubber boot shaft",[
                (-bottom-.018,r*.74,r*.77,side*.007,-.009),(-bottom+.084,r*.84,r*.87,side*.008,-.019),
                (-bottom+.204,r*.96,r*1.00,side*.004,-.020),(-bottom+.227,r*.99,r*1.04,0,-.016)
            ],p["boots"],22,.91,.012)
            loft(shin,"Rain boot top binding",[
                (-bottom+.207,r*.981,r*1.02,side*.003,-.020),(-bottom+.227,r*1.01,r*1.06,0,-.016)
            ],"#e2ad3e",22)
        elif style in ("bib","coat") or p["gear"]=="radio":
            loft(shin,"Rolled trouser cuff",[
                (-bottom+.021,r*.665,r*.70,side*.004,-.010),(-bottom+.061,r*.715,r*.759,side*.005,-.008)
            ],blend(p["trousers"],ZIP,.23),18,.83)


def build_profile(key, cast):
    p = dict(base["PROFILES"][cast["fit"]], **cast)
    p.setdefault("hat",None)
    p.update(cloth=p["colour"], pants=p["trousers"], shoes=p["boots"],
             pant_dark=blend(p["trousers"],INK,.25), skin="#c39175", shade="#9c684e",
             sole="#d1c9b6" if key in ("goggles","coral","green-cap","periscope") else "#39322d")
    # Reference characters have slightly larger heads and shorter torsos than the old outfit rigs.
    p["head"] *= 1.12 if cast["fit"]=="brute" else 1.15
    if cast["fit"]=="brute":
        p["shoulder"] *= .925
        p["height"] -= .035 if key!="orange-vest" else .005
        if key=="overalls":
            p["z"] *= 1.10
    else:
        p["height"] += .018 if key=="blueprint" else 0
    return p


def export(key, p):
    asset = base["export_model"](base["CATALOG"][key])
    for part in asset["parts"]:
        # These two smooth meshes have unique colour at every vertex. Index the common vertices.
        name = part["name"]
        src = p["face_mesh"] if name=="face" else None
        shades = None
        if name == "head" and "hair_mesh" in p:
            # Export hair separately where per-point colour survives browser import.
            src = p["hair_mesh"]
            shades = p["hair_shades"]
            part = dict(name="hair",parent="head",pivot=[0,0,0])
        if src is None:
            continue
        data = src.data
        data.calc_loop_triangles()
        part.update(
            vertices=[rounded(x) for vertex in data.vertices for x in game_point(vertex.co)],
            normals=[rounded(x) for vertex in data.vertices for x in game_point(vertex.normal)],
            indices=[i for tri in data.loop_triangles for i in tri.vertices],
            groups=[]
        )
        if name=="face":
            part["texture"] = "data:image/png;base64,"+b64encode(p["face_texture"]).decode("ascii")
            part["uv"] = b64encode(struct.pack("<"+"H"*len(p["face_uv"])*2,
                *(round(c*65535) for pair in p["face_uv"] for c in pair))).decode("ascii")
        else:
            part["colours"] = "".join(tint(c)[1:] for c in shades)
            hair_part=part
    if "hair_mesh" in p:
        asset["parts"].append(hair_part)
    for part in asset["parts"]:
        for name, unit in (("vertices",10000),("normals",32767),("indices",1)):
            if name in part:
                values = array("H" if name=="indices" else "h", (round(v*unit) for v in part[name]))
                if sys.byteorder != "little":
                    values.byteswap()
                part[name] = b64encode(values.tobytes()).decode("ascii")
        part["packed"] = True
    return asset


base["create_model"]("child", base["PROFILES"]["child"], 0)
child_model = base["CATALOG"].pop("child")
child = base["export_model"](child_model)
child_collection = child_model["collection"]
bpy.data.batch_remove(ids=[*child_collection.objects, child_collection])

base["original_legs"] = base["legs"]
base.update(face=head, torso=torso, arms=arms, legs=legs)
result = {"child":child}
for i,(key,data) in enumerate(CAST.items()):
    p = build_profile(key,data)
    base["create_model"](key,p,i*.83)
    model_data = base["CATALOG"][key]
    if p.get("hair_mesh"):
        model_data["details"]["head"] = [(obj,c) for obj,c in model_data["details"]["head"] if obj!=p["hair_mesh"]]
    result[key] = export(key,p)
    print(key,result[key]["height"],len(result[key]["parts"]),"joints",flush=True)

target = OUT/"characters-cast.js"
pending = target.with_suffix(".js.building")
pending.write_text("window.CharacterGeometry = "+json.dumps(result,separators=(",",":"))+";\n")
pending.replace(target)
print("Exported",target.name,target.stat().st_size,"bytes",flush=True)

if os.environ.get("NIGHT_SHIFT_CAST_STUDIO")=="1":
    studio_file = OUT/"characters-cast-studio.py"
    exec(compile(studio_file.read_text(),str(studio_file),"exec"))
