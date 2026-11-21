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
  chime() { this.unlock(); [740,587,440,587,659,880,659,740,659,440,587].forEach((n,i) => this.tone(n,i*0.17,0.5)); }
  success() { this.unlock(); [523,659,784,1047].forEach((n,i) => this.tone(n,i*0.1,0.35)); }
  click() { this.unlock(); this.tone(800,0,0.08,'sine',0.06); }
  shred() { this.unlock(); for (let i=0; i<16; i++) this.tone(100+Math.random()*160,i*0.045,0.07,'sawtooth',0.025); }
}
