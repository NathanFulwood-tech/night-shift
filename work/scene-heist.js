(() => {
  "use strict";

  const S = .024;
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const ease = (dt, speed) => 1 - Math.exp(-dt * speed);
  const world = (x, y, elevation = 0) => new THREE.Vector3((x - 480) * S, elevation, (y - 300) * S);
  const ground = vector => ({ x: vector.x / S + 480, y: vector.z / S + 300 });
  const tint = {
    wood: "#ae977b", ash: "#aa9e90", plaster: "#aeb7a7", tile: "#98a59e", slate: "#859395",
    concrete: "#8d918c", rug: "#9d7356", fabric: "#c0b396", trim: "#555955", marble: "#a9a69d",
    oak: "#633c24", paint: "#535d50", brass: "#9b7749", black: "#343a3a",
    ivory: "#d3c5aa", glass: "#466277", iron: "#535854", leather: "#533d30"
  };
  const collectible = {
    pan: "#70746d", mug: "#c0ab81", vase: "#658c85", lamp: "#bea36f", plant: "#758062", toolbox: "#9f6445"
  };
  const rooms = {
    kitchen: { floor: "checker", warm: 0xffcf9f },
    mainhall: { floor: "wood", warm: 0xffcb91 },
    living: { floor: "wood", warm: 0xffba7f },
    upperhall: { floor: "ash", warm: 0xffd3a8 },
    bedroom: { floor: "ash", warm: 0xffc6a0 },
    basement: { floor: "concrete", warm: 0xdad6b6 }
  };
  const trapColors = {confetti: 0xff7c95, snow: 0x82d9ff, decoy: 0x93e4ac};

  class NightScene {
    constructor(canvas, game) {
      this.canvas = canvas;
      this.game = game;
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
      this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.21;
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color("#191d21");
      this.scene.fog = new THREE.FogExp2("#1c2021", .029);
      this.camera = new THREE.PerspectiveCamera(60, 1, .055, 55);
      this.surfaceURLs = { ...window.HouseMaterials };
      this.textures = new Map();
      this.materials = new Map();
      this.boxGeometry = new THREE.BoxGeometry(1, 1, 1);
      this.cameraWalls = [];
      this.staticBoxes = new Map();
      this.lamps = [];
      this.lighting = Array.from({ length: 6 }, () => new THREE.PointLight());
      this.scene.add(...this.lighting);
      this.models = new Map();
      this.characterMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .84 });
      this.clothingMaterial = new THREE.MeshStandardMaterial({
        vertexColors: true, roughness: .9,
        bumpMap: this.material("fabric", "#ffffff").bumpMap, bumpScale: .004
      });
      this.worldItems = new Map();
      this.trapMeshes = new Map();
      this.actorMeshes = new Map();
      this.labels = [];
      this.effects = [];
      this.yaw = game.player.facing;
      this.pitch = .02;
      this.lastTime = 0;
      this.stageWave = 0;
      this.light = new THREE.HemisphereLight(0xc0d5ec, 0x5c4739, 1.76);
      this.scene.add(this.light);
      this.fill = new THREE.DirectionalLight(0xc7d4e8, .93);
      this.fill.position.set(4, 10, -5);
      this.headlamp = new THREE.SpotLight(0xffe0b8, 0, 9, .38, .55, 1.7);
      this.scene.add(this.fill, this.headlamp, this.headlamp.target);
      this.makeHouse();
      this.batchBoxes();
      this.resize();
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      this.renderer.setSize(rect.width, rect.height, false);
      this.camera.aspect = rect.width / rect.height;
      this.camera.updateProjectionMatrix();
    }

    rotate(horizontal, vertical = 0) {
      this.yaw += horizontal;
      this.pitch = clamp(this.pitch + vertical, -.38, .55);
    }

    movement(x, y) {
      const cos = Math.cos(this.yaw);
      const sin = Math.sin(this.yaw);
      return { x: x * -sin - y * cos, y: x * cos - y * sin };
    }

    level(x, y) {
      return this.game.elevationAt?.(x, y) || 0;
    }

    material(name, color = null, repeatsX = 1, repeatsY = 1) {
      const key = [name, color, repeatsX, repeatsY].join(":");
      if (this.materials.has(key)) return this.materials.get(key);
      const params = { color: color || tint[name] || name || "#9b8d7d", roughness: .73, metalness: 0 };
      const url = this.surfaceURLs[name];
      if (url) {
        if (!this.textures.has(name)) {
          const clones = [];
          const source = new THREE.TextureLoader().load(url, () => {
            for (const clone of clones) clone.needsUpdate = true;
          });
          this.textures.set(name, { source, clones });
        }
        const { source, clones } = this.textures.get(name);
        const texture = new THREE.Texture();
        texture.source = source.source;
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
        texture.repeat.set(repeatsX, repeatsY);
        if (source.image) texture.needsUpdate = true;
        else clones.push(texture);
        params.map = texture;
        params.bumpMap = texture;
        params.bumpScale = name === "plaster" ? .026 : .018;
      }
      if (name === "brass" || name === "iron") {
        params.metalness = .58;
        params.roughness = .45;
      }
      const material = new THREE.MeshStandardMaterial(params);
      this.materials.set(key, material);
      return material;
    }

    box({ x, y, w, h, z = 0, d, mat = "paint", color, repeatX = 1, repeatY = 1, cameraWall = false }, parent = this.scene) {
      const material = this.material(mat, color, repeatX, repeatY);
      const center = world(x + w / 2, y + h / 2, z + d / 2);
      const scale = new THREE.Vector3(w * S, d, h * S);
      if (this.staticBoxes && parent === this.scene) {
        if (!this.staticBoxes.has(material)) this.staticBoxes.set(material, []);
        this.staticBoxes.get(material).push({ center, scale });
      } else {
        const mesh = new THREE.Mesh(this.boxGeometry, material);
        mesh.position.copy(center);
        mesh.scale.copy(scale);
        parent.add(mesh);
      }
      if (cameraWall) {
        const min = world(x, y, z);
        const max = world(x + w, y + h, z + d);
        this.cameraWalls.push(new THREE.Box3(min, max).expandByScalar(.06));
      }
    }

    batchBoxes() {
      const matrix = new THREE.Matrix4();
      const rotation = new THREE.Quaternion();
      for (const [material, boxes] of this.staticBoxes) {
        const geometry = new THREE.InstancedMesh(this.boxGeometry, material, boxes.length);
        boxes.forEach(({ center, scale }, i) => geometry.setMatrixAt(i, matrix.compose(center, rotation, scale)));
        geometry.instanceMatrix.needsUpdate = true;
        geometry.computeBoundingSphere();
        this.scene.add(geometry);
      }
      this.staticBoxes = null;
    }

    shape(geometry, material, x, y, z, parent = this.scene) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    }

    floor(x, y, w, h, elevation, mat) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w * S, h * S), this.material(mat, null, Math.max(.7, w / 230), Math.max(.7, h / 150)));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.copy(world(x + w / 2, y + h / 2, elevation));
      this.scene.add(mesh);
      return mesh;
    }

    point(x, y, elevation, color, power, distance) {
      const lamp = { position: world(x, y, elevation), color, power, distance };
      this.lamps.push(lamp);
      return lamp;
    }

    makeHouse() {
      const game = this.game;
      this.makeWinterTextures();
      for (const room of game.rooms) {
        const config = rooms[room.type];
        const base = room.elevation;
        this.floor(room.x, room.y, room.w, room.h, base + .008, config.floor);
        const centerX = room.x + room.w * .5;
        this.fixture(centerX, room.y + room.h * .49, base, config.warm);
        this.point(centerX, room.y + room.h * .49, base + 2.15, config.warm, room.type === "basement" ? 9 : 14, 7.5);
        this.ceiling(room, room.h, base + 2.67);
      }
      for (const wall of game.walls) this.makeWall(wall);
      for (const stair of game.stairs) this.makeStair(stair);
      this.doorFrame(300, 305, 0, true);
      this.doorFrame(660, 305, 0, true);
      this.doorFrame(660, 90, 2.65, true);
      this.wallPlaque("Main hall", 293, 252, 1.88, -Math.PI / 2);
      this.wallPlaque("Living room", 653, 252, 1.88, -Math.PI / 2);
      this.wallPlaque("Bedroom", 653, 57, 4.55, -Math.PI / 2);
      this.wallPlaque("↑ Upstairs", 455, 247, 2.53, 0, 1.2);
      this.wallPlaque("↓ Basement", 555, 359, 2.16, Math.PI, 1.2);
      this.winterWindow(166, 198.4, 0, 2.02, 1.26);
      this.winterWindow(861, 206.4, 0, 1.62, 1.49);
      this.winterWindow(507, 52.4, 2.65, 1.54, 1.31);
      this.winterWindow(807, 52.4, 2.65, 1.62, 1.34);
      this.winterWindow(669, 551.6, -2.03, .98, .36, Math.PI);
      this.frontDoor(44, 305, true);
      this.frontDoor(916, 305, false);
      for (const exit of game.exits) this.makeExit(exit);
      window.furnishNightShift?.(THREE, {
        box: (spec, parent) => this.box(spec, parent),
        group: this.scene, scene: this.scene, world, material: this.material.bind(this),
        floor: this.floor.bind(this), scale: S, level: this.level.bind(this)
      }, game);
    }

    makeWinterTextures() {
      const image = document.createElement("canvas");
      image.width = image.height = 512;
      const ctx = image.getContext("2d");
      let seed = 417;
      const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
      for (let column = 0; column < 8; column++) {
        for (let row = 0; row < 8; row++) {
          const dark = (row + column) % 2;
          ctx.fillStyle = dark ? "#524d4a" : "#d9cbb2";
          ctx.fillRect(column * 64, row * 64, 64, 64);
          ctx.strokeStyle = "#9f8c78";
          ctx.strokeRect(column * 64 + 1, row * 64 + 1, 62, 62);
        }
      }
      for (let i = 0; i < 14000; i++) {
        ctx.fillStyle = rand() > .55 ? "#fff6df16" : "#291c1c16";
        ctx.fillRect(rand() * 512, rand() * 512, 1 + rand() * 5, 1);
      }
      this.surfaceURLs.checker = image.toDataURL();
      image.width = 384;
      image.height = 256;
      const sky = ctx.createLinearGradient(0, 0, 0, 256);
      sky.addColorStop(0, "#223a54");
      sky.addColorStop(.73, "#65839b");
      sky.addColorStop(1, "#b0c5ca");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, 384, 256);
      for (let index = 0; index < 30; index++) {
        const x = rand() * 384;
        const top = 41 + rand() * 150;
        ctx.fillStyle = index % 2 ? "#395566" : "#294451";
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x - (260 - top) * .25, 250);
        ctx.lineTo(x + (260 - top) * .25, 250);
        ctx.fill();
      }
      for (let index = 0; index < 700; index++) {
        const x = rand() * 384;
        const y = rand() * 256;
        const r = rand() * 2.2;
        ctx.fillStyle = index > 210 ? "#d6ecf049" : "#edf9fb9d";
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      this.windowTexture = new THREE.CanvasTexture(image);
      this.windowTexture.colorSpace = THREE.SRGBColorSpace;
    }

    ceiling(room, depth, elevation) {
      this.box({ x: room.x, y: room.y, w: room.w, h: depth, z: elevation, d: .14,
        mat: "plaster", color: room.type === "basement" ? "#8d8a7b" : "#d2c3a5", cameraWall: true });
    }

    makeStair(stair) {
      const { x, w, fromY, toY, fromZ, toZ } = stair;
      const count = 14;
      const length = Math.abs(toY - fromY) / count;
      const rise = Math.abs(toZ - fromZ) / count;
      for (let step = 0; step < count; step++) {
        const from = step / count;
        const to = (step + 1) / count;
        const y1 = THREE.MathUtils.lerp(fromY, toY, from);
        const y2 = THREE.MathUtils.lerp(fromY, toY, to);
        const base = THREE.MathUtils.lerp(fromZ, toZ, (from + to) / 2);
        this.box({ x, y: Math.min(y1, y2), w, h: length + .12, z: base - rise - .04, d: rise + .04, mat: "oak" });
        this.box({ x: x - .5, y: Math.min(y1, y2) - .38, w: w + 1, h: length + 1.12, z: base - .052, d: .052, mat: "wood" });
        this.box({ x: x + w * .28, y: Math.min(y1, y2), w: w * .44, h: length + .16, z: base + .001, d: .014,
          mat: "fabric", color: toZ > fromZ ? "#80433c" : "#545447" });
      }
      const railMat = this.material("oak");
      const garland = this.material("pine", "#244d36");
      const needles = new THREE.IcosahedronGeometry(.09, 1);
      const light = new THREE.MeshBasicMaterial({ color: "#ffdda0" });
      const bulb = new THREE.SphereGeometry(.022, 6, 4);
      for (const side of [x + 3, x + w - 3]) {
        const a = world(side, fromY, fromZ + .91);
        const b = world(side, toY, toZ + .91);
        const rail = this.shape(new THREE.CylinderGeometry(.047, .047, a.distanceTo(b), 10), railMat, 0, 0, 0);
        rail.position.copy(a).lerp(b, .5);
        rail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
        for (let index = 0; index <= 14; index++) {
          const frac = index / 14;
          const y = THREE.MathUtils.lerp(fromY, toY, frac);
          const z = THREE.MathUtils.lerp(fromZ, toZ, frac);
          const size = index === 0 || index === 14 ? 4.3 : 1.45;
          this.box({ x: side - size / 2, y: y - size / 2, w: size, h: size, z, d: .92, mat: "oak" });
          const point = world(side, y, z + .81 - Math.sin(frac * Math.PI * 3) * .045);
          this.shape(needles, garland, point.x, point.y, point.z).scale.set(.86, .64, 1.8);
          this.shape(bulb, light, point.x + (side < x + w / 2 ? .087 : -.087), point.y, point.z);
        }
      }
      const middle = (fromY + toY) / 2;
      this.point(x + w / 2, middle, (fromZ + toZ) / 2 + 2.0, 0xffdaaf, 11, 5);
    }

    makeWall(wall) {
      const { base = 0, d = 2.65 } = wall;
      const below = wall.stairSide === "basementstairs" || (!wall.stairSide && base < -1);
      const long = Math.max(wall.w, wall.h);
      const finish = below ? "concrete" : "plaster";
      this.box({ ...wall, z: base, d, mat: finish, color: below ? "#85857c" : "#bdb69b",
        repeatX: Math.max(1, long / 130), repeatY: 1.1, cameraWall: true });
      if (!below && !wall.stairSide && d > 2.2) {
        const trim = { x: wall.x - .65, y: wall.y - .65, w: wall.w + 1.3, h: wall.h + 1.3 };
        this.box({ ...trim, z: base, d: .14, mat: "trim", color: "#8a6b52" });
        this.box({ ...trim, z: base + .86, d: .063, mat: "ivory" });
        this.box({ ...trim, z: base + d - .07, d: .064, mat: "ivory" });
      }
    }

    doorFrame(x, y, z, vertical) {
      const sides = [-1, 1];
      const frameBox = (shift, width, height, elevation) => this.box(vertical ? {
        x: x - 5, y: y + shift, w: 10, h: width, z: z + elevation, d: height, mat: "oak"
      } : {
        x: x + shift, y: y - 5, w: width, h: 10, z: z + elevation, d: height, mat: "oak"
      });
      for (const side of sides) frameBox(side * 41 - 1.8, 3.6, 2.31, 0);
      frameBox(-43, 86, .14, 2.28);
      frameBox(-42, 84, .035, 0);
    }

    wallPlaque(label, x, y, elevation, angle, width = 1.0) {
      const sign = this.sign(label, "#fff0d3", "#512f2c", 256, 72);
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(width, .27),
        new THREE.MeshBasicMaterial({ map: sign.material.map, transparent: true, side: THREE.DoubleSide }));
      sign.material.dispose();
      plate.position.copy(world(x, y, elevation));
      plate.rotation.y = angle;
      this.scene.add(plate);
    }

    winterWindow(x, y, z, width, height, angle = 0) {
      const root = new THREE.Group();
      root.position.copy(world(x, y, z + 1.51));
      root.rotation.y = angle;
      this.scene.add(root);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: this.windowTexture }));
      root.add(pane);
      const frame = (x, y, w, h) => {
        const bar = this.shape(this.boxGeometry, this.material("ivory"), x, y, .035, root);
        bar.scale.set(w, h, .095);
      };
      for (const row of [-.5, -.17, .17, .5]) frame(0, height * row, width + .09, .059);
      for (const column of [-.5, 0, .5]) frame(width * column, 0, .062, height + .07);
      frame(0, -height * .5 - .043, width + .21, .055);
      const point = ground(root.position);
      this.point(point.x, point.y + (angle ? -15 : 15), z + 1.85, 0xa8ccff, 6.5, 4.8);
    }

    frontDoor(x, y, left) {
      const offset = left ? 4.55 : -4.55;
      this.doorFrame(x + offset, y, 0, true);
      this.box({ x: x + offset - .65, y: y - 37, w: 1.3, h: 74, z: .02, d: 2.25, mat: "oak", cameraWall: true });
      for (const shift of [-31, 1]) {
        for (const z of [.17, 1.04]) {
          this.box({ x: x + offset - 1.4, y: y + shift, w: 2.8, h: 29, z, d: .74, mat: "trim", color: "#c1a182" });
        }
      }
      const knob = world(x + offset + (left ? 2.2 : -2.2), y + 23, 1.0);
      this.shape(new THREE.SphereGeometry(.047, 10, 7), this.material("brass"), knob.x, knob.y, knob.z);
    }

    fixture(x, y, elevation, color) {
      const center = world(x, y, elevation + 2.52);
      const rim = this.material("brass");
      this.shape(new THREE.CylinderGeometry(.25, .33, .09, 20), rim, center.x, center.y + .12, center.z);
      const bulb = new THREE.MeshStandardMaterial({ color: "#e8d4ae", emissive: color, emissiveIntensity: .75, roughness: .5 });
      (this.bulbs ||= []).push(bulb);
      this.shape(new THREE.SphereGeometry(.23, 18, 10, 0, Math.PI * 2, 0, Math.PI * .68), bulb, center.x, center.y + .08, center.z).rotation.x = Math.PI;
      this.box({ x: x - 1, y: y - 1, w: 2, h: 2, z: elevation + 2.66, d: .22, mat: "brass" });
    }

    sign(label, color, background, width = 256, height = 84) {
      const plate = document.createElement("canvas");
      plate.width = width;
      plate.height = height;
      const ctx = plate.getContext("2d");
      ctx.fillStyle = background;
      ctx.beginPath();
      ctx.roundRect(1, 1, width - 2, height - 2, 10);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.globalAlpha = .7;
      ctx.strokeRect(7, 7, width - 14, height - 14);
      ctx.globalAlpha = 1;
      ctx.font = "bold 30px system-ui";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = color;
      ctx.fillText(label.toUpperCase(), width / 2, height / 2);
      const texture = new THREE.CanvasTexture(plate);
      texture.colorSpace = THREE.SRGBColorSpace;
      const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, fog: true });
      return new THREE.Sprite(material);
    }

    makeExit(exit) {
      const left = exit.x < 480;
      const sign = this.sign(left ? "← West exit" : "East exit →", "#cde9cf", "#203c33");
      sign.position.copy(world(exit.x, exit.y + 38, 2.08));
      sign.scale.set(.82, .24, 1);
      this.scene.add(sign);
      const halo = this.point(exit.x, exit.y, 1.66, 0x8bca9b, 6.5, 4.2);
      this.labels.push({ exit, halo, sign });
    }

    rig(type, model = type) {
      const group = new THREE.Group();
      const joints = {};
      const rig = window.CharacterGeometry?.[model];
      if (rig) {
        for (const part of rig.parts) {
          const joint = new THREE.Group();
          joint.position.fromArray(part.pivot);
          joints[part.name] = joint;
          const modelKey = model + ":" + part.name;
          if (!this.models.has(modelKey)) {
            const geometry = new THREE.BufferGeometry();
            const bytes = data => Uint8Array.from(atob(data), character => character.charCodeAt(0)).buffer;
            const vertices = part.packed ? Float32Array.from(new Int16Array(bytes(part.vertices)), value => value / 10000) : part.vertices;
            const normals = part.packed
              ? new THREE.BufferAttribute(new Int16Array(bytes(part.normals)), 3, true)
              : new THREE.Float32BufferAttribute(part.normals, 3);
            geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
            geometry.setAttribute("normal", normals);
            if (part.indices) geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(part.indices)), 1));
            const coords = new Float32Array(vertices.length / 3 * 2);
            for (let vertex = 0; vertex < vertices.length / 3; vertex++) {
              const offset = vertex * 3;
              coords[vertex * 2] = vertices[offset] * 5 + vertices[offset + 2] * 4;
              coords[vertex * 2 + 1] = vertices[offset + 1] * 6;
            }
            geometry.setAttribute("uv", part.uv
              ? new THREE.BufferAttribute(new Uint16Array(bytes(part.uv)), 2, true)
              : new THREE.BufferAttribute(coords, 2));
            if (part.texture) {
              const map = new THREE.TextureLoader().load(part.texture);
              map.colorSpace = THREE.SRGBColorSpace;
              geometry.userData.portraitMaterial = new THREE.MeshStandardMaterial({ map, roughness: .87 });
            }
            const rgb = new Float32Array(vertices.length);
            if (part.colours) {
              const color = new THREE.Color();
              for (let v = 0; v < vertices.length / 3; v++) {
                color.setHex(parseInt(part.colours.slice(v * 6, v * 6 + 6), 16));
                color.toArray(rgb, v * 3);
              }
            }
            for (const surface of part.groups) {
              const color = new THREE.Color(surface.color);
              const end = (surface.start + surface.count) * 3;
              for (let index = surface.start * 3; index < end; index += 3) {
                rgb[index] = color.r;
                rgb[index + 1] = color.g;
                rgb[index + 2] = color.b;
              }
            }
            geometry.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
            this.models.set(modelKey, geometry);
          }
          const head = ["head", "face", "hair"].includes(part.name);
          const geometry = this.models.get(modelKey);
          joint.add(new THREE.Mesh(geometry, geometry.userData.portraitMaterial ||
            (head ? this.characterMaterial : this.clothingMaterial)));
        }
        for (const part of rig.parts) (joints[part.parent] || group).add(joints[part.name]);
      } else {
        const child = type === "child";
        const color = ({ child: "#c72e3a", brute: "#72483a", runner: "#506c72", prowler: "#646044" })[type];
        this.shape(new THREE.CapsuleGeometry(.23, child ? .64 : .86, 5, 11), this.material(color), 0, child ? .7 : .9, 0, group);
        this.shape(new THREE.SphereGeometry(.167, 16, 12), this.material(child ? "#f0c29e" : "#a57059"), 0, child ? 1.29 : 1.58, 0, group);
      }
      if (!this.shadowTexture) {
        const plate = document.createElement("canvas");
        plate.width = plate.height = 64;
        const ctx = plate.getContext("2d");
        const gradient = ctx.createRadialGradient(32, 32, 3, 32, 32, 31);
        gradient.addColorStop(0, "rgba(15,12,10,.58)");
        gradient.addColorStop(.46, "rgba(15,12,10,.35)");
        gradient.addColorStop(1, "rgba(15,12,10,0)");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 64, 64);
        this.shadowTexture = new THREE.CanvasTexture(plate);
      }
      const footprint = type === "brute" ? 1.08 : .88;
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(footprint, footprint * 1.12),
        new THREE.MeshBasicMaterial({ map: this.shadowTexture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      shadow.rotation.x = -Math.PI / 2;
      this.scene.add(group, shadow);
      return { group, joints, shadow, rig, phase: 0, swing: null, marked: null, carrierMark: null, rotation: 0 };
    }

    pose(render, actor, isPlayer, dt) {
      const { joints, group } = render;
      const root = joints.pelvis;
      const upper = joints.torso;
      const neck = joints.head;
      const type = isPlayer ? "child" : actor.type;
      const stepRate = isPlayer ? 13.8 : 8.3;
      render.phase += dt * (actor.moving ? stepRate : 3.5);
      const phase = render.phase;
      const move = actor.moving ? 1 : 0;
      const cyc = Math.sin(phase) * move;
      const breath = Math.sin(phase * .45) * .018;
      for (const part of Object.values(joints)) part.rotation.set(0, 0, 0);
      const bend = (key, x, y = 0, z = 0) => {
        if (joints[key]) joints[key].rotation.set(x, y, z);
      };
      bend("pelvis", move * .075, cyc * .065);
      if (root) root.position.y = root.userData.rest ??= root.position.y;
      if (root) root.position.y += Math.abs(cyc) * .034 + breath;
      bend("torso", -.015, -cyc * .145);
      bend("head", move * -.065, cyc * .075);
      bend("thighL", .48 * cyc);
      bend("thighR", -.48 * cyc);
      bend("shinL", Math.max(0, -cyc) * .62);
      bend("shinR", Math.max(0, cyc) * .62);
      bend("upperArmL", -.40 * cyc, 0, -.075);
      bend("upperArmR", .40 * cyc, 0, .075);
      bend("lowerArmL", -.13 - Math.max(0, cyc) * .24);
      bend("lowerArmR", -.13 - Math.max(0, -cyc) * .24);

      const state = actor.action || render.swing?.kind;
      if (render.swing) {
        render.swing.time -= dt;
        if (render.swing.time <= 0) render.swing = null;
      }
      const t = actor.actionTime / (actor.actionDuration || 1) || render.swing?.time / .37 || 0;
      const snap = Math.sin(clamp((1 - t) * 1.34 + .16, 0, 1) * Math.PI);
      const wind = actor.windup > 0 ? 1 - actor.windup / (actor.windDuration || 1) : 0;
      if (wind > 0 && type === "runner") {
        bend("pelvis", .24 * wind, .23);
        bend("torso", .34 * wind, -.29, -.17);
        bend("thighR", -.37 * wind);
        bend("shinR", .45 * wind);
        bend("upperArmR", .66 * wind);
        bend("lowerArmR", -.40);
      } else if (wind > 0 && type === "prowler") {
        const side = actor.followUp ? -1 : 1;
        bend("torso", -.03, -.55 * side * wind, -.15 * side);
        bend("upperArmL", -.63, .23, -.30);
        bend("upperArmR", -.62, -.15, .40);
        bend("lowerArmL", -.93 + .31 * side);
        bend("lowerArmR", -.93 - .32 * side);
      } else if (wind > 0) {
        bend("torso", .09, -.66 * wind, -.11 * wind);
        bend("upperArmR", .30 + wind * .52, -.23, .35 + wind * .4);
        bend("lowerArmR", -.95 - wind * .4);
        bend("upperArmL", -.62, .15, -.22);
        bend("lowerArmL", -.80);
      }
      if (state === "dash-strike" && t > 0) {
        bend("pelvis", .28 * snap, .3);
        bend("torso", .40 * snap, .62 * snap);
        bend("upperArmR", -1.56 * snap, -.32, .22);
        bend("thighR", -.59 * snap);
        bend("shinL", .48 * snap);
      } else if (state === "counter") {
        bend("torso", -.12, -.32);
        bend("upperArmL", -.69, .53, -.15);
        bend("upperArmR", -.86, -.53, .15);
        bend("lowerArmL", -1.15);
        bend("lowerArmR", -1.31);
      } else if (state === "counter-hit" && t > 0) {
        bend("torso", .17 * snap, -.53 * snap);
        bend("upperArmL", -1.72 * snap, .27, -.22);
        bend("lowerArmL", -.43 * (1 - snap));
      } else if (state === "follow-up" && t > 0) {
        bend("torso", .12 * snap, -.75 * snap);
        bend("upperArmL", -1.66 * snap, .14, -.20);
        bend("lowerArmL", -.46 * (1 - snap));
        bend("upperArmR", -.62, -.16, .31);
        bend("lowerArmR", -.94);
      } else if (state === "punch" && t > 0) {
        bend("torso", .16 * snap, .7 * snap);
        bend("upperArmR", -1.64 * snap, -.14, .16);
        bend("lowerArmR", -.47 * (1 - snap));
        bend("upperArmL", -.52, .16, -.29);
        bend("lowerArmL", -.89);
      }
      if (state === "kick" && t > 0) {
        bend("pelvis", -.18 * snap, .32 * snap);
        bend("torso", -.24 * snap, -.54 * snap);
        bend("thighR", -1.42 * snap);
        bend("shinR", .89 * snap * (1 - snap));
        bend("footR", -.32 * snap);
        bend("upperArmL", -.28, .28, -.58 * snap);
        bend("upperArmR", .35, -.17, .56 * snap);
      }
      if (state === "throw" && t > 0) {
        bend("torso", .20 * snap, .58 * snap);
        bend("upperArmR", -2.29 * snap, -.20, .21);
        bend("lowerArmR", -.75 * (1 - snap));
      }
      if (state === "dash" && actor.dash > 0) {
        bend("pelvis", .34, -.24);
        bend("torso", .38, -.22);
        bend("head", -.31);
        bend("upperArmR", .69, -.12, .42);
      }
      if (actor.held && state !== "throw") {
        bend("upperArmR", -.65, .04, .20);
        bend("lowerArmR", -.81);
      }
      if (actor.hurt > 0) {
        const hit = clamp(actor.hurt * 4.2, 0, 1);
        if (upper) { upper.rotation.x -= hit * .29; upper.rotation.z += hit * .16; }
        if (neck) neck.rotation.x -= hit * .22;
      }
      const fall = actor.dead ? Math.min(1, actor.deadTime / .48) : 0;
      const swept = fall * fall * (3 - 2 * fall);
      group.rotation.x = -Math.PI / 2 * swept;
      group.position.y += .13 * swept;
      if (fall > 0) {
        bend("head", -.45 * (1 - fall), .21, .28);
        bend("upperArmL", -.59 * fall, 0, -.76 * fall);
        bend("upperArmR", .27 * fall, 0, .7 * fall);
        bend("thighR", -.32 * fall);
      }
      if (actor.windup > 0 && !actor.dead) {
        const tell = actor.tell || "!";
        if (render.marked?.userData.tell !== tell) {
          if (render.marked) {
            this.scene.remove(render.marked);
            render.marked.material.map.dispose();
            render.marked.material.dispose();
          }
          const ink = tell === "Rush" ? "#b8e8fd" : tell === "Heavy" ? "#ffd5a1" : "#fbd7ee";
          render.marked = this.sign(tell, ink, "#482832", 158, 67);
          render.marked.userData.tell = tell;
          render.marked.scale.set(.54, .205, 1);
          this.scene.add(render.marked);
        }
        render.marked.visible = true;
        render.marked.position.copy(group.position);
        render.marked.position.y += (render.rig?.height || (type === "child" ? 1.45 : 1.78)) + .27;
      } else if (render.marked) render.marked.visible = false;
    }

    syncActors(game, dt) {
      const entries = [["child", game.player, true], ...game.robbers.map(actor => [String(actor.id), actor, false])];
      for (const [key, actor, player] of entries) {
        const type = player ? "child" : actor.type;
        const model = actor.model || type;
        let rendered = this.actorMeshes.get(key);
        if (!rendered || rendered.model !== model) {
          if (rendered) {
            this.scene.remove(rendered.group, rendered.shadow);
            rendered.shadow.geometry.dispose();
            rendered.shadow.material.dispose();
            for (const label of [rendered.marked, rendered.carrierMark]) {
              if (!label) continue;
              this.scene.remove(label);
              label.material.map.dispose();
              label.material.dispose();
            }
          }
          rendered = this.rig(type, model);
          rendered.model = model;
          this.actorMeshes.set(key, rendered);
        }
        const point = world(actor.x, actor.y, this.level(actor.x, actor.y));
        rendered.group.visible = actor.state !== "escaped" && (player || game.status !== "exploring");
        rendered.shadow.visible = rendered.group.visible;
        rendered.group.position.copy(point);
        rendered.shadow.position.copy(point);
        rendered.shadow.position.y += .031;
        const heading = Math.PI / 2 - actor.facing;
        const difference = Math.atan2(Math.sin(heading - rendered.rotation), Math.cos(heading - rendered.rotation));
        rendered.rotation += difference * ease(dt, actor.actionTime || actor.windup ? 28 : 17);
        rendered.group.rotation.set(0, rendered.rotation, 0, "YXZ");
        this.pose(rendered, actor, player, dt);
        if (actor.loot && !actor.dead && rendered.group.visible) {
          if (!rendered.carrierMark) {
            rendered.carrierMark = this.sign("LOOT", "#fff2dc", "#854521", 136, 62);
            rendered.carrierMark.scale.set(.46, .20, 1);
            this.scene.add(rendered.carrierMark);
          }
          rendered.carrierMark.visible = true;
          rendered.carrierMark.position.copy(point);
          rendered.carrierMark.position.y += (rendered.rig?.height || 1.75) + .23;
        } else if (rendered.carrierMark) rendered.carrierMark.visible = false;
      }
    }

    makeProp(kind) {
      const group = new THREE.Group();
      const material = this.material(collectible[kind] || "#c69c52");
      const dark = this.material("black");
      if (kind === "pan") {
        this.shape(new THREE.CylinderGeometry(.18, .135, .064, 20, 1, true), material, 0, .045, 0, group);
        this.shape(new THREE.CylinderGeometry(.15, .15, .021, 18), dark, 0, .025, 0, group);
        const grip = new THREE.Mesh(this.boxGeometry, dark);
        grip.scale.set(.28, .034, .044);
        grip.position.set(.24, .064, 0);
        group.add(grip);
      } else if (kind === "vase") {
        const profile = [[0,0], [.11,0], [.15,.14], [.115,.28], [.057,.36], [.075,.39]];
        this.shape(new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), 24), material, 0, 0, 0, group);
      } else if (kind === "mug") {
        this.shape(new THREE.CylinderGeometry(.083, .068, .14, 18, 1, true), material, 0, .09, 0, group);
        this.shape(new THREE.TorusGeometry(.051, .013, 8, 18), material, .09, .097, 0, group);
      } else if (kind === "plant") {
        this.shape(new THREE.CylinderGeometry(.143, .098, .19, 17), material, 0, .095, 0, group);
        for (let leaf = 0; leaf < 7; leaf++) {
          const angle = leaf * 2.39;
          const blade = this.shape(new THREE.SphereGeometry(.11, 10, 7), this.material("#65784b"), Math.sin(angle) * .094, .26 + (leaf % 3) * .036, Math.cos(angle) * .094, group);
          blade.scale.set(.55, 1.8, .42);
          blade.rotation.z = Math.sin(angle) * .6;
        }
      } else if (kind === "lamp") {
        this.shape(new THREE.CylinderGeometry(.065, .13, .165, 18, 1, true), material, 0, .255, 0, group);
        this.shape(new THREE.CylinderGeometry(.023, .024, .25, 10), dark, 0, .124, 0, group);
        this.shape(new THREE.CylinderGeometry(.093, .11, .028, 16), dark, 0, .024, 0, group);
      } else {
        const body = this.shape(this.boxGeometry, material, 0, .12, 0, group);
        body.scale.set(.34, .215, .235);
        const grip = this.shape(this.boxGeometry, dark, 0, .253, 0, group);
        grip.scale.set(.19, .045, .064);
      }
      this.scene.add(group);
      return group;
    }

    syncItems(game) {
      const nearby = game.nearbyObject;
      const heldRig = this.actorMeshes.get("child");
      for (const item of game.objects) {
        if (!this.worldItems.has(item.id)) this.worldItems.set(item.id, this.makeProp(item.kind));
        const prop = this.worldItems.get(item.id);
        let elevation = this.level(item.x, item.y);
        if (item.state === "flying") elevation = item.flightZ ?? elevation + 1.15;
        prop.visible = item.state !== "broken";
        prop.position.copy(world(item.x, item.y, elevation + .034));
        if (item.state === "held") {
          const hand = heldRig?.joints.lowerArmR;
          if (hand) {
            prop.position.fromArray(heldRig.rig?.grip || [0, -.16, 0]);
            hand.localToWorld(prop.position);
          } else prop.position.y += 1.13;
          prop.rotation.set(.15, heldRig?.rotation || 0, .3);
        } else if (item.state === "flying") {
          prop.rotation.x += .27;
          prop.rotation.z += .093;
        } else {
          prop.rotation.set(0, item.x * .018, 0);
        }
      }
      for (const room of game.rooms) {
        const loot = room.loot;
        const id = "loot-" + room.id;
        if (!this.worldItems.has(id)) {
          const caseMesh = this.makeProp("case");
          const ring = this.shape(new THREE.RingGeometry(.25, .28, 22),
            new THREE.MeshBasicMaterial({ color: 0xffce84, side: THREE.DoubleSide }), 0, .017, 0, caseMesh);
          ring.rotation.x = -Math.PI / 2;
          this.worldItems.set(id, caseMesh);
        }
        const group = this.worldItems.get(id);
        const carrier = loot.state === "held" ? game.player :
          game.robbers.find(actor => actor.loot && (actor.lootRoomId || actor.roomId) === room.id);
        const pos = carrier || loot;
        group.visible = ["stashed", "carried", "dropped", "held"].includes(loot.state);
        group.position.copy(world(pos.x, pos.y, this.level(pos.x, pos.y) + (carrier ? .78 : .045)));
        group.rotation.set(0, carrier ? Math.PI / 2 - carrier.facing : .25, carrier ? -.24 : 0);
        if (carrier) group.position.x += .27;
      }
      if (!this.pickupRing) {
        this.pickupRing = new THREE.Mesh(new THREE.RingGeometry(.22, .245, 30), new THREE.MeshBasicMaterial({ color: 0xffdf93, transparent: true, opacity: .76, side: THREE.DoubleSide }));
        this.pickupRing.rotation.x = -Math.PI / 2;
        this.scene.add(this.pickupRing);
      }
      this.pickupRing.visible = Boolean(nearby && !game.player.held);
      if (nearby) this.pickupRing.position.copy(world(nearby.x, nearby.y, this.level(nearby.x, nearby.y) + .04));
      for (const { exit, halo, sign } of this.labels) {
        const active = game.rooms.some(room => room.exit === exit && room.loot.state === "carried");
        halo.power = active ? 19 : 4.5;
        halo.color = active ? 0xffae65 : 0x8bca9b;
        sign.material.color.setHex(active ? 0xffc880 : 0xffffff);
      }
    }

    syncMission(game, time) {
      const { safe, breaker } = game.mission;
      if (!this.safeMarker) {
        const structure = new THREE.Group();
        const makeBox = (x, y, z, sx, sy, sz, material) => {
          const part = this.shape(this.boxGeometry, this.material(material), x, y, z, structure);
          part.scale.set(sx, sy, sz);
        };
        makeBox(0, .24, 0, .56, .48, .43, "iron");
        makeBox(0, .24, -.22, .46, .38, .045, "brass");
        makeBox(0, .24, -.25, .36, .30, .024, "black");
        const handle = this.shape(new THREE.TorusGeometry(.074, .012, 8, 16), this.material("brass"), 0, .25, -.28, structure);
        handle.rotation.y = Math.PI;
        const glow = this.shape(new THREE.RingGeometry(.35, .39, 36),
          new THREE.MeshBasicMaterial({ color: 0xabe7b5, side: THREE.DoubleSide }), 0, .028, 0, structure);
        glow.rotation.x = -Math.PI / 2;
        const plate = this.sign("KITCHEN SAFE", "#e5f5d8", "#224b37", 220, 67);
        plate.position.y = .68;
        plate.scale.set(.88, .24, 1);
        structure.add(plate);
        this.scene.add(structure);
        this.safeMarker = { structure, glow };
      }
      this.safeMarker.structure.position.copy(world(safe.x, safe.y, this.level(safe.x, safe.y)));
      this.safeMarker.glow.material.color.setHex(safe.locked ? 0xff9c78 : 0xabe7b5);

      if (breaker && !this.breakerMarker) {
        const root = new THREE.Group();
        const box = this.shape(this.boxGeometry, this.material("iron"), 0, .42, 0, root);
        box.scale.set(.44, .69, .19);
        const light = this.shape(new THREE.SphereGeometry(.041, 9, 8),
          new THREE.MeshBasicMaterial({color: 0xf19c6b}), 0, .55, -.105, root);
        const placard = this.sign("POWER", "#e7eeda", "#294153", 170, 67);
        placard.position.y = .92;
        placard.scale.set(.63, .22, 1);
        root.add(placard);
        this.scene.add(root);
        this.breakerMarker = { root, light };
      }
      if (this.breakerMarker) {
        this.breakerMarker.root.visible = Boolean(breaker);
        if (breaker) {
          this.breakerMarker.root.position.copy(world(breaker.x, breaker.y, this.level(breaker.x, breaker.y)));
          this.breakerMarker.light.material.color.setHex(breaker.active ? 0x9ddb96 : Math.sin(time * 6) > 0 ? 0xf19c6b : 0xc77555);
        }
      }
    }

    syncTraps(game, time) {
      const closest = game.nearbyTrap;
      for (const trap of game.traps) {
        let mesh = this.trapMeshes.get(trap.id);
        if (!mesh) {
          const root = new THREE.Group();
          root.position.copy(world(trap.x, trap.y, this.level(trap.x, trap.y) + .025));
          const color = trapColors[trap.kind];
          const shell = new THREE.MeshStandardMaterial({ color, roughness: .54 });
          const base = this.material("oak");
          this.shape(new THREE.CylinderGeometry(.185, .205, .08, 16), base, 0, .04, 0, root);
          if (trap.kind === "snow") {
            this.shape(new THREE.SphereGeometry(.128, 20, 13), shell, 0, .196, 0, root);
            this.shape(new THREE.IcosahedronGeometry(.036, 0), this.material("ivory"), 0, .315, 0, root);
          } else if (trap.kind === "decoy") {
            const toy = this.shape(new THREE.SphereGeometry(.12, 12, 8), shell, 0, .151, 0, root);
            toy.scale.set(.93, .69, 1.13);
            this.shape(new THREE.SphereGeometry(.076, 12, 8), shell, 0, .241, .074, root);
            this.shape(new THREE.SphereGeometry(.029, 10, 6), this.material("#c74f53"), 0, .223, .147, root);
            for (const side of [-1, 1]) {
              const antler = this.shape(new THREE.CylinderGeometry(.008, .014, .115, 7), this.material("brass"), side * .058, .328, .06, root);
              antler.rotation.z = -side * .39;
              const branch = this.shape(new THREE.CylinderGeometry(.008, .011, .055, 7), this.material("brass"), side * .072, .343, .078, root);
              branch.rotation.x = .67;
            }
          } else {
            const box = this.shape(this.boxGeometry, shell, 0, .162, 0, root);
            box.scale.set(.22, .17, .22);
            const ribbon = this.shape(this.boxGeometry, this.material("brass"), 0, .164, 0, root);
            ribbon.scale.set(.04, .175, .23);
          }
          const ring = this.shape(new THREE.RingGeometry(.27, .306, 32), new THREE.MeshBasicMaterial({
            color, side: THREE.DoubleSide, transparent: true, opacity: .4, depthWrite: false
          }), 0, .01, 0, root);
          ring.rotation.x = -Math.PI / 2;
          this.scene.add(root);
          mesh = { root, shell, ring };
          this.trapMeshes.set(trap.id, mesh);
        }
        const point = trap.runner || trap;
        mesh.root.visible = !trap.used || Boolean(trap.runner);
        mesh.root.position.copy(world(point.x, point.y, this.level(point.x, point.y) + .025 +
          (trap.runner ? Math.abs(Math.sin(time * 24)) * .065 : 0)));
        mesh.root.rotation.y = trap.runner ? Math.PI / 2 - trap.runner.angle : 0;
        mesh.shell.emissive.setHex(trap.armed ? trapColors[trap.kind] : 0);
        mesh.shell.emissiveIntensity = .2;
        mesh.ring.material.opacity = trap.armed ? .63 + .19 * Math.sin(time * 5) : closest?.id === trap.id ? .64 : .3;
      }
    }

    event(event) {
      if (event.actor === "robber" && (event.type === "punch" || event.type === "kick")) {
        const entity = this.game.robbers.find(actor => Math.hypot(actor.x - event.x, actor.y - event.y) < 1);
        const actor = entity && this.actorMeshes.get(String(entity.id));
        if (actor) actor.swing = { kind: event.kind === "follow-up" ? "follow-up" : event.type, time: .37 };
      }
      if (!["impact", "break", "loot", "save", "death", "trap-trigger", "handoff", "counter-hit"].includes(event.type)) return;
      const trigger = event.type === "trap-trigger" || event.type === "handoff";
      const point = world(event.x, event.y, (event.z ?? this.level(event.x, event.y)) + (trigger ? .38 : .95));
      const bright = event.type === "counter-hit" ? 0xa9e5ff : event.type === "trap-trigger" ? trapColors[event.kind] :
        event.type === "save" ? 0xa7de9c : event.type === "death" ? 0x974644 : 0xffd29a;
      for (let i = 0; i < (trigger ? 19 : event.type === "break" ? 9 : 4); i++) {
        const cube = new THREE.Mesh(this.boxGeometry, new THREE.MeshBasicMaterial({ color: bright, transparent: true, opacity: .78 }));
        cube.position.copy(point);
        cube.scale.setScalar(.021 + Math.random() * .029);
        this.scene.add(cube);
        this.effects.push({ cube, time: .32 + i * .025, dx: (Math.random() - .5) * 2.8, dy: 1.4 * Math.random(), dz: (Math.random() - .5) * 2.8 });
      }
    }

    updateEffects(dt) {
      this.effects = this.effects.filter(effect => {
        effect.time -= dt;
        if (effect.time <= 0) {
          this.scene.remove(effect.cube);
          effect.cube.material.dispose();
          return false;
        }
        const { cube } = effect;
        cube.position.x += effect.dx * dt;
        cube.position.y += effect.dy * dt;
        cube.position.z += effect.dz * dt;
        effect.dy -= dt * 4;
        cube.rotation.x += dt * 9;
        cube.material.opacity = Math.min(.9, effect.time * 3);
        return true;
      });
    }

    follow(dt, instant = false) {
      const player = this.game.player;
      const focus = world(player.x, player.y, this.level(player.x, player.y) + 1.19);
      const forward = new THREE.Vector3(Math.cos(this.yaw), 0, Math.sin(this.yaw));
      const shoulder = new THREE.Vector3(-forward.z, 0, forward.x);
      const lookAt = focus.clone().addScaledVector(forward, 1.25);
      lookAt.y += .03 + this.pitch * 3;
      const want = focus.clone().addScaledVector(forward, -2.78 + this.pitch * .64).addScaledVector(shoulder, .50);
      want.y += .67 - this.pitch * 1.38;
      const direction = want.clone().sub(focus);
      let distance = direction.length();
      const ray = new THREE.Ray(focus, direction.clone().normalize());
      const hit = new THREE.Vector3();
      for (const wall of this.cameraWalls) {
        if (ray.intersectBox(wall, hit)) distance = Math.min(distance, focus.distanceTo(hit) - .12);
      }
      const adjusted = ray.at(Math.max(.36, distance), new THREE.Vector3());
      const at = ground(adjusted);
      adjusted.y = Math.max(adjusted.y, this.level(at.x, at.y) + .52);
      if (instant || this.camera.position.distanceTo(focus) > 5) this.camera.position.copy(adjusted);
      else this.camera.position.lerp(adjusted, ease(dt, 16));
      this.camera.lookAt(lookAt);
    }

    updateLighting() {
      const player = this.game.player;
      const focus = world(player.x, player.y, this.level(player.x, player.y) + 1.3);
      const dark = this.game.mission.blackout &&
        (this.game.status === "playing" || this.game.status === "lost");
      this.light.intensity = dark ? .48 : 1.76;
      this.fill.intensity = dark ? .17 : .93;
      this.headlamp.intensity = dark ? 38 : 0;
      for (const bulb of this.bulbs || []) bulb.emissiveIntensity = dark ? .04 : .75;
      this.headlamp.position.copy(focus);
      this.headlamp.target.position.copy(focus);
      this.headlamp.target.position.x += Math.cos(this.yaw) * 3;
      this.headlamp.target.position.z += Math.sin(this.yaw) * 3;
      this.headlamp.target.position.y -= .45;
      const nearest = [...this.lamps].sort((a, b) => a.position.distanceToSquared(focus) - b.position.distanceToSquared(focus));
      this.lighting.forEach((light, i) => {
        const placement = nearest[i];
        if (!placement) { light.intensity = 0; return; }
        light.position.copy(placement.position);
        light.color.setHex(placement.color);
        light.intensity = placement.power * (dark ? .19 : 1);
        light.distance = placement.distance;
        light.decay = 2;
      });
    }

    draw(game, time) {
      const dt = clamp(time - this.lastTime, 0, .05);
      this.lastTime = time;
      if (game.wave !== this.stageWave || game.time < (this.previousGameTime || 0)) {
        this.stageWave = game.wave;
        this.yaw = game.player.facing;
        this.pitch = .02;
        this.syncActors(game, 1);
        this.follow(1, true);
      } else {
        this.syncActors(game, dt);
        this.follow(dt);
      }
      this.previousGameTime = game.time;
      this.syncItems(game);
      this.syncMission(game, time);
      this.syncTraps(game, time);
      this.updateEffects(dt);
      this.updateLighting();
      this.syncAssist?.(game, time);
      this.renderer.render(this.scene, this.camera);
    }
  }
  window.NightScene = NightScene;
})();
