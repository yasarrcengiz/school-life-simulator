/** Diyalog penceresi: daktilo efekti, seçenekler (dokunma, 1-3 tuşları, E/Boşluk). */
export interface Choice { label: string; go: () => DNode | null }
export interface DNode { speaker: string; text: string; choices?: Choice[] }

export class DialogueUi {
  private root = document.getElementById('dialog')!;
  private nameEl = this.root.querySelector('.dname') as HTMLElement;
  private textEl = this.root.querySelector('.dtext') as HTMLElement;
  private choicesEl = this.root.querySelector('.dchoices') as HTMLElement;
  private node: DNode | null = null;
  private shown = 0;
  private onClose: (() => void) | null = null;

  constructor(private afterChoice: () => void = () => {}) {
    // Metne dokunma: yazıyı tamamla / (seçeneksizse) kapat
    this.root.addEventListener('pointerdown', e => {
      if ((e.target as HTMLElement).closest('button')) return;
      this.advance();
    });
  }

  get isOpen(): boolean { return this.node !== null; }

  start(node: DNode, onClose: () => void): void {
    this.onClose = onClose;
    this.show(node);
    this.root.classList.remove('hidden');
    document.body.classList.add('dialogue');
  }

  private show(node: DNode): void {
    this.node = node; this.shown = 0;
    this.nameEl.textContent = node.speaker;
    this.textEl.textContent = '';
    this.choicesEl.innerHTML = '';
    const list = node.choices && node.choices.length ? node.choices : [{ label: 'Tamam', go: () => null }];
    list.forEach((c, i) => {
      const b = document.createElement('button');
      b.textContent = `${i + 1}. ${c.label}`;
      b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.choose(i); });
      this.choicesEl.appendChild(b);
    });
    this.choicesEl.style.visibility = 'hidden';
  }

  /** Her karede çağrılır: yazıyı ilerletir. */
  update(dt: number): void {
    if (!this.node) return;
    if (this.shown < this.node.text.length) {
      this.shown = Math.min(this.node.text.length, this.shown + dt * 70);
      this.textEl.textContent = this.node.text.slice(0, Math.floor(this.shown));
      if (this.shown >= this.node.text.length) this.choicesEl.style.visibility = 'visible';
    }
  }

  /** E / Boşluk: yazı bitmediyse tamamla; bittiyse tek seçenek varsa onu seç. */
  advance(): void {
    if (!this.node) return;
    if (this.shown < this.node.text.length) {
      this.shown = this.node.text.length;
      this.textEl.textContent = this.node.text;
      this.choicesEl.style.visibility = 'visible';
      return;
    }
    const n = this.node.choices?.length ?? 0;
    if (n <= 1) this.choose(0);
  }

  choose(i: number): void {
    if (!this.node) return;
    if (this.shown < this.node.text.length) { this.advance(); return; }
    const list = this.node.choices && this.node.choices.length ? this.node.choices : [{ label: '', go: () => null }];
    const c = list[i]; if (!c) return;
    const next = c.go();
    if (next) this.show(next); else this.close();
    this.afterChoice();
  }

  close(): void {
    this.node = null;
    this.root.classList.add('hidden');
    document.body.classList.remove('dialogue');
    const cb = this.onClose; this.onClose = null; cb?.();
  }
}
