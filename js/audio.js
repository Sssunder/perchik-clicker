"use strict";

(function () {
  const SOUND_FILES = ["tap1", "tap2", "tap3", "meow", "meow2", "treat", "levelup", "zoomies"];

  class PerchikAudio {
    constructor() {
      this.ctx = null;
      this.buffers = {};
      this.enabled = true;
      this.loading = false;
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

    play(name, volume = 0.75) {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;
      const buf = this.buffers[name];
      if (!buf) {
        this.synthFallback(name);
        return;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const gain = this.ctx.createGain();
      gain.gain.value = volume;
      src.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();
    }

    playTap() {
      if (!this.enabled) return;
      const r = Math.random();
      if (r < 0.13) {
        this.play(Math.random() < 0.5 ? "meow" : "meow2", 0.65);
      } else {
        const idx = 1 + Math.floor(Math.random() * 3);
        this.play("tap" + idx, 0.55);
      }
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
      const now = this.ctx.currentTime;
      notes.forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + i * 0.055);
        g.gain.setValueAtTime(0.001, now + i * 0.055);
        g.gain.exponentialRampToValueAtTime(0.11, now + i * 0.055 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0008, now + i * 0.055 + 0.35);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now + i * 0.055);
        osc.stop(now + i * 0.055 + 0.36);
      });
    }

    playSadMeow() {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(310, now + 0.42);
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(0.12, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.46);
    }

    synthFallback(name) {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      const freq = name.startsWith("tap") ? 280 : name === "levelup" ? 660 : 440;
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.06, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.13);
    }
  }

  window.PerchikAudio = new PerchikAudio();
})();
