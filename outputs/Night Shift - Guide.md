# Night Shift — Christmas Heist

Open **Night Shift.html** in Chrome and choose **Start game**. The game runs offline. **Explore house** lets you learn the layout and arm gadgets before the timer starts.

## The three missions

1. **Special delivery.** Collect the kitchen and living room gifts, then bank them at the kitchen safe one at a time.
2. **Cut them off.** Two thieves already have the gifts. Stop each carrier, grab the dropped gift, and take it to the safe. A gadget can make a carrier vulnerable to a quick snatch.
3. **Lights out.** Flip the backup switch in the basement to power the safe. Recover the bedroom gift upstairs, then find your way back under flashlight and Christmas lights.

**V** grabs, snatches, sets down, or banks a gift. Follow the prompt. **V** also operates the backup switch. A hit can knock a gift out of your hands. Keeping the gift in hand slows you and limits combat, but you can still dodge or trigger a gadget. Robbers get back up after a knockout. Only banking the mission gifts clears the wave. The mission fails if a thief escapes with a gift or your health reaches zero.

## Controls

| Key | Action |
| --- | --- |
| WASD or arrows | Move |
| Q / R | Turn camera |
| L or eye button | Mouse look |
| V | Interact with a gift, safe, or power switch |
| J / K | Punch / kick |
| C | Timed counter |
| Space, then J | Punch during a dodge |
| E | Pick up / throw object |
| G | Arm / disarm a gadget |
| H | Trigger a nearby gadget |
| Map button | Toggle tactical map |
| Esc / F | Pause / fullscreen |

If you hear a handoff bell, follow the new **LOOT** marker. Use confetti, magic snow, or a wind-up reindeer to buy time while carrying a gift.

## Build and test

Run from the source root with Node.js 18 or newer:

```sh
node work/build-heist.mjs --release
node work/test-heist-mode.cjs
node work/test-audio-xmas.cjs
```

The first command writes `outputs/Night Shift.html`. Mission rules live in `work/heist-mode.js`, controls in `work/main-heist.js`, and the 3D view in `work/scene-heist.js`. The earlier combat-only build can be generated with `node work/build-xmas.mjs`.
