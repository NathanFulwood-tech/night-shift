# Night Shift — Christmas Heist

Open **Night Shift.html** in Chrome and choose **Start game**. The game runs offline. **Explore house** lets you learn the layout and arm gadgets before the timer starts.

The UK’s baddest robbers, the notorious Stratentran Gang, have come to suburban Chicago to wreak havoc on Christmas Eve. They spot presents through the window on Blackthorn Lane. Mum’s train is late, and you’re the only one home when they go after Gran’s keepsakes. Gran’s silver star belongs on top of the living room tree. The family album is already under it. The brass mantel clock, box of letters and music box are gifts hidden around the house until Christmas morning.

## The three missions

1. **Special delivery.** Someone has broken into the kitchen. Bank the silver star from the kitchen and the family album from under the living room tree, one at a time.
2. **Cut them off.** The thieves have the mantel clock and the box of letters. Intercept the hall carrier first. A heavy hit makes a carrier drop a parcel. A stun gives you a chance to snatch it. Bank both.
3. **Lights out.** The thieves cut the power and find Gran’s music box upstairs. Restore the kitchen safe at the basement switch, recover the music box, and bank it.

The mission card names your next target and updates when a parcel changes hands. During the blackout, the card shows whether the kitchen safe has backup power.

**C** picks up and drops gifts or objects. It also snatches a gift from a stunned carrier, banks a gift at the safe and operates the backup switch. A hit can knock a gift out of your hands. Carrying a gift slows you and limits combat, but you can still dodge or trigger a gadget. Robbers get back up after a knockout. Only banking the mission gifts clears the wave. The mission fails if a thief escapes with a gift or your health reaches zero.

## Controls

| Key | Action |
| --- | --- |
| Arrow keys | Move |
| C | Carry / drop, bank gifts, or operate the backup switch |
| V | Arm / disarm a nearby gadget (it fires when a robber comes close) |
| A / S | Punch / kick |
| Q / R | Turn camera |
| L or eye button | Mouse look |
| X | Timed counter |
| Space, then A | Punch during a dodge |
| E | Throw a carried object |
| H | Fire the nearest gadget now |
| Map button | Toggle tactical map |
| Esc / F | Pause / fullscreen |

Badges over robbers show what they are doing, even through walls: a countdown before they go for a gift, **ESCAPING** or **LEAVING IN** with the gift and exit, attack warnings with the key to answer them, and **SNATCH IT!** when a carrier is stunned. Floor chevrons and a light beacon lead to your current objective, and edge arrows point to anything urgent off screen. If you hear a handoff bell, the new carrier pauses for a moment before running. Use the confetti popper, magic snow globe or wind-up reindeer to buy time while carrying a gift.

## The Stratentran Gang

Choose **Meet Stratentran** on the title screen for portraits and profiles. Each wave has six gang members. All eight appear during a full run.

| Wave | Cast |
| --- | --- |
| Special delivery | Lethal Laura, Jailbreak Jodie, Getaway Gareth, Knuckleduster Nathan, Safecracker Sarah, Jackknife Jesse |
| Cut them off | Hotwire Harriet, Lethal Laura, Plunderin’ POB, Getaway Gareth, Jackknife Jesse, Safecracker Sarah |
| Lights out | Jailbreak Jodie, Hotwire Harriet, Knuckleduster Nathan, Plunderin’ POB, Safecracker Sarah, Jackknife Jesse |

## Build and test

Run from the source root with Node.js 18 or newer:

```sh
node work/build-heist.mjs --release
node work/test-heist-mode.cjs
node work/test-audio-xmas.cjs
```

The first command writes `outputs/Night Shift.html`. Mission rules and cast assignments live in `work/heist-mode.js`, controls in `work/main-heist.js`, and the 3D view in `work/scene-heist.js`. The playable build uses the baked Blender export in `work/characters-cast.js`.

To regenerate the cast, set `NIGHT_SHIFT_CAST_REFERENCES` to the folder with the supplied JPEG turnaround sheets, then run Blender in background mode with `-P work/characters-cast.py`. Blender fits the front and profile measurements in `work/characters_turnarounds.py` and bakes the head textures for the game. The original sheets stay separate from the build.
