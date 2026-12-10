# Night Shift

An offline third-person Christmas caper. The latest verified playable build is [Night Shift.html](outputs/Night%20Shift.html). Download the file, open it in Chrome, and choose **Start game** or **Explore house**.

Read the [game guide](outputs/Night%20Shift%20-%20Guide.md) for controls, combat, and the house layout.

## Build and test

Run these from the repository root with Node.js 18 or later.

```sh
node work/build-xmas.mjs --release
node work/test-gameplay-xmas.cjs
node work/test-audio-xmas.cjs
```

The build writes the standalone HTML to `outputs/Night Shift.html`. Gameplay is in `work/gameplay-xmas.js`, rendering is in `work/scene-xmas.js`, and the UI and controls are in `work/main-xmas.js` and `work/index-xmas.html`.

Keep contributor changes on separate branches until they pass the gameplay and audio checks. Rebuild the playable HTML before merging a game change.

The baked character models ship with the game. Original portrait photographs stay local. To regenerate the portrait-based Blender models, set `NIGHT_SHIFT_BLONDE_PORTRAIT` and `NIGHT_SHIFT_BEARD_PORTRAIT` to the paths to the approved local references before running the Blender exporter.
