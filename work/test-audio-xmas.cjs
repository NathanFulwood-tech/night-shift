const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

// Capture scheduling calls without requiring an audio device.
const window = {};
const sandbox = vm.createContext({ window });
for (const name of ["audio.js", "audio-xmas.js"]) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, name), "utf8"), sandbox);
}

const sound = new window.GameAudio();
const levels = [];
const melodies = new Map();
const song = {};
const world = {};
const gains = { music: Symbol("music"), effects: Symbol("effects"), master: Symbol("master") };
let cleanUp;
sound.ctx = {
  currentTime: 0,
  state: "running",
  createBufferSource() {
    return {
      connect() {},
      start(t) {
        assert.ok(t > sound.ctx.currentTime);
        cleanUp = this.onended;
      },
    };
  },
};
Object.assign(sound, { scoreBed: song, world, ...gains });
sound.setLevel = (bus, gain) => levels.push({ bus, gain });
sound.colorAmbience = () => {};

sound.playNote = (event, time) => {
  assert.ok(time >= sound.ctx.currentTime);
  assert.ok(time <= sound.ctx.currentTime + 0.16);
  if (event.instrument === "bell") {
    if (!melodies.has(sound.currentSong)) melodies.set(sound.currentSong, []);
    melodies.get(sound.currentSong).push(event.note);
  }
};

sound.playing(true);
for (let frame = 1; frame < 1000; frame += 1) {
  sound.ctx.currentTime = frame * 0.09;
  sound.advance();
}
const titles = [...melodies.keys()];
assert.deepEqual(titles, ["Jingle Bells", "Deck the Halls", "We Wish You a Merry Christmas"]);
assert.deepEqual(melodies.get(titles[0]).slice(0, 11), [64, 64, 64, 64, 64, 64, 64, 67, 60, 62, 64]);
assert.deepEqual(melodies.get(titles[1]).slice(0, 8), [69, 67, 66, 64, 62, 64, 66, 62]);
assert.deepEqual(melodies.get(titles[2]).slice(0, 9), [60, 65, 65, 67, 65, 64, 62, 62, 62]);
assert.equal(sound.currentSong, titles[0], "the playlist loops");

const queued = melodies.get(titles[0]).length;
sound.ctx.currentTime += 20;
sound.advance();
assert.ok(melodies.get(titles[0]).length - queued <= 1, "delayed tabs cannot dump many notes together");
sound.playing(false);
assert.ok(levels.some(({ bus, gain }) => bus === song && gain === 0.45));
sound.volumes({ music: 0.2, effects: 0.4, muted: true });
assert.ok(levels.some(({ bus, gain }) => bus === gains.music && gain === 0.2));
assert.ok(levels.some(({ bus, gain }) => bus === gains.effects && gain === 0.4));
assert.ok(levels.some(({ bus, gain }) => bus === gains.master && gain === 0));

const voices = [];
sound.eventBus = ({ pan, gain }) => {
  assert.ok(pan > 0 && gain > 0);
  sound.voices += 1;
  return { bus: Symbol("effect"), release: () => { sound.voices -= 1; } };
};
sound.tone = (bus, t, type, f, end) => voices.push({ t, type, f, end });
sound.burst = (bus, t, type, f, end) => voices.push({ t, type, f, end });
sound.event({ type: "trap-trigger", kind: "confetti", x: 800 });
assert.equal(voices.length, 0, "mute suppresses effects");
sound.volumes({ muted: false });
const soundProfiles = {};
for (const type of ["trap-arm", "trap-trigger"]) {
  for (const kind of ["confetti", "snow", "decoy"]) {
    const prior = voices.length;
    sound.event({ type, kind, x: 800 });
    assert.ok(voices.length >= prior + 2);
    const first = voices[prior];
    soundProfiles[`${type}:${kind}`] = [first.type, Math.round(first.f / 25) * 25].join(":");
    const after = voices.length;
    sound.event({ type, kind, x: 800 });
    assert.equal(voices.length, after, "repeat cooldown");
    cleanUp();
    assert.equal(sound.voices, 0, "the stereo bus releases after each effect");
  }
}
assert.equal(new Set(Object.values(soundProfiles)).size, 6, "every trap cue has a distinct opening");
const openings = [];
for (const type of ["handoff-call", "handoff", "counter-ready", "counter-hit"]) {
  const prior = voices.length;
  sound.event({ type, x: 800 });
  assert(voices.length > prior);
  openings.push(voices[prior].f);
  cleanUp();
  assert.equal(sound.voices, 0);
}
assert.equal(new Set(openings).size, 4);
console.log("Christmas audio: 3 carols, transport, levels, 6 trap cues, handoff and counter sounds passed.");
