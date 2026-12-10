(() => {
  'use strict';

  const WIDTH = 960;
  const HEIGHT = 600;
  const TAU = Math.PI * 2;
  const roomColors = {
    kitchen: ['#59665b', '#3c493f', '#a4b19d'],
    study: ['#715140', '#4f382d', '#cb9b70'],
    lounge: ['#594759', '#42384c', '#bb9aca'],
    laundry: ['#535e68', '#3b4854', '#a3bad0'],
    foyer: ['#735f49', '#514535', '#e4b87b'],
    garage: ['#4d5a64', '#37434c', '#9eb7c4']
  };
  const avatarColors = {
    child: '#ffc05a',
    runner: '#51c8d7',
    brute: '#f37862',
    prowler: '#c3c374'
  };
  const propColors = {
    mug: '#f1d6a5', vase: '#74d2bd', lamp: '#f2c868',
    pan: '#c9ced5', plant: '#a3c984', toolbox: '#f5a685'
  };

  function randomGenerator(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function rounded(ctx, x, y, w, h, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }

  function ellipse(ctx, x, y, rx, ry, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    ctx.fill();
  }

  function line(ctx, x, y, endX, endY, color, width = 1) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(endX, endY);
    ctx.stroke();
  }

  function text(ctx, value, x, y, color, font, align = 'left') {
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.font = font;
    ctx.fillText(value, x, y);
  }

  function glow(ctx, x, y, radius, stops) {
    const fill = ctx.createRadialGradient(x, y, 0, x, y, radius);
    stops.forEach(([offset, color]) => fill.addColorStop(offset, color));
    ctx.fillStyle = fill;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  function box(ctx, x, y, width, height, fill, detail = 'rgba(255,237,210,.14)') {
    rounded(ctx, x - 4, y + 7, width + 12, height + 8, 5, 'rgba(6,8,11,.26)');
    rounded(ctx, x, y, width, height + 4, 4, '#28252a');
    const gradient = ctx.createLinearGradient(x, y, x + width, y + height);
    gradient.addColorStop(0, fill);
    gradient.addColorStop(1, '#34343a');
    rounded(ctx, x, y, width, height, 4, gradient);
    line(ctx, x + 5, y + 3, x + width - 5, y + 3, detail);
    line(ctx, x + 3, y + 5, x + 3, y + height - 5, detail);
  }

  function rug(ctx, x, y, w, h, fill, edge) {
    rounded(ctx, x + 2, y + 3, w + 4, h + 4, 5, 'rgba(16,17,20,.3)');
    rounded(ctx, x, y, w, h, 4, fill);
    ctx.strokeStyle = edge;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);
    for (let offset = 7; offset < w - 4; offset += 5) {
      line(ctx, x + offset, y - 2, x + offset, y + 5, edge);
      line(ctx, x + offset, y + h - 5, x + offset, y + h + 2, edge);
    }
    for (const side of [-1, 1]) {
      const center = x + w / 2 + side * w / 4;
      ctx.save();
      ctx.translate(center, y + h / 2);
      ctx.rotate(Math.PI / 4);
      ctx.strokeRect(-8, -8, 16, 16);
      ctx.strokeRect(-4, -4, 8, 8);
      ctx.restore();
    }
  }

  function green(ctx, x, y, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ellipse(ctx, 2, 6, 20, 15, 'rgba(12,16,17,.54)');
    ellipse(ctx, 0, 0, 12, 12, '#8b6755');
    ellipse(ctx, 0, 0, 9, 9, '#433930');
    const colors = ['#62725a', '#829065', '#718457', '#a1a372'];
    for (let i = 0; i < 9; i++) {
      ctx.rotate(2.4);
      ellipse(ctx, 7 + (i % 3) * 1.5, 0, 7, 3.4, colors[i % colors.length]);
      line(ctx, 1, 0, 11, 0, 'rgba(199,207,145,.38)', .65);
    }
    ctx.restore();
  }

  function floors(ctx, room, type, seed) {
    const {x, y, w, h} = room;
    const [light, dark] = roomColors[type] || roomColors.foyer;
    const rand = randomGenerator(seed);
    const tile = type === 'kitchen' || type === 'laundry' || type === 'garage';
    const bg = ctx.createLinearGradient(x, y, x + w, y + h);
    bg.addColorStop(0, light);
    bg.addColorStop(1, dark);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, h);
    if (tile) {
      const size = type === 'garage' ? 45 : 29;
      for (let row = 0; row * size < h; row++) {
        for (let column = 0; column * size < w; column++) {
          const sx = x + column * size;
          const sy = y + row * size;
          ctx.fillStyle = rand() < .45 ? 'rgba(218,221,208,.055)' : 'rgba(20,25,31,.087)';
          ctx.fillRect(sx, sy, size, size);
          ctx.strokeStyle = 'rgba(24,29,34,.3)';
          ctx.strokeRect(sx, sy, size, size);
          line(ctx, sx + 1, sy + 1, sx + size - 1, sy + 1, 'rgba(212,219,208,.11)');
        }
      }
    } else {
      for (let row = 0; row * 13 < h; row++) {
        let start = x - rand() * 64;
        const py = y + row * 13;
        while (start < x + w) {
          const tw = 44 + rand() * 87;
          ctx.fillStyle = rand() < .5 ? 'rgba(255,217,188,.052)' : 'rgba(14,16,23,.105)';
          ctx.fillRect(start, py, tw, 13);
          line(ctx, start, py, start + tw, py, 'rgba(31,25,28,.32)');
          line(ctx, start, py, start, py + 13, 'rgba(31,25,28,.44)');
          line(ctx, start + 2, py + 2, start + tw - 2, py + 2, 'rgba(221,184,147,.12)');
          for (let i = 0; i < 5; i++) {
            const gx = start + rand() * tw * .7;
            const gy = py + 3 + rand() * 9;
            line(ctx, gx, gy, Math.min(start + tw - 1, gx + rand() * tw / 2), gy + rand() * .4,
              rand() < .5 ? 'rgba(38,30,25,.18)' : 'rgba(242,183,128,.095)', .42);
          }
          start += tw;
        }
      }
    }
    for (let i = 0; i < 830; i++) {
      ctx.fillStyle = rand() < .5 ? 'rgba(14,19,24,.07)' : 'rgba(236,224,192,.08)';
      ctx.fillRect(x + rand() * w, y + rand() * h, .5 + rand() * 1.9, .5 + rand());
    }
    glow(ctx, x + w * .62, y + h * .33, w * .55, [
      [0, 'rgba(221,175,105,.20)'], [1, 'rgba(221,175,105,0)']
    ]);
    const edge = ctx.createLinearGradient(x, y, x, y + 34);
    edge.addColorStop(0, 'rgba(8,12,21,.38)');
    edge.addColorStop(1, 'rgba(8,12,21,0)');
    ctx.fillStyle = edge;
    ctx.fillRect(x, y, w, 34);
    ctx.restore();
  }

  function roomObjects(ctx, room, type) {
    const {x, y, w, h} = room;
    const lower = y > HEIGHT / 2;
    const fy = lower ? y + h - 40 : y + 7;
    const lx = x + 10;
    const rx = x + w - 48;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    if (type === 'kitchen') {
      box(ctx, lx, fy, 119, 27, '#898f83');
      for (const ox of [12, 69, 89]) {
        ellipse(ctx, lx + ox + 10, fy + 13, 8, 8, '#485352');
        ellipse(ctx, lx + ox + 10, fy + 13, 5, 5, '#242e30');
      }
      rounded(ctx, lx + 36, fy + 7, 24, 15, 3, '#a4a69d');
      rounded(ctx, lx + 39, fy + 9, 18, 11, 3, '#676f6c');
      line(ctx, lx + 48, fy + 3, lx + 48, fy + 12, '#ced3c7', 2);
      box(ctx, rx, fy, 37, 34, '#9ca8a1');
      line(ctx, rx + 26, fy + 7, rx + 26, fy + 25, '#c5cabd', 2);
      rug(ctx, lx, y + h - 42, 52, 25, '#493b33', '#877465');
    } else if (type === 'study') {
      box(ctx, lx, fy, 91, 28, '#a67a55');
      rounded(ctx, lx + 12, fy + 7, 16, 15, 1, '#c2ae87');
      for (let r = 0; r < 4; r++) {
        line(ctx, lx + 15, fy + 10 + r * 2, lx + 23, fy + 10 + r * 2, '#876f59');
      }
      rounded(ctx, lx + 49, fy + 7, 29, 15, 2, '#2a3539');
      rounded(ctx, lx + 52, fy + 8, 23, 10, 1, '#6b8480');
      box(ctx, rx - 17, fy, 53, 25, '#886648');
      for (let i = 0; i < 10; i++) {
        const colors = ['#85616d', '#bc9263', '#879077', '#526e67'];
        rounded(ctx, rx - 12 + i * 4.5, fy + 6 + (i % 2), 3.4, 12 + i % 4, 1, colors[i % 4]);
      }
      rug(ctx, x + w - 78, y + h - 35, 62, 26, '#503a3d', '#967466');
    } else if (type === 'lounge') {
      box(ctx, lx, fy, 105, 28, '#887b91');
      rounded(ctx, lx + 8, fy + 5, 89, 18, 4, '#787083');
      line(ctx, lx + 51, fy + 7, lx + 51, fy + 25, '#a594a2');
      rounded(ctx, lx + 15, fy + 8, 15, 12, 3, '#ab8d7d');
      rounded(ctx, lx + 74, fy + 8, 15, 12, 3, '#5e6d70');
      green(ctx, rx + 16, fy + 15, .91);
      rug(ctx, rx - 26, y + h - 38, 64, 27, '#584355', '#a5829c');
    } else if (type === 'laundry') {
      for (const offset of [0, 35]) {
        box(ctx, lx + offset, fy + 1, 31, 29, '#a7acad');
        ellipse(ctx, lx + offset + 16, fy + 17, 9, 9, '#34444d');
        ellipse(ctx, lx + offset + 17, fy + 16, 6, 6, '#687b85');
        ellipse(ctx, lx + offset + 11, fy + 6, 2, 1.5, '#c4c8be');
      }
      box(ctx, rx - 20, fy + 2, 57, 26, '#8a8270');
      for (let i = 0; i < 3; i++) {
        rounded(ctx, rx - 15 + i * 15, fy + 8, 13, 11, 3, ['#b59e8d', '#adc0b6', '#818cab'][i]);
      }
    } else if (type === 'garage') {
      box(ctx, lx, fy, 109, 28, '#6a7984');
      for (let i = 0; i < 8; i++) {
        rounded(ctx, lx + 7 + i * 12, fy + 6, 7, 10 + i % 3, 1, i % 2 ? '#747e83' : '#8c8270');
      }
      ellipse(ctx, rx + 19, fy + 15, 15, 15, '#292e39');
      ellipse(ctx, rx + 19, fy + 15, 10, 10, '#3e4451');
      ellipse(ctx, rx + 19, fy + 15, 5, 5, '#222d36');
      for (let i = 0; i < 7; i++) {
        line(ctx, x + w - 58 + i * 8, y + 19, x + w - 51 + i * 8, y + 11, '#9c8562', 3);
      }
    } else {
      box(ctx, lx, fy, 73, 25, '#a18165');
      for (const offset of [16, 42]) {
        rounded(ctx, lx + offset, fy + 7, 19, 12, 3, '#7e6253');
      }
      rug(ctx, x + w / 2 - 31, fy + 5, 62, 27, '#58443f', '#9d846c');
      green(ctx, rx + 17, fy + 12, .85);
    }
    ctx.restore();
  }

  function propSymbol(ctx, kind, color) {
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    switch (kind) {
      case 'mug':
        rounded(ctx, -4, -5, 8, 10, 2, color);
        ctx.beginPath(); ctx.arc(4, -1, 3.2, -1.6, 1.6); ctx.stroke();
        break;
      case 'vase':
        ellipse(ctx, 0, 2, 5, 5, color);
        rounded(ctx, -2.5, -6, 5, 7, 1, color);
        break;
      case 'lamp':
        ctx.beginPath();
        ctx.moveTo(-3, -6); ctx.lineTo(3, -6); ctx.lineTo(6, 1); ctx.lineTo(-6, 1); ctx.closePath();
        ctx.fill();
        line(ctx, 0, 0, 0, 6, color, 2);
        line(ctx, -3, 6, 3, 6, color, 1.5);
        break;
      case 'pan':
        ellipse(ctx, -1, -1, 5, 5, color);
        line(ctx, 2, 1, 7, 5, color, 2.3);
        break;
      case 'plant':
        rounded(ctx, -4, 1, 8, 5, 1, '#cf9b79');
        ellipse(ctx, -3, -2, 3, 4, color);
        ellipse(ctx, 2, -3, 3, 4, color);
        break;
      default:
        rounded(ctx, -6, -3, 12, 8, 1.5, color);
        ctx.strokeRect(-2.3, -5, 4.6, 3.4);
        line(ctx, -5, 0, 5, 0, '#5b4a42');
    }
  }

  function lootIcon(ctx, x, y, carried = false) {
    const fill = carried ? '#ffd275' : '#d4ad63';
    ctx.save();
    ctx.translate(x, y);
    ellipse(ctx, 1, 4, 9, 6, 'rgba(20,13,12,.38)');
    ctx.strokeStyle = '#493923';
    ctx.lineWidth = 2.7;
    ctx.strokeRect(-3, -8, 6, 5);
    rounded(ctx, -8, -6, 16, 12, 3, fill);
    line(ctx, -7, -2, 7, -2, '#8f673f');
    rounded(ctx, -1.6, -2.8, 3.2, 4, 1, '#f7e5b2');
    ctx.restore();
  }

  class GameArt {
    constructor() {
      this.board = document.createElement('canvas');
      this.board.width = WIDTH * 2;
      this.board.height = HEIGHT * 2;
      this.decorKey = '';
      this.images = {};
      this.particles = [];
      this.marks = [];
      this.lastVisualTime = 0;
      this.lastGameTime = 0;
      this.lastWave = 0;
      const sprites = window.GameArtSprites || {};
      for (const [key, url] of Object.entries(sprites)) {
        const image = new Image();
        image.src = url;
        this.images[key] = image;
      }
    }

    event(event) {
      if (!Number.isFinite(event.x) || !Number.isFinite(event.y)) return;
      if (event.type === 'hit' || event.type === 'death') {
        const defeat = event.type === 'death';
        const player = event.actor === 'player';
        const count = defeat ? 7 : 3;
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * TAU;
          const radius = (defeat ? 10 : 6) * Math.random() + 2;
          this.marks.push({
            x: event.x + Math.cos(angle) * radius,
            y: event.y + Math.sin(angle) * radius,
            radius: (player ? 1 : 1.8) + Math.random() * (defeat ? 2.6 : 1.5),
            angle, alpha: player ? .32 : .52
          });
        }
        if (this.marks.length > 90) this.marks.splice(0, this.marks.length - 90);
      }
      const configs = {
        impact: [8, '#ffdbad', .34], hit: [7, '#f39074', .37],
        break: [14, '#bee9db', .55], death: [13, event.actor === 'player' ? '#c97970' : '#e0af83', .58],
        save: [11, '#9ee8c1', .62], loot: [8, '#ffd47f', .57],
        dash: [8, '#a6d9f4', .43], escape: [14, '#ff816b', .66]
      };
      const config = configs[event.type];
      if (!config) return;
      const [count, color, ttl] = config;
      for (let i = 0; i < count; i++) {
        const direction = Math.random() * TAU;
        const speed = 20 + Math.random() * 115;
        this.particles.push({
          x: event.x, y: event.y,
          vx: Math.cos(direction) * speed, vy: Math.sin(direction) * speed,
          turn: Math.random() * 8 - 4, angle: direction,
          age: 0, ttl: ttl * (.62 + Math.random() * .55),
          size: 1 + Math.random() * 3, color,
        });
      }
      if (this.particles.length > 180) this.particles.splice(0, this.particles.length - 180);
    }

    decorate(game) {
      const ctx = this.board.getContext('2d');
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.fillStyle = '#10181f';
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      glow(ctx, 480, 290, 546, [[0, '#253543'], [1, '#111a22']]);
      const rand = randomGenerator(907);
      for (let i = 0; i < 10100; i++) {
        ctx.fillStyle = rand() > .5 ? 'rgba(112,143,130,.075)' : 'rgba(0,0,0,.21)';
        ctx.fillRect(rand() * WIDTH, rand() * HEIGHT, .5 + rand() * 2.5, .6 + rand() * 2.2);
      }
      const photo = this.images.house;
      const matches = game.rooms.length === 6 && game.rooms.every((room, i) =>
        room.x === 44 + i % 3 * 292 && room.y === (i < 3 ? 44 : 354) && room.w === 292 && room.h === 202
      );
      if (photo?.complete && photo.naturalWidth && matches) {
        ctx.drawImage(photo, 0, 0, WIDTH, HEIGHT);
        ctx.fillStyle = 'rgba(12,20,35,.36)';
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
        for (const room of game.rooms) {
          const centerY = room.y + room.h * .47;
          glow(ctx, room.x + room.w * .58, centerY, 117, [
            [0, 'rgba(245,190,124,.095)'], [1, 'rgba(245,190,124,0)']
          ]);
        }
        glow(ctx, 486, 304, 519, [[0, '#070c1700'], [.76, '#070c1700'], [1, '#070c1780']]);
      } else {
        const top = game.rooms.filter(room => room.y < HEIGHT / 2);
        const bottom = game.rooms.filter(room => room.y > HEIGHT / 2);
        if (top.length && bottom.length) {
          const left = Math.min(...game.rooms.map(room => room.x));
          const right = Math.max(...game.rooms.map(room => room.x + room.w));
          const y = Math.max(...top.map(room => room.y + room.h));
          const h = Math.min(...bottom.map(room => room.y)) - y;
          if (h > 2) {
            ctx.shadowColor = 'rgba(0,0,0,.55)';
            ctx.shadowBlur = 18;
            ctx.fillStyle = '#252f35';
            ctx.fillRect(left, y, right - left, h);
            ctx.shadowBlur = 0;
            for (let i = left; i < right; i += 25) {
              const a = i % 3 + 1;
              line(ctx, i, y, i, y + h, 'rgba(120,143,144,.115)', a);
            }
            for (const i of [.22, .5, .78]) {
              glow(ctx, left + (right - left) * i, y + h / 2, 94, [
                [0, 'rgba(91,141,159,.14)'], [1, 'rgba(91,141,159,0)']
              ]);
            }
            rug(ctx, left + 44, y + h / 2 - 13, right - left - 88, 26, '#33343b', '#6b5e53');
          }
        }
        for (const [index, room] of game.rooms.entries()) {
          const type = room.type || room.id;
          floors(ctx, room, type, index * 17 + 900);
          roomObjects(ctx, room, type);
        }
      }
      for (const wall of game.walls) {
        ctx.fillStyle = 'rgba(10,12,16,.45)';
        ctx.fillRect(wall.x - 3, wall.y + 3, wall.w + 9, wall.h + 6);
        const color = ctx.createLinearGradient(wall.x, wall.y, wall.x + wall.w, wall.y + wall.h);
        color.addColorStop(0, '#63717a');
        color.addColorStop(.3, '#424f59');
        color.addColorStop(1, '#252e38');
        ctx.fillStyle = color;
        ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
        line(ctx, wall.x + 1, wall.y + 1, wall.x + wall.w - 1, wall.y + 1, 'rgba(199,213,204,.33)');
        line(ctx, wall.x + 1, wall.y + 1, wall.x + 1, wall.y + wall.h - 1, 'rgba(174,199,199,.20)');
      }
      for (const room of game.rooms) {
        const type = room.type || room.id;
        const color = (roomColors[type] || roomColors.foyer)[2];
        const label = (room.name || type).toUpperCase();
        const y = room.y > HEIGHT / 2 ? room.y + 27 : room.y + room.h - 13;
        text(ctx, label, room.x + 14, y, '#1b202a', '600 10px system-ui');
        text(ctx, label, room.x + 14, y - 1, color, '600 10px system-ui');
      }
    }

    draw(ctx, game, time) {
      const dt = Math.max(0, Math.min(.04, time - this.lastVisualTime));
      this.lastVisualTime = time;
      if (!game.rooms?.length) return;
      if (game.wave !== this.lastWave || game.time < this.lastGameTime) {
        this.marks = [];
        this.particles = [];
      }
      this.lastWave = game.wave;
      this.lastGameTime = game.time;
      const key = JSON.stringify([game.rooms.map(({x,y,w,h}) => [x,y,w,h]),game.walls,this.images.house?.naturalWidth]);
      if (key !== this.decorKey) {
        this.decorKey = key;
        this.decorate(game);
      }
      ctx.drawImage(this.board, 0, 0, WIDTH, HEIGHT);
      this.floorMarks(ctx);
      const activeExits = new Set(game.robbers.filter(robber => robber.loot && !robber.dead && robber.state !== 'escaped')
        .map(robber => game.rooms.find(room => room.id === (robber.lootRoomId || robber.roomId))?.exit?.x));
      for (const exit of game.exits) this.exit(ctx, exit, activeExits.has(exit.x), time);
      for (const room of game.rooms) this.loot(ctx, room, time);
      const nearby = game.nearbyObject;
      for (const object of game.objects) this.prop(ctx, object, !game.player.held && nearby?.id === object.id, time);
      const actors = [...game.robbers.filter(robber => robber.state !== 'escaped'), game.player];
      actors.sort((a, b) => a.y - b.y);
      for (const actor of actors) this.avatar(ctx, actor, actor === game.player, time);
      this.effects(ctx, dt);
      const p = game.player;
      if (game.status === 'playing' && game.aim) this.reticle(ctx, game.aim, Boolean(p.held));
      if (!p.dead && p.held) {
        const x = p.x + Math.cos(p.facing) * 16;
        const y = p.y + Math.sin(p.facing) * 16;
        ctx.save();
        ctx.translate(x, y);
        propSymbol(ctx, p.held.kind, propColors[p.held.kind] || '#deccaf');
        ctx.restore();
      }
    }

    exit(ctx, exit, active, time) {
      const {x, y} = exit;
      const color = active ? '#ffc27a' : '#93d3b6';
      ctx.save();
      ctx.globalAlpha = active ? .75 + Math.sin(time * 7) * .24 : .82;
      glow(ctx, x, y, 32, [[0, active ? '#f7a16642' : '#89d9b349'], [1, '#c0a46a00']]);
      rounded(ctx, x - 16, y - 22, 32, 44, 5, '#263b3e');
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.strokeRect(x - 8, y - 10, 16, 16);
      const direction = x < WIDTH / 2 ? -1 : 1;
      line(ctx, x - direction * 4, y - 2, x + direction * 6, y - 2, color, 2);
      line(ctx, x + direction * 6, y - 2, x + direction * 2, y - 6, color, 2);
      line(ctx, x + direction * 6, y - 2, x + direction * 2, y + 2, color, 2);
      text(ctx, 'EXIT', x, y + 16, color, '700 7px system-ui', 'center');
      ctx.restore();
    }

    loot(ctx, room, time) {
      const item = room.loot;
      if (!item || ['carried', 'escaped', 'inactive', 'held'].includes(item.state)) return;
      const {x, y} = item;
      if (item.state === 'saved') {
        ellipse(ctx, x, y, 9, 9, '#2b4840');
        line(ctx, x - 4, y, x - 1, y + 3, '#8ed3ab', 1.7);
        line(ctx, x - 1, y + 3, x + 4, y - 3, '#8ed3ab', 1.7);
        return;
      }
      const radius = 24 + Math.sin(time * 2.6 + x) * 3;
      glow(ctx, x, y, radius, [[0, '#ffbe6055'], [1, '#ffbe6000']]);
      lootIcon(ctx, x, y);
    }

    reticle(ctx, aim, armed) {
      ctx.save();
      ctx.translate(aim.x, aim.y);
      ctx.globalAlpha = .76;
      const color = armed ? '#ffce85' : '#bcebe6';
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, armed ? 7 : 4, 0, TAU);
      ctx.stroke();
      if (armed) {
        line(ctx, -11, 0, -7, 0, color);
        line(ctx, 7, 0, 11, 0, color);
        line(ctx, 0, -11, 0, -7, color);
        line(ctx, 0, 7, 0, 11, color);
      }
      ctx.restore();
    }

    prop(ctx, object, nearby, time) {
      if (object.state !== 'ground' && object.state !== 'flying') return;
      const airborne = object.state === 'flying';
      const {x, y, kind} = object;
      const color = propColors[kind] || '#ded0ae';
      ellipse(ctx, x + 1, y + 4, 10, 6, '#10182166');
      ctx.save();
      ctx.translate(x, y - (airborne ? 6 : 0));
      if (airborne) {
        glow(ctx, 0, 0, 20, [[0, '#ffcf854d'], [1, '#ffcf8500']]);
        ctx.rotate(time * 14);
      } else if (nearby) {
        ctx.strokeStyle = '#f6ce88';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, 11 + Math.sin(time * 5), 0, TAU);
        ctx.stroke();
      }
      ellipse(ctx, 0, 0, 9, 9, '#283339');
      propSymbol(ctx, kind, color);
      ctx.restore();
    }

    avatar(ctx, actor, player, time) {
      const {x, y} = actor;
      const type = player ? 'child' : actor.type;
      const color = avatarColors[type] || '#b6a1bf';
      const size = player ? 66 : type === 'brute' ? 72 : 66;
      const facing = actor.facing || 0;
      const dead = actor.dead || actor.state === 'defeated';
      const dropTime = actor.deadTime ?? 0;
      const fall = dead ? Math.min(1, dropTime * 4.8) : 0;
      const windup = actor.windup || 0;
      const action = actor.actionTime > .015 && actor.action;
      const moving = !dead && actor.moving;
      const killed = actor.hurt > .03;
      const gait = Math.sin(time * (type === 'runner' ? 17 : 13) + x * .027);
      let pose = 0;
      if (dead) {
        pose = Math.min(7, 5 + Math.floor(dropTime * 10));
      } else if (windup) {
        pose = 3;
      } else if (action === 'kick') {
        pose = 4;
      } else if (action === 'punch' || action === 'throw') {
        pose = 2;
      } else if (moving) {
        pose = gait < 0 ? -1 : 1;
      }
      const spriteKey = type === 'prowler' ? 'sneak' : type === 'brute' ? 'bruiser' : type;
      const sprite = this.images[spriteKey + '-' + pose] || this.images[spriteKey + '-3'];
      ctx.save();
      ctx.translate(x, y);
      ellipse(ctx, 2, 5, 16 + fall * 4, 8, '#0c11198c');
      if (!dead) {
        ctx.strokeStyle = player ? '#9ae6db' : actor.loot ? '#ffe0a0' : color;
        ctx.globalAlpha = actor.loot || player ? .89 : .55;
        ctx.lineWidth = player ? 1.4 : 1;
        ctx.beginPath();
        ctx.arc(0, 0, player ? 14 : 15, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (windup > 0 && !dead) {
        const radius = type === 'brute' ? 43 : type === 'prowler' ? 37 : 34;
        ctx.fillStyle = actor.braced ? 'rgba(249,91,54,.36)' : 'rgba(255,172,99,.22)';
        ctx.strokeStyle = actor.braced ? '#ff673e' : '#ffbb79';
        ctx.lineWidth = actor.braced ? 2.4 : 1.4;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, radius, facing - .69, facing + .69);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      if (player && action && !dead) {
        const radius = actor.r + (actor.action === 'kick' ? 47 : 32);
        if (actor.action === 'kick' || actor.action === 'punch') {
          ctx.strokeStyle = actor.action === 'kick' ? '#e5f9e4' : '#fff6ce';
          ctx.lineWidth = 1.7;
          ctx.globalAlpha = Math.min(.9, actor.actionTime * 5);
          ctx.beginPath();
          const halfAngle = actor.action === 'kick' ? .97 : 1.11;
          ctx.arc(0, 0, radius, facing - halfAngle, facing + halfAngle);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
      ctx.save();
      if (killed && !dead) ctx.translate(-Math.cos(facing) * 1.8, -Math.sin(facing) * 1.8);
      ctx.rotate(facing + Math.PI / 2 + fall * (player ? -.34 : .24) + (moving ? gait * .08 : 0));
      if (dead) {
        ctx.globalAlpha = player ? .84 : Math.max(.42, .9 - dropTime * .09);
        ctx.scale(1 + fall * .22, 1 - fall * .18);
      }
      const bob = moving ? -Math.abs(gait) * 1.6 : 0;
      if (sprite?.complete && sprite.naturalWidth) {
        if (killed && !dead) ctx.filter = 'brightness(1.25) saturate(1.45)';
        ctx.drawImage(sprite, -size / 2, -size / 2 + bob, size, size);
        ctx.filter = 'none';
      } else {
        ellipse(ctx, 0, 0, 9, 9, color);
        ellipse(ctx, -2, -7, 4, 4, '#b89d85');
        rounded(ctx, -9, 1, 4, 10, 2, color);
        rounded(ctx, 5, 1, 4, 10, 2, color);
      }
      ctx.restore();
      if (actor.loot && !dead) lootIcon(ctx, 13, -12, true);
      if (!player && !dead && actor.hp !== undefined && actor.maxHp !== undefined && (actor.hp < actor.maxHp || windup)) {
        rounded(ctx, -9, -22, 18, 3.5, 2, '#20262d');
        rounded(ctx, -9, -22, Math.max(0, 18 * actor.hp / actor.maxHp), 3.5, 2, color);
      }
      ctx.restore();
    }

    floorMarks(ctx) {
      ctx.save();
      for (const mark of this.marks) {
        ctx.save();
        ctx.translate(mark.x, mark.y);
        ctx.rotate(mark.angle);
        ctx.globalAlpha = mark.alpha;
        ellipse(ctx, 0, 0, mark.radius, mark.radius * .61, '#5c292d');
        ellipse(ctx, -.45, -.45, mark.radius * .49, mark.radius * .28, '#aa4f4c');
        ctx.restore();
      }
      ctx.restore();
    }

    effects(ctx, dt) {
      ctx.save();
      for (const particle of this.particles) {
        particle.age += dt;
        if (particle.age >= particle.ttl) continue;
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        particle.vx *= .965;
        particle.vy *= .965;
        particle.angle += particle.turn * dt;
        ctx.save();
        ctx.translate(particle.x, particle.y);
        ctx.rotate(particle.angle);
        ctx.globalAlpha = Math.min(1, (1 - particle.age / particle.ttl) * 1.2);
        ctx.fillStyle = particle.color;
        ctx.fillRect(-particle.size, -.75, particle.size * 2, 1.5 + particle.size * .3);
        ctx.restore();
      }
      this.particles = this.particles.filter(particle => particle.age < particle.ttl);
      ctx.restore();
    }
  }

  window.GameArt = GameArt;
})();
