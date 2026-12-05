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

  play(kind: 'reward' | 'basket' | 'sample' | 'step' | 'door' | 'jump', pitch?: number): void {
    const context = this.context;
    if (!this.volume || context?.state !== 'running') return;
    const notes = pitch === undefined ?
      { reward: [523, 659, 784], basket: [392, 587], sample: [440, 554, 659], step: [88], door: [250, 310], jump: [185, 235] }[kind] :
      [[262, 330, 392, 440][pitch]];
    const duration = kind === 'step' ? 0.075 : 0.19;
    const volume = this.volume * (kind === 'step' ? 0.0005 : 0.0012);
    notes.forEach((note, i) => {
      const start = context.currentTime + i * 0.095;
      const tone = context.createOscillator();
      const gain = context.createGain();
      tone.type = 'sine';
      tone.frequency.value = note;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration - 0.01);
      tone.connect(gain).connect(context.destination);
      tone.start(start);
      tone.stop(start + duration);
    });
  }
}
