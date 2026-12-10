const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.NIGHT_SHIFT_PLAYWRIGHT || 'playwright');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.NIGHT_SHIFT_CHROME,
    headless: true, args: ['--use-angle=swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 820 }, offline: true });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(pathToFileURL(path.resolve('work/test-build-heist.html')).href);
    await page.waitForFunction(() => testRun.scene?.renderer.info.render.calls > 0);
    await page.getByRole('button', { name: 'Start game' }).click();
    await page.waitForFunction(() => document.getElementById('mission-title').textContent === 'Special delivery');
    await page.evaluate(() => {
      const game = testRun.game;
      const gift = game.rooms[0].loot;
      Object.assign(game.player, { x: gift.x - 10, y: gift.y });
    });
    await page.waitForFunction(() => document.getElementById('action-prompt').textContent.includes('Pick up gift'));
    await page.keyboard.press('KeyV');
    await page.waitForFunction(() => testRun.game.player.bag?.state === 'held');
    await page.evaluate(() => Object.assign(testRun.game.player, testRun.game.mission.safe));
    await page.waitForFunction(() => document.getElementById('action-prompt').textContent.includes('Bank gift'));
    await page.keyboard.press('KeyV');
    await page.waitForFunction(() => document.getElementById('mission-progress').textContent === '1 / 2 banked');
    await page.addScriptTag({path: path.resolve('work/qa-playthrough-heist.js')});
    for (let wave = 1; wave <= 3; wave++) {
      if (wave === 2) {
        await page.waitForFunction(() => document.getElementById('mission-title').textContent === 'Cut them off');
        assert.equal(await page.evaluate(() => testRun.game.robbers.filter(robber => robber.loot).length), 2);
      }
      if (wave === 3) {
        await page.waitForFunction(() => testRun.scene.headlamp.intensity > 0);
        assert.equal(await page.evaluate(() => testRun.game.mission.safe.locked), true);
        assert.match(await page.locator('#mission-note').textContent(), /basement/);
        await page.screenshot({path: 'work/heist-blackout.png'});
      }
      const result = await page.evaluate(() => {
        const game = testRun.game;
        NightShiftHeistQA.clearMission(game);
        return [game.status, game.saved];
      });
      assert.deepEqual(result, wave < 3 ? ['between', 2] : ['won', 1]);
      if (wave < 3) await page.getByRole('button', {name: 'Next wave'}).click();
    }
    await page.getByRole('heading', {name: 'House secured'}).waitFor();
    assert.deepEqual(errors, []);
    console.log('Chrome passed actual V input, live gift prompts, all three missions, and the blackout lighting.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
