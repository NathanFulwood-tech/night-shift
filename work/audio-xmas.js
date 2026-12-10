(function () {
  "use strict";

  const BaseAudio = window.GameAudio;
  const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
  const CHORDS = {
    C: [48, 55, 64, 67],
    F: [41, 48, 57, 60],
    G: [43, 50, 59, 65],
    Am: [45, 52, 60, 64],
    D7: [50, 57, 66, 72],
    E7: [40, 47, 56, 62],
  };

  // Public-domain melodies. The bass, voicing, rhythm track, and synthesis are original.
  const jingleOpening = [
    ["C", [[64, 1], [64, 1], [64, 2]]],
    ["C", [[64, 1], [64, 1], [64, 2]]],
    ["C", [[64, 1], [67, 1], [60, 1], [62, 1]]],
    ["C", [[64, 4]]],
    ["F", [[65, 1], [65, 1], [65, 1], [65, 1]]],
    ["C", [[65, 1], [64, 1], [64, 1], [64, 0.5], [64, 0.5]]],
  ];
  const deckOpening = [
    ["C", [[67, 1.5], [65, 0.5], [64, 1], [62, 1]]],
    ["C", [[60, 1], [62, 1], [64, 1], [60, 1]]],
    ["G", [[62, 0.5], [64, 0.5], [65, 0.5], [62, 0.5], [64, 1.5], [62, 0.5]]],
    ["C", [[60, 1], [59, 1], [60, 2]]],
  ];
  const wishOpening = [
    ["C", [[60, 1], [60, 0.5], [62, 0.5], [60, 0.5], [59, 0.5]]],
    ["F", [[57, 1], [57, 1], [57, 1]]],
    ["D7", [[62, 1], [62, 0.5], [64, 0.5], [62, 0.5], [60, 0.5]]],
    ["G", [[59, 1], [55, 1], [55, 1]]],
    ["E7", [[64, 1], [64, 0.5], [65, 0.5], [64, 0.5], [62, 0.5]]],
    ["Am", [[60, 1], [57, 1], [55, 0.5], [55, 0.5]]],
    ["G", [[57, 1], [62, 1], [59, 1]]],
    ["C", [[60, 2]]],
  ];

  const songs = [
    makeSong("Jingle Bells", 137, 4, 0, [], [
      ...jingleOpening,
      ["G", [[64, 1], [62, 1], [62, 1], [64, 1]]],
      ["G", [[62, 2], [67, 2]]],
      ...jingleOpening,
      ["G", [[67, 1], [67, 1], [65, 1], [62, 1]]],
      ["C", [[60, 4]]],
    ]),
    makeSong("Deck the Halls", 120, 4, 2, [], [
      ...deckOpening,
      ...deckOpening,
      ["G", [[62, 1.5], [64, 0.5], [65, 1], [62, 1]]],
      ["C", [[64, 1.5], [65, 0.5], [67, 1], [62, 1]]],
      ["D7", [[64, 0.5], [66, 0.5], [67, 0.5], [69, 0.5], [71, 1], [72, 1]]],
      ["G", [[71, 1], [69, 1], [67, 2]]],
      ...deckOpening.slice(0, 2),
      ["F", [[72, 0.5], [72, 0.5], [72, 0.5], [72, 0.5], [71, 1.5], [69, 0.5]]],
      ["C", [[67, 1], [65, 1], [64, 2]]],
    ]),
    makeSong("We Wish You a Merry Christmas", 153, 3, 5, [[55, 1]], [
      ...wishOpening.slice(0, -1), ["C", [[60, 2], [55, 1]]],
      ...wishOpening,
    ]),
  ];

  function makeSong(name, bpm, meter, transpose, pickup, bars) {
    const events = [];
    const pulse = 60 / bpm;
    let beat = 0;
    const phrase = (notes) => {
      for (const [note, length] of notes) {
        events.push({ at: beat * pulse, note: note + transpose, hold: length * pulse, instrument: "bell" });
        beat += length;
      }
    };
    phrase(pickup);
    bars.forEach(([symbol, notes], bar) => {
      const startBeat = beat;
      const [root, fifth, third, top] = CHORDS[symbol];
      const voice = (at, note, hold, instrument) =>
        events.push({ at: (startBeat + at) * pulse, note: note + transpose, hold: hold * pulse, instrument });
      const closing = bar === bars.length - 1;
      voice(0, root, closing ? meter - 0.25 : meter === 3 ? 0.72 : 1.22, "bass");
      if (!closing && meter === 4) voice(2, fifth, 1.1, "bass");
      voice(meter === 3 ? 1 : 0.5, third, 0.58, "chord");
      voice(meter === 3 ? 2 : 1.5, top, 0.70, "chord");
      if (meter === 4 && !closing) voice(2.5, third, 0.60, "chord");
      if (bar % 2 === 0) voice(0, 0, 0.30, "sleigh");
      if (bar % 2 === 1 && !closing) voice(meter - 0.5, 0, 0.19, "sleigh");
      phrase(notes);
      beat = startBeat + meter;
    });
    events.sort((a, b) => a.at - b.at);
    return { name, events, seconds: (beat + 1.5) * pulse };
  }

  class ChristmasAudio extends BaseAudio {
    constructor() {
      super();
      this.track = 0;
      this.noteIndex = 0;
      this.trackStart = null;
    }

    get currentSong() {
      return songs[this.track].name;
    }

    advance() {
      if (!this.ctx || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      if (this.active !== this.requestedActive || this.trackStart === null) {
        this.active = this.requestedActive;
        this.setLevel(this.world, this.active ? 0.7 : 0.10, 0.25);
        this.setLevel(this.scoreBed, this.active ? 1 : 0.45, 0.24);
        this.colorAmbience();
      }
      if (this.trackStart === null) this.trackStart = now + 0.045;

      // Resume the score without scheduling a burst of missed notes when a tab was inactive.
      const initialSong = songs[this.track];
      const nextEvent = initialSong.events[this.noteIndex];
      if (nextEvent && this.trackStart + nextEvent.at < now - 0.25) {
        this.trackStart = now + 0.035 - nextEvent.at;
      }

      let song = songs[this.track];
      if (now + 0.16 >= this.trackStart + song.seconds) {
        this.trackStart = Math.max(now + 0.02, this.trackStart + song.seconds);
        this.track = (this.track + 1) % songs.length;
        this.noteIndex = 0;
        song = songs[this.track];
      }
      while (this.noteIndex < song.events.length) {
        const event = song.events[this.noteIndex];
        const t = this.trackStart + event.at;
        if (t > now + 0.16) break;
        if (!this.muted && this.musicVolume > 0) this.playNote(event, Math.max(now + 0.003, t));
        this.noteIndex += 1;
        this.beat += 1;
      }
    }

    playNote({ note, hold, instrument }, t) {
      const out = this.scoreBed;
      const f = hz(note);
      switch (instrument) {
        case "bell":
          this.tone(out, t, "sine", f, f, hold * 0.85 + 0.13, 0.126, 0.007);
          this.tone(out, t, "triangle", f * 2, f * 2, 0.18, 0.024, 0.004);
          this.tone(out, t, "sine", f * 3.99, f * 3.985, 0.12, 0.012, 0.004);
          break;
        case "bass":
          this.tone(out, t, "triangle", f, f * 0.999, hold + 0.08, 0.053, 0.026);
          this.tone(out, t + 0.020, "sine", f / 2, f / 2, hold, 0.028, 0.034);
          break;
        case "chord":
          this.tone(out, t, "sine", f, f, hold + 0.04, 0.037, 0.016);
          this.tone(out, t + 0.009, "triangle", f * 2, f * 2, 0.13, 0.009, 0.009);
          break;
        case "sleigh":
          this.burst(out, t, "highpass", 3850, 2520, 0.105, 0.047, 0.8);
          this.tone(out, t + 0.012, "sine", 2153, 2139, 0.12, 0.012, 0.008);
          this.burst(out, t + 0.075, "highpass", 4150, 2630, 0.09, 0.032, 0.85);
          break;
      }
    }

    event(ev) {
      if (ev?.type === "trap-arm" || ev?.type === "trap-trigger") this.trapCue(ev);
      else if (["handoff-call", "handoff", "counter-ready", "counter-hit"].includes(ev?.type)) this.chaseCue(ev);
      else super.event(ev);
    }

    chaseCue(ev) {
      if (this.ctx?.state !== "running" || this.muted || this.effectsVolume <= 0 || this.voices >= 21) return;
      const t = this.ctx.currentTime;
      if (t < (this.last[ev.type] ?? -Infinity) + .3) return;
      this.last[ev.type] = t;
      const { bus, release } = this.eventBus({ pan: (ev.x / 960 - .5) * 1.3 || 0, gain: .9 });
      const notes = {
        handoff: [659, 880, 1175], "handoff-call": [516, 414],
        "counter-ready": [349, 389], "counter-hit": [293, 587, 784]
      }[ev.type];
      notes.forEach((frequency, index) => {
        const onset = t + index * .095;
        this.tone(bus, onset, "triangle", frequency, frequency, .24, .16, .008);
        this.tone(bus, onset, "sine", frequency * 2, frequency * 1.98, .18, .065, .006);
      });
      const tail = this.ctx.createBufferSource();
      tail.buffer = this.silence;
      tail.connect(bus);
      tail.onended = release;
      tail.start(t + .49);
    }

    trapCue(ev) {
      if (this.ctx?.state !== "running" || this.muted || this.effectsVolume <= 0) return;
      const armed = ev.type === "trap-arm";
      const kind = ["confetti", "snow", "decoy"].includes(ev.kind) ? ev.kind : "confetti";
      const t = this.ctx.currentTime;
      const key = `${ev.type}:${kind}`;
      if (t < (this.last[key] ?? -Infinity) + (armed ? 0.13 : 0.24) || this.voices >= 21) return;
      this.last[key] = t;

      const pan = Number.isFinite(ev.x) ? (ev.x / 960 - 0.5) * 1.25 : 0;
      const { bus, release } = this.eventBus({ pan, gain: armed ? 0.72 : 1.0 });
      const bend = 0.975 + Math.random() * 0.05;
      const note = (type, start, end, duration, level, delay = 0) =>
        this.tone(bus, t + delay, type, start * bend, end * bend, duration, level, 0.007);
      const puff = (type, from, to, duration, level, delay = 0) =>
        this.burst(bus, t + delay, type, from * bend, to * bend, duration, level, 0.9);

      if (armed) {
        const base = { confetti: 588, snow: 764, decoy: 454 }[kind];
        note("triangle", base, base * 0.96, 0.12, 0.10);
        note("sine", base * 1.5, base * 1.5, 0.24, 0.11, 0.066);
      } else if (kind === "confetti") {
        note("sine", 230, 98, 0.19, 0.16);
        puff("bandpass", 2690, 880, 0.22, 0.27);
        [784, 988, 1175].forEach((f, index) => note("triangle", f, f * 0.992, 0.25, 0.072, 0.07 + index * 0.055));
      } else if (kind === "snow") {
        puff("lowpass", 1560, 280, 0.43, 0.23);
        note("sine", 251, 80, 0.26, 0.14);
        note("sine", 1450, 888, 0.36, 0.047, 0.06);
        note("triangle", 877, 691, 0.23, 0.057, 0.19);
      } else {
        note("triangle", 285, 710, 0.19, 0.15);
        note("sine", 890, 510, 0.17, 0.14, 0.155);
        note("triangle", 630, 425, 0.28, 0.12, 0.235);
        puff("bandpass", 1530, 1060, 0.15, 0.085, 0.17);
      }

      const tail = this.ctx.createBufferSource();
      tail.buffer = this.silence;
      tail.connect(bus);
      tail.onended = release;
      tail.start(t + 0.56);
    }
  }

  window.GameAudio = ChristmasAudio;
})();
