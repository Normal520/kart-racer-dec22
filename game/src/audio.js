// Sunpetal Speedway — synthesized sound. No audio files: a little sawtooth
// engine that follows your speed, plus blips, honks and a finish jingle,
// all built from oscillators and filtered noise. M toggles mute.

export class KartAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.engineFilter = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch tracks speed.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 420;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    this.engineOsc2.start();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.9;
  }

  engine(speedRatio, throttle, boosting) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = 55 + speedRatio * 165 + (throttle ? 14 : 0);
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(rpm * 1.5 + 3, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(340 + speedRatio * 1500 + (boosting ? 700 : 0), t, 0.08);
    this.engineGain.gain.setTargetAtTime(0.028 + speedRatio * 0.045, t, 0.09);
  }

  engineOff() {
    if (!this.ctx) return;
    this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
  }

  tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  noise(dur, vol = 0.14, filterFreq = 1200, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = this.ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter); filter.connect(gain); gain.connect(this.master);
    src.start(t0);
  }

  play(event) {
    if (!this.ctx) return;
    switch (event) {
      case 'beep': this.tone(440, 0.16, 'square', 0.11); break;
      case 'go':
        this.tone(880, 0.42, 'square', 0.14);
        this.tone(1320, 0.42, 'sine', 0.1);
        break;
      case 'pickup':
        this.tone(784, 0.1, 'triangle', 0.16);
        this.tone(1175, 0.14, 'triangle', 0.16, null, 0.07);
        break;
      case 'boost': case 'driftBoost': case 'pad':
        this.noise(0.45, 0.13, 900);
        this.tone(320, 0.4, 'sawtooth', 0.05, 980);
        break;
      case 'shield': this.tone(660, 0.3, 'sine', 0.13, 990); break;
      case 'shieldBreak': this.noise(0.25, 0.14, 2600); this.tone(1180, 0.22, 'triangle', 0.1, 520); break;
      case 'drop': this.tone(392, 0.14, 'triangle', 0.1, 262); break;
      case 'gust':
        this.tone(196, 0.34, 'square', 0.15);
        this.tone(147, 0.34, 'square', 0.12);
        this.noise(0.4, 0.1, 600);
        break;
      case 'spin':
        this.tone(880, 0.55, 'triangle', 0.13, 220);
        break;
      case 'bump': this.noise(0.12, 0.12, 500); break;
      case 'thud': this.tone(90, 0.2, 'sine', 0.22, 45); this.noise(0.15, 0.1, 350); break;
      case 'finalLap':
        this.tone(659, 0.14, 'square', 0.1);
        this.tone(659, 0.14, 'square', 0.1, null, 0.16);
        this.tone(988, 0.3, 'square', 0.12, null, 0.32);
        break;
      case 'finish':
        [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
          this.tone(f, 0.24, 'triangle', 0.16, null, i * 0.13));
        break;
      case 'click': this.tone(720, 0.07, 'triangle', 0.1); break;
      default: break;
    }
  }
}
