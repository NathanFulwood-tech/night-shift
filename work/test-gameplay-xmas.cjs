const assert = require('node:assert/strict');

global.window = global;
require('./gameplay-xmas.js');

require('./qa-playthrough-xmas.js');
const { clearWave, tick, navigate, range } = NightShiftQA;

function win(seed) {
  const events = [];
  const game = new Game({ seed, emit: (event) => events.push(event) });
  assert.equal(game.status, 'ready');
  assert.equal(game.rooms.length, 6);
  assert.equal(new Set(game.robbers.map((robber) => robber.roomId)).size, 6);
  const starts = [];
  const ends = [];
  const timings = [];
  for (let wave = 1; wave <= 3; wave += 1) {
    game.start();
    assert.equal(game.wave, wave);
    starts.push(game.robbers.reduce((sum, robber) => sum + robber.maxHp, 0));
    clearWave(game);
    assert.equal(game.status, wave < 3 ? 'between' : 'won',
      JSON.stringify({ wave, status: game.status, message: game.message, waveTime: game.waveTime, saved: game.saved, hp: game.player.hp }));
    assert.equal(game.saved, 6);
    assert.equal(game.escaped, 0);
    assert(game.rooms.every((room) => room.loot.state === 'saved'));
    ends.push(game.player.hp);
    timings.push(game.waveTime.toFixed(1));
  }
  assert(starts[0] < starts[1] && starts[1] < starts[2]);
  assert.equal(events.filter((event) => event.type === 'death' && event.actor === 'robber').length, 18);
  for (const type of ['pickup', 'throw', 'impact', 'hit', 'save', 'win', 'step', 'kick', 'punch']) {
    assert(events.some((event) => event.type === type), `full win missing event ${type}`);
  }
  console.log(`Win seed ${seed}, wave timings ${timings.join('/')}, HP ${ends.join('/')}, score ${game.score}`);
}

function stolen() {
  const events = [];
  const game = new Game({ emit: (event) => events.push(event) });
  game.start();
  for (let i = 0; game.status === 'playing' && i < 1800; i += 1) game.step(tick);
  assert.equal(game.status, 'lost');
  assert.equal(game.escaped, 1);
  assert(game.player.hp > 0);
  assert(events.some((event) => event.type === 'loot'));
  assert(events.some((event) => event.type === 'escape'));
  assert.equal(game.rooms.filter((room) => room.loot.state === 'escaped').length, 1);
  console.log(`Loot escape at ${game.waveTime.toFixed(1)}s`);
}

function overwhelmed() {
  const events = [];
  const game = new Game({ emit: (event) => events.push(event) });
  game.start();
  const brute = game.robbers.find((robber) => robber.type === 'brute');
  const room = game.rooms.find((room) => room.id === brute.roomId);
  for (let i = 0; game.status === 'playing' && i < 1800; i += 1) {
    const input = range(game.player, brute) > 16 ? navigate(game, brute, room) : {};
    game.step(tick, input);
  }
  assert.equal(game.status, 'lost');
  assert.equal(game.player.hp, 0, game.lossReason);
  assert(game.player.dead);
  assert.equal(game.escaped, 0);
  assert(events.some((event) => event.type === 'death' && event.actor === 'player'));
  const endTime = game.waveTime;
  game.step(0.1, { x: 1 });
  assert(game.player.deadTime > 0);
  assert.equal(game.waveTime, endTime);
  game.reset();
  assert.equal(game.status, 'ready');
  assert.equal(game.player.hp, 100);
  console.log(`Player defeat at ${endTime.toFixed(1)}s and clean reset`);
}

function everyEscapeRoute() {
  for (let index = 0; index < 6; index += 1) {
    const game = new Game();
    game.start();
    for (const robber of game.robbers) robber.search = 60;
    game.robbers[index].search = 0;
    for (let step = 0; game.status === 'playing' && step < 900; step += 1) game.step(tick);
    assert.equal(game.status, 'lost', game.rooms[index].name);
    assert.equal(game.rooms[index].loot.state, 'escaped');
  }
  console.log('All six escape routes reach the marked exit');
}

function movementAndPause() {
  const game = new Game();
  game.start();
  while (game.player.x < 346) game.step(tick, { x: 1 });
  for (let step = 0; step < 70; step += 1) game.step(tick, { y: -1 });
  assert(game.player.y >= 261 && game.player.y < 268, 'solid corridor wall');
  const atWall = game.player.y;
  game.paused = true;
  const elapsed = game.waveTime;
  game.step(0.2, { y: 1 });
  assert.equal(game.player.y, atWall);
  assert.equal(game.waveTime, elapsed);
  assert.equal(game.action('dash'), false);
  game.paused = false;
  game.step(tick, { y: 1 });
  assert.equal(game.action('dash'), true);
  for (let step = 0; step < 12; step += 1) game.step(tick);
  assert(game.player.y > 330 && game.player.y <= 345, 'dash uses the last movement direction and respects the opposite wall');
  assert.equal(game.action('dash'), false, 'dash has a recovery window');
  console.log('Walls, pause, and dash recovery verified');
}

function climbAndDescendEveryStair() {
  for (const index of [0, 1]) {
    const game = new Game();
    const stair = game.stairs[index];
    const center = stair.x + stair.w / 2;
    const towards = Math.sign(stair.toY - stair.fromY);
    const heightSign = Math.sign(stair.toZ);
    game.explore();
    for (let i = 0; i < 180 && game.player.x < center - 4; i++) game.step(tick, { x: 1 });
    assert.equal(game.elevationAt(game.player.x, game.player.y), 0);
    let height = 0;
    let intermediate = 0;
    for (let i = 0; i < 100 && towards * (game.player.y - stair.toY) < 22; i++) {
      game.step(tick, { y: towards });
      const nextHeight = game.elevationAt(game.player.x, game.player.y);
      assert(heightSign * (nextHeight - height) >= 0, 'continuous change of elevation');
      if (Math.abs(nextHeight) > 0 && Math.abs(nextHeight) < Math.abs(stair.toZ)) intermediate++;
      height = nextHeight;
    }
    assert(intermediate > 18, 'walking traverses the full slope');
    assert.equal(height, stair.toZ);

    for (let i = 0; i < 24; i++) game.step(tick, { x: 1 });
    assert(game.player.x > stair.x + stair.w + game.player.r);
    for (let i = 0; i < 35; i++) game.step(tick, { y: -towards });
    assert(towards * (game.player.y - stair.toY) > 0, 'landing side is physically blocked');
    assert.equal(game.elevationAt(game.player.x, game.player.y), stair.toZ);

    for (let i = 0; i < 30 && game.player.x > center + 4; i++) game.step(tick, { x: -1 });
    for (let i = 0; i < 95 && towards * (game.player.y - 305) > 0; i++) game.step(tick, { y: -towards });
    assert.equal(game.roomAt(game.player.x, game.player.y)?.id, 'mainhall');
    assert.equal(game.elevationAt(game.player.x, game.player.y), 0);
  }
  console.log('Both staircases can be traversed in either direction and their side walls block drops');
}

function exploreAndArm() {
  for (const roomId of ['kitchen', 'mainhall', 'upperhall']) {
    const events = [];
    const game = new Game({ emit: (event) => events.push(event) });
    const trap = game.traps.find((gadget) => gadget.roomId === roomId);
    game.explore();
    assert.equal(game.status, 'exploring');
    const before = game.robbers.map((robber) => robber.search);
    for (let i = 0; i < 300 && game.nearbyTrap !== trap; i++) game.step(tick, navigate(game, trap));
    assert.equal(game.nearbyTrap, trap);
    assert.deepEqual(game.robbers.map((robber) => robber.search), before, 'scouting never starts enemy timers');
    assert(game.action('trap') && trap.armed);
    assert(game.action('trap') && !trap.armed);
    assert(game.action('trap') && trap.armed);
    game.start();
    assert.equal(game.player.x, 90);
    assert.equal(game.player.y, 305);
    assert(trap.armed, 'armed in exploration carries into wave');
    for (const robber of game.robbers) robber.search = robber.roomId === roomId ? 0 : 60;
    for (let i = 0; i < 850 && !trap.used && game.status === 'playing'; i++) game.step(tick);
    assert(trap.used && !trap.armed, trap.kind);
    const affected = game.robbers.find((robber) => robber.roomId === roomId);
    const field = { confetti: 'stagger', snow: 'slowed', decoy: 'distraction' }[trap.kind];
    assert(affected[field] > 0, 'each gadget effect is applied');
    assert.equal(affected.hp, affected.maxHp, 'gadgets apply only their fictional status effects');
    for (let i = 0; i < 160 && game.status === 'playing'; i++) game.step(tick);
    assert.equal(events.filter((event) => event.type === 'trap-trigger').length, 1);
    game.reset();
    assert(game.traps.every((gadget) => !gadget.armed && !gadget.used));
  }
  console.log('All three gadgets arm while scouting, disarm, persist into wave, apply distinct effects once, and reset');
}

function outerBounds() {
  const game = new Game();
  game.explore();
  for (let i = 0; i < 60; i++) game.step(tick, { x: -1 });
  assert(game.player.x >= 44 + game.player.r && game.player.x < 60, 'visible exit does not leave play space');
  assert.equal(game.roomAt(game.player.x, game.player.y)?.id, 'kitchen');
  assert(!game.free(335, 150, game.player.r), 'empty space between rooms is blocked');
  assert(!game.free(650, 437, game.player.r), 'empty space beside basement stair is blocked');
  console.log('Outer exits and gaps outside the house footprint are physically bounded');
}

for (const seed of [19, 20, 21]) win(seed);
stolen();
overwhelmed();
everyEscapeRoute();
movementAndPause();
climbAndDescendEveryStair();
exploreAndArm();
outerBounds();

function guardWindow() {
  const game = new Game();
  game.start();
  clearWave(game);
  game.start();
  const brute = game.robbers.find(robber => robber.type === 'brute');
  const room = game.rooms.find(room => room.id === brute.roomId);
  for (let i = 0; i < 360 && !brute.braced; i++) {
    game.step(tick, navigate(game, brute, room));
  }
  assert.equal(game.wave, 2);
  assert.equal(brute.braced, true);
  assert(game.action('punch', brute.x, brute.y));
  assert.equal(brute.hp, brute.maxHp, 'wind-up does not deal damage yet');
  while (game.player.strike) game.step(tick);
  assert.equal(brute.hp, brute.maxHp - 18);
  assert(brute.braced && brute.windup > 0, 'quick hit did not stop the tell');
  while (game.player.actionTime > 0) game.step(tick);
  assert(game.action('kick', brute.x, brute.y));
  while (game.player.strike) game.step(tick);
  assert.equal(brute.braced, false);
  assert.equal(brute.windup, 0);
  assert(brute.guardSpent);
  console.log('Later-wave brute guard, punch resistance, and kick interrupt verified');
}

guardWindow();

function handoffChangesTheChase() {
  const events = [];
  const game = new Game({ emit: event => events.push(event) });
  game.start();
  const [carrier, receiver] = game.robbers;
  const [source, receiverRoom] = game.rooms;
  const oldExit = source.exit;
  Object.assign(game.player, { x: 451, y: 305 });
  Object.assign(carrier, { x: 342, y: 305 });
  Object.assign(receiver, { x: 470, y: 330 });
  game.takeLoot(carrier, source);
  for (let i = 0; i < 180 && !receiver.loot; i++) game.step(tick);
  assert(events.some(event => event.type === 'handoff-call'));
  assert.equal(events.filter(event => event.type === 'handoff').length, 1);
  assert.equal(receiver.lootRoomId, source.id);
  assert.equal(game.threat.robber, receiver);
  assert.equal(source.loot.state, 'carried');
  assert.notEqual(source.exit, oldExit);
  assert.equal(carrier.fakeout.exit, oldExit);
  game.hurtRobber(carrier, carrier.hp, 0, 'punch');
  assert.equal(source.loot.state, 'carried', 'stopping the original thief does not recover the transferred bag');
  assert.equal(game.saved, 0);
  game.hurtRobber(receiver, receiver.hp, 0, 'punch');
  assert.equal(source.loot.state, 'saved');
  assert.equal(receiverRoom.loot.state, 'saved');
  assert.equal(game.saved, 2, 'each recovered stash counts once');
  console.log('A real handoff changes the chase direction, preserves ownership and recovers each stash exactly once');
}

function manualGadgets() {
  const game = new Game();
  game.explore();
  assert.equal(game.action('trigger-trap'), false);
  game.start();
  assert.equal(game.remoteTrap.kind, 'confetti');
  assert.equal(game.nearbyTrap, null);
  assert.equal(game.action('trigger-trap'), true);
  const confetti = game.traps[0];
  assert(confetti.used);
  assert(game.robbers[0].stagger > 0);
  assert.equal(game.action('trigger-trap'), false);
  Object.assign(game.player, { x: 419, y: 304, facing: 0 });
  assert.equal(game.remoteTrap.kind, 'decoy');
  assert(game.action('trigger-trap'));
  const reindeer = game.traps[1];
  const launchX = reindeer.runner.x;
  game.step(.18);
  assert(reindeer.runner.x > launchX + 18, 'the reindeer travels in the facing direction');
  assert(game.robbers[1].distraction > 0);
  for (let i = 0; i < 205; i++) game.step(tick);
  assert.equal(reindeer.runner, null);
  console.log('Manual confetti works at range and moving reindeer lures enemies before expiring');
}

handoffChangesTheChase();
manualGadgets();

function combatStyles() {
  assert.equal(new Set(new Game().robbers.map(robber => robber.style.tell)).size, 6);
  function duel(type, gap) {
    const events = [];
    const game = new Game({ emit: event => events.push(event) });
    game.start();
    const robber = game.robbers.find(candidate => candidate.type === type);
    for (const other of game.robbers) {
      if (other !== robber) Object.assign(other, {x: 825, y: 360, search: 90});
    }
    Object.assign(game.player, { x: 171, y: 305, facing: 0 });
    Object.assign(robber, { x: 171 + gap, y: 305 });
    game.step(tick);
    return { game, robber, events };
  }

  const rush = duel('runner', 51);
  assert.equal(rush.robber.tell, 'Rush');
  const startX = rush.robber.x;
  while (rush.robber.windup > 0) rush.game.step(tick);
  assert(rush.robber.x < startX - 14);
  assert.equal(rush.game.player.hp, 90);

  const heavy = duel('brute', 35);
  assert.equal(heavy.robber.tell, 'Heavy');
  while (heavy.robber.windup > .15) heavy.game.step(tick);
  assert(heavy.game.action('counter'));
  while (heavy.robber.windup > 0) heavy.game.step(tick);
  assert.equal(heavy.game.player.hp, 100);
  assert(heavy.events.some(event => event.type === 'counter-hit'));
  assert(heavy.robber.stagger > .65);

  const double = duel('prowler', 32);
  assert.equal(double.robber.tell, 'Double');
  for (let i = 0; i < 66; i++) double.game.step(tick);
  assert(double.events.some(event => event.type === 'punch' && event.kind === 'follow-up'));
  assert.equal(double.game.player.hp, 78);

  const dash = duel('runner', 68);
  assert(dash.game.action('dash'));
  assert(dash.game.action('punch'));
  assert.equal(dash.game.player.action, 'dash-strike');
  for (let i = 0; i < 7; i++) dash.game.step(tick);
  assert.equal(dash.robber.hp, dash.robber.maxHp - 24);
  console.log('Runner rush, Brute heavy tell, Prowler double strike, timed counter and dash punch verified');
}

combatStyles();
