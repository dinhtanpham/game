export class SoundManager {
  private context?: AudioContext;
  muted = false;
  unlock() { this.context ??= new AudioContext(); void this.context.resume(); }
  private tone(frequency: number, start: number, duration: number, type: OscillatorType = 'sine', gain = 0.12) {
    if (this.muted || !this.context) return;
    const t = this.context.currentTime + start, oscillator = this.context.createOscillator(), envelope = this.context.createGain();
    oscillator.type = type; oscillator.frequency.value = frequency;
    envelope.gain.setValueAtTime(0, t); envelope.gain.linearRampToValueAtTime(gain, t + 0.012); envelope.gain.exponentialRampToValueAtTime(0.001, t + duration);
    oscillator.connect(envelope); envelope.connect(this.context.destination);
    oscillator.start(t); oscillator.stop(t + duration);
  }
  bell() { this.unlock(); [0, 0.12].forEach(t => { this.tone(1568,t,0.8); this.tone(2352,t,0.5,'sine',0.04); }); }
  /** The door chime of a store: FamilyMart's two phrases unless `brand` names another chain's shorter one. */
  chime(brand?: 'familymart' | 'seven' | 'kansai' | 'sugi') {
    this.unlock();
    const phrases = brand === 'seven' ? [[784, 659, 784, 659]] : brand === 'kansai' ? [[523, 659, 784, 1047]] : brand === 'sugi' ? [[880, 1047, 880]]
      // Two door-chime phrases; the last note of each rings out, with a breath between them.
      : [[740,587,440,587,659,880],[659,740,659,440,587]];
    phrases.forEach((phrase,p) => phrase.forEach((n,i) => {
      const last = i === phrase.length - 1;
      this.tone(n, p * 1.25 + i * 0.19, last ? 1.1 : 0.45, 'sine', last ? 0.1 : 0.08);
      this.tone(n * 2, p * 1.25 + i * 0.19, 0.25, 'sine', 0.015);
    }));
  }
  /** A crash: a low thump under a burst of crunching noise. */
  crash() {
    this.unlock();
    if (this.muted || !this.context) return;
    const ctx = this.context, t = ctx.currentTime, duration = 0.6, length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate), data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / ctx.sampleRate * 7);
    const noise = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    noise.buffer = buffer; filter.type = 'lowpass'; filter.frequency.value = 1800; gain.gain.value = 0.5;
    noise.connect(filter); filter.connect(gain); gain.connect(ctx.destination); noise.start(t); noise.stop(t + duration);
    this.tone(70, 0, 0.35, 'sine', 0.35);
  }
  success() { this.unlock(); [523,659,784,1047].forEach((n,i) => this.tone(n,i*0.1,0.35)); }
  click() { this.unlock(); this.tone(800,0,0.08,'sine',0.06); }
  shred() {
    this.unlock();
    if (this.muted || !this.context) return;
    // Paper-like: band-passed noise chopped into short tears over a low motor hum.
    const ctx = this.context, t = ctx.currentTime, duration = 0.8, length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate), data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) { const s = i / ctx.sampleRate; data[i] = (Math.random() * 2 - 1) * (0.55 + 0.45 * Math.sin(s * 2 * Math.PI * 23)) * Math.min(1, (duration - s) * 5); }
    const noise = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), envelope = ctx.createGain();
    noise.buffer = buffer; filter.type = 'bandpass'; filter.frequency.value = 2200; filter.Q.value = 0.7;
    envelope.gain.setValueAtTime(0, t); envelope.gain.linearRampToValueAtTime(0.22, t + 0.03); envelope.gain.setValueAtTime(0.22, t + duration - 0.2); envelope.gain.linearRampToValueAtTime(0, t + duration);
    noise.connect(filter); filter.connect(envelope); envelope.connect(ctx.destination); noise.start(t); noise.stop(t + duration);
    this.tone(95, 0, duration, 'triangle', 0.05);
  }
}
