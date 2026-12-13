(() => {
  "use strict";

  window.furnishNightShift = function furnishNightShift(THREE, api, game) {
    const scene = api.group || api.scene;
    const scale = api.scale || .02;
    const palette = {
      oak: "#95683f", walnut: "#593a27", beam: "#523725", bronze: "#99784a",
      iron: "#424348", steel: "#898c85", ivory: "#e3d1ae", paper: "#ecddc1",
      smoke: "#3d3537", linen: "#b59a73", red: "#9c353d", ribbon: "#d6ad60",
      evergreen: "#3c543f", fabric: "#647468", sage: "#7f8868", soot: "#2b2423",
      woodRed: "#7e4e3b", slate: "#4e5050", brick: "#896358", paint: "#9c815e"
    };
    const pine = ["#233d30", "#30513a", "#3d5e44", "#426347", "#526147"];
    const world = api.world || ((x, y, z) => new THREE.Vector3((x-480)*scale,z,(y-300)*scale));
    const up = new THREE.Vector3(0, 1, 0);
    const unit = new THREE.Vector3(1, 1, 1);
    const zero = new THREE.Quaternion();
    const matCache = new Map();
    const batches = new Map();
    const geos = {
      cylinder: new THREE.CylinderGeometry(1, 1, 1, 12),
      round: new THREE.SphereGeometry(1, 9, 7),
      lathe: new THREE.CylinderGeometry(.57, 1, 1, 9),
      branch: new THREE.ConeGeometry(1, 1, 7, 2),
      ribbon: new THREE.TorusGeometry(1, .15, 5, 16),
      rounded: new THREE.IcosahedronGeometry(1, 1)
    };
    let seed = 3217;
    function rand() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }

    function material(color, glow = false, metal = false) {
      const key = [color, glow, metal].join();
      if (!matCache.has(key)) {
        matCache.set(key, new THREE.MeshStandardMaterial({
          color,
          roughness: metal ? .28 : glow ? .43 : .82,
          metalness: metal ? .46 : .02,
          emissive: glow ? color : "#000000",
          emissiveIntensity: glow ? 1.7 : 0
        }));
      }
      return matCache.get(key);
    }

    function solid(kind, x, y, z, dimensions, color, extra = {}) {
      const { rotation, glow = false, metal = false, shadow = false } = extra;
      const geometry = geos[kind];
      const surface = material(color, glow, metal);
      const key = [kind, surface.uuid, shadow].join();
      if (!batches.has(key)) batches.set(key, { geometry, surface, shadow, instances: [] });
      const quaternion = rotation?.isQuaternion ? rotation :
        rotation ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)) : zero;
      const size = dimensions ? new THREE.Vector3(...dimensions) : unit;
      const instance = new THREE.Matrix4().compose(world(x, y, z), quaternion, size);
      batches.get(key).instances.push(instance);
    }

    function shaft(a, b, radius, color, options = {}) {
      const from = world(...a), to = world(...b);
      const dir = to.sub(from);
      const length = dir.length();
      if (length < .001) return;
      const axis = new THREE.Quaternion().setFromUnitVectors(up, dir.normalize());
      const mean = a.map((v, index) => (v + b[index]) / 2);
      const width = options.width || radius;
      solid(options.kind || "cylinder", ...mean, [width, length, radius], color,
        { ...options, rotation: axis });
    }

    function flush() {
      for (const { geometry, surface, shadow, instances } of batches.values()) {
        const mesh = new THREE.InstancedMesh(geometry, surface, instances.length);
        mesh.name = "Festive house detail";
        instances.forEach((transform, index) => mesh.setMatrixAt(index, transform));
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
        mesh.castShadow = shadow;
        mesh.receiveShadow = shadow;
        scene.add(mesh);
      }
    }

    function starGeometry() {
      const s = new THREE.Shape();
      for (let i = 0; i < 10; i++) {
        const angle = Math.PI / 2 - i * Math.PI / 5;
        const r = i % 2 ? .43 : 1;
        const x = Math.cos(angle) * r, y = Math.sin(angle) * r;
        if (!i) s.moveTo(x, y);
        else s.lineTo(x, y);
      }
      s.closePath();
      return new THREE.ExtrudeGeometry(s, { depth: .12, bevelEnabled: true, bevelSize: .035,
        bevelThickness: .025, bevelSegments: 1, steps: 1, curveSegments: 1 });
    }

    function stockingGeometry() {
      const s = new THREE.Shape();
      s.moveTo(-.35, .72);
      s.lineTo(.26, .72);
      s.lineTo(.22, -.18);
      s.quadraticCurveTo(.26, -.33, .52, -.34);
      s.quadraticCurveTo(.80, -.39, .77, -.61);
      s.quadraticCurveTo(.72, -.81, .36, -.78);
      s.lineTo(-.09, -.68);
      s.quadraticCurveTo(-.39, -.58, -.40, -.29);
      s.lineTo(-.35, .72);
      return new THREE.ExtrudeGeometry(s, { depth: .18, bevelEnabled: true, bevelSize: .055,
        bevelThickness: .055, bevelSegments: 2, curveSegments: 4, steps: 1 });
    }

    function sprigGeometry() {
      const vertices = [];
      const triangle = (a,b,c) => vertices.push(...a,...b,...c);
      for (let row = 0; row < 3; row++) {
        const y = -.46 + row * .268;
        const width = 1 - row * .112;
        for (let leaf = 0; leaf < 5; leaf++) {
          const angle = leaf * 2.40 + row * .57;
          const dx = Math.cos(angle), dz = Math.sin(angle);
          const radius = width * (.64 + .09*(leaf%3));
          const center = [dx*radius*.42,y+.065,dz*radius*.42];
          const root = [dx*.035,y,dz*.035];
          const flankA = [center[0]-dz*.116,center[1]-.036,center[2]+dx*.116];
          const flankB = [center[0]+dz*.116,center[1]+.032,center[2]-dx*.116];
          const tip = [dx*radius,y+.17+leaf%3*.025,dz*radius];
          const spine = [center[0]+dx*.062,center[1]+.043,center[2]+dz*.062];
          triangle(root,flankA,spine); triangle(root,spine,flankB);
          triangle(spine,flankA,tip); triangle(spine,tip,flankB);
          triangle(root,flankB,flankA); triangle(flankA,flankB,tip);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
      geometry.computeVertexNormals();
      return geometry;
    }

    geos.star = starGeometry();
    geos.stocking = stockingGeometry();
    geos.sprig = sprigGeometry();

    function globe(x, y, z, r, color, options = {}) {
      solid("round", x, y, z, [r, r, r], color, options);
    }

    function sprig(x, y, z, r, color, rotation) {
      solid("sprig", x, y, z, [r * 1.31, r * 3.3, r * .85], color, { rotation });
    }

    function bow(x, y, z, width, rotation, color = palette.red) {
      globe(x, y, z, width * .18, color);
      for (const side of [-1, 1]) {
        const ox = x + Math.cos(rotation) * side * width * .55 / scale;
        const oy = y - Math.sin(rotation) * side * width * .55 / scale;
        solid("ribbon", ox, oy, z + width * .14, [width * .48, width * .27, width * .34], color,
          { rotation: [0, rotation, side * .25], metal: true });
        solid("rounded", ox, oy, z - width * .75, [width * .14, width * .75, width * .14],
          color, { rotation: [0, rotation, side * .31] });
      }
    }

    function garland(x, y, endX, endY, height, dip, density = 22) {
      const bulbs = ["#ffbd68", "#f5b16f", "#ffcf83", "#ffe1a1"];
      let previous;
      for (let i = 0; i <= density; i++) {
        const t = i / density;
        const bx = x + (endX-x) * t, by = y + (endY-y) * t;
        const vertical = height - Math.sin(Math.PI * t) * dip;
        if (previous) shaft(previous, [bx,by,vertical], .027, pine[0]);
        previous = [bx,by,vertical];
        for (let j = 0; j < 3; j++) {
          const angle = j * 2.4 + i * 1.92;
          sprig(bx + Math.cos(angle) * 2.1, by + Math.sin(angle) * 2.1, vertical + rand() * .05,
            .041 + rand() * .022, pine[(i+j) % pine.length], [0, angle, 1.32 + rand() * 1.05]);
        }
        if (i % 2 === 0) {
          const front = Math.abs(endX - x) > Math.abs(endY - y);
          globe(bx + (front ? 0 : 1.6), by + (front ? 1.7 : 0), vertical - .025, .024,
            bulbs[(i >> 1) % bulbs.length], { glow: true });
        }
      }
      const facing = Math.atan2(-(endY-y),endX-x);
      const t = .5;
      bow(x+(endX-x)*t, y+(endY-y)*t, height - dip - .054, .091, facing);
    }

    function wreath(x, y, z, radius, rotation = 0) {
      const detail = 27;
      for (let i = 0; i < detail; i++) {
        const a = i * Math.PI * 2 / detail;
        const span = Math.cos(a) * radius / scale;
        const centerX = x + Math.cos(rotation) * span;
        const centerY = y - Math.sin(rotation) * span;
        const vertical = z + Math.sin(a) * radius;
        sprig(centerX, centerY, vertical, radius * .24, pine[i % pine.length], [0, rotation, -a + .16]);
        sprig(centerX, centerY + .6, vertical, radius * .20, pine[(i + 2) % pine.length], [.24, rotation, -a + .71]);
        if (i % 5 === 0) {
          globe(centerX + Math.sin(rotation) * 1.7, centerY + Math.cos(rotation) * 1.7,
            vertical, .025, ["#b33c43","#db7653","#d9ba78"][i % 3], { metal: true });
        }
      }
      bow(x, y, z-radius * 1.03, radius * .46, rotation);
    }

    const box = (x, y, w, h, z, d, mat, color) => api.box({ x, y, w, h, z, d, mat, color });

    function gifts(cx, cy, base, clustered = 5) {
      for (let i = 0; i < clustered; i++) {
        const a = i * 2.399;
        const spread = (i < 4 ? 15 : 23) + rand() * 4;
        const x = cx + Math.cos(a) * spread, y = cy + Math.sin(a) * spread;
        const w = 8.5 + rand() * 8, h = 8.7 + rand() * 6.3;
        const height = .13 + rand() * .17;
        const wrap = ["#a03d40","#437052","#c3854d","#bfa7a2","#773842"][i % 5];
        const ribbon = i % 3 === 0 ? palette.ivory : palette.ribbon;
        box(x - w / 2, y - h / 2, w, h, base + .008, height, "fabric", wrap);
        box(x - w / 2 - .25, y - h / 2 - .25, w + .5, h + .5, base + height - .017, .04, "fabric", wrap);
        box(x - .85, y - h / 2 - .35, 1.7, h + .7, base + height + .023, .009, "paint", ribbon);
        box(x - w / 2 - .35, y - .85, w + .7, 1.7, base + height + .023, .009, "paint", ribbon);
        box(x - .85, y + h / 2 + .15, 1.7, .4, base + .024, height, "paint", ribbon);
        bow(x, y, base + height + .068, .036, i * .7, ribbon);
      }
    }

    function tree(x, y, base, height, radius, packages, topper = true) {
      const ornaments = ["#af3543", "#e3bc63", "#e2d2ac", "#984352", "#aacc9c"];
      solid("cylinder", x, y, base + .32, [.073, .62, .073], "#6f4936", { shadow: true });
      solid("lathe", x, y, base + .1, [.24, .18, .24], "#7a443d", { shadow: true });
      const coreHeight = height - .34;
      solid("branch", x, y, base + .28 + coreHeight * .47, [radius * .49, coreHeight, radius * .48], pine[0], { shadow: true });
      const tierCount = 10;
      for (let i = 0; i < tierCount; i++) {
        const t = i / tierCount;
        const z = base + .31 + t * coreHeight * .90;
        const r = radius * (1 - .89 * t) * (.96 - (i % 3) * .012);
        const count = Math.round(12 - t * 4);
        for (let j = 0; j < count; j++) {
          const angle = j * Math.PI * 2 / count + i * 2.39 + (rand() - .5) * .21;
          const c = Math.cos(angle), s = Math.sin(angle);
          const reach = r * (.81 + rand() * .31);
          const contact = [x + c * reach / scale, y + s * reach / scale, z - .05 * (1-t) + rand() * .04];
          shaft([x + c * r * .065 / scale,y + s * r * .065 / scale,z + .095], contact, r * .25,
            pine[(i+j) % pine.length], { kind: "branch", width: r * .33, shadow: i < 2 });
          for (const side of [-1,1]) {
            const a = angle + side * .30;
            const tip = [x + Math.cos(a)*reach*.96/scale, y + Math.sin(a)*reach*.96/scale, z + rand() * .12];
            shaft([x+c*reach*.48/scale,y+s*reach*.48/scale,z+.05],tip,r*.096,
              pine[(i+j+2) % pine.length], { kind: "branch", width: r*.19 });
          }
          if ((j + i) % 3 === 0) {
            const hanging = .039 + rand() * .023;
            globe(contact[0], contact[1], z - .084, hanging, ornaments[(j+i*7) % ornaments.length], { metal: true });
            solid("cylinder", contact[0], contact[1], z - .035, [.019,.019,.019], palette.ribbon, { metal: true });
          } else if ((j + i) % 2 === 1) {
            globe(contact[0], contact[1], z + .018, .026, i % 4 ? "#ffcd7e" : "#ffe4af", { glow: true });
          }
        }
      }
      if (topper) solid("star", x, y, base + height - .03, [.17,.17,.16], "#edbd72",
        { glow: true, rotation: [0, -.69, .11] });
      if (packages) gifts(x, y, base, packages);
    }

    function picture(x, y, base, width, height, rotation = 0) {
      if (typeof document === "undefined") return;
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = Math.round(256 * height / (width * scale));
      const ctx = canvas.getContext("2d");
      const h = canvas.height;
      const background = ctx.createLinearGradient(0,0,0,h);
      background.addColorStop(0,"#657781");
      background.addColorStop(.62,"#b8acad");
      background.addColorStop(1,"#6e7884");
      ctx.fillStyle = background;
      ctx.fillRect(0,0,256,h);
      ctx.fillStyle = "#e6cfac";
      ctx.beginPath(); ctx.arc(174,h*.31,13,0,Math.PI*2); ctx.fill();
      for (let layer = 0; layer < 3; layer++) {
        ctx.fillStyle = ["#8b9294","#596d6a","#3d5750"][layer];
        ctx.beginPath();ctx.moveTo(0,h);
        for (let i=0;i<7;i++) ctx.lineTo(i*43,h*(.53+.09*layer) + Math.sin((i+layer*1.2)*1.39)*h*.15);
        ctx.lineTo(256,h);ctx.closePath();ctx.fill();
      }
      for (let i = 0; i < 8; i++) {
        const x = 15 + i * 31;
        const r = 8 + i%3*2.4;
        ctx.fillStyle = i%2 ? "#b9c3b7" : "#9ca99f";
        ctx.beginPath();
        ctx.moveTo(x-r,h*.88);ctx.lineTo(x,h*.72);ctx.lineTo(x+r,h*.88);ctx.closePath();ctx.fill();
      }
      ctx.strokeStyle = "#d3b282";
      ctx.lineWidth = 12;ctx.strokeRect(5,5,246,h-10);
      ctx.strokeStyle = "#554537";
      ctx.lineWidth = 5;ctx.strokeRect(2,2,252,h-4);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const frame = new THREE.Mesh(new THREE.PlaneGeometry(width * scale,height),
        new THREE.MeshStandardMaterial({ map: texture, roughness: .88, side: THREE.DoubleSide }));
      frame.name = "Framed winter landscape";
      frame.position.copy(world(x,y,base));
      frame.rotation.y = rotation;
      scene.add(frame);
    }

    function props(room, base) {
      const px = room.x, py = room.y;
      const b = (x,y,w,h,z,d,mat,color) => box(px+x,py+y,w,h,base+z,d,mat,color);
      const round = (x,y,z,r,h,color,extra) => solid("cylinder",px+x,py+y,base+z,[r,h,r],color,extra);
      const rug = (x,y,w,h,red = false) => {
        b(x,y,w,h,.015,.018,"rug",red ? "#cc9b78" : "#b2986b");
        const border = red ? "#8a5945" : "#736048";
        for (const v of [2,h-4]) b(x+2,y+v,w-4,2,.034,.008,"fabric",border);
        for (const u of [2,w-4]) b(x+u,y+4,2,h-8,.034,.008,"fabric",border);
      };
      const legs = (x,y,w,h,r,d,color) => {
        for (const ox of [x+r,x+w-r*2]) {
          for (const oy of [y+r,y+h-r*2]) b(ox,oy,r,r,0,d,"wood",color);
        }
      };
      const table = (x,y,w,h,height,color = palette.oak) => {
        legs(x,y,w,h,4,height,palette.walnut);
        b(x,y,w,h,height-.02,.071,"wood",color);
        b(x+4,y+3,w-8,h-6,height-.14,.10,"trim",palette.walnut);
      };

      function cabinet(x,y,w,h,count,color) {
        b(x+1,y+1,w-2,h-2,.05,.76,"wood",palette.walnut);
        b(x+1,y+1,w-2,h-2,.007,.12,"wood",palette.beam);
        const dw = w / count;
        for (let i = 0; i < count; i++) {
          const dx = x+i*dw;
          b(dx+.5,y+h-1.7,dw-1,1.25,.13,.64,"wood",color);
          b(dx+2.4,y+h-.64,dw-4.8,1.05,.17,.44,"trim",color);
          b(dx+dw-6,y+h+.5,2.7,.85,.58,.069,"brass",palette.bronze);
        }
        b(x-1,y-1,w+2,h+2,.80,.063,"wood",palette.oak);
      }

      function vase(x,y,z,color = "#89604d") {
        solid("lathe",px+x,py+y,base+z+.10,[.081,.20,.081],color);
        round(x,y,z+.197,.045,.031,color);
      }

      function lamp(x,y,z,color = "#c89859") {
        round(x,y,z+.026,.086,.052,palette.bronze,{ metal: true });
        round(x,y,z+.174,.022,.29,palette.bronze,{ metal: true });
        solid("lathe",px+x,py+y,base+z+.34,[.141,.167,.141],color);
        globe(px+x,py+y,base+z+.266,.047,"#ffca82",{ glow: true });
      }

      return { px,py,base,b,round,rug,legs,table,cabinet,vase,lamp };
    }

    function furnishKitchen(room, base) {
      const p = props(room,base), { px,py,b,round,rug,table,cabinet,vase } = p;
      cabinet(14,7,135,29,6,"#ba8b58");
      b(13,6,137,31,.861,.057,"concrete","#c0b392");
      b(14,5,135,3,.915,.31,"tile","#d6c5a1");
      const sinkX = 65;
      b(sinkX-14,13,28,17,.919,.021,"iron",palette.steel);
      b(sinkX-11,16,22,11,.941,.022,"iron","#5f6762");
      for (const i of [0,1,2,3,4]) b(sinkX+18+i*2.4,14,1.2,15,.924,.019,"iron",palette.steel);
      shaft([px+sinkX,py+14,base+.934],[px+sinkX,py+14,base+1.135],.024,palette.steel,{ metal:true });
      shaft([px+sinkX,py+14,base+1.135],[px+sinkX,py+19,base+1.135],.024,palette.steel,{ metal:true });
      b(120,12,26,22,.917,.025,"iron",palette.soot);
      for (const x of [127,139]) for (const y of [17,29]) {
        solid("ribbon",px+x,py+y,base+.951,[.072,.072,.041],palette.steel,{rotation:[Math.PI/2,0,0],metal:true});
      }
      b(149,7,38,30,.02,1.77,"iron","#a49c85");
      b(149.7,36.6,36.8,1.6,.044,1.15,"plaster","#abab91");
      b(149.7,36.6,36.8,1.6,1.236,.523,"plaster","#b5ad96");
      b(153,38.1,2.2,1.8,.78,.31,"brass",palette.bronze);
      b(153,38.1,2.2,1.8,1.31,.24,"brass",palette.bronze);
      cabinet(207,7,36,29,2,"#ba8b58");
      b(207,7,36,29,.86,.053,"concrete","#c0b392");
      for (const x of [19,137,218]) b(x,5,23,19,1.92,.051,"wood",palette.oak);
      for (const [x,color] of [[22,"#cbb38f"],[28,"#a94144"],[36,"#a89a79"],[222,"#8a8674"]]) {
        round(x,15,2.043,.048,.143,color);
        round(x,15,2.121,.051,.023,palette.bronze,{ metal: true });
      }
      vase(93,16,.92,palette.woodRed);
      b(94,17,16,11,.925,.022,"wood",palette.oak);
      garland(px+26,py+9,px+148,py+9,base+2.0,.18,31);
      wreath(px+223,py+10,base+1.64,.203);
      rug(14,122,48,27);
      table(34,176,61,24,.73);
      b(40,177,50,13,.806,.017,"fabric","#ae6652");
      b(44,182,41,1,.824,.005,"fabric",palette.ivory);
      vase(62,184,.828,palette.red);
      for (const x of [128,146]) {
        round(x,189,.59,.123,.044,palette.oak);
        round(x,189,.286,.042,.58,palette.walnut);
        round(x,189,.04,.12,.044,palette.walnut);
      }
      tree(px+225,py+181,base,1.52,.42,3,false);
    }

    function furnishMainHall(room, base) {
      const { px,py,b,rug,table,lamp } = props(room,base);
      rug(10,38,340,42,true);
      table(18,11,70,22,.79,palette.walnut);
      b(21,13,64,18,.855,.014,"fabric","#b39469");
      lamp(73,20,.865);
      b(37,20,14,10,.869,.027,"wood",palette.oak);
      picture(px+49,py+7,base+1.64,37,.54);
      wreath(px+315,py+10,base+1.78,.275);
      garland(px+12,py+8,px+106,py+8,base+2.06,.23,24);
      garland(px+214,py+8,px+344,py+8,base+2.04,.32,28);
      garland(px+15,py+106,px+199,py+106,base+1.94,.29,38);
      garland(px+299,py+106,px+345,py+106,base+1.98,.14,16);
      for (const x of [93,225,337]) {
        b(x,2.5,4.5,6.5,.1,2.42,"wood",palette.beam);
      }
      for (const x of [70,290]) {
        b(x,3.5,7,108,2.54,.15,"wood",palette.beam);
      }
    }

    function furnishLiving(room, base) {
      const {px,py,b,round,rug,legs,table,lamp} = props(room,base);
      rug(50,55,137,104,true);
      const fx = 76, fy = 9, left = px + fx, mantle = base + 1.29;
      b(fx,fy,81,11,.0,2.51,"concrete","#836657");
      b(fx-4,fy+9,89,17,.015,.16,"concrete","#9c8174");
      b(fx+3,fy+9,15,8,.17,1.08,"concrete","#a3836c");
      b(fx+64,fy+9,15,8,.17,1.08,"concrete","#a3836c");
      b(fx+17,fy+11,49,1,.17,.62,"iron",palette.soot);
      b(fx+18,fy+11,46,6,.143,.057,"concrete","#453a32");
      b(fx+3,fy+11,75,7,.786,.235,"concrete","#937765");
      b(fx-4,fy+7,89,15,1.199,.104,"wood",palette.walnut);
      for (const row of [0,1,2,3,4,5,6]) {
        for (let col = 0; col < 6; col++) {
          const x = fx+3+col*12.7 + row%2*2.0;
          if (row < 3 && col > 0 && col < 5) continue;
          b(x,fy+10,Math.min(11.9,fx+80-x),1.25,.182 + row*.159,.142,"concrete",
            ["#9d7e6a","#866352","#ab8971","#8f6c59"][(col + row * 3) % 4]);
        }
      }
      for (const o of [-1,0,1]) {
        const u = fx + 40 + o * 6;
        shaft([px+u-4,py+fy+14,base+.226],[px+u+2,py+fy+17,base+.361],
          .051,palette.beam);
        solid("branch",px+u,py+fy+17,base+.39,[.08,.321+(o===0?.085:0),.045],"#e17b43",
          { glow:true,rotation:[.19,.2,o*.23] });
        solid("branch",px+u,py+fy+18,base+.33,[.047,.183,.034],"#ffd092",
          { glow:true,rotation:[.08,.2,o*.20] });
      }
      garland(left-1,py+fy+23,left+81,py+fy+23,mantle-.013,.145,23);
      for (let i=0;i<4;i++) {
        const sx = left + 13 + i * 17.8;
        const sy = py + fy + 25;
        const z = mantle - .30 + Math.sin(i*2.0) * .035;
        const color = i % 2 ? "#897e52" : "#9b373d";
        solid("stocking",sx,sy,z,[.158,.222,.153],color,{rotation:[0,0,(i-1.5)*.14]});
        solid("round",sx-1.4,sy+.5,z+.155,[.072,.043,.047],palette.ivory);
      }
      wreath(left+40,py+fy+14,base+1.92,.313);
      for (const offset of [3,8,72,77]) {
        round(fx+offset,fy+11,1.34,.028,.133,palette.ivory);
        globe(left+offset,py+fy+11,base+1.438,.015,"#ffbe6d",{glow:true});
      }
      const couchX=32,couchY=180,couchW=153;
      legs(couchX,couchY,couchW,31,3.8,.17,palette.walnut);
      b(couchX,couchY,couchW,32,.125,.25,"fabric","#8c695e");
      b(couchX,couchY+22,couchW,13,.282,.53,"fabric","#947261");
      b(couchX,couchY,12,32,.27,.36,"fabric","#897261");
      b(couchX+couchW-12,couchY,12,32,.27,.36,"fabric","#897261");
      for (let i=0;i<3;i++) {
        const x=couchX+13+i*42;
        b(x,couchY+3,41,23,.337,.132,"fabric","#ba9b87");
        b(x+.5,couchY+20,40,10,.464,.254,"fabric","#aa8a75");
      }
      for (const [x,color] of [[55,"#983a40"],[90,"#c8b27f"],[159,"#55734e"]]) {
        solid("rounded",px+x,py+couchY+19,base+.548,[.157,.142,.098],color,
          {rotation:[.52,.15,(x%3-1)*.18]});
      }
      table(194,186,34,23,.59,palette.walnut);
      lamp(211,196,.66,palette.paper);
      picture(px+63,py+214,base+1.41,45,.52,Math.PI);
      picture(px+119,py+214,base+1.42,39,.48,Math.PI);
      tree(px+211,py+46,base,2.37,.64,6,false);
    }

    function furnishUpper(room, base) {
      const {px,py,b,rug,table,lamp,vase} = props(room,base);
      rug(12,30,296,28,true);
      table(28,5,76,19,.55,palette.walnut);
      b(35,7,45,14,.619,.105,"fabric","#a07158");
      table(198,4,65,19,.77,palette.walnut);
      vase(215,10,.842,"#6e7e5e");
      lamp(250,12,.844,palette.paper);
      picture(px+241,py+6,base+1.65,42,.49);
      picture(px+66,py+6,base+1.61,34,.42);
      garland(px+17,py+7,px+134,py+7,base+1.96,.25,25);
      garland(px+180,py+6,px+306,py+6,base+1.99,.25,31);
      wreath(px+285,py+9,base+1.57,.205);
    }

    function furnishBedroom(room, base) {
      const {px,py,b,rug,legs,table,lamp} = props(room,base);
      const bx=38,by=80,bw=98,bh=42;
      rug(19,67,118,56);
      legs(bx,by,bw,bh,4.2,.18,palette.walnut);
      b(bx,by,bw,bh,.135,.286,"wood",palette.walnut);
      b(bx+1.5,by+1,bw-2.5,bh-2,.422,.181,"fabric","#d0bd9d");
      b(bx-1,by-2,5,bh+4,.096,.83,"trim",palette.walnut);
      b(bx-.4,by+3,4.4,bh-6,.69,.156,"wood",palette.oak);
      b(bx+bw-3,by-1,4,bh+2,.117,.32,"wood",palette.walnut);
      for (const y of [by+4,by+22]) {
        b(bx+7,y,22,16,.596,.146,"fabric",palette.ivory);
      }
      b(bx+31,by+1,bw-34,bh-2,.597,.051,"fabric","#824c4e");
      b(bx+31,by-1,bw-34,4,.24,.41,"fabric","#8e5151");
      b(bx+31,by+bh-2,bw-34,4,.26,.39,"fabric","#8e5151");
      for (let j=0;j<7;j++) {
        b(bx+36+j*7.8,by+2,2,bh-4,.652,.01,"fabric",j%2?"#cca186":"#77584f");
      }
      table(9,95,24,24,.52,palette.walnut);
      lamp(20,108,.593,palette.paper);
      picture(px+85,py+124,base+1.55,41,.53,Math.PI);
      wreath(px+214,py+8,base+1.86,.257);
      garland(px+133,py+8,px+242,py+8,base+2.09,.28,26);
      tree(px+206,py+24,base,.92,.23,0,false);
    }

    function furnishBasement(room, base) {
      const { px,py,b,round,table } = props(room,base);
      const shelfX=12,shelfY=65;
      for (const x of [shelfX,shelfX+91]) for (const y of [shelfY,shelfY+21]) {
        b(x,y,3.2,3.2,.011,1.89,"iron","#56534a");
      }
      const shelves = [.15,.60,1.11,1.64];
      for (const shelf of shelves) b(shelfX,shelfY,95,25,shelf,.061,"wood","#886d50");
      for (let i=0;i<11;i++) {
        const x = shelfX+5+i%4*21.6;
        const z = shelves[Math.floor(i/4)] + .066;
        const y = shelfY+5+i%3*2.1;
        b(x,y,13+i%3*2,12.5,z,.153+i%3*.051,"wood",["#887159","#76685e","#8c6045"][i%3]);
        b(x-.5,y-.5,14+i%3*2,13.5,z+.147+i%3*.051,.028,"wood","#8d7f67");
      }
      table(116,67,66,24,.76);
      b(126,70,14,13,.824,.095,"iron",palette.slate);
      b(148,70,12,13,.825,.071,"concrete","#9e9073");
      b(171,69,7.5,15,.824,.052,"iron","#77746c");
      for (const [x,y] of [[327,70],[349,71]]) {
        round(x,y,.194,.26,.374,palette.woodRed);
        solid("lathe",px+x,py+y,base+.947,[.29,1.18,.29],"#776d64",{shadow:true});
        round(x,y,1.49,.205,.102,"#817368");
        for (const z of [.465,.65,1.25]) round(x,y,z,.291,.032,"#514a43");
        shaft([px+x,py+y,base+1.49],[px+x,py+y,base+2.12],.062,"#776755");
      }
      shaft([px+309,py+72,base+2.12],[px+355,py+72,base+2.12],.055,"#8b7359");
      shaft([px+315,py+28,base+2.20],[px+315,py+72,base+2.20],.044,"#8b7359");
      for (const x of [22,88,244,313]) b(x,2,5,90,2.33,.11,"wood",palette.beam);
      for (const x of [29,309]) b(x,88,5.7,5.7,0,2.35,"wood",palette.beam);
      for (const [x,y,h] of [[21,4,.28],[41,7,.37],[57,4,.23]]) {
        b(x,y,17,13,.014,h,"wood","#866e50");
        b(x-.5,y-.5,18,14,h-.018,.047,"wood","#9c8060");
      }
    }

    const layouts = {
      kitchen: [0,furnishKitchen],
      mainhall: [0,furnishMainHall],
      living: [0,furnishLiving],
      upperhall: [2.65,furnishUpper],
      bedroom: [2.65,furnishBedroom],
      basement: [-2.65,furnishBasement]
    };
    for (const room of game.rooms) {
      const key = (room.type || room.id || "").toLowerCase().replace(/[^a-z]/g,"");
      const layout = layouts[key === "livingroom" ? "living" : key];
      if (layout) {
        const [fallback, furnish] = layout;
        const level = Number.isFinite(room.level) ? room.level : fallback;
        furnish(room,level);
      }
    }
    flush();
  };
})();
