const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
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
    const childPalette = await page.evaluate(() => {
      const rig = testRun.scene.actorMeshes.get('child').rig;
      return Object.fromEntries(['head', 'torso', 'thighL'].map(name => [
        name, rig.parts.find(part => part.name === name).groups.map(group => group.color)
      ]));
    });
    assert.ok(childPalette.head.includes('#f0c29e') && childPalette.head.includes('#dfb760'));
    assert.ok(childPalette.torso.includes('#c72e3a') && childPalette.thighL.includes('#88b6d7'));
    const childPreview = await page.evaluate(() => {
      const {scene} = testRun;
      const stage = new THREE.Scene();
      stage.background = new THREE.Color('#48545c');
      const child = scene.actorMeshes.get('child').group.clone();
      child.position.set(0, 0, 0);
      child.rotation.set(0, 0, 0);
      stage.add(child, new THREE.HemisphereLight('#fff1df', '#9aabbf', 2));
      const key = new THREE.DirectionalLight('#fff4df', 2);
      key.position.set(1, 3, 3);
      stage.add(key);
      const camera = new THREE.PerspectiveCamera(34, scene.camera.aspect, .1, 20);
      camera.position.set(.45, .91, 2.7);
      camera.lookAt(0, .71, 0);
      scene.renderer.render(stage, camera);
      return scene.renderer.domElement.toDataURL('image/png').split(',')[1];
    });
    await fs.writeFile('work/night-shift-child-review.png', Buffer.from(childPreview, 'base64'));
    assert.match(await page.locator('#overlay-copy').textContent(), /silver star goes on top of the tree.*family album is already underneath.*three more gifts/);
    assert.match(await page.locator('#overlay-copy').textContent(), /glass breaks.*UK’s baddest robbers.*Stratentran.*spotted the presents through the window/);
    await page.locator('#meet-gang').click();
    assert.equal(await page.locator('#cast-dialog').evaluate(dialog => dialog.open), true);
    assert.match(await page.locator('#cast-dialog form > p').textContent(), /UK’s baddest robbers/);
    assert.deepEqual(await page.locator('#gang-list strong').allTextContents(), [
      'Lethal Laura', 'Safecracker Sarah', 'Jailbreak Jodie', 'Getaway Gareth',
      'Jackknife Jesse', 'Knuckleduster Nathan', 'Hotwire Harriet', 'Plunderin’ POB'
    ]);
    assert.match(await page.locator('.gang-portrait').first().evaluate(portrait => getComputedStyle(portrait).backgroundImage), /^url\("data:image\/jpeg;base64,/);
    await page.locator('#cast-dialog').screenshot({path: 'work/stratentran-desktop-review.png'});
    await page.setViewportSize({width: 390, height: 844});
    await page.locator('#cast-dialog').screenshot({path: 'work/stratentran-mobile-review.png'});
    await page.setViewportSize({width: 1280, height: 820});
    await page.locator('#cast-dialog button').click();
    assert.match(await page.locator('#overlay-task').textContent(), /silver star from the kitchen.*family album from under the living room tree/);
    await page.getByRole('button', { name: 'Start game' }).click();
    await page.waitForFunction(() => document.getElementById('mission-title').textContent === 'Special delivery');
    assert.match(await page.locator('#mission-note').textContent(), /Silver star in the kitchen/);
    for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
      const before = await page.evaluate(() => {
        const { player } = testRun.game;
        Object.assign(player, { x: 90, y: 305 });
        return { x: player.x, y: player.y };
      });
      await page.keyboard.down(key);
      await page.waitForFunction(({ x, y }) => Math.hypot(testRun.game.player.x - x, testRun.game.player.y - y) > 1, before);
      await page.keyboard.up(key);
    }
    for (const [key, action] of [['KeyA', 'punch'], ['KeyS', 'kick']]) {
      await page.keyboard.press(key);
      await page.waitForFunction(action => testRun.game.player.action === action, action);
      await page.waitForFunction(() => testRun.game.player.actionTime === 0);
    }
    await page.evaluate(() => {
      const { game } = testRun;
      Object.assign(game.player, { x: game.traps[0].x, y: game.traps[0].y });
    });
    await page.keyboard.press('KeyV');
    await page.waitForFunction(() => testRun.game.traps[0].armed);
    await page.evaluate(() => {
      const { game } = testRun;
      const object = game.objects.find(item => item.id.startsWith('kitchen-') && !game.near(item, game.rooms[0].loot));
      Object.assign(game.player, { x: object.x, y: object.y });
    });
    await page.keyboard.press('KeyC');
    await page.waitForFunction(() => testRun.game.player.held?.state === 'held');
    await page.keyboard.press('KeyC');
    await page.waitForFunction(() => !testRun.game.player.held);
    await page.evaluate(() => {
      const game = testRun.game;
      const gift = game.rooms[0].loot;
      Object.assign(game.player, { x: gift.x - 10, y: gift.y });
    });
    await page.waitForFunction(() => document.getElementById('action-prompt').textContent.includes('Pick up gift'));
    await page.keyboard.press('KeyC');
    await page.waitForFunction(() => testRun.game.player.bag?.state === 'held');
    await page.waitForFunction(() => /Silver star to the kitchen safe/.test(document.getElementById('mission-note').textContent));
    await page.keyboard.press('KeyC');
    await page.waitForFunction(() => !testRun.game.player.bag && testRun.game.rooms[0].loot.state === 'dropped');
    await page.keyboard.press('KeyC');
    await page.waitForFunction(() => testRun.game.player.bag?.state === 'held');
    await page.evaluate(() => Object.assign(testRun.game.player, testRun.game.mission.safe));
    await page.waitForFunction(() => document.getElementById('action-prompt').textContent.includes('Bank gift'));
    await page.keyboard.press('KeyC');
    await page.waitForFunction(() => document.getElementById('mission-progress').textContent === '1 / 2 banked');
    assert.match(await page.locator('#mission-note').textContent(), /family album under the living room tree/);
    await page.addScriptTag({path: path.resolve('work/qa-playthrough-heist.js')});
    const seenModels = new Set();
    for (let wave = 1; wave <= 3; wave++) {
      const roster = await page.waitForFunction(() => {
        const { game, scene } = testRun;
        const models = game.robbers.map(robber => {
          const model = scene.actorMeshes.get(String(robber.id));
          const face = model?.joints.face?.children[0];
          return model?.model === robber.model && face?.geometry.index && face.material.map?.image?.complete && model.model;
        });
        return models.every(Boolean) && models;
      });
      const models = await roster.jsonValue();
      assert.equal(new Set(models).size, 6);
      for (const model of models) seenModels.add(model);
      if (wave === 2) {
        await page.waitForFunction(() => document.getElementById('mission-title').textContent === 'Cut them off');
        assert.equal(await page.evaluate(() => testRun.game.robbers.filter(robber => robber.loot).length), 2);
        assert.match(await page.locator('#mission-note').textContent(), /Intercept.*exit.*Brass mantel clock/);
      }
      if (wave === 3) {
        await page.waitForFunction(() => testRun.scene.headlamp.intensity > 0);
        assert.equal(await page.evaluate(() => testRun.game.mission.safe.locked), true);
        assert.match(await page.locator('#mission-note').textContent(), /basement/);
        assert.match(await page.locator('#safe-status').textContent(), /power off/);
        await page.screenshot({path: 'work/heist-blackout.png'});
      }
      const result = await page.evaluate(() => {
        const game = testRun.game;
        NightShiftHeistQA.clearMission(game);
        return [game.status, game.saved];
      });
      assert.deepEqual(result, wave < 3 ? ['between', 2] : ['won', 1]);
      if (wave < 3) {
        await page.getByRole('heading', {name: wave === 1 ? 'Cut them off' : 'Lights out'}).waitFor();
        assert.match(await page.locator('#overlay-transition').textContent(), wave === 1 ? /other stash/ : /house goes dark/);
        assert.match(await page.locator('#overlay-task').textContent(), wave === 1 ? /main hall carrier first/ : /basement switch/);
        await page.getByRole('button', {name: 'Next wave'}).click();
      }
    }
    await page.getByRole('heading', {name: 'Stratentran retreated'}).waitFor();
    assert.equal(seenModels.size, 8);
    assert.deepEqual(errors, []);
    assert.match(await page.locator('#overlay-copy').textContent(), /Mum’s home.*silver star on top of the tree.*four gifts underneath/);
    console.log('Chrome verified eight rendered robbers across three waves, keyboard controls, and the completed run.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
