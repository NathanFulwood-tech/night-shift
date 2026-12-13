(() => {
  'use strict';

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  function direction(from, to) {
    const x = to.x - from.x;
    const y = to.y - from.y;
    const length = Math.hypot(x, y);
    return length > 0.001 ? { x: x / length, y: y / length } : { x: 0, y: 0 };
  }

  function touchesWall(x, y, radius, wall) {
    const nearestX = clamp(x, wall.x, wall.x + wall.w);
    const nearestY = clamp(y, wall.y, wall.y + wall.h);
    return (x - nearestX) ** 2 + (y - nearestY) ** 2 < radius ** 2;
  }

  function segmentCrossesBox(from, to, box, margin = 0) {
    let start = 0;
    let end = 1;

    for (const [axis, size] of [['x', 'w'], ['y', 'h']]) {
      const lower = box[axis] - margin;
      const upper = box[axis] + box[size] + margin;
      const delta = to[axis] - from[axis];
      if (Math.abs(delta) < 0.0001) {
        if (from[axis] <= lower || from[axis] >= upper) return false;
        continue;
      }
      const a = (lower - from[axis]) / delta;
      const b = (upper - from[axis]) / delta;
      start = Math.max(start, Math.min(a, b));
      end = Math.min(end, Math.max(a, b));
      if (start > end) return false;
    }

    return true;
  }

  const WIDTH = 960;
  const HEIGHT = 600;
  const UPPER_FLOOR = 2.65;
  const BASEMENT_FLOOR = -2.65;
  const SPAWN = { x: 90, y: 305, facing: 0 };

  const STAIRS = [
    { id: 'upperstairs', roomId: 'upperhall', x: 410, y: 136, w: 90, h: 109,
      fromY: 245, toY: 136, fromZ: 0, toZ: UPPER_FLOOR, elevation: 0, name: 'Stairs upstairs' },
    { id: 'basementstairs', roomId: 'basement', x: 510, y: 361, w: 90, h: 99,
      fromY: 361, toY: 460, fromZ: 0, toZ: BASEMENT_FLOOR, elevation: 0, name: 'Stairs downstairs' }
  ];

  const ROOMS = [
    { id: 'kitchen', name: 'Kitchen', x: 44, y: 194, w: 256, h: 212, elevation: 0, color: '#77664e', rhythm: 0,
      spawn: [210, 260], loot: [238, 231], items: [['pan', 124, 332], ['mug', 250, 346]], trap: ['confetti', 149, 302], exit: 0 },
    { id: 'mainhall', name: 'Main hall', x: 300, y: 245, w: 360, h: 116, elevation: 0, color: '#78614f', rhythm: 1,
      spawn: [391, 325], loot: [620, 280], items: [['vase', 540, 326], ['plant', 615, 333]], trap: ['decoy', 448, 304], exit: 0 },
    { id: 'living', name: 'Living room', x: 660, y: 202, w: 256, h: 219, elevation: 0, color: '#656c53', rhythm: 4,
      spawn: [815, 263], loot: [852, 267], items: [['vase', 728, 327], ['lamp', 860, 350]], trap: ['snow', 841, 303], exit: 1 },
    { id: 'upperhall', name: 'Upstairs hall', x: 340, y: 48, w: 320, h: 88, elevation: UPPER_FLOOR, color: '#655d59', rhythm: 2,
      spawn: [399, 95], loot: [588, 84], items: [['mug', 471, 97], ['plant', 609, 109]], trap: ['snow', 500, 93], exit: 0 },
    { id: 'bedroom', name: 'Bedroom', x: 660, y: 48, w: 256, h: 130, elevation: UPPER_FLOOR, color: '#78675c', rhythm: 3,
      spawn: [788, 115], loot: [860, 119], items: [['lamp', 743, 75], ['vase', 823, 139]], trap: ['confetti', 759, 112], exit: 1 },
    { id: 'basement', name: 'Basement', x: 365, y: 460, w: 365, h: 96, elevation: BASEMENT_FLOOR, color: '#585e65', rhythm: 5,
      spawn: [625, 514], loot: [674, 507], items: [['toolbox', 462, 510], ['pan', 594, 533]], trap: ['decoy', 557, 496], exit: 1 }
  ];

  const EDGES = [
    { from: 'kitchen', to: 'mainhall', x: 300, y: 305 },
    { from: 'mainhall', to: 'living', x: 660, y: 305 },
    { from: 'mainhall', to: 'upperstairs', x: 455, y: 245 },
    { from: 'upperstairs', to: 'upperhall', x: 455, y: 136 },
    { from: 'upperhall', to: 'bedroom', x: 660, y: 90 },
    { from: 'mainhall', to: 'basementstairs', x: 555, y: 361 },
    { from: 'basementstairs', to: 'basement', x: 555, y: 460 }
  ];

  const EXITS = [
    { x: 60, y: 305, roomId: 'kitchen', name: 'West exit' },
    { x: 900, y: 305, roomId: 'living', name: 'East exit' }
  ];

  function horizontal(y, fromX, toX, base = 0, d = 2.63) {
    return { x: fromX, y: y - 4, w: toX - fromX, h: 8, base, d };
  }

  function vertical(x, fromY, toY, base = 0, d = 2.63) {
    return { x: x - 4, y: fromY, w: 8, h: toY - fromY, base, d };
  }

  const STAIR_WALLS = [
    { ...vertical(410, 136, 245, 0, 5.28), stairSide: 'upperstairs' },
    { ...vertical(500, 136, 245, 0, 5.28), stairSide: 'upperstairs' },
    { ...vertical(510, 361, 460, BASEMENT_FLOOR, 5.28), stairSide: 'basementstairs' },
    { ...vertical(600, 361, 460, BASEMENT_FLOOR, 5.28), stairSide: 'basementstairs' }
  ];

  const WALLS = [
    horizontal(194, 44, 300), horizontal(406, 44, 300),
    vertical(44, 194, 264), vertical(44, 346, 406), vertical(300, 194, 264), vertical(300, 346, 406),
    horizontal(245, 300, 410), horizontal(245, 500, 660),
    horizontal(361, 300, 510), horizontal(361, 600, 660),
    vertical(660, 202, 264), vertical(660, 346, 421), vertical(916, 202, 264), vertical(916, 346, 421),
    horizontal(202, 660, 916), horizontal(421, 660, 916),
    horizontal(48, 340, 916, UPPER_FLOOR), vertical(340, 48, 136, UPPER_FLOOR),
    horizontal(136, 340, 410, UPPER_FLOOR), horizontal(136, 500, 660, UPPER_FLOOR),
    vertical(660, 131, 178, UPPER_FLOOR), vertical(916, 48, 178, UPPER_FLOOR),
    horizontal(178, 660, 916, UPPER_FLOOR),
    horizontal(460, 365, 510, BASEMENT_FLOOR), horizontal(460, 600, 730, BASEMENT_FLOOR),
    vertical(365, 460, 556, BASEMENT_FLOOR), vertical(730, 460, 556, BASEMENT_FLOOR),
    horizontal(556, 365, 730, BASEMENT_FLOOR),
    ...STAIR_WALLS
  ];

  const GADGETS = {
    confetti: { name: 'Confetti popper', range: 45 },
    snow: { name: 'Magic snow globe', range: 54 },
    decoy: { name: 'Wind-up reindeer', range: 64 }
  };

  const FOOTPRINT = [...ROOMS, ...STAIRS];

  function pointInRect(x, y, rect) {
    return x >= rect.x && y >= rect.y && x <= rect.x + rect.w && y <= rect.y + rect.h;
  }

  function zoneAt(x, y) {
    return FOOTPRINT.find((zone) => pointInRect(x, y, zone)) || null;
  }

  function makeRoutes() {
    const routes = new Map();
    const search = (start, current, visited, path) => {
      routes.set(start + ':' + current, path);
      for (const edge of EDGES) {
        const next = edge.from === current ? edge.to : edge.to === current ? edge.from : null;
        if (next && !visited.has(next)) search(start, next, new Set([...visited, next]), [...path, edge]);
      }
    };
    for (const zone of FOOTPRINT) search(zone.id, zone.id, new Set([zone.id]), []);
    return routes;
  }

  const ROUTES = makeRoutes();

  const OBJECTS = {
    mug: { name: 'Ceramic mug', weight: 0.3, damage: 21, range: 297, speed: 460, r: 8, effect: 'quick', breakable: true },
    vase: { name: 'Tall vase', weight: 0.7, damage: 29, range: 257, speed: 411, r: 10, effect: 'stagger', breakable: true },
    lamp: { name: 'Desk lamp', weight: 1.4, damage: 31, range: 231, speed: 376, r: 10, effect: 'reusable', breakable: false },
    pan: { name: 'Cast-iron pan', weight: 2.2, damage: 40, range: 188, speed: 345, r: 10, effect: 'stagger', breakable: false },
    plant: { name: 'Potted fern', weight: 1.1, damage: 20, range: 208, speed: 378, r: 11, effect: 'slow', breakable: true },
    toolbox: { name: 'Toolbox', weight: 3.2, damage: 49, range: 156, speed: 316, r: 11, effect: 'stagger', breakable: false }
  };

  const ROBBERS = {
    runner: { name: 'Runner', hp: 41, r: 12, speed: 119, searchSpeed: 100, damage: 10, wind: 0.40, range: 34, engage: 80, recover: 1.18 },
    brute: { name: 'Brute', hp: 60, r: 15, speed: 89, searchSpeed: 85, damage: 18, wind: 0.72, range: 43, engage: 117, recover: 1.35 },
    prowler: { name: 'Prowler', hp: 49, r: 13, speed: 103, searchSpeed: 106, damage: 9, wind: 0.54, range: 37, engage: 90, recover: 1.18 }
  };

  const FIGHT_STYLES = {
    runner: [{ tell: 'Rush', lunge: 18 }, { tell: 'Feint', lunge: 21, sidestep: 19, windExtra: .13 }],
    brute: [{ tell: 'Heavy' }, { tell: 'Sweep', aim: .10, range: 4 }],
    prowler: [{ tell: 'Double', second: .41, followLunge: 8 }, { tell: 'Delayed', second: .60, followLunge: 17 }]
  };

  const MELEE = {
    punch: { damage: 18, range: 32, duration: 0.27, contact: 0.07, stagger: 0.22, limit: 1 },
    kick: { damage: 27, range: 47, duration: 0.48, contact: 0.12, stagger: 0.41, limit: 2 },
    'dash-strike': { damage: 24, range: 35, duration: 0.52, contact: 0.06, stagger: 0.48, limit: 1 }
  };

  const ROBBER_ORDERS = [
    ['runner', 'brute', 'prowler', 'prowler', 'runner', 'brute'],
    ['prowler', 'runner', 'brute', 'brute', 'prowler', 'runner'],
    ['brute', 'prowler', 'runner', 'runner', 'brute', 'prowler']
  ];

  function makeRoom(definition, wave) {
    const exitIndex = (definition.id === 'mainhall' || definition.id === 'upperhall') && wave === 2
      ? 1 - definition.exit
      : definition.exit;
    return {
      ...definition,
      type: definition.id,
      loot: { x: definition.loot[0], y: definition.loot[1], state: 'stashed' },
      exit: EXITS[exitIndex]
    };
  }

  class Game {
    constructor({ emit = () => {}, seed = 19 } = {}) {
      this.emit = emit;
      this.seed = seed;
      this.width = WIDTH;
      this.height = HEIGHT;
      this.bounds = { x: 36, y: 36, w: 888, h: 528 };
      this.walls = WALLS;
      this.stairs = STAIRS;
      this.stairWalls = STAIR_WALLS;
      this.portals = EDGES;
      this.colliders = WALLS;
      this.exits = EXITS;
      this.maxWaves = 3;
      this.reset();
    }

    reset(seed = this.seed) {
      this.seed = seed;
      this.time = 0;
      this.wave = 1;
      this.score = 0;
      this.paused = false;
      this.aim = null;
      this.lossReason = '';
      this.status = 'ready';
      this.player = {
        ...SPAWN, r: 12, hp: 100, maxHp: 100, held: null, hurt: 0,
        action: '', actionTime: 0, actionDuration: 0, strike: null, moving: false, dead: false, deadTime: 0, dash: 0,
        stepTime: 0, invulnerable: 0, moveX: 0, moveY: 0, dashX: 0, dashY: 0
      };
      this.prepareWave();
      this.message = 'Six rooms. Two exits. Secure every stash.';
    }

    prepareWave() {
      this.waveTime = 0;
      this.saved = 0;
      this.escaped = 0;
      this.chaseAlert = null;
      this.rooms = ROOMS.map((definition) => makeRoom(definition, this.wave));
      const typeOrder = ROBBER_ORDERS[(this.wave - 1 + Math.abs(this.seed - 19)) % ROBBER_ORDERS.length];
      const seenTypes = {};
      this.robbers = this.rooms.map((room, index) => {
        const type = typeOrder[index];
        const stats = ROBBERS[type];
        const waveBonus = (this.wave - 1) * 8;
        const style = FIGHT_STYLES[type][seenTypes[type] || 0];
        seenTypes[type] = (seenTypes[type] || 0) + 1;
        return {
          id: index + 1, roomId: room.id, x: room.spawn[0], y: room.spawn[1],
          r: stats.r, hp: stats.hp + waveBonus, maxHp: stats.hp + waveBonus,
          facing: index % 2 ? 0 : Math.PI, type, style, name: stats.name, state: 'search', loot: false,
          search: [12, 15, 15][this.wave - 1] + room.rhythm * (6.5 - (this.wave - 1) * .75),
          windup: 0, windDuration: 0, hurt: 0, stagger: 0, slowed: 0, dead: false, deadTime: 0, moving: false,
          recover: 0, lockedFacing: 0, stepTime: 0, braced: false, guardSpent: false, distraction: 0, decoy: null
        };
      });

      this.objects = this.rooms.flatMap((room) => room.items.map(([kind, x, y], index) => ({
        id: `${room.id}-${index + 1}`, kind, ...OBJECTS[kind],
        x, y, state: 'ground', vx: 0, vy: 0, remaining: 0
      })));
      this.traps = this.rooms.map(({ id: roomId, trap: [kind, x, y] }) => ({
        id: roomId + '-gadget', roomId, kind, name: GADGETS[kind].name, x, y, armed: false, used: false
      }));
      Object.assign(this.player, {
        ...SPAWN, held: null, action: '', actionTime: 0, strike: null, counterWindow: 0,
        moving: false, dash: 0, hurt: 0, invulnerable: 0, moveX: 0, moveY: 0
      });
    }

    start() {
      if (this.status === 'exploring') {
        Object.assign(this.player, { ...SPAWN, moving: false, moveX: 0, moveY: 0 });
        this.status = 'ready';
      }
      if (this.status === 'between') {
        this.wave += 1;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 28);
        this.prepareWave();
      } else if (this.status !== 'ready') {
        return;
      }

      this.status = 'playing';
      this.message = 'Watch the room timers. Walk up to a gadget and press V to arm it (it fires when a robber comes close), or press H to fire the nearest one now.';
      this.signal('wave', this.player, 'player', String(this.wave));
      const opening = ({2: 'bedroom', 3: 'basement'})[this.wave];
      if (opening) {
        const robber = this.robbers.find(candidate => candidate.roomId === opening);
        const room = this.lootRoom(robber);
        this.takeLoot(robber, room);
        this.alertChase(`${room.name} stash is already on the move. ${room.exit.name}!`, 'handoff-call', robber);
      }
    }

    explore() {
      if (this.status !== 'ready') return;
      this.status = 'exploring';
      this.message = 'Explore the house or arm gadgets. Choose Start wave when you are ready.';
    }

    roomAt(x, y) {
      return this.rooms.find((room) => pointInRect(x, y, room)) || null;
    }

    stairAt(x, y) {
      return this.stairs.find((stairs) => pointInRect(x, y, stairs)) || null;
    }

    elevationAt(x, y) {
      const stairs = this.stairAt(x, y);
      if (stairs) {
        const progress = (y - stairs.fromY) / (stairs.toY - stairs.fromY);
        return stairs.fromZ + progress * (stairs.toZ - stairs.fromZ);
      }
      return this.roomAt(x, y)?.elevation || 0;
    }

    elevationGap(a, b) {
      return Math.abs(this.elevationAt(a.x, a.y) - this.elevationAt(b.x, b.y));
    }

    routeTo(from, target, margin = from.r || 0) {
      if (this.clearLine(from, target, margin)) return target;
      const here = zoneAt(from.x, from.y);
      const there = zoneAt(target.x, target.y);
      if (!here || !there) return target;
      const waypoints = ROUTES.get(here.id + ':' + there.id) || [];
      return waypoints.findLast((point) => distance(from, point) > 1 && this.clearLine(from, point, margin)) ||
        waypoints.find((point) => distance(from, point) > 1) || target;
    }

    get threat() {
      const remaining = this.robbers.filter((robber) => !robber.dead && robber.state !== 'escaped');
      if (!remaining.length) return null;
      const robber = remaining.reduce((earliest, next) => {
        const rank = (candidate) => candidate.loot ? -10000 + distance(candidate, this.lootRoom(candidate).exit) : candidate.search;
        return rank(next) < rank(earliest) ? next : earliest;
      });
      return { robber, room: robber.loot ? this.lootRoom(robber) : this.rooms[robber.id - 1], seconds: robber.loot ? 0 : Math.max(0, robber.search) };
    }

    lootRoom(robber) {
      return this.rooms.find(room => room.id === (robber.lootRoomId || robber.roomId));
    }

    get nearbyObject() {
      return this.objects
        .filter((object) => object.state === 'ground' && distance(object, this.player) <= 46 &&
          this.elevationGap(object, this.player) < 0.85 &&
          this.clearLine(this.player, object))
        .sort((a, b) => distance(a, this.player) - distance(b, this.player))[0] || null;
    }

    get nearbyTrap() {
      return this.closestGadget(42);
    }

    get remoteTrap() {
      return this.closestGadget(130);
    }

    closestGadget(range) {
      return this.traps.filter((trap) => !trap.used && distance(trap, this.player) <= range &&
        this.elevationGap(trap, this.player) < 0.65 && this.clearLine(this.player, trap))
        .sort((a, b) => distance(a, this.player) - distance(b, this.player))[0] || null;
    }

    signal(type, position, actor, kind, target) {
      this.emit({ type, x: position.x, y: position.y, z: this.elevationAt(position.x, position.y), actor, kind, target });
    }

    clearLine(from, to, margin = 0) {
      if (this.colliders.some((wall) => segmentCrossesBox(from, to, wall, margin))) return false;
      const segments = Math.ceil(distance(from, to) / 12);
      for (let i = 1; i < segments; i++) {
        const t = i / segments;
        if (!zoneAt(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t)) return false;
      }
      return true;
    }

    free(x, y, radius) {
      if (this.colliders.some((wall) => touchesWall(x, y, radius, wall)) || !zoneAt(x, y)) return false;
      const corner = radius * Math.SQRT1_2;
      return [[radius, 0], [-radius, 0], [0, radius], [0, -radius],
        [corner, corner], [corner, -corner], [-corner, corner], [-corner, -corner]]
        .every(([dx, dy]) => zoneAt(x + dx, y + dy));
    }

    move(entity, dx, dy) {
      const oldX = entity.x;
      const oldY = entity.y;
      const newX = entity.x + dx;
      if (this.free(newX, entity.y, entity.r)) entity.x = newX;
      const newY = entity.y + dy;
      if (this.free(entity.x, newY, entity.r)) entity.y = newY;
      entity.moving = Math.abs(entity.x - oldX) + Math.abs(entity.y - oldY) > 0.01;
    }

    track(entity, target, speed, dt) {
      const length = distance(entity, target);
      if (length < 1) return;
      const along = direction(entity, target);
      const step = Math.min(speed * dt, length);
      entity.facing = Math.atan2(along.y, along.x);
      this.move(entity, along.x * step, along.y * step);
    }

    footstep(entity, dt, actor, interval) {
      entity.stepTime = Math.max(0, entity.stepTime - dt);
      if (entity.moving && !entity.stepTime) {
        entity.stepTime = interval;
        this.signal('step', entity, actor, entity.type || this.roomAt(entity.x, entity.y)?.type);
      }
    }

    action(kind, x, y) {
      const player = this.player;
      if (kind === 'trigger-trap') {
        if (this.status !== 'playing' || this.paused || player.dead) return false;
        const trap = this.remoteTrap;
        if (!trap) return false;
        this.activateGadget(trap, null, Number.isFinite(x) && Number.isFinite(y) ? Math.atan2(y - player.y, x - player.x) : player.facing);
        return true;
      }
      if (kind === 'trap') {
        if ((this.status !== 'playing' && this.status !== 'exploring') || this.paused || player.actionTime > 0 || player.dead) {
          return false;
        }
        const trap = this.nearbyTrap;
        if (!trap) return false;
        trap.armed = !trap.armed;
        this.message = trap.name + (trap.armed ? ' armed.' : ' disarmed.');
        this.signal(trap.armed ? 'trap-arm' : 'trap-disarm', trap, 'player', trap.kind);
        return true;
      }
      const dashStrike = kind === 'punch' && player.action === 'dash' && player.dash > 0;
      if (this.status !== 'playing' || this.paused || (player.actionTime > 0 && !dashStrike) || player.dead) return false;
      if (dashStrike) kind = 'dash-strike';

      if (kind === 'counter') {
        player.action = kind;
        player.actionDuration = player.actionTime = .60;
        player.counterWindow = .27;
        this.signal('counter-ready', player, 'player');
        return true;
      }

      if (kind === 'item' && !player.held) {
        const object = this.nearbyObject;
        if (!object) return false;
        object.state = 'held';
        player.held = object;
        this.message = `${object.name} ready to throw.`;
        this.signal('pickup', object, 'player', object.kind);
        return true;
      }

      const spec = MELEE[kind];
      if (!spec && kind !== 'dash' && kind !== 'item') return false;
      const explicitAim = Number.isFinite(x) && Number.isFinite(y) && distance(player, { x, y }) > 6;
      const aimDistance = kind === 'item' ? player.held.range + 24 : 100;
      const keyboardTarget = kind === 'dash' || explicitAim ? null : this.robbers
        .filter((robber) => !robber.dead && distance(player, robber) <= aimDistance && this.clearLine(player, robber) &&
          (kind === 'item' || this.elevationGap(player, robber) <= 0.95))
        .sort((a, b) => distance(player, a) - distance(player, b))[0];
      const target = keyboardTarget || (explicitAim ? { x, y } : null);

      if (kind === 'dash' && (player.moveX || player.moveY)) {
        player.facing = Math.atan2(player.moveY, player.moveX);
      } else if (target) {
        player.facing = Math.atan2(target.y - player.y, target.x - player.x);
      }
      const heading = { x: Math.cos(player.facing), y: Math.sin(player.facing) };

      if (kind === 'dash') {
        player.action = 'dash';
        player.actionDuration = player.actionTime = 0.72;
        player.dash = 0.17;
        player.invulnerable = Math.max(player.invulnerable, 0.19);
        player.dashX = heading.x;
        player.dashY = heading.y;
        this.signal('dash', player, 'player', kind);
        return true;
      }

      if (kind === 'item') {
        const object = player.held;
        player.held = null;
        player.action = 'throw';
        player.actionDuration = player.actionTime = 0.24 + object.weight * 0.045;
        const tossX = player.x + heading.x * (player.r + 4);
        const tossY = player.y + heading.y * (player.r + 4);
        const open = this.free(tossX, tossY, object.r);
        object.state = 'flying';
        object.x = open ? tossX : player.x;
        object.y = open ? tossY : player.y;
        object.vx = heading.x * object.speed;
        object.vy = heading.y * object.speed;
        object.remaining = object.range;
        object.flightZ = object.launchZ = this.elevationAt(player.x, player.y) + 1.05;
        const targetHeight = target ? this.elevationAt(target.x, target.y) : this.elevationAt(player.x, player.y);
        const throwLength = target ? Math.max(46, distance(object, target)) : object.range;
        object.flightSlope = (targetHeight + 1.05 - object.launchZ) / throwLength;
        this.signal('throw', object, 'player', object.kind);
        return true;
      }

      player.action = kind;
      player.actionDuration = player.actionTime = spec.duration;
      player.strike = { kind, heading, time: spec.contact };
      this.signal(dashStrike ? 'punch' : kind, player, 'player', kind);
      return true;
    }

    resolveStrike({ kind, heading }) {
      const player = this.player;
      const spec = MELEE[kind];
      const targets = this.robbers.filter((robber) => {
        if (robber.dead || distance(player, robber) > player.r + robber.r + spec.range) return false;
        if (this.elevationGap(player, robber) > 0.95 || !this.clearLine(player, robber)) return false;
        const toward = direction(player, robber);
        return heading.x * toward.x + heading.y * toward.y > (kind === 'kick' ? 0.56 : 0.44) ||
          distance(player, robber) < 8;
      }).sort((a, b) => distance(player, a) - distance(player, b)).slice(0, spec.limit);

      for (const robber of targets) {
        this.hurtRobber(robber, spec.damage, spec.stagger, kind);
        if (!robber.braced) {
          this.move(robber, heading.x * (kind === 'kick' ? 14 : 5), heading.y * (kind === 'kick' ? 14 : 5));
        }
      }
      if (!targets.length) this.signal('miss', player, 'player', kind);
    }

    hurtRobber(robber, damage, stagger, kind) {
      robber.hp = Math.max(0, robber.hp - damage);
      robber.hurt = 0.20;
      const holdsGuard = robber.braced && damage < 27 && robber.hp > 0;
      if (!holdsGuard) {
        robber.braced = false;
        robber.stagger = Math.max(robber.stagger, stagger);
        robber.windup = 0;
        robber.followUp = false;
        if (robber.state === 'attack') robber.state = robber.loot ? 'flee' : 'search';
      }
      this.signal('impact', robber, 'player', kind, 'robber');
      this.signal('hit', robber, 'robber', kind, 'robber');
      if (robber.hp !== 0) return;

      const room = this.rooms[robber.id - 1];
      const carried = robber.loot ? this.lootRoom(robber) : null;
      robber.state = 'defeated';
      robber.dead = true;
      robber.deadTime = 0;
      robber.moving = false;
      robber.loot = false;
      robber.lootRoomId = null;
      this.score += 100 + 20 * this.wave + (carried ? 40 : 0);
      this.message = carried ? `${carried.name} stash recovered.` : `${robber.name} stopped.`;
      this.signal('death', robber, 'robber', kind, 'robber');
      if (carried) this.saveLoot(carried, robber);
      if (room.loot.state === 'stashed') this.saveLoot(room, room.loot);

      if (this.saved !== this.rooms.length || this.robbers.some(candidate => !candidate.dead)) return;
      if (this.wave === this.maxWaves) {
        this.status = 'won';
        this.score += this.player.hp * 5;
        this.message = 'All valuables secured.';
        this.signal('win', this.player, 'player');
      } else {
        this.status = 'between';
        this.message = 'House clear. Take a breath before the next wave.';
        this.signal('wave', this.player, 'player', 'clear');
      }
    }

    saveLoot(room, position) {
      room.loot.state = 'saved';
      this.saved += 1;
      this.signal('save', position, 'player', room.id);
    }

    hurtPlayer(robber, damage) {
      if (this.player.invulnerable > 0 || this.player.dead) return;
      if (this.player.counterWindow > 0) {
        const player = this.player;
        player.counterWindow = 0;
        player.invulnerable = .24;
        player.action = 'counter-hit';
        player.actionDuration = player.actionTime = .35;
        player.facing = Math.atan2(robber.y - player.y, robber.x - player.x);
        this.hurtRobber(robber, 17, .88, 'counter');
        if (this.status === 'playing') this.message = 'Counter landed! The robber is staggered.';
        this.signal('counter-hit', robber, 'player');
        return;
      }
      this.player.hp = Math.max(0, this.player.hp - damage);
      this.player.hurt = 0.27;
      this.player.invulnerable = 0.36;
      this.signal('impact', this.player, 'robber', robber.type, 'player');
      this.signal('hit', this.player, 'player', robber.type, 'player');
      if (this.player.hp !== 0) return;
      this.player.dead = true;
      this.player.deadTime = 0;
      this.player.moving = false;
      this.signal('death', this.player, 'player', robber.type, 'player');
      this.lose('You were overwhelmed.');
    }

    lose(reason) {
      this.status = 'lost';
      this.lossReason = reason;
      this.message = reason;
      this.signal('lose', this.player, 'player');
    }

    updatePlayer(dt, input) {
      const player = this.player;
      player.invulnerable = Math.max(0, player.invulnerable - dt);
      player.counterWindow = Math.max(0, player.counterWindow - dt);
      const movement = direction({ x: 0, y: 0 }, { x: input.x || 0, y: input.y || 0 });
      player.moveX = movement.x;
      player.moveY = movement.y;

      if (player.dash > 0) {
        const pace = this.stairAt(player.x, player.y) ? 392 : 508;
        this.move(player, player.dashX * pace * dt, player.dashY * pace * dt);
        player.dash = Math.max(0, player.dash - dt);
      } else {
        const effort = player.counterWindow > 0 ? .62 : player.action === 'kick' && player.actionTime > 0.19 ? 0.69 : 1;
        const carry = player.held ? 1 - player.held.weight * 0.04 : 1;
        const stairs = this.stairAt(player.x, player.y);
        const incline = !stairs ? 1 : movement.y < 0 ? 0.77 : 0.91;
        const speed = 238 * effort * carry * incline;
        this.move(player, movement.x * speed * dt, movement.y * speed * dt);

        if (player.moving && player.actionTime === 0) {
          player.facing = Math.atan2(movement.y, movement.x);
        }
      }

      if (player.held) {
        player.held.x = player.x;
        player.held.y = player.y;
      }
      this.footstep(player, dt, 'player', player.dash ? 0.18 : 0.26);
    }

    landObject(object, target, missed) {
      this.signal('impact', object, 'player', object.kind, target);
      if (missed) this.signal('miss', object, 'player', object.kind);
      if (object.breakable) {
        object.state = 'broken';
        this.signal('break', object, 'player', object.kind, target);
      } else {
        object.state = 'ground';
      }
    }

    updateObject(object, dt) {
      if (object.state !== 'flying') return;
      const size = Math.min(object.remaining, object.speed * dt);
      const next = { x: object.x + object.vx / object.speed * size, y: object.y + object.vy / object.speed * size };
      if (!this.free(next.x, next.y, object.r) || !this.clearLine(object, next)) {
        this.landObject(object, 'wall', true);
        return;
      }

      const alongFlight = object.range - object.remaining + size;
      const progress = alongFlight / object.range;
      const nextZ = object.launchZ + object.flightSlope * alongFlight + 1.75 * progress * (1 - progress);
      if (nextZ < this.elevationAt(next.x, next.y) + 0.08) {
        this.landObject(object, 'floor', true);
        return;
      }

      const target = this.robbers.filter((robber) => {
        if (robber.dead || robber.state === 'escaped') return false;
        const vx = next.x - object.x;
        const vy = next.y - object.y;
        const along = clamp(((robber.x - object.x) * vx + (robber.y - object.y) * vy) /
          (size * size), 0, 1);
        const nearest = { x: object.x + (next.x - object.x) * along, y: object.y + (next.y - object.y) * along };
        const altitude = object.flightZ + (nextZ - object.flightZ) * along - this.elevationAt(robber.x, robber.y);
        return altitude >= 0.19 && altitude <= 1.85 && distance(robber, nearest) < robber.r + object.r;
      }).sort((a, b) => distance(a, object) - distance(b, object))[0];

      object.x = next.x;
      object.y = next.y;
      object.flightZ = nextZ;
      object.remaining -= size;
      if (target) {
        const stagger = object.effect === 'stagger' ? 0.59 : 0.29;
        if (object.effect === 'slow') target.slowed = 1.8;
        this.hurtRobber(target, object.damage, stagger, object.kind);
        if (object.breakable) {
          object.state = 'broken';
          this.signal('break', object, 'player', object.kind, 'robber');
        } else {
          object.state = 'ground';
        }
      } else if (object.remaining < 0.001) {
        this.landObject(object, 'floor', true);
      }
    }

    triggerTrap(robber) {
      const trap = this.traps.find((gadget) => gadget.armed && !gadget.used &&
        this.gadgetReaches(gadget, robber, GADGETS[gadget.kind].range));
      if (trap) this.activateGadget(trap, robber);
    }

    gadgetReaches(source, robber, radius) {
      return !robber.dead && robber.state !== 'escaped' && distance(source, robber) <= radius &&
        this.elevationGap(source, robber) < 0.72 && this.clearLine(source, robber);
    }

    activateGadget(trap, automaticTarget, aim) {
      trap.used = true;
      trap.armed = false;
      if (!automaticTarget && trap.kind === 'decoy') {
        trap.runner = { x: trap.x, y: trap.y, angle: aim, time: 3, r: 7, seen: new Set() };
      }
      const targets = automaticTarget ? [automaticTarget] : this.robbers.filter(robber =>
        this.gadgetReaches(trap, robber, trap.kind === 'snow' ? 130 : 107));
      for (const robber of targets) {
        if (trap.runner) trap.runner.seen.add(robber.id);
        this.applyGadget(trap, robber, trap.runner || trap);
      }
      this.message = trap.runner ? 'Wind-up reindeer loose! Use the distraction.' :
        targets.length ? `${trap.name} caught ${targets.length === 1 ? 'an intruder' : targets.length + ' intruders'}.` : `${trap.name} fired. No intruder was in range.`;
      this.signal('trap-trigger', trap, 'player', trap.kind);
    }

    applyGadget(trap, robber, decoy) {
      if (trap.kind === 'snow') {
        robber.slowed = Math.max(robber.slowed, 3.8);
      } else {
        robber.windup = 0;
        robber.followUp = false;
        robber.braced = false;
        robber.state = robber.loot ? 'flee' : 'search';
        if (trap.kind === 'confetti') {
          robber.stagger = Math.max(robber.stagger, 1.35);
        } else {
          robber.decoy = decoy;
          robber.distraction = 2.4;
        }
      }
    }

    updateGadgets(dt) {
      for (const trap of this.traps) {
        const runner = trap.runner;
        if (!runner) continue;
        runner.time -= dt;
        if (runner.time <= 0) {
          trap.runner = null;
          continue;
        }
        this.move(runner, Math.cos(runner.angle) * dt * 125, Math.sin(runner.angle) * dt * 125);
        for (const robber of this.robbers) {
          if (runner.seen.has(robber.id) || !this.gadgetReaches(runner, robber, 86)) continue;
          runner.seen.add(robber.id);
          this.applyGadget(trap, robber, runner);
        }
      }
    }

    updateHandoffs(dt) {
      for (const carrier of this.robbers) {
        if (carrier.dead || !carrier.loot) continue;
        const room = this.lootRoom(carrier);
        if (carrier.relay) {
          const { partner } = carrier.relay;
          carrier.relay.time -= dt;
          if (carrier.relay.time <= 0 || partner.dead || partner.loot) {
            if (partner.assist === carrier) partner.assist = null;
            carrier.relay = null;
          } else if (distance(carrier, partner) <= 43 && !carrier.stagger && !partner.stagger &&
            !carrier.distraction && !partner.distraction && this.clearLine(carrier, partner)) {
            this.completeHandoff(carrier, partner, room);
          }
          continue;
        }
        if (room.loot.relayTried || carrier.stagger || carrier.distraction ||
          !this.gadgetReaches(carrier, this.player, 147)) continue;
        const partner = this.robbers.filter(robber => robber !== carrier && !robber.loot && !robber.assist &&
          !robber.windup && !robber.stagger && !robber.distraction && this.gadgetReaches(carrier, robber, 208))
          .sort((a, b) => distance(a, carrier) - distance(b, carrier))[0];
        if (!partner) continue;
        room.loot.relayTried = true;
        carrier.relay = { partner, time: 1.95 };
        partner.assist = carrier;
        this.alertChase('Robbers are calling for a handoff!', 'handoff-call', carrier);
      }
    }

    alertChase(text, type, position) {
      this.chaseAlert = { text, until: this.time + 3.5 };
      this.signal(type, position, 'robber');
    }

    completeHandoff(carrier, receiver, room) {
      const oldExit = room.exit;
      room.exit = this.exits.find(exit => exit !== oldExit);
      carrier.loot = false;
      carrier.lootRoomId = null;
      carrier.relay = null;
      carrier.fakeout = { exit: oldExit, time: 2.25 };
      receiver.assist = null;
      receiver.fakeout = null;
      receiver.loot = true;
      receiver.lootRoomId = room.id;
      receiver.windup = 0;
      receiver.braced = false;
      receiver.state = 'flee';
      receiver.departAt = Math.max(receiver.departAt || 0, this.waveTime + 3);
      this.alertChase(`Loot switched hands! ${receiver.name} is heading for the ${room.exit.name.toLowerCase()}.`,
        'handoff', receiver);
    }

    takeLoot(robber, room) {
      robber.state = 'flee';
      robber.loot = true;
      robber.lootRoomId = room.id;
      room.loot.state = 'carried';
      this.message = `${room.name} loot taken. Intercept at the ${room.exit.name.toLowerCase()}.`;
      this.signal('loot', robber, 'robber', room.id);
    }

    updateRobber(robber, dt) {
      if (robber.dead || robber.state === 'escaped') return;
      const player = this.player;
      const stats = ROBBERS[robber.type];
      const room = this.rooms[robber.id - 1];
      const slope = 1 + (this.wave - 1) * 0.085;
      const gap = distance(robber, player);
      robber.moving = false;
      robber.recover = Math.max(0, robber.recover - dt);
      robber.stagger = Math.max(0, robber.stagger - dt);
      robber.slowed = Math.max(0, robber.slowed - dt);
      robber.distraction = Math.max(0, robber.distraction - dt);

      if (!robber.loot && room.loot.state === 'stashed') robber.search = Math.max(0, robber.search - dt);
      this.triggerTrap(robber);
      if (robber.stagger > 0) return;
      if (robber.distraction > 0 && robber.decoy) {
        if (distance(robber, robber.decoy) > 12) {
          this.track(robber, this.routeTo(robber, robber.decoy), stats.searchSpeed * 0.72, dt);
        }
        robber.facing = Math.atan2(robber.decoy.y - robber.y, robber.decoy.x - robber.x);
        this.footstep(robber, dt, 'robber', 0.47);
        return;
      }

      if (robber.assist?.dead || (robber.assist && !robber.assist.loot)) robber.assist = null;
      const meeting = robber.relay?.partner || robber.assist;
      if (meeting) {
        this.track(robber, this.routeTo(robber, meeting), stats.speed * .92 * (robber.slowed > 0 ? .56 : 1), dt);
        this.footstep(robber, dt, 'robber', .32);
        return;
      }
      if (robber.fakeout) {
        robber.fakeout.time -= dt;
        this.track(robber, this.routeTo(robber, robber.fakeout.exit), stats.speed * .9 * (robber.slowed > 0 ? .56 : 1), dt);
        this.footstep(robber, dt, 'robber', .34);
        if (robber.fakeout.time <= 0 || distance(robber, robber.fakeout.exit) < 14) robber.fakeout = null;
        return;
      }

      if (robber.windup > 0) {
        robber.windup = Math.max(0, robber.windup - dt);
        if (robber.windup === 0) this.robberStrike(robber, stats, slope);
        return;
      }

      const inSight = gap < stats.engage + 24 && this.clearLine(robber, player, 2);
      const startAttackAt = stats.range + player.r + (robber.type === 'runner' ? 11 : -7);
      const wantsAttack = !robber.loot || robber.type === 'brute';
      if (wantsAttack && inSight && gap < startAttackAt && this.elevationGap(robber, player) <= 0.95 &&
        robber.recover === 0) {
        if (robber.style.sidestep) {
          const approach = direction(robber, player);
          const side = robber.id % 2 ? 1 : -1;
          this.move(robber, -approach.y * robber.style.sidestep * side, approach.x * robber.style.sidestep * side);
        }
        robber.facing = robber.lockedFacing = Math.atan2(player.y - robber.y, player.x - robber.x);
        robber.windDuration = robber.windup = (stats.wind + (robber.style.windExtra || 0)) / slope;
        robber.tell = robber.style.tell;
        robber.braced = this.wave >= 2 && robber.type === 'brute' && !robber.guardSpent;
        if (robber.braced) {
          robber.guardSpent = true;
          this.message = 'Brute bracing. Dodge or interrupt with a kick or heavy throw.';
        }
        robber.state = 'attack';
        this.signal('windup', robber, 'robber', robber.type, 'player');
        return;
      }

      const slowdown = robber.slowed > 0 ? 0.56 : 1;
      const onStairs = !!this.stairAt(robber.x, robber.y);
      const pace = slowdown * (onStairs ? 0.84 : 1);
      if (robber.loot) {
        const stolen = this.lootRoom(robber);
        robber.state = 'flee';
        this.track(robber, this.routeTo(robber, stolen.exit), stats.speed * slope * pace, dt);
        if (distance(robber, stolen.exit) < 13) {
          robber.state = 'escaped';
          robber.loot = false;
          robber.lootRoomId = null;
          stolen.loot.state = 'escaped';
          this.escaped += 1;
          this.signal('escape', stolen.exit, 'robber', stolen.id);
          this.lose(`${robber.name} escaped with the ${stolen.name.toLowerCase()} stash.`);
        }
      } else if (room.loot.state === 'stashed' && robber.search <= 0) {
        const reach = distance(robber, room.loot);
        if (reach < 16) {
          this.takeLoot(robber, room);
        } else {
          this.track(robber, this.routeTo(robber, room.loot), stats.searchSpeed * slope * pace, dt);
        }
      } else if (inSight && gap < stats.engage && gap > startAttackAt - 3 &&
        this.roomAt(player.x, player.y)?.id === room.id) {
        this.track(robber, this.routeTo(robber, player), stats.searchSpeed * slope * pace, dt);
      } else {
        const drift = Math.sin((this.waveTime + robber.id * 2) * 0.65);
        const patrol = { x: room.spawn[0] + 24 * drift, y: room.spawn[1] + 13 * drift };
        const target = this.routeTo(robber, patrol);
        if (distance(robber, target) > 7 && !(inSight && gap < startAttackAt + 4)) {
          this.track(robber, target, stats.searchSpeed * 0.38 * slowdown, dt);
        }
      }

      this.footstep(robber, dt, 'robber', robber.loot ? 0.3 : 0.56);
    }

    robberStrike(robber, stats, slope) {
      const player = this.player;
      const followUp = robber.followUp;
      const toward = { x: Math.cos(robber.lockedFacing), y: Math.sin(robber.lockedFacing) };
      const lunge = followUp ? robber.style.followLunge : robber.style.lunge;
      if (lunge) this.move(robber, toward.x * lunge, toward.y * lunge);
      robber.braced = false;
      robber.followUp = false;
      robber.state = robber.loot ? 'flee' : 'search';
      robber.recover = stats.recover / slope;
      const gap = distance(robber, player);
      const heading = direction(robber, player);
      const aimed = toward.x * heading.x + toward.y * heading.y;
      const hit = gap < stats.range + player.r + (robber.style.range || 0) && (aimed > (robber.style.aim ?? .45) || gap < 8) &&
        this.elevationGap(robber, player) <= .95 && this.clearLine(robber, player);
      this.signal(robber.type === 'brute' ? 'kick' : 'punch', robber, 'robber', followUp ? 'follow-up' : robber.type);
      if (hit) this.hurtPlayer(robber, stats.damage + (followUp ? 4 : 0) + (this.wave - 1) * 3);
      if (!hit || player.dash > 0) this.signal('miss', robber, 'robber', robber.type);
      if (robber.style.second && !followUp && !robber.dead && !robber.stagger && !player.dead &&
        gap <= 67 && this.clearLine(robber, player)) {
        robber.followUp = true;
        robber.tell = 'Again';
        robber.state = 'attack';
        robber.facing = robber.lockedFacing = Math.atan2(player.y - robber.y, player.x - robber.x);
        robber.windup = robber.windDuration = robber.style.second;
        this.signal('windup', robber, 'robber', 'follow-up', 'player');
      }
    }

    step(dt, input = {}) {
      if (this.paused || !Number.isFinite(dt) || dt <= 0) return;
      let remaining = Math.min(dt, 0.2);
      while (remaining > 0.00001) {
        const tick = Math.min(remaining, 1 / 60);
        this.update(tick, input);
        remaining -= tick;
      }
    }

    update(dt, input) {
      this.time += dt;
      const player = this.player;
      player.hurt = Math.max(0, player.hurt - dt);
      player.actionTime = Math.max(0, player.actionTime - dt);
      if (player.actionTime === 0) player.action = '';
      if (player.dead) player.deadTime += dt;
      for (const robber of this.robbers) {
        robber.hurt = Math.max(0, robber.hurt - dt);
        if (robber.dead) robber.deadTime += dt;
      }
      if (this.status === 'exploring') {
        this.updatePlayer(dt, input);
        return;
      }
      if (this.status !== 'playing') {
        player.moving = false;
        for (const robber of this.robbers) robber.moving = false;
        return;
      }

      this.waveTime += dt;
      this.updatePlayer(dt, input);
      if (player.strike) {
        player.strike.time -= dt;
        if (player.strike.time <= 0) {
          this.resolveStrike(player.strike);
          player.strike = null;
          if (this.status !== 'playing') return;
        }
      }
      for (const object of this.objects) {
        this.updateObject(object, dt);
        if (this.status !== 'playing') return;
      }
      this.updateGadgets(dt);
      this.updateHandoffs(dt);
      for (const robber of this.robbers) {
        this.updateRobber(robber, dt);
        if (this.status !== 'playing') return;
      }
    }
  }

  window.Game = Game;
})();
