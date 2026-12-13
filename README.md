# Night Shift

An offline third-person Christmas heist. Download [Night Shift.html](outputs/Night%20Shift.html) and open it in Chrome. See the [game guide](outputs/Night%20Shift%20-%20Guide.md) for controls and objectives.

## Summary
Playtesting showed threats and objectives were only readable from the side panel, so the game was hard to follow in the 3D view. This adds an in-world assist layer and fixes a wave 2 fairness bug.

**New: `work/assist-heist.js`** (included in the build after `scene-heist.js`)
- Robber badges visible through walls: search countdowns, ESCAPING / LEAVING IN with gift → exit, attack tells with the key to answer them, STUNNED, and SNATCH IT! on stunned carriers
- Floor chevrons and a light beacon to the current objective (switch → safe → carrier → gift)
- Edge arrows for urgent threats and the objective when they're off screen
- Distinct gift props and labels (an actual silver star, album, clock, letters, music box)
- Gadget labels with V/H prompts and trigger-range rings

**Fixes and balance**
- A robber receiving loot in a handoff now waits 3s before running. Before, a receiver standing by an exit could escape about 4s into wave 2 just because the player went near the carrier.
- Wave 2 departures changed from 4.5s/16s to 7s/26s; the window to recover a dropped gift goes from 2.65s to 4.5s
- Removed the decorative tree stars and renamed Confetti star to Confetti popper, so the Silver star is the only star
- Gadget wording: "Arm gadget" / "Fire gadget"; the hint mentioned G, which isn't bound to anything
- Lights out now dims the ceiling bulbs; minimap enlarged; fixed "The hotwire harriet escaped" casing
- Guide and README updated

## Testing
- `node work/build-heist.mjs --release`: before changes, a clean build matched the committed output exactly
- `node work/test-heist-mode.cjs` and `node work/test-audio-xmas.cjs` pass
- `node work/check-browser-heist.cjs` passes in Chrome
- Played by hand and by a scripted playthrough across all three waves

`work/test-gameplay-xmas.cjs` was already failing before this change: it requires `qa-playthrough-xmas.js`, which isn't in the repo.
