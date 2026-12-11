const assert = require('node:assert/strict');
global.window = global;
require('./characters-cast.js');
require('./gameplay-xmas.js');
require('./heist-mode.js');
require('./qa-playthrough-heist.js');

const { clearMission, tick } = NightShiftHeistQA;
for (const seed of [19, 20, 21]) {
  const events = [];
  const seenModels = new Set();
  const game = new Game({ seed, emit: event => events.push(event) });
  for (let wave = 1; wave <= 3; wave++) {
    game.start();
    assert.equal(game.wave, wave);
    assert.equal(game.robbers.length, 6);
    const waveModels = game.robbers.map(robber => robber.model);
    assert.equal(new Set(waveModels).size, 6);
    for (const model of waveModels) {
      assert(CharacterGeometry[model]?.parts.some(part => part.name === 'face' && part.texture && part.uv), model);
      seenModels.add(model);
    }
    if (wave === 2) assert.equal(game.robbers.filter(robber => robber.loot).length, 2);
    if (wave === 3) {
      assert(game.mission.blackout && game.mission.safe.locked);
      assert.match(game.objective, /basement switch/);
      const { x, y } = game.player;
      Object.assign(game.player, game.mission.breaker);
      assert(game.action('secure'));
      assert.match(game.objective, /music box in the upstairs bedroom/);
      Object.assign(game.player, { x, y });
    }
    clearMission(game);
    assert.equal(game.status, wave < 3 ? 'between' : 'won', game.lossReason || game.message);
    assert.equal(game.mission.banked, game.mission.total);
    if (wave === 3) assert(game.mission.breaker.active && !game.mission.safe.locked);
  }
  assert.equal(events.filter(event => event.type === 'save').length, 5);
  assert.deepEqual([...seenModels].sort(), Object.keys(CharacterGeometry).filter(id => id !== 'child').sort());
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
assert.match(runner.objective, /Intercept/);
assert(runner.action('secure'));
assert.equal(runner.player.bag.state, 'held');
assert.match(runner.objective, /kitchen safe/);
runner.hurtPlayer(carrier, 10);
assert.equal(runner.player.bag, null);
assert.equal(runner.lootRoom(carrier).loot.state, 'dropped');
assert(runner.action('secure'));
assert(runner.player.bag, 'Carry action recovers a dropped gift');

const idle = new Game();
idle.start();
for (let i = 0; i < 60 * 55 && idle.status === 'playing'; i++) idle.step(tick);
assert.equal(idle.status, 'lost');
assert.equal(idle.escaped, 1);
console.log('Kick-only cannot win, robbers recover, gadget snatch works, dropped gifts can be recovered, and escape loses the wave.');
