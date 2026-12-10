const assert = require('node:assert/strict');
global.window = global;
require('./gameplay-xmas.js');
require('./heist-mode.js');
require('./qa-playthrough-heist.js');

const { clearMission, tick } = NightShiftHeistQA;
for (const seed of [19, 20, 21]) {
  const events = [];
  const game = new Game({ seed, emit: event => events.push(event) });
  for (let wave = 1; wave <= 3; wave++) {
    game.start();
    assert.equal(game.wave, wave);
    if (wave === 2) assert.equal(game.robbers.filter(robber => robber.loot).length, 2);
    if (wave === 3) assert(game.mission.blackout && game.mission.safe.locked);
    clearMission(game);
    assert.equal(game.status, wave < 3 ? 'between' : 'won', game.lossReason || game.message);
    assert.equal(game.mission.banked, game.mission.total);
    if (wave === 3) assert(game.mission.breaker.active && !game.mission.safe.locked);
  }
  assert.equal(events.filter(event => event.type === 'save').length, 5);
  console.log('Three real objective clears, seed', seed);
}

const kicking = new Game();
kicking.start();
for (const robber of kicking.robbers) kicking.hurtRobber(robber, robber.hp, .5, 'kick');
assert.equal(kicking.status, 'playing');
assert.equal(kicking.mission.banked, 0);
for (let i = 0; i < 580; i++) kicking.step(tick);
assert(kicking.robbers.some(robber => !robber.dead), 'knockouts are temporary');

const runner = new Game();
runner.start();
clearMission(runner);
runner.start();
const carrier = runner.robbers.find(robber => robber.loot);
Object.assign(runner.player, { x: 117, y: 305 });
Object.assign(carrier, { x: 151, y: 311 });
assert.equal(runner.interaction, '');
assert(runner.action('trigger-trap'));
assert.match(runner.interaction, /Snatch/);
assert(runner.action('secure'));
assert.equal(runner.player.bag.state, 'held');
runner.hurtPlayer(carrier, 10);
assert.equal(runner.player.bag, null);
assert.equal(runner.lootRoom(carrier).loot.state, 'dropped');
assert(runner.action('secure'));
assert(runner.player.bag, 'V recovers a dropped gift');

const idle = new Game();
idle.start();
for (let i = 0; i < 60 * 55 && idle.status === 'playing'; i++) idle.step(tick);
assert.equal(idle.status, 'lost');
assert.equal(idle.escaped, 1);
console.log('Kick-only cannot win, robbers recover, gadget snatch works, dropped gifts can be recovered, and escape loses the wave.');
