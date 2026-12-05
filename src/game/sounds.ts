export class Sounds {
  volume = 50;
  private context?: AudioContext;

  async enable(): Promise<void> {
    if (!this.volume) return;
    try {
      this.context ??= new AudioContext();
      if (this.context.state === 'suspended') await this.context.resume();
    } catch { /* Oyun ses desteği olmadan da çalışır. */ }
  }

  play(kind: 'reward' | 'basket' | 'sample'): void {
    const context = this.context;
    if (!this.volume || context?.state !== 'running') return;
    const notes = { reward: [523, 659, 784], basket: [392, 587], sample: [440, 554, 659] }[kind];
    notes.forEach((note, i) => {
      const start = context.currentTime + i * 0.095;
      const tone = context.createOscillator();
      const gain = context.createGain();
      tone.type = 'sine';
      tone.frequency.value = note;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(this.volume * 0.0012, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
      tone.connect(gain).connect(context.destination);
      tone.start(start);
      tone.stop(start + 0.19);
    });
  }
}
