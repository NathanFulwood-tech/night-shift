// Night Shift playtest assist layer.
// Adds in-world readability on top of the original NightScene:
//   - threat badges + floor rings on robbers (countdowns, carrying, attack tells), visible through walls
//   - off-screen edge arrows for urgent threats and the current objective
//   - an animated floor path + light beacon to the current objective
//   - distinct props and labels for mission gifts (a real silver star, album, clock...)
//   - gadget labels with key prompts and trigger-range rings
(() => {
  "use strict";
  if (!window.NightScene || !window.THREE) return;
  const P = NightScene.prototype;
  const S = .024;
  const world = (x, y, e = 0) => new THREE.Vector3((x - 480) * S, e, (y - 300) * S);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const GADGET_RANGE = { confetti: 45, snow: 54, decoy: 64 };
  const css = (hex) => "#" + hex.toString(16).padStart(6, "0");

  // ---------- helpers ----------
  function badge(scene, w = 300, h = 92) {
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false, fog: false, sizeAttenuation: false }));
    sprite.renderOrder = 20;
    sprite.userData = { canvas, texture, key: "" };
    scene.add(sprite);
    return sprite;
  }
  function paintBadge(sprite, text, sub, color, bg = "#141816e6") {
    const key = text + "|" + sub + "|" + color;
    if (sprite.userData.key === key) return;
    sprite.userData.key = key;
    const { canvas, texture } = sprite.userData;
    const ctx = canvas.getContext("2d");
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.font = "bold 30px system-ui, sans-serif";
    const subFont = "600 21px system-ui, sans-serif";
    let tw = ctx.measureText(text).width;
    ctx.font = subFont;
    tw = Math.max(tw, sub ? ctx.measureText(sub).width : 0);
    const bw = Math.min(w - 4, tw + 34);
    const x0 = (w - bw) / 2;
    const bh = sub ? h - 4 : 50;
    const y0 = sub ? 2 : (h - bh) / 2;
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.roundRect(x0, y0, bw, bh, 12); ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = color; ctx.stroke();
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.font = "bold 30px system-ui, sans-serif";
    ctx.fillText(text, w / 2, sub ? y0 + 30 : h / 2 + 1);
    if (sub) { ctx.font = subFont; ctx.fillStyle = "#f5f1e6"; ctx.fillText(sub, w / 2, y0 + 66); }
    texture.needsUpdate = true;
  }
  function floorRing(scene, inner, outer, color, xray = false) {
    const mesh = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 40),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: .8, depthWrite: false, depthTest: !xray }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.renderOrder = 15;
    scene.add(mesh);
    return mesh;
  }
  function starGeometry() {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? .07 : .17, a = Math.PI / 2 + i * Math.PI / 5;
      i ? shape.lineTo(Math.cos(a) * r, Math.sin(a) * r) : shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: .05, bevelEnabled: true, bevelThickness: .015, bevelSize: .012, bevelSegments: 2 });
    g.center();
    return g;
  }

  // ---------- gift props ----------
  const GIFT_STYLE = {
    "Silver star":        { icon: "★", color: 0xdfe6ee },
    "Family album":       { icon: "▤", color: 0xc8925a },
    "Brass mantel clock": { icon: "◷", color: 0xe0b45c },
    "Box of letters":     { icon: "✉", color: 0xf0e6d0 },
    "Gran’s music box":   { icon: "♪", color: 0xf09ab8 },
  };
  P.makeGiftProp = function (label) {
    const g = new THREE.Group();
    const style = GIFT_STYLE[label] || { color: 0xffce84 };
    const mat = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .45, ...extra });
    if (label === "Silver star") {
      const star = new THREE.Mesh(starGeometry(), mat(0xdfe6ee, { metalness: .85, roughness: .22, emissive: 0x8899aa, emissiveIntensity: .45 }));
      star.position.y = .28; g.add(star); g.userData.spin = star;
    } else if (label === "Family album") {
      const book = new THREE.Mesh(new THREE.BoxGeometry(.3, .07, .24), mat(0x7a3b2a));
      book.position.y = .06; g.add(book);
      const pages = new THREE.Mesh(new THREE.BoxGeometry(.28, .05, .22), mat(0xf2ead8));
      pages.position.set(.012, .06, 0); g.add(pages);
    } else if (label === "Brass mantel clock") {
      const body = new THREE.Mesh(new THREE.BoxGeometry(.22, .26, .1), mat(0x6b3d22));
      body.position.y = .14; g.add(body);
      const face = new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, .02, 20), mat(0xe8c56a, { metalness: .7 }));
      face.rotation.x = Math.PI / 2; face.position.set(0, .17, .06); g.add(face);
    } else if (label === "Box of letters") {
      const box = new THREE.Mesh(new THREE.BoxGeometry(.28, .14, .2), mat(0xe9ddc2));
      box.position.y = .08; g.add(box);
      const band = new THREE.Mesh(new THREE.BoxGeometry(.04, .145, .205), mat(0xb53a3a));
      band.position.y = .08; g.add(band);
    } else {
      const box = new THREE.Mesh(new THREE.BoxGeometry(.24, .16, .18), mat(style.color));
      box.position.y = .09; g.add(box);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(.25, .04, .19), mat(0xe8c56a, { metalness: .6 }));
      lid.position.y = .19; g.add(lid);
    }
    const glow = new THREE.PointLight(style.color, 2.2, 1.6, 2);
    glow.position.y = .4; g.add(glow);
    return g;
  };

  // ---------- path chevrons ----------
  P.ensurePath = function () {
    if (this.pathMesh) return;
    const shape = new THREE.Shape();
    shape.moveTo(0, .11); shape.lineTo(.1, -.02); shape.lineTo(.055, -.02); shape.lineTo(0, .04);
    shape.lineTo(-.055, -.02); shape.lineTo(-.1, -.02); shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: .85, depthWrite: false, side: THREE.DoubleSide });
    this.pathMesh = new THREE.InstancedMesh(geo, mat, 80);
    this.pathMesh.renderOrder = 12;
    this.pathMesh.frustumCulled = false;
    this.scene.add(this.pathMesh);
    this.pathDummy = new THREE.Object3D();
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: .22, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.beacon = new THREE.Mesh(new THREE.CylinderGeometry(.13, .2, 4.2, 18, 1, true), beamMat);
    this.beacon.renderOrder = 11;
    this.scene.add(this.beacon);
    this.beaconRing = floorRing(this.scene, .3, .36, 0xffd36b, true);
  };

  P.objectiveTarget = function (game) {
    const m = game.mission, p = game.player;
    if (!m || game.status !== "playing") return null;
    if (m.breaker && !m.breaker.active) return { pt: m.breaker, color: 0x7fc8ff, label: "Backup power", key: "C" };
    if (p.bag) return { pt: m.safe, color: 0x9be7a8, label: "Kitchen safe", key: "C bank" };
    const carriers = game.robbers.filter(r => r.loot && !r.dead && r.state !== "escaped")
      .sort((a, b) => dist(a, p) - dist(b, p));
    if (carriers[0]) return { pt: carriers[0], color: 0xff6b5b, label: "Stop " + carriers[0].name, key: "" };
    const loot = game.rooms.map(r => r.loot)
      .filter(l => m.targets.includes(l.roomId) && (l.state === "stashed" || l.state === "dropped"))
      .sort((a, b) => dist(a, p) - dist(b, p))[0];
    if (loot) return { pt: loot, color: 0xffd36b, label: loot.label, key: "C" };
    return null;
  };

  P.syncPath = function (game, time) {
    this.ensurePath();
    const target = this.objectiveTarget(game);
    const mesh = this.pathMesh;
    if (!target) { mesh.count = 0; this.beacon.visible = this.beaconRing.visible = false; this.assistTarget = null; return; }
    this.assistTarget = target;
    const p = game.player;
    const pts = [{ x: p.x, y: p.y }];
    let cur = { x: p.x, y: p.y, r: p.r || 8 };
    for (let i = 0; i < 10; i++) {
      const wp = game.routeTo(cur, target.pt, cur.r);
      pts.push({ x: wp.x, y: wp.y });
      if (wp === target.pt || dist(wp, target.pt) < 2) break;
      cur = { x: wp.x, y: wp.y, r: cur.r };
    }
    const spacing = 16; // game units between chevrons
    let offset = (time * 34) % spacing, n = 0;
    const d = this.pathDummy;
    for (let i = 0; i < pts.length - 1 && n < 80; i++) {
      const a = pts[i], b = pts[i + 1];
      const len = dist(a, b);
      if (len < .5) continue;
      for (let s = offset; s < len && n < 80; s += spacing) {
        if (i === 0 && s < 18) continue;          // keep clear of the player's feet
        const t = s / len, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
        if (i === pts.length - 2 && len - s < 14) break; // stop short of the target
        d.position.copy(world(x, y, this.level(x, y) + .035));
        d.rotation.set(0, Math.atan2(-(b.x - a.x), -(b.y - a.y)), 0);
        d.scale.setScalar(1.25);
        d.updateMatrix();
        mesh.setMatrixAt(n++, d.matrix);
      }
      offset = ((offset - len) % spacing + spacing) % spacing;
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.material.color.setHex(target.color);
    mesh.material.opacity = .62 + .2 * Math.sin(time * 4);
    const base = world(target.pt.x, target.pt.y, this.level(target.pt.x, target.pt.y));
    this.beacon.visible = this.beaconRing.visible = true;
    this.beacon.position.copy(base); this.beacon.position.y += 2.1;
    this.beacon.material.color.setHex(target.color);
    this.beacon.material.opacity = .16 + .08 * Math.sin(time * 3);
    this.beaconRing.position.copy(base); this.beaconRing.position.y += .05;
    this.beaconRing.material.color.setHex(target.color);
    this.beaconRing.scale.setScalar(1 + .15 * Math.sin(time * 5));
  };

  // ---------- robber threat badges ----------
  P.robberThreat = function (game, r) {
    if (r.dead || r.state === "escaped" || game.status !== "playing") return null;
    const room = game.rooms[r.id - 1];
    if (r.loot) {
      const lr = game.lootRoom(r);
      const vulnerable = r.stagger > 0 || r.distraction > 0 || r.slowed > 0;
      if (vulnerable) return { lvl: 3, color: "#7fe08f", text: "C · SNATCH IT!", sub: lr.loot.label, ring: 0x7fe08f };
      const wait = r.departAt ? r.departAt - game.waveTime : 0;
      return { lvl: 3, color: "#ff5b4d", text: wait > 0 ? "LEAVING IN " + Math.ceil(wait) + "s" : "⚠ ESCAPING",
        sub: lr.loot.label + " → " + lr.exit.name, ring: 0xff5b4d, flash: wait <= 0 };
    }
    if (r.windup > 0) return r.braced
      ? { lvl: 2, color: "#ffb347", text: "BRACED · S kick", sub: "or Space dodge", ring: 0xffb347, flash: true }
      : { lvl: 2, color: "#ffb347", text: "! SWINGING", sub: "X counter · Space dodge", ring: 0xffb347, flash: true };
    if (r.stagger > 0) return { lvl: 0, color: "#7fe08f", text: "STUNNED", sub: "", ring: 0x7fe08f };
    if (r.distraction > 0) return { lvl: 0, color: "#93e4ac", text: "DISTRACTED", sub: "", ring: null };
    if (game.mission?.targets.includes(room.id) && room.loot.state === "stashed" && Number.isFinite(r.search)) {
      if (r.search <= 0) return { lvl: 3, color: "#ff7a4d", text: "GRABBING!", sub: room.loot.label, ring: 0xff7a4d, flash: true };
      const urgent = r.search < 8;
      return { lvl: urgent ? 2 : 1, color: urgent ? "#ffb347" : "#e8d9a8", text: Math.ceil(r.search) + "s",
        sub: "after " + room.loot.label, ring: urgent ? 0xffb347 : null };
    }
    return null;
  };

  P.syncThreats = function (game, time) {
    this.threatViews = this.threatViews || new Map();
    const urgent = [];
    for (const r of game.robbers) {
      let v = this.threatViews.get(r.id);
      if (!v) { v = { badge: badge(this.scene), ring: floorRing(this.scene, .32, .4, 0xffffff, true) }; this.threatViews.set(r.id, v); }
      const rendered = this.actorMeshes.get(String(r.id));
      if (rendered?.carrierMark) rendered.carrierMark.visible = false; // replaced by our badge
      const t = this.robberThreat(game, r);
      const visible = Boolean(t) && rendered?.group.visible !== false;
      v.badge.visible = visible;
      v.ring.visible = visible && t.ring != null;
      if (!visible) continue;
      const base = world(r.x, r.y, this.level(r.x, r.y));
      paintBadge(v.badge, t.text, t.sub, t.color);
      const pulse = t.flash ? .85 + .15 * Math.sin(time * 14) : 1;
      v.badge.position.copy(base); v.badge.position.y += (rendered?.rig?.height || 1.75) + .42;
      v.badge.scale.set(.27 * pulse, .083 * pulse, 1);
      if (t.ring != null) {
        v.ring.position.copy(base); v.ring.position.y += .05;
        v.ring.material.color.setHex(t.ring);
        v.ring.material.opacity = t.flash ? .55 + .4 * Math.abs(Math.sin(time * 9)) : .75;
      }
      if (t.lvl >= 2) urgent.push({ pt: r, color: t.color, label: r.name.split(" ").pop() + " · " + t.text, y: 2.1 });
    }
    return urgent;
  };

  // ---------- gifts ----------
  P.syncGifts = function (game, time) {
    this.giftLabels = this.giftLabels || new Map();
    const m = game.mission;
    for (const room of game.rooms) {
      const group = this.worldItems.get("loot-" + room.id);
      if (!group) continue;
      const label = room.loot.label;
      if (group.userData.decoLabel !== label) {
        if (group.userData.deco) group.remove(group.userData.deco);
        group.userData.deco = null;
        group.userData.decoLabel = label;
        for (const child of group.children) if (child.geometry?.type !== "RingGeometry") child.visible = !label;
        if (label) { group.userData.deco = this.makeGiftProp(label); group.add(group.userData.deco); }
      }
      const spin = group.userData.deco?.userData.spin;
      if (spin) { spin.rotation.y = time * 1.6; spin.position.y = .28 + .04 * Math.sin(time * 3); }
      let tag = this.giftLabels.get(room.id);
      if (!tag) { tag = badge(this.scene, 320, 92); tag.material.depthTest = true; this.giftLabels.set(room.id, tag); }
      const show = game.status === "playing" && m?.targets.includes(room.id) && (room.loot.state === "stashed" || room.loot.state === "dropped");
      tag.visible = Boolean(show);
      if (!show) continue;
      const style = GIFT_STYLE[label] || { icon: "◆", color: 0xffce84 };
      const near = game.nearbyGift === room.loot;
      paintBadge(tag, style.icon + " " + label, near ? "Press C to pick up" : room.loot.state === "dropped" ? "Dropped! grab it" : "Bring to kitchen safe", css(style.color));
      tag.position.copy(world(room.loot.x, room.loot.y, this.level(room.loot.x, room.loot.y) + .95));
      tag.scale.set(.24, .069, 1);
    }
  };

  // ---------- gadgets ----------
  P.syncGadgets = function (game, time) {
    this.gadgetViews = this.gadgetViews || new Map();
    const p = game.player, near = game.nearbyTrap, remote = game.remoteTrap;
    const colors = { confetti: 0xff7c95, snow: 0x82d9ff, decoy: 0x93e4ac };
    const what = { confetti: "stuns", snow: "slows", decoy: "distracts" };
    for (const trap of game.traps) {
      let v = this.gadgetViews.get(trap.id);
      if (!v) {
        v = { tag: badge(this.scene, 340, 92), range: floorRing(this.scene, GADGET_RANGE[trap.kind] * S - .03, GADGET_RANGE[trap.kind] * S, colors[trap.kind]) };
        v.tag.material.depthTest = true;
        this.gadgetViews.set(trap.id, v);
      }
      const active = game.status === "playing" || game.status === "exploring";
      const close = dist(trap, p) < 95 && Math.abs(this.level(trap.x, trap.y) - this.level(p.x, p.y)) < .7;
      const show = active && !trap.used && (close || trap.armed);
      v.tag.visible = show;
      v.range.visible = show && (trap.armed || near === trap);
      if (!show) continue;
      const sub = trap.armed ? "ARMED · auto-fires · H fire now"
        : near === trap ? "V arm (auto) · H fire now"
        : remote === trap ? "H fire now · walk closer + V to arm" : what[trap.kind] + " robbers";
      paintBadge(v.tag, trap.name, sub, css(colors[trap.kind]));
      const base = world(trap.x, trap.y, this.level(trap.x, trap.y));
      v.tag.position.copy(base); v.tag.position.y += .78;
      v.tag.scale.set(.23, .062, 1);
      v.range.position.copy(base); v.range.position.y += .04;
      v.range.material.opacity = trap.armed ? .45 + .3 * Math.sin(time * 5) : .5;
    }
  };

  // ---------- off-screen edge markers (HTML) ----------
  P.syncEdges = function (game, markers) {
    if (!this.edgeLayer) {
      const layer = document.createElement("div");
      layer.id = "assist-edges";
      layer.style.cssText = "position:absolute;inset:0;pointer-events:none;z-index:3;overflow:hidden";
      this.canvas.parentElement.appendChild(layer);
      this.edgeLayer = layer;
      this.edgePool = [];
    }
    const rect = this.canvas.getBoundingClientRect();
    const W = rect.width, H = rect.height;
    const cam = this.camera;
    let used = 0;
    for (const mk of markers) {
      const v = world(mk.pt.x, mk.pt.y, this.level(mk.pt.x, mk.pt.y) + (mk.y || 1));
      const camSpace = v.clone().applyMatrix4(cam.matrixWorldInverse);
      const ndc = v.clone().project(cam);
      let x = ndc.x, y = ndc.y;
      const behind = camSpace.z > 0;
      if (behind) { x = -x; y = -y; }
      const onScreen = !behind && Math.abs(x) < .9 && Math.abs(y) < .85;
      if (onScreen && !mk.always) continue;
      let el = this.edgePool[used];
      if (!el) {
        el = document.createElement("div");
        el.style.cssText = "position:absolute;transform:translate(-50%,-50%);display:flex;align-items:center;gap:6px;font:700 12px/1.1 system-ui,sans-serif;white-space:nowrap;padding:5px 9px 5px 6px;border-radius:999px;background:#141816e8;border:2px solid;box-shadow:0 3px 10px #0008";
        el.innerHTML = '<span style="display:inline-block;width:0;height:0;border-left:7px solid transparent;border-right:7px solid transparent;border-bottom:12px solid currentColor"></span><b></b>';
        this.edgeLayer.appendChild(el);
        this.edgePool[used] = el;
      }
      used++;
      // clamp direction to the viewport edge
      const margin = 46;
      const cx = W / 2, cy = H / 2;
      let dx = x * cx, dy = -y * cy;
      if (behind && Math.abs(dx) < 1 && Math.abs(dy) < 1) dy = cy;
      const k = Math.min((cx - margin) / Math.max(1e-3, Math.abs(dx)), (cy - margin) / Math.max(1e-3, Math.abs(dy)));
      const px = cx + dx * Math.min(k, behind ? k : 1), py = cy + dy * Math.min(k, behind ? k : 1);
      el.style.left = Math.max(margin + 20, Math.min(W - margin - 20, px)) + "px";
      el.style.top = Math.max(margin - 10, Math.min(H - margin + 10, py)) + "px";
      const map = document.getElementById("map-canvas");
      if (map && map.offsetParent) {
        const m = map.getBoundingClientRect();
        const lx = parseFloat(el.style.left) + rect.left, ly = parseFloat(el.style.top) + rect.top;
        if (lx > m.left - 90 && lx < m.right + 10 && ly > m.top - 24) el.style.top = (m.top - rect.top - 26) + "px";
      }
      el.style.color = mk.color;
      el.style.borderColor = mk.color;
      el.firstChild.style.transform = "rotate(" + (Math.atan2(dy, dx) + Math.PI / 2) + "rad)";
      el.lastChild.textContent = mk.label;
      el.lastChild.style.color = "#f5f1e6";
      el.style.display = "flex";
      const half = el.offsetWidth / 2 + 8;
      el.style.left = Math.max(half, Math.min(W - half, parseFloat(el.style.left))) + "px";
    }
    for (let i = used; i < this.edgePool.length; i++) this.edgePool[i].style.display = "none";
  };

  P.syncAssist = function (game, time) {
    try {
      this.syncPath(game, time);
      const urgent = this.syncThreats(game, time);
      this.syncGifts(game, time);
      this.syncGadgets(game, time);
      const markers = [...urgent];
      if (this.assistTarget && !this.assistTarget.label.startsWith("Stop ")) {
        markers.unshift({ pt: this.assistTarget.pt, color: css(this.assistTarget.color), label: "▸ " + this.assistTarget.label, y: 1 });
      }
      this.syncEdges(game, game.status === "playing" ? markers : []);
    } catch (error) {
      if (!this.assistWarned) { this.assistWarned = true; console.warn("Assist layer error", error); }
    }
  };
})();
