export class SoundRack {
  constructor() {
    this.enabled = false;
    this.context = null;
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
  }

  toggle() {
    this.enabled = !this.enabled;
    return this.enabled;
  }

  play(kind = 'tap') {
    if (!this.enabled) return;
    const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioContextClass) return;
    try {
      this.context ??= new AudioContextClass();
      if (this.context.state === 'suspended') this.context.resume();
      const now = this.context.currentTime;
      const preset = {
        tap: [420, 0.045, 'triangle'],
        card: [280, 0.08, 'square'],
        lock: [540, 0.12, 'triangle'],
        deny: [145, 0.11, 'square'],
        score: [820, 0.18, 'sine'],
        sweep: [220, 0.18, 'sawtooth'],
        focus: [650, 0.13, 'triangle'],
        veil: [185, 0.16, 'triangle'], 
        capture: [880, 0.23, 'sine'],
        impact: [185, 0.2, 'square'],
        win: [740, 0.36, 'triangle'],
        loss: [145, 0.32, 'square'],
      }[kind] ?? [420, 0.05, 'triangle'];
      const [frequency, duration, type] = preset;
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, now);
      if (kind === 'sweep') oscillator.frequency.exponentialRampToValueAtTime(95, now + duration);
      else if (kind === 'capture' || kind === 'win') oscillator.frequency.exponentialRampToValueAtTime(frequency * 1.55, now + duration);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.075, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      oscillator.connect(gain);
      gain.connect(this.context.destination);
      oscillator.start(now);
      oscillator.stop(now + duration + 0.02);
    } catch {
      // Audio is decorative; a browser audio policy must never block an action.
    }
  }
}
