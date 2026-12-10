(function () {
  "use strict";

  const LIMITS = {
    step: 0.13, enemyStep: 0.20, punch: 0.085, kick: 0.095, throw: 0.11,
    impact: 0.05, miss: 0.09, break: 0.08, playerHit: 0.14, enemyHit: 0.07,
    playerDown: 0.55, enemyDown: 0.11, loot: 0.20, escape: 0.30, wave: 0.55,
    win: 0.65, lose: 0.65, pickup: 0.12, windup: 0.22, dash: 0.20, save: 0.19,
  };

  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const pitch = (midi) => 440 * 2 ** ((midi - 69) / 12);

  class GameAudio {
    constructor() {
      this.musicVolume = 0.50;
      this.effectsVolume = 0.8;
      this.muted = false;
      this.ctx = null;
      this.last = Object.create(null);
      this.voices = 0;
      this.nextBeat = 0;
      this.beat = 0;
      this.active = false;
      this.requestedActive = false;
      this.intensity = 0;
      this.room = "";
    }

    unlock() {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return Promise.resolve(false);

      try {
        if (!this.ctx) this.createGraph(new Audio());
        return Promise.resolve(this.ctx.resume()).then(() => {
          if (this.ctx.state !== "running") return false;
          if (!this.clock) this.clock = setInterval(() => this.advance(), 90);
          this.advance();
          return true;
        }, () => false);
      } catch {
        return Promise.resolve(false);
      }
    }

    createGraph(ctx) {
      this.ctx = ctx;
      this.music = ctx.createGain();
      this.effects = ctx.createGain();
      this.world = ctx.createGain();
      this.scoreBed = ctx.createGain();
      this.master = ctx.createGain();
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.knee.value = 10;
      limiter.ratio.value = 10;
      limiter.attack.value = 0.005;
      limiter.release.value = 0.15;

      this.world.connect(this.effects);
      this.scoreBed.connect(this.music);
      this.music.connect(limiter);
      this.effects.connect(limiter);
      limiter.connect(this.master);
      this.master.connect(ctx.destination);
      this.music.gain.value = this.musicVolume;
      this.effects.gain.value = this.effectsVolume;
      this.master.gain.value = this.muted ? 0 : 0.92;
      this.world.gain.value = 0;
      this.scoreBed.gain.value = 0;

      this.noise = this.makeNoise();
      this.silence = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
      this.makeAmbience();
    }

    makeNoise() {
      const frames = this.ctx.sampleRate * 4;
      const buffer = this.ctx.createBuffer(1, frames, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let seed = 21744931;
      for (let i = 0; i < frames; i += 1) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        data[i] = seed / 2147483648 - 1;
      }
      return buffer;
    }

    makeAmbience() {
      const ctx = this.ctx;
      const source = ctx.createBufferSource();
      source.buffer = this.noise;
      source.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = "lowpass";
      rainFilter.frequency.value = 390;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = "bandpass";
      windFilter.frequency.value = 165;
      windFilter.Q.value = 0.64;
      const rain = ctx.createGain();
      const wind = ctx.createGain();
      rain.gain.value = 0.105;
      wind.gain.value = 0.060;
      source.connect(rainFilter);
      source.connect(windFilter);
      rainFilter.connect(rain);
      windFilter.connect(wind);
      rain.connect(this.world);
      wind.connect(this.world);
      this.rainFilter = rainFilter;

      const flutter = ctx.createOscillator();
      const fluctuation = ctx.createGain();
      flutter.frequency.value = 0.12;
      fluctuation.gain.value = 0.028;
      flutter.connect(fluctuation);
      fluctuation.connect(wind.gain);
      flutter.start();
      source.start();
    }

    setLevel(gain, value, glide = 0.035) {
      if (gain) gain.gain.setTargetAtTime(value, this.ctx.currentTime, glide);
    }

    setMusicVolume(value) {
      if (!Number.isFinite(Number(value))) return;
      this.musicVolume = clamp(Number(value), 0, 1);
      this.setLevel(this.music, this.musicVolume);
    }

    setEffectsVolume(value) {
      if (!Number.isFinite(Number(value))) return;
      this.effectsVolume = clamp(Number(value), 0, 1);
      this.setLevel(this.effects, this.effectsVolume);
    }

    setMuted(value) {
      this.muted = Boolean(value);
      this.setLevel(this.master, this.muted ? 0 : 0.92);
    }

    volumes({ music, effects, muted } = {}) {
      if (music != null) this.setMusicVolume(music);
      if (effects != null) this.setEffectsVolume(effects);
      if (muted != null) this.setMuted(muted);
    }

    playing(value) {
      this.requestedActive = Boolean(value);
      this.advance();
    }

    setRoom(room) {
      if (room !== this.room) {
        this.room = room;
        this.colorAmbience();
      }
    }

    colorAmbience() {
      if (!this.rainFilter) return;
      const bright = /kitchen|entry|hall|porch|foyer/i.test(String(this.room));
      this.rainFilter.frequency.setTargetAtTime(bright ? 960 : 390, this.ctx.currentTime, 0.32);
    }

    update({ active, intensity, room } = {}) {
      if (intensity != null) this.intensity = clamp(Number(intensity) || 0, 0, 1);
      if (room != null) this.setRoom(room);
      if (active != null) this.playing(active);
    }

    advance() {
      if (!this.ctx || this.ctx.state !== "running") return;

      const now = this.ctx.currentTime;
      const active = this.requestedActive;
      if (active !== this.active || !this.nextBeat) {
        this.active = active;
        this.setLevel(this.world, active ? 0.89 : 0.14, 0.25);
        this.setLevel(this.scoreBed, active ? 1 : 0.20, 0.22);
        this.nextBeat = now + 0.035;
        this.colorAmbience();
      }

      if (now + 0.15 < this.nextBeat) return;
      if (now - this.nextBeat > 0.20) this.nextBeat = now + 0.04;
      if (!this.muted && this.musicVolume > 0) this.pulse(this.nextBeat);
      this.beat = (this.beat + 1) % 32;
      this.nextBeat += active ? 0.34 - this.intensity * 0.06 : 0.46;
    }

    event(ev) {
      if (!ev) return;
      const actor = ev.target?.type || ev.target || ev.actor;
      let name = ev.type;
      if (name === "hit") name = actor === "player" ? "playerHit" : "enemyHit";
      if (name === "death") name = actor === "player" ? "playerDown" : "enemyDown";
      if (name === "step" && ev.actor === "robber") name = "enemyStep";
      const pan = Number.isFinite(ev.pan) ? ev.pan : (Number.isFinite(ev.x) ? (ev.x / 960 - 0.5) * 1.25 : 0);
      const gain = ev.gain ?? (ev.actor === "robber" && name === "enemyStep" ? 0.63 : 1);
      this.play(name, { ...ev, pan, gain });
    }

    pulse(t) {
      const root = [38, 35, 38, 39][Math.floor(this.beat / 8)];
      const pulse = this.beat % 8;
      const bus = this.scoreBed;
      if (pulse === 0) {
        this.tone(bus, t, "sine", pitch(root), pitch(root) * 0.996, 1.65, 0.085, 0.31);
        this.tone(bus, t, "triangle", pitch(root + 7), pitch(root + 7), 1.8, 0.019, 0.38);
      }
      if (pulse === 2 || pulse === 6 || (this.intensity > 0.55 && pulse === 4)) {
        const interval = pulse === 6 ? 13 : 12;
        this.tone(bus, t, "sine", pitch(root + interval), pitch(root + interval), 0.26, 0.034, 0.026);
      }
      if (this.beat % 16 === 5 || this.beat % 16 === 12) {
        const over = this.beat % 16 === 5 ? 67 : 65;
        this.tone(bus, t, "sine", pitch(over), pitch(over) * 0.994, 1.2, 0.012, 0.17);
      }
    }

    eventBus(details) {
      const ctx = this.ctx;
      const bus = ctx.createGain();
      bus.gain.value = clamp(Number(details.gain ?? 1) || 0, 0, 1.25);
      const pan = clamp(Number(details.pan) || 0, -0.8, 0.8);
      let panner;
      if (pan && ctx.createStereoPanner) {
        panner = ctx.createStereoPanner();
        panner.pan.value = pan;
        bus.connect(panner);
        panner.connect(this.effects);
      } else {
        bus.connect(this.effects);
      }
      this.voices += 1;
      return {
        bus,
        release: () => {
          bus.disconnect();
          if (panner) panner.disconnect();
          this.voices -= 1;
        },
      };
    }

    play(name, details = {}) {
      if (!this.ctx || this.ctx.state !== "running" || this.muted || this.effectsVolume <= 0) return;
      name = ({ footstep: "step", robberStep: "enemyStep", hit: "enemyHit", playerDeath: "playerDown",
        enemyDeath: "enemyDown", robberDown: "enemyDown", lootPickup: "loot", swing: "miss" })[name] || name;
      if (!Object.hasOwn(LIMITS, name)) return;
      const t = this.ctx.currentTime;
      // The fatal fall already has a closing note. Reserve the loss cue for an escape.
      if (name === "lose" && t - (this.last.playerDown ?? -Infinity) < 0.25) return;
      if (t < (this.last[name] ?? -Infinity) + LIMITS[name]) return;
      const priority = ["playerDown", "enemyDown", "win", "lose", "escape"].includes(name);
      if (this.voices >= (priority ? 21 : 13)) return;
      this.last[name] = t;
      const { bus, release } = this.eventBus(details);
      const tune = 0.91 + Math.random() * 0.18;
      let duration = 0;
      const tone = (type, from, to, length, level, delay = 0, attack = 0.007) => {
        duration = Math.max(duration, delay + length);
        this.tone(bus, t + delay, type, from * tune, to * tune, length, level, attack);
      };
      const noise = (type, from, to, length, level, delay = 0, resonance = 0.7) => {
        duration = Math.max(duration, delay + length);
        this.burst(bus, t + delay, type, from * tune, to * tune, length, level, resonance);
      };

      switch (name) {
        case "step":
        case "enemyStep": {
          const heavy = name === "enemyStep";
          const bright = /kitchen|tile|entry|hall/i.test(String(details.room || details.kind || this.room));
          noise("bandpass", bright ? 1130 : 570, 225, heavy ? 0.095 : 0.072, heavy ? 0.07 : 0.05);
          tone("sine", heavy ? 92 : 133, 61, heavy ? 0.085 : 0.05, heavy ? 0.052 : 0.034);
          break;
        }
        case "pickup":
          noise("bandpass", 1520, 670, 0.10, 0.12);
          tone("sine", 550, 690, 0.11, 0.075, 0.035);
          break;
        case "windup":
          noise("bandpass", 310, 780, 0.15, 0.09, 0, 2.3);
          tone("triangle", 186, 205, 0.13, 0.047);
          break;
        case "punch":
          noise("bandpass", 1220, 690, 0.083, 0.12);
          tone("sine", 200, 96, 0.083, 0.125);
          break;
        case "kick":
          noise("lowpass", 1070, 340, 0.13, 0.18);
          tone("sine", 122, 46, 0.16, 0.22);
          break;
        case "throw": {
          const heavy = /pan|toolbox|plant/i.test(String(details.kind));
          noise("bandpass", heavy ? 230 : 380, heavy ? 1180 : 1920, heavy ? 0.22 : 0.14, 0.19, 0, 1.2);
          tone("sine", heavy ? 333 : 570, heavy ? 134 : 284, 0.11, 0.065, 0.035, 0.017);
          break;
        }
        case "miss":
          noise("bandpass", 460, 1260, 0.11, 0.16, 0, 1.8);
          break;
        case "dash":
          noise("bandpass", 1600, 260, 0.19, 0.18);
          tone("sine", 125, 62, 0.13, 0.11);
          break;
        case "impact": {
          const kind = String(details.material || details.kind || "");
          const hard = /ceramic|glass|metal|steel|mug|pan|kettle|toolbox|vase|lamp/i.test(kind);
          noise("bandpass", hard ? 2300 : 980, hard ? 980 : 300, 0.106, 0.23);
          tone(hard ? "triangle" : "sine", hard ? 282 : 176, hard ? 214 : 67, 0.13, 0.16);
          break;
        }
        case "break":
          for (let piece = 0; piece < 4; piece += 1) {
            const start = 2900 + piece * 430;
            noise("highpass", start, start * 0.64, 0.085 + piece * 0.016, 0.12 - piece * 0.014, piece * 0.048);
          }
          tone("triangle", 1310, 1115, 0.13, 0.065, 0.025);
          break;
        case "enemyHit":
          noise("bandpass", 465, 258, 0.15, 0.19, 0.035, 3.2);
          tone("triangle", 125, 83, 0.15, 0.13, 0.038, 0.020);
          break;
        case "playerHit":
          noise("bandpass", 1130, 610, 0.13, 0.13, 0.02, 2.0);
          tone("triangle", 282, 182, 0.15, 0.15, 0.021, 0.025);
          tone("sine", 92, 49, 0.23, 0.18);
          break;
        case "enemyDown":
          noise("bandpass", 535, 255, 0.26, 0.21, 0.018, 2.4);
          tone("triangle", 137, 65, 0.26, 0.15, 0.015, 0.035);
          tone("sine", 88, 42, 0.26, 0.18, 0.21);
          noise("lowpass", 870, 220, 0.17, 0.15, 0.21);
          break;
        case "playerDown":
          tone("triangle", 287, 125, 0.38, 0.14, 0, 0.065);
          noise("bandpass", 900, 390, 0.25, 0.095, 0, 2.1);
          tone("sine", 93, 30, 0.82, 0.25, 0.14, 0.07);
          tone("sine", 220, 196, 0.94, 0.07, 0.22, 0.14);
          break;
        case "loot":
          tone("triangle", 680, 650, 0.23, 0.16);
          tone("sine", 1005, 970, 0.24, 0.13, 0.082);
          noise("highpass", 2080, 1270, 0.09, 0.085);
          break;
        case "save":
          tone("sine", 392, 392, 0.20, 0.13);
          tone("triangle", 587, 587, 0.28, 0.11, 0.07);
          break;
        case "escape":
          noise("lowpass", 690, 210, 0.21, 0.24);
          tone("triangle", 256, 232, 0.40, 0.14, 0.06, 0.075);
          tone("triangle", 186, 141, 0.55, 0.105, 0.28, 0.095);
          break;
        case "wave":
        case "win":
          [146.83, 220, 293.66, 369.99].forEach((note, index) => {
            const win = name === "win";
            tone(index < 2 ? "triangle" : "sine", note, note, win ? 1.38 : 0.77, 0.11 - index * 0.013,
              index * (win ? 0.095 : 0.055), 0.082);
          });
          break;
        case "lose":
          tone("triangle", 169, 92, 0.76, 0.105, 0.10, 0.12);
          tone("sine", 102, 52, 0.94, 0.17, 0.10, 0.13);
          break;
      }

      // Release against the audio clock so suspend/resume cannot cut an envelope short.
      const tail = this.ctx.createBufferSource();
      tail.buffer = this.silence;
      tail.connect(bus);
      tail.onended = release;
      tail.start(t + duration + 0.025);
    }

    envelope(out, t, length, level, attack) {
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(level, t + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
      gain.connect(out);
      return gain;
    }

    tone(out, t, type, from, to, length, level, attack) {
      const osc = this.ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(to, t + length);
      osc.connect(this.envelope(out, t, length, level, attack));
      osc.start(t);
      osc.stop(t + length + 0.01);
    }

    burst(out, t, type, from, to, length, level, resonance) {
      const source = this.ctx.createBufferSource();
      source.buffer = this.noise;
      const filter = this.ctx.createBiquadFilter();
      filter.type = type;
      filter.Q.value = resonance;
      filter.frequency.setValueAtTime(from, t);
      filter.frequency.exponentialRampToValueAtTime(to, t + length);
      source.connect(filter);
      filter.connect(this.envelope(out, t, length, level, 0.009));
      source.start(t, Math.random() * 3, length + 0.01);
    }
  }

  window.GameAudio = GameAudio;
})();
