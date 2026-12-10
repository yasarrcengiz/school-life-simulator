/**
 * Sohbet arayüzü: avatar + rol başlığı, sohbet balonları ("yazıyor…" göstergesi, daktilo),
 * hızlı yanıt butonları (ikon, öncelik, tuş kısayolu), klavye gezintisi ve kapat düğmesi.
 */
import './dialogueUi.css';
import { ChoiceKind, SpeakerMeta, initialOf, styleFor } from './dialogueStyle';

export interface Choice { label: string; go: () => DNode | null; icon?: string; kind?: ChoiceKind }
export interface DNode { speaker: string; text: string; choices?: Choice[] }

type Phase = 'idle' | 'dots' | 'typing' | 'ready';
const CPS = 95;            // karakter / saniye
const DOTS_DELAY = 0.32;   // "yazıyor…" süresi (sn)
const MAX_BUBBLES = 8;

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e;
}

export class DialogueUi {
  private root = document.getElementById('dialog')!;
  private avatar = h('div', 'dlg-avatar');
  private ini = h('span');
  private ico = h('span', 'ico');
  private nameEl = h('strong', 'dlg-name');
  private roleEl = h('span', 'dlg-role');
  private thread = h('div', 'dlg-thread');
  private choicesEl = h('div', 'dlg-choices wait');
  private node: DNode | null = null;
  private phase: Phase = 'idle';
  private shown = 0; private dots = 0;
  private bubble: HTMLElement | null = null; private textEl: HTMLElement | null = null; private typingEl: HTMLElement | null = null;
  private btns: HTMLButtonElement[] = [];
  private active = 0;
  private meta: SpeakerMeta | null = null;
  private onClose: (() => void) | null = null;
  private first = true;

  constructor(private afterChoice: () => void = () => {}) {
    const r = this.root;
    r.innerHTML = '';
    r.setAttribute('role', 'dialog'); r.setAttribute('aria-label', 'Konuşma');
    this.avatar.append(this.ini, this.ico);
    const who = h('div', 'dlg-who'); who.append(this.nameEl, this.roleEl);
    const keys = h('div', 'dlg-keys');
    keys.innerHTML = '<span><kbd>E</kbd> devam</span><span><kbd>↑</kbd><kbd>↓</kbd> gez</span><span><kbd>1</kbd>–<kbd>9</kbd> seç</span><span><kbd>Esc</kbd> kapat</span>';
    const close = h('button', 'dlg-close', '✕'); close.type = 'button'; close.setAttribute('aria-label', 'Konuşmayı kapat');
    close.addEventListener('click', () => this.close());
    const head = h('div', 'dlg-head'); head.append(this.avatar, who, keys, close);
    this.thread.setAttribute('aria-live', 'polite');
    this.choicesEl.setAttribute('role', 'listbox');
    r.append(head, this.thread, this.choicesEl);

    // Balonlara dokunma: yazıyı tamamla
    this.thread.addEventListener('pointerdown', () => { if (this.phase === 'dots' || this.phase === 'typing') this.advance(); });
    document.addEventListener('keydown', e => this.onKey(e));
  }

  get isOpen(): boolean { return this.node !== null; }

  start(node: DNode, onClose: () => void, meta?: SpeakerMeta): void {
    this.onClose = onClose;
    this.meta = meta ?? { name: node.speaker, icon: '💬', color: 0x3979b9 };
    const m = this.meta;
    this.nameEl.textContent = m.name; this.roleEl.textContent = m.role ?? '';
    this.ini.textContent = initialOf(m.name); this.ico.textContent = m.icon;
    this.avatar.style.setProperty('--c', '#' + m.color.toString(16).padStart(6, '0'));
    this.root.setAttribute('aria-label', `${m.name} ile konuşma`);
    this.thread.innerHTML = '';
    this.first = true;
    this.show(node);
    this.root.classList.remove('hidden');
    document.body.classList.add('dialogue');
  }

  private scroll(): void { this.thread.scrollTop = this.thread.scrollHeight; }

  private show(node: DNode): void {
    this.node = node; this.shown = 0;
    for (const m of this.thread.querySelectorAll('.dlg-msg.npc')) m.classList.add('past');
    while (this.thread.children.length >= MAX_BUBBLES) this.thread.firstElementChild?.remove();
    // Seçenekleri hazırla (yazı bitince görünür)
    this.choicesEl.innerHTML = ''; this.btns = []; this.active = 0;
    const list = node.choices && node.choices.length ? node.choices : [{ label: 'Devam', go: () => null as DNode | null }];
    list.forEach((c, i) => {
      const st = styleFor(c.label), kind = c.kind ?? (list.length === 1 ? 'primary' : st.kind), icon = c.icon ?? st.icon;
      const b = h('button', `dlg-choice ${kind}`); b.type = 'button'; b.setAttribute('role', 'option');
      b.setAttribute('aria-keyshortcuts', String(i + 1));
      b.append(h('span', 'key', String(i + 1)));
      if (icon) b.append(h('span', 'ic', icon));
      b.append(h('span', 'tx', c.label), h('span', 'go', '›'));
      b.style.setProperty('--d', `${i * 45}ms`);
      b.addEventListener('click', () => this.choose(i));
      b.addEventListener('mouseenter', () => this.setActive(i));
      this.choicesEl.appendChild(b); this.btns.push(b);
    });
    this.choicesEl.classList.add('wait');
    // "yazıyor…" göstergesi, sonra metin
    this.dots = reduced() ? 0 : (this.first ? DOTS_DELAY * 0.7 : DOTS_DELAY);
    this.first = false;
    if (this.dots > 0) {
      this.phase = 'dots';
      this.typingEl = h('div', 'dlg-msg npc typing'); this.typingEl.append(h('i'), h('i'), h('i'));
      this.thread.appendChild(this.typingEl);
    } else this.beginTyping();
    this.scroll();
  }

  private beginTyping(): void {
    this.typingEl?.remove(); this.typingEl = null;
    this.bubble = h('div', 'dlg-msg npc'); this.textEl = h('span'); this.bubble.append(this.textEl, h('span', 'cur'));
    this.thread.appendChild(this.bubble);
    this.phase = 'typing'; this.shown = 0;
    this.scroll();
  }

  private finishTyping(): void {
    if (!this.node) return;
    if (this.textEl) this.textEl.textContent = this.node.text;
    this.bubble?.querySelector('.cur')?.remove();
    this.phase = 'ready';
    this.choicesEl.classList.remove('wait');
    this.setActive(0);
    this.scroll();
  }

  private setActive(i: number): void {
    if (!this.btns.length) return;
    this.active = (i + this.btns.length) % this.btns.length;
    this.btns.forEach((b, k) => b.classList.toggle('active', k === this.active));
  }

  /** Her karede çağrılır: "yazıyor…" ve daktilo ilerler. */
  update(dt: number): void {
    if (!this.node) return;
    if (this.phase === 'dots') { this.dots -= dt; if (this.dots <= 0) this.beginTyping(); }
    else if (this.phase === 'typing') {
      this.shown = Math.min(this.node.text.length, this.shown + dt * CPS);
      if (this.textEl) this.textEl.textContent = this.node.text.slice(0, Math.floor(this.shown));
      this.scroll();
      if (this.shown >= this.node.text.length) this.finishTyping();
    }
  }

  /** E / Boşluk: yazıyı tamamla; hazırsa ve tek seçenek varsa onu seç. */
  advance(): void {
    if (!this.node) return;
    if (this.phase === 'dots') this.beginTyping();
    if (this.phase === 'typing') { this.finishTyping(); return; }
    if (this.phase === 'ready' && (this.node.choices?.length ?? 0) <= 1) this.choose(0);
  }

  choose(i: number): void {
    if (!this.node) return;
    if (this.phase !== 'ready') { this.advance(); return; }
    const list = this.node.choices && this.node.choices.length ? this.node.choices : [{ label: 'Devam', go: () => null as DNode | null }];
    const c = list[i]; if (!c) return;
    const me = h('div', 'dlg-msg me', c.label);
    this.thread.appendChild(me);
    const next = c.go();
    if (next) this.show(next); else this.close();
    this.afterChoice();
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.node || this.phase !== 'ready') return;
    if (e.code === 'ArrowDown' || e.code === 'ArrowRight') { e.preventDefault(); this.setActive(this.active + 1); }
    else if (e.code === 'ArrowUp' || e.code === 'ArrowLeft') { e.preventDefault(); this.setActive(this.active - 1); }
    else if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); this.choose(this.active); }
  }

  close(): void {
    this.node = null; this.phase = 'idle';
    this.root.classList.add('hidden');
    document.body.classList.remove('dialogue');
    const cb = this.onClose; this.onClose = null; cb?.();
  }
}
