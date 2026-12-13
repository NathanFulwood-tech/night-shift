# Night Shift

An offline third-person Christmas heist. Download [Night Shift.html](outputs/Night%20Shift.html) and open it in Chrome. See the [game guide](outputs/Night%20Shift%20-%20Guide.md) for controls and objectives.

## Build and test

From the repository root, use Node.js 18 or later.

```sh
node work/build-heist.mjs --release
node work/test-heist-mode.cjs
node work/test-audio-xmas.cjs
```

Mission rules are in `work/heist-mode.js`, rendering in `work/scene-heist.js`, controls in `work/main-heist.js`, and in-world threat and objective markers in `work/assist-heist.js`. Work on a branch and open a pull request for review. Rebuild the playable HTML for game changes.

Baked character meshes ship with the game. Original reference photos stay local.
