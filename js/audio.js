"use strict";

(function () {
  const SOUND_FILES = ["tap1", "tap2", "tap3", "meow", "meow2", "treat", "levelup", "zoomies"];

  class PerchikAudio {
    constructor() {
      this.ctx = null;
      this.buffers = {};
      this.enabled = true;
      this.loading = false;
      this._noiseBuf = null;
    }

    setEnabled(val) {
      this.enabled = !!val;
      if (this.enabled) this.init();
    }

    init() {
      if (!this.enabled) return;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!this.ctx) {
        this.ctx = new Ctx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      if (this.loading) return;
      this.loading = true;
      for (const name of SOUND_FILES) {
        fetch("assets/sounds/" + name + ".wav")
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
          .then((buf) => this.ctx.decodeAudioData(buf))
          .then((decoded) => {
            this.buffers[name] = decoded;
          })
          .catch(() => {});
      }
    }

    play(name, volume = 0.72, rate = 1) {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;
      const buf = this.buffers[name];
      if (!buf) {
        this.synthFallback(name, rate);
        return;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      if (rate !== 1) src.playbackRate.value = Math.max(0.65, Math.min(1.5, rate));
      const gain = this.ctx.createGain();
      gain.gain.value = volume;
      src.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();
    }

    _tone(freqStart, freqEnd, dur = 0.16, type = "sine", vol = 0.08, delay = 0) {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;
      const t0 = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, t0);
      if (freqEnd && freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + dur);
      }
      g.gain.setValueAtTime(0.001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.025, dur * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    }

    playTap(combo = 1) {
      if (!this.enabled) return;
      const r = Math.random();
      const pitchShift = 0.94 + Math.min(0.22, combo * 0.008) + (Math.random() - 0.5) * 0.12;
      if (r < 0.14) {
        this.play(Math.random() < 0.5 ? "meow" : "meow2", 0.62, 0.95 + Math.random() * 0.14);
      } else if (r < 0.22) {
        this.playPurr();
      } else {
        const idx = 1 + Math.floor(Math.random() * 3);
        this.play("tap" + idx, 0.52, pitchShift);
      }
    }

    playCrit() {
      this._tone(660, 990, 0.12, "triangle", 0.09, 0);
      this._tone(990, 1320, 0.16, "sine", 0.08, 0.055);
    }

    playUiTick() {
      this._tone(520, 420, 0.055, "sine", 0.045, 0);
    }

    playBuy(cost = 20) {
      const base = 420 + Math.min(260, Math.log10(Math.max(10, cost)) * 38);
      this._tone(base, base * 1.25, 0.1, "triangle", 0.08, 0);
      this._tone(base * 1.5, base * 1.5, 0.16, "sine", 0.075, 0.06);
    }

    playTalk() {
      const variant = Math.floor(Math.random() * 3);
      if (variant === 0) {
        this.play("meow", 0.65, 1.06);
      } else if (variant === 1) {
        this.play("meow2", 0.65, 0.96);
      } else {
        // Playful questioning cat trill: "mrr-meow?"
        this._tone(340, 470, 0.11, "triangle", 0.08, 0);
        this._tone(430, 620, 0.18, "triangle", 0.09, 0.11);
      }
    }

    playCandleBlow() {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;
      const sr = this.ctx.sampleRate || 44100;
      const len = Math.floor(sr * 0.36);
      if (!this._noiseBuf || this._noiseBuf.length !== len) {
        const buf = this.ctx.createBuffer(1, len, sr);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this._noiseBuf = buf;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = this._noiseBuf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      const now = this.ctx.currentTime;
      filter.frequency.setValueAtTime(950, now);
      filter.frequency.exponentialRampToValueAtTime(320, now + 0.34);
      filter.Q.value = 1.4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(0.18, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.ctx.destination);
      src.start(now);
      src.stop(now + 0.36);
    }

    playGiftOpen() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => {
        this._tone(f, f * 1.01, 0.24, "triangle", 0.095, i * 0.07);
      });
    }

    playSnackCatch(ico) {
      if (ico === "🍦") {
        this._tone(784, 1046.5, 0.13, "sine", 0.085, 0);
        this._tone(1046.5, 1318.5, 0.16, "sine", 0.075, 0.055);
      } else if (ico === "🐙") {
        this._tone(290, 620, 0.19, "triangle", 0.095, 0);
      } else {
        this.play("treat", 0.72, 0.94 + Math.random() * 0.18);
      }
    }

    playBonk() {
      this._tone(210, 82, 0.22, "sawtooth", 0.09, 0);
    }

    playAchievement() {
      this._tone(659.25, 659.25, 0.14, "sine", 0.085, 0);
      this._tone(987.77, 987.77, 0.28, "triangle", 0.09, 0.09);
    }

    playWhimComplete() {
      [523.25, 659.25, 880].forEach((f, i) => {
        this._tone(f, f, 0.16, "triangle", 0.08, i * 0.05);
      });
    }

    playPurr() {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const master = this.ctx.createGain();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(56, now);
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(24, now);
      lfoGain.gain.setValueAtTime(0.06, now);

      master.gain.setValueAtTime(0.001, now);
      master.gain.exponentialRampToValueAtTime(0.09, now + 0.08);
      master.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

      lfo.connect(lfoGain);
      lfoGain.connect(master.gain);
      osc.connect(master);
      master.connect(this.ctx.destination);

      osc.start(now);
      lfo.start(now);
      osc.stop(now + 0.56);
      lfo.stop(now + 0.56);
    }

    playGolden() {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;
      const notes = [587.33, 783.99, 987.77, 1174.66];
      notes.forEach((freq, i) => {
        this._tone(freq, freq, 0.32, "sine", 0.1, i * 0.055);
      });
    }

    playSadMeow() {
      this._tone(520, 305, 0.44, "triangle", 0.11, 0);
    }

    synthFallback(name, rate = 1) {
      const base = name.startsWith("tap") ? 280 : name === "levelup" ? 660 : name.startsWith("meow") ? 460 : 420;
      this._tone(base * rate, base * rate * 0.9, 0.13, "triangle", 0.065, 0);
    }
  }

  window.PerchikAudio = new PerchikAudio();
})();
