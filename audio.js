// Tower bells in WebAudio: additive inharmonic partials through a little stone-tower reverb.
(function (root) {
  'use strict';
  const MAJOR = [0, 2, 4, 5, 7, 9, 11, 12];
  const A = {
    ctx: null, master: null, wet: null, muted: false,
    init() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      const ctx = this.ctx = new AC();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.ratio.value = 5;
      const g = this.master = ctx.createGain(); g.gain.value = 0.55;
      g.connect(comp); comp.connect(ctx.destination);
      // reverb: decaying noise impulse
      const len = ctx.sampleRate * 2.4, buf = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) { const t = i / len; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2) * (i < 800 ? i / 800 : 1); } }
      const conv = ctx.createConvolver(); conv.buffer = buf;
      const wg = this.wet = ctx.createGain(); wg.gain.value = 0.32;
      wg.connect(conv); conv.connect(g);
      this.noise = ctx.createBuffer(1, 2000, ctx.sampleRate);
      const nd = this.noise.getChannelData(0); for (let i = 0; i < 2000; i++) nd[i] = (Math.random() * 2 - 1) * (1 - i / 2000);
    },
    now() { return this.ctx ? this.ctx.currentTime : 0; },
    // frequency of bell `b` (1=treble) in a ring of n. tenor = scale[8-n], treble = high tonic.
    freq(b, n) {
      const si = 8 - b; // treble -> 7 (top of the octave), tenor -> 8-n
      return 196 * Math.pow(2, MAJOR[si] / 12);
    },
    strike(b, n, when, vel, pan) {
      if (!this.ctx || this.muted) return;
      const ctx = this.ctx, f = this.freq(b, n);
      const t = Math.max(when, ctx.currentTime);
      const out = ctx.createGain(); out.gain.value = (vel == null ? 1 : vel);
      const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (p) { p.pan.value = pan == null ? ((b - 1) / Math.max(1, n - 1) - 0.5) * 0.9 : pan; out.connect(p); p.connect(this.master); p.connect(this.wet); }
      else { out.connect(this.master); out.connect(this.wet); }
      // partials: ratio, amplitude, decay seconds (bigger bells ring longer)
      const dscale = 0.8 + (n - b) * 0.12; // tenor rings longest
      const parts = [[0.5, 0.45, 2.6], [1, 0.55, 2.0], [1.2, 0.22, 1.3], [1.5, 0.15, 1.0], [2, 0.3, 1.1], [2.5, 0.08, 0.6], [3.0, 0.07, 0.5]];
      for (const [r, a, d] of parts) {
        const o = ctx.createOscillator(); o.type = 'sine';
        o.frequency.value = f * r * (1 + (Math.random() - 0.5) * 0.002);
        const g = ctx.createGain();
        const dur = d * dscale;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(a * 0.5, t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(out);
        o.start(t); o.stop(t + dur + 0.05);
      }
      // clapper click
      const ns = ctx.createBufferSource(); ns.buffer = this.noise;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 4; bp.Q.value = 1.4;
      const ng = ctx.createGain(); ng.gain.value = 0.35;
      ns.connect(bp); bp.connect(ng); ng.connect(out); ns.start(t);
    },
    // soft tick for count-in / UI
    tick(when, f, vol) {
      if (!this.ctx || this.muted) return;
      const ctx = this.ctx, t = Math.max(when || 0, ctx.currentTime);
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f || 880;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol || 0.12, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.15);
    },
    say(text) {
      try {
        if (this.muted || !window.speechSynthesis) return;
        const u = new SpeechSynthesisUtterance(text); u.rate = 1.05; u.pitch = 0.8; u.volume = 0.9;
        speechSynthesis.cancel(); speechSynthesis.speak(u);
      } catch (e) {}
    }
  };
  root.Audio2 = A;
})(window);
