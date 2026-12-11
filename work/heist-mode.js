(() => {
  'use strict';

  const LegacyGame = window.Game;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const SAFE = { x: 113, y: 355 };
  const CAST = [
    { runner: ['goggles', 'coral'], brute: ['overalls', 'green-cap'], prowler: ['blueprint', 'trench'] },
    { runner: ['periscope', 'goggles'], brute: ['orange-vest', 'overalls'], prowler: ['trench', 'blueprint'] },
    { runner: ['coral', 'periscope'], brute: ['green-cap', 'orange-vest'], prowler: ['blueprint', 'trench'] }
  ];
  const STRATENTRAN = {
    goggles: ['Lethal Laura', 'Field Lead', 'Turns the plan into a countdown. If the crew hears “on my mark”, they’re already late.'],
    blueprint: ['Safecracker Sarah', 'Mastermind', 'Sketched Blackthorn Lane on the flight over. She drew up the whole heist and saved the kitchen safe for herself.'],
    coral: ['Jailbreak Jodie', 'Fixer', 'Carries a tool for every snag. Her favourite response to “we’re blocked” is “give us a minute”.'],
    overalls: ['Getaway Gareth', 'Bagman', 'Takes the bulky parcels. For reasons nobody remembers, the getaway bag is called the workstream.'],
    trench: ['Jackknife Jesse', 'Snoop', 'Reads gift tags like interview notes. One clue is usually enough to send her after the next stash.'],
    'green-cap': ['Knuckleduster Nathan', 'Muscle', 'Takes the heavy jobs and swears he’s only along to keep the others out of trouble.'],
    periscope: ['Hotwire Harriet', 'Lookout', 'Keeps tabs on the driveway and calls the handoffs. She’s usually the first to say “change of plan”.'],
    'orange-vest': ['Plunderin’ POB', 'Saboteur', 'Carries the radio and loves a change of plan. His biggest one tonight leaves the house in the dark.']
  };
  const MISSIONS = [
    {
      title: 'Special delivery',
      chapter: 'Christmas Eve · 11:47 p.m.',
      briefing: 'Mum’s train is late. Her note says Gran’s silver star goes on top of the tree. The family album is already underneath, and three more gifts are hidden around the house. Then glass breaks. The UK’s baddest robbers, the Stratentran Gang, spotted the presents through the window. “Check the tree,” says Lethal Laura.',
      objective: 'Rescue the silver star from the kitchen and the family album from under the living room tree. Press C at the kitchen safe to bank each one.',
      start: 'Laura’s heading for the tree. Grab its silver star from the kitchen first.',
      banked: 'One keepsake safe. Across the hall, floorboards creak near the tree.',
      cleared: 'Two parcels safe. Then Jackknife Jesse calls down the stairs, “I found the other stash.”',
      gifts: { kitchen: 'Silver star', living: 'Family album' },
      targets: ['kitchen', 'living']
    },
    {
      title: 'Cut them off',
      chapter: 'Christmas Eve · 11:52 p.m.',
      briefing: 'Two of Gran’s gifts never made it under the tree. Stratentran has the brass mantel clock and the box of family letters. A voice crackles over the radio: “Handoff at the hall. Back door if it goes pear-shaped.” If a parcel changes hands, follow the new carrier.',
      objective: 'Cut off the main hall carrier first. Stun a carrier and press C to snatch the parcel, or make them drop it with a heavy hit. Bank both parcels.',
      start: 'The main hall carrier is about to move. You have a few seconds to intercept.',
      banked: 'One parcel back. The other thief still has a way out.',
      cleared: 'The safe clicks shut. Plunderin’ POB radios, “Right, change of plan.” The whole house goes dark.',
      gifts: { mainhall: 'Brass mantel clock', basement: 'Box of letters' },
      targets: ['mainhall', 'basement'],
      departures: [4.5, 16]
    },
    {
      title: 'Lights out',
      chapter: 'Christmas Eve · 11:58 p.m.',
      briefing: 'The carol cuts out. Upstairs, a few familiar notes play. Gran’s music box is the last gift meant for the tree. Stratentran has found it, and the kitchen safe needs backup power.',
      objective: 'Use C at the basement switch. Then go upstairs for the music box and bank it in the kitchen.',
      start: 'The safe went quiet. Get downstairs before anyone comes up behind you.',
      gifts: { bedroom: 'Gran’s music box' },
      targets: ['bedroom'],
      blackout: true
    }
  ];

  class HeistGame extends LegacyGame {
    get briefing() {
      const next = this.status === 'between' ? this.wave : this.wave - 1;
      return MISSIONS[next];
    }

    prepareWave() {
      super.prepareWave();
      const config = MISSIONS[this.wave - 1];
      const blackout = !!config.blackout;
      this.mission = {
        title: config.title,
        targets: config.targets,
        total: config.targets.length,
        banked: 0,
        blackout,
        safe: { ...SAFE, locked: blackout, name: 'Kitchen safe' },
        breaker: blackout ? { x: 457, y: 516, active: false, name: 'Backup switch' } : null
      };
      this.player.bag = null;
      const roster = CAST[this.wave - 1];
      const next = { runner: 0, brute: 0, prowler: 0 };
      for (const robber of this.robbers) {
        robber.model = roster[robber.type][next[robber.type]++];
        robber.name = STRATENTRAN[robber.model][0];
      }
      for (const room of this.rooms) {
        const order = config.targets.indexOf(room.id);
        const robber = this.robbers.find(candidate => candidate.roomId === room.id);
        Object.assign(room.loot, { id: room.id + '-gift', roomId: room.id, label: config.gifts[room.id] });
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
      this.storyBeat = this.briefing.start;
      this.message = this.briefing.start;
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
      if (breaker && !breaker.active && this.near(this.player, breaker, 48)) return 'C · Restore backup power';
      if (this.player.bag && this.near(this.player, safe, 49)) {
        return safe.locked ? 'Safe locked · C to set gift down' : 'C · Bank gift';
      }
      if (this.player.bag) return 'C · Set gift down';
      if (this.player.held) return 'C · Drop ' + this.player.held.name.toLowerCase();
      if (this.nearbyGift) return 'C · Pick up gift';
      if (this.vulnerableCarrier) return 'C · Snatch gift';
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
        this.storyBeat = 'The safe has power. The lights stay out. From upstairs, you hear the music box wind up.';
        this.message = 'Backup power restored.';
        this.signal('power', breaker, 'player');
        return true;
      }
      if (player.bag) {
        if (!safe.locked && this.near(player, safe, 49)) {
          this.bankGift();
        } else {
          this.dropGift(player.bag, player);
          player.bag = null;
          this.message = 'Gift set down. Pick it back up with C.';
        }
        return true;
      }
      if (player.held) {
        const object = player.held;
        Object.assign(object, { x: player.x, y: player.y, state: 'ground' });
        player.held = null;
        this.message = object.name + ' set down.';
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
      if (!gift) return super.action('item');
      gift.state = 'held';
      Object.assign(gift, { x: player.x, y: player.y });
      player.bag = gift;
      this.message = 'Gift in hand. Bring it to the kitchen safe.';
      this.signal('gift-pickup', gift, 'player', gift.roomId);
      return true;
    }

    get objective() {
      const { mission, player } = this;
      if (mission.banked === mission.total) return 'All parcels banked.';
      if (this.status !== 'playing') return MISSIONS[this.wave - 1].objective;
      if (player.bag) {
        return mission.safe.locked ? 'Carry ' + player.bag.label + ' to the basement switch first.' :
          'Take ' + player.bag.label + ' to the kitchen safe. Press C to bank it.';
      }
      const targets = this.rooms.filter(room => mission.targets.includes(room.id) && room.loot.state !== 'saved');
      const carriers = this.robbers.filter(robber => robber.loot).map(robber => ({
        robber, room: this.lootRoom(robber), wait: Math.max(0, (robber.departAt || 0)-this.waveTime)
      })).sort((a,b) => a.wait - b.wait ||
        distance(a.robber,a.room.exit) - distance(b.robber,b.room.exit));
      const chase = carriers[0];
      if (chase) {
        return 'Intercept ' + chase.robber.name + ' before the ' + chase.room.exit.name.toLowerCase() +
          '. They have ' + chase.room.loot.label + '.';
      }
      if (mission.breaker && !mission.breaker.active) return 'Go downstairs to the basement switch. Press C to power the safe.';
      const dropped = targets.find(room => room.loot.state === 'dropped')?.loot;
      if (dropped) {
        const location = this.stairAt(dropped.x,dropped.y) || this.roomAt(dropped.x,dropped.y);
        return 'Recover ' + dropped.label + (location ? ' at ' + location.name : '') + ' before it’s picked up again.';
      }
      const next = targets[0];
      if (!next) return 'Secure the remaining parcel.';
      if (next.id === 'living') return 'Find the family album under the living room tree. Press C to pick it up.';
      const destination = next.id === 'bedroom' ? 'upstairs bedroom' : next.name.toLowerCase();
      return 'Find ' + next.loot.label + ' in the ' + destination + '. Press C to pick it up.';
    }

    bankGift() {
      const { player, mission } = this;
      const { safe } = mission;
      const gift = player.bag;
      Object.assign(gift, { x: safe.x, y: safe.y, state: 'saved' });
      player.bag = null;
      this.saved = ++mission.banked;
      this.score += 400 + 80 * this.wave;
      const config = MISSIONS[this.wave - 1];
      this.message = gift.label + ' is safe.';
      this.signal('save', safe, 'player', gift.roomId);
      if (mission.banked < mission.total) {
        this.storyBeat = config.banked;
        return;
      }

      if (this.wave === this.maxWaves) {
        this.status = 'won';
        this.score += player.hp * 5;
        this.message = 'All mission gifts are in the safe.';
        this.signal('win', player, 'player');
      } else {
        this.status = 'between';
        this.message = 'Delivery complete.';
        this.storyBeat = config.cleared;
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

    takeLoot(robber, room) {
      super.takeLoot(robber, room);
      this.storyBeat = robber.name + ' has grabbed ' + room.loot.label + '. You hear them call out the exit.';
    }

    releaseRobberGift(robber) {
      const room = this.lootRoom(robber);
      if (robber.relay?.partner.assist === robber) robber.relay.partner.assist = null;
      Object.assign(robber, { loot: false, lootRoomId: null, relay: null, state: 'search' });
      this.dropGift(room.loot, robber);
      this.message = 'Gift dropped. Pick it up with C before the thieves reclaim it.';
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
        if (this.status === 'playing') this.message = 'The hit knocked the gift loose. Press C to recover it.';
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

  window.Stratentran = STRATENTRAN;
  window.LegacyGame = LegacyGame;
  window.Game = HeistGame;
})();
