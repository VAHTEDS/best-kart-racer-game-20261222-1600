// All sound is synthesised with WebAudio: an engine hum that follows the
// kart's speed, little two-note pickups, countdown beeps and a finish
// fanfare. Nothing is loaded, so the game stays silent until the first
// click or key press gives the browser permission to make noise.

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
    this.engineGain = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    return true;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur = 0.15, type = 'sine', vol = 0.25, when = 0, slideTo = null) {
    if (!this.ensure()) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  beep(final) {
    this.tone(final ? 880 : 440, final ? 0.5 : 0.22, 'square', 0.16);
  }

  coin() {
    this.tone(1318, 0.09, 'sine', 0.2);
    this.tone(1760, 0.16, 'sine', 0.2, 0.07);
  }

  itemBox() {
    this.tone(659, 0.1, 'triangle', 0.25);
    this.tone(880, 0.1, 'triangle', 0.25, 0.08);
    this.tone(1174, 0.18, 'triangle', 0.25, 0.16);
  }

  boost() {
    this.tone(220, 0.55, 'sawtooth', 0.14, 0, 880);
    this.tone(440, 0.55, 'triangle', 0.12, 0.05, 1320);
  }

  shield() {
    this.tone(523, 0.3, 'sine', 0.22, 0, 784);
  }

  oil() {
    this.tone(392, 0.25, 'sine', 0.2, 0, 196);
  }

  bump() {
    this.tone(110, 0.18, 'square', 0.22, 0, 70);
  }

  spin() {
    this.tone(740, 0.7, 'triangle', 0.22, 0, 160);
  }

  lap() {
    this.tone(784, 0.14, 'triangle', 0.25);
    this.tone(1046, 0.24, 'triangle', 0.25, 0.12);
  }

  fanfare(won) {
    const notes = won ? [523, 659, 784, 1046, 784, 1046] : [392, 440, 523, 440];
    notes.forEach((f, i) => this.tone(f, 0.32, 'triangle', 0.26, i * 0.16));
  }

  startEngine() {
    if (!this.ensure() || this.engine) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 55;
    const sub = this.ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.value = 28;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain).connect(this.master);
    osc.start();
    sub.start();
    this.engine = { osc, sub, filter };
    this.engineGain = gain;
  }

  // speedFrac 0..1 (a touch over 1 while boosting), racing turns it up.
  setEngine(speedFrac, racing) {
    if (!this.engine) return;
    const t = this.ctx.currentTime;
    const freq = 52 + speedFrac * 165;
    this.engine.osc.frequency.setTargetAtTime(freq, t, 0.06);
    this.engine.sub.frequency.setTargetAtTime(freq / 2, t, 0.06);
    this.engine.filter.frequency.setTargetAtTime(320 + speedFrac * 900, t, 0.08);
    this.engineGain.gain.setTargetAtTime(racing ? 0.045 + speedFrac * 0.05 : 0, t, 0.1);
  }

  stopEngine() {
    this.setEngine(0, false);
  }
}
