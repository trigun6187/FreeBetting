export class CasinoAudio {
  constructor(enabled = true) {
    this.enabled = enabled;
    this.ctx = null;
    this.master = null;
  }

  ensure() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.5 : 0;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(enabled ? 0.5 : 0, this.ctx.currentTime, 0.02);
    }
  }

  chip() {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.055);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.07, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  click() {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.08);
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  tick(intensity = 1, kind = 'fret') {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const strength = Math.max(0, Math.min(1, intensity));
    const level = 0.025 + 0.06 * strength;

    // Short ivory-on-fret clack: a filtered noise burst plus a tiny high ping.
    const burstSeconds = 0.045;
    const burst = ctx.createBuffer(1, Math.floor(ctx.sampleRate * burstSeconds), ctx.sampleRate);
    const data = burst.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      const decay = Math.exp(-i / (ctx.sampleRate * 0.008));
      data[i] = (Math.random() * 2 - 1) * decay;
    }
    const source = ctx.createBufferSource();
    source.buffer = burst;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2300 + strength * 900, now);
    filter.Q.value = 2.6;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(level, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + burstSeconds);
    source.connect(filter).connect(noiseGain).connect(this.master);
    source.start(now);

    const ping = ctx.createOscillator();
    const pingGain = ctx.createGain();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(1600 + strength * 500, now);
    ping.frequency.exponentialRampToValueAtTime(1100, now + 0.03);
    pingGain.gain.setValueAtTime(level * 0.55, now);
    pingGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    ping.connect(pingGain).connect(this.master);
    ping.start(now);
    ping.stop(now + 0.05);

    if (kind === 'deflector') {
      const thud = ctx.createOscillator();
      const thudGain = ctx.createGain();
      thud.type = 'triangle';
      thud.frequency.setValueAtTime(250, now);
      thud.frequency.exponentialRampToValueAtTime(120, now + 0.075);
      thudGain.gain.setValueAtTime(level * 1.35, now);
      thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      thud.connect(thudGain).connect(this.master);
      thud.start(now);
      thud.stop(now + 0.1);
    }
  }

  spin(durationMs = 8600) {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const end = now + durationMs / 1000;
    const source = ctx.createBufferSource();
    const length = Math.floor(ctx.sampleRate * 2.2);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.025 * white) / 1.025;
      data[i] = last * 3.4;
    }
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.9;
    filter.frequency.setValueAtTime(940, now);
    filter.frequency.exponentialRampToValueAtTime(230, end);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.25);
    gain.gain.setValueAtTime(0.035, Math.max(now + 0.4, end - 1.4));
    gain.gain.exponentialRampToValueAtTime(0.0001, end);

    source.connect(filter).connect(gain).connect(this.master);
    source.start(now);
    source.stop(end + 0.05);
  }

  win() {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, index) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + index * 0.085;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.11, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
      osc.connect(gain).connect(this.master);
      osc.start(start);
      osc.stop(start + 0.6);
    });
  }

  lose() {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(105, now + 0.28);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.4);
  }
}
