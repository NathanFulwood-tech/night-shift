(() => {
  'use strict';

  const LegacyGame = window.Game;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const SAFE = { x: 113, y: 355 };
  const MISSIONS = [
    {
      title: 'Special delivery',
      briefing: 'Recover the two gifts in the kitchen and living room. Carry them to the kitchen safe one at a time.',
      objective: 'Pick up both gifts and make two trips to the kitchen safe.',
      targets: ['kitchen', 'living']
    },
    {
      title: 'Cut them off',
      briefing: 'Two thieves have gifts already. Intercept the hall carrier first. Stun a carrier with a gadget and snatch with V, or use a heavy hit to make them drop it.',
      objective: 'Intercept both carriers and bank the gifts.',
      targets: ['mainhall', 'basement'],
      departures: [4.5, 16]
    },
    {
      title: 'Lights out',
      briefing: 'The safe has lost power. Flip the backup switch in the basement, recover the gift from the upstairs bedroom, and bring it back through the dark.',
      objective: 'Restore backup power at the basement switch.',
      targets: ['bedroom'],
      blackout: true
    }
  ];

  class HeistGame extends LegacyGame {
    prepareWave() {
      super.prepareWave();
      const config = MISSIONS[this.wave - 1];
      const blackout = !!config.blackout;
      this.mission = {
        title: config.title,
        briefing: config.briefing,
        objective: config.objective,
        targets: config.targets,
        total: config.targets.length,
        banked: 0,
        blackout,
        safe: { ...SAFE, locked: blackout, name: 'Kitchen safe' },
        breaker: blackout ? { x: 457, y: 516, active: false, name: 'Backup switch' } : null
      };
      this.player.bag = null;
      for (const room of this.rooms) {
        const order = config.targets.indexOf(room.id);
        const robber = this.robbers.find(candidate => candidate.roomId === room.id);
        Object.assign(room.loot, { id: room.id + '-gift', roomId: room.id, label: room.name + ' gift' });
        if (order === -1) {
          room.loot.state = 'inactive';
          robber.search = Infinity;
        } else {
          robber.search = blackout ? 40 : 23 + order * 19;
          if (config.departures) {
            room.exit = this.exits[order === 0 ? 1 : 0];
            this.giveGift(robber, room);
            robber.departAt = config.departures[order];
          }
        }
      }
    }

    start() {
      if (this.status === 'exploring') {
        Object.assign(this.player, { x: 90, y: 305, facing: 0, moving: false, moveX: 0, moveY: 0 });
        this.status = 'ready';
      }
      if (this.status === 'between') {
        this.wave += 1;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 34);
        this.prepareWave();
      } else if (this.status !== 'ready') {
        return;
      }
      this.status = 'playing';
      this.message = this.mission.briefing;
      this.signal('wave', this.player, 'player', String(this.wave));
    }

    near(from, to, range = 44) {
      return distance(from, to) <= range && this.elevationGap(from, to) < 0.68 && this.clearLine(from, to);
    }

    get nearbyGift() {
      return this.rooms.map(room => room.loot).filter(gift =>
        (gift.state === 'stashed' || gift.state === 'dropped') && this.near(this.player, gift))
        .sort((a, b) => distance(this.player, a) - distance(this.player, b))[0] || null;
    }

    get vulnerableCarrier() {
      return this.robbers.find(robber => robber.loot && !robber.dead &&
        (robber.stagger > 0 || robber.distraction > 0 || robber.slowed > 0) && this.near(this.player, robber, 43));
    }

    get interaction() {
      if (this.status !== 'playing') return '';
      const { breaker, safe } = this.mission;
      if (breaker && !breaker.active && this.near(this.player, breaker, 48)) return 'V · Restore backup power';
      if (this.player.bag && this.near(this.player, safe, 49)) {
        return safe.locked ? 'Safe locked · Restore basement power' : 'V · Bank gift';
      }
      if (this.player.bag) return 'V · Set gift down';
      if (this.nearbyGift) return 'V · Pick up gift';
      if (this.vulnerableCarrier) return 'V · Snatch gift';
      return '';
    }

    action(kind, x, y) {
      if (kind === 'secure') return this.secure();
      if (this.player.bag && ['punch', 'kick', 'item', 'counter'].includes(kind)) return false;
      return super.action(kind, x, y);
    }

    secure() {
      if (this.status !== 'playing' || this.paused || this.player.dead) return false;
      const { player, mission } = this;
      const { breaker, safe } = mission;
      if (breaker && !breaker.active && this.near(player, breaker, 48)) {
        breaker.active = true;
        safe.locked = false;
        this.refreshObjective();
        this.message = 'Safe power restored. The house is still dark.';
        this.signal('power', breaker, 'player');
        return true;
      }
      if (player.bag) {
        if (this.near(player, safe, 49)) {
          if (safe.locked) {
            this.message = 'Restore backup power at the basement switch.';
            return false;
          }
          this.bankGift();
        } else {
          this.dropGift(player.bag, player);
          player.bag = null;
          this.refreshObjective();
          this.message = 'Gift set down. Pick it back up with V.';
        }
        return true;
      }
      let gift = this.nearbyGift;
      if (!gift) {
        const carrier = this.vulnerableCarrier;
        if (carrier) {
          gift = this.lootRoom(carrier).loot;
          this.releaseRobberGift(carrier);
        }
      }
      if (!gift) return false;
      if (player.held) {
        player.held.state = 'ground';
        player.held = null;
      }
      gift.state = 'held';
      Object.assign(gift, { x: player.x, y: player.y });
      player.bag = gift;
      this.refreshObjective();
      this.message = 'Gift in hand. Bring it to the kitchen safe.';
      this.signal('gift-pickup', gift, 'player', gift.roomId);
      return true;
    }

    refreshObjective() {
      const { mission, player } = this;
      if (player.bag) {
        mission.objective = mission.safe.locked ? 'Take the gift to the basement switch, then to the safe.' :
          'Return the gift to the kitchen safe. Press V to bank it.';
      } else if (mission.breaker && !mission.breaker.active) {
        mission.objective = 'Restore backup power at the basement switch.';
      } else if (mission.blackout) {
        mission.objective = 'Collect the upstairs bedroom gift and bank it in the kitchen.';
      } else {
        mission.objective = MISSIONS[this.wave - 1].objective;
      }
    }

    bankGift() {
      const { player, mission } = this;
      const { safe } = mission;
      const gift = player.bag;
      Object.assign(gift, { x: safe.x, y: safe.y, state: 'saved' });
      player.bag = null;
      this.saved = ++mission.banked;
      this.score += 400 + 80 * this.wave;
      this.refreshObjective();
      this.message = 'Gift safely banked.';
      this.signal('save', safe, 'player', gift.roomId);
      if (mission.banked < mission.total) return;

      if (this.wave === this.maxWaves) {
        this.status = 'won';
        this.score += player.hp * 5;
        this.message = 'All mission gifts are in the safe.';
        mission.objective = 'All gifts banked.';
        this.signal('win', player, 'player');
      } else {
        this.status = 'between';
        this.message = 'Delivery complete.';
        mission.objective = 'All gifts banked.';
        this.signal('wave', player, 'player', 'clear');
      }
    }

    dropGift(gift, position) {
      Object.assign(gift, { x: position.x, y: position.y, state: 'dropped', reclaimAt: this.waveTime + 2.65 });
      this.signal('gift-drop', gift, 'player', gift.roomId);
    }

    giveGift(robber, room) {
      Object.assign(robber, { state: 'flee', loot: true, lootRoomId: room.id });
      Object.assign(room.loot, { x: robber.x, y: robber.y, state: 'carried' });
    }

    releaseRobberGift(robber) {
      const room = this.lootRoom(robber);
      if (robber.relay?.partner.assist === robber) robber.relay.partner.assist = null;
      Object.assign(robber, { loot: false, lootRoomId: null, relay: null, state: 'search' });
      this.dropGift(room.loot, robber);
      this.message = 'Gift dropped. Pick it up with V before the thieves reclaim it.';
    }

    hurtRobber(robber, damage, stagger, kind) {
      const knockout = damage >= robber.hp;
      if (robber.loot && (knockout || damage >= 24)) this.releaseRobberGift(robber);
      super.hurtRobber(robber, knockout ? Math.max(0, robber.hp - 1) : damage, stagger, kind);
      if (!knockout) return;

      Object.assign(robber, {
        hp: 0, dead: true, deadTime: 0, state: 'defeated', moving: false,
        windup: 0, braced: false, followUp: false, relay: null, assist: null, fakeout: null,
        standAt: this.waveTime + (this.wave === 1 ? 9 : 8)
      });
      this.score += 65;
      this.signal('knockout', robber, 'robber', kind, 'robber');
    }

    hurtPlayer(robber, damage) {
      const hp = this.player.hp;
      super.hurtPlayer(robber, damage);
      const bag = this.player.bag;
      if (bag && this.player.hp < hp) {
        this.player.bag = null;
        this.dropGift(bag, this.player);
        this.refreshObjective();
        if (this.status === 'playing') this.message = 'The hit knocked the gift loose. Press V to recover it.';
      }
    }

    move(entity, dx, dy) {
      const burden = entity === this.player && this.player.bag ? 0.83 : 1;
      super.move(entity, dx * burden, dy * burden);
    }

    updatePlayer(dt, input) {
      super.updatePlayer(dt, input);
      if (this.player.bag) Object.assign(this.player.bag, { x: this.player.x, y: this.player.y });
    }

    updateRobber(robber, dt) {
      if (robber.dead) {
        if (this.waveTime < robber.standAt) return;
        Object.assign(robber, {
          dead: false, deadTime: 0, hp: Math.ceil(robber.maxHp * 0.63), state: 'search',
          recover: 1, stagger: 0, slowed: 0, distraction: 0, windup: 0, moving: false
        });
        this.signal('robber-recover', robber, 'robber');
      }
      if (robber.loot && this.waveTime < (robber.departAt || 0) &&
        !robber.relay && !robber.stagger && !robber.distraction) return;
      if (!robber.loot && !robber.windup && !robber.stagger && !robber.distraction && !robber.assist) {
        const room = this.rooms.find(candidate => candidate.loot.state === 'dropped' &&
          this.waveTime >= candidate.loot.reclaimAt && this.near(robber, candidate.loot, 29));
        if (room) this.takeLoot(robber, room);
      }
      super.updateRobber(robber, dt);
      if (robber.loot) Object.assign(this.lootRoom(robber).loot, { x: robber.x, y: robber.y });
    }
  }

  window.LegacyGame = LegacyGame;
  window.Game = HeistGame;
})();
