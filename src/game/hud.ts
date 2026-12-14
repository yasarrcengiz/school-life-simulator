/** DOM HUD: değerler değişmediyse DOM'a dokunmaz (mobilde performans). */
export interface QuestLine { giver: string; title: string; progress: string; state: string }

export class Hud {
  constructor() {
    const toggles = document.querySelectorAll<HTMLButtonElement>('.hudToggle');
    let active: HTMLButtonElement | null = null;
    const close = () => {
      if (!active) return;
      active.setAttribute('aria-expanded', 'false');
      this.el(active.getAttribute('aria-controls')!).classList.remove('expanded');
      active = null;
    };
    toggles.forEach(button => button.addEventListener('click', () => {
      const wasOpen = active === button;
      close();
      if (wasOpen) return;
      active = button;
      button.setAttribute('aria-expanded', 'true');
      this.el(button.getAttribute('aria-controls')!).classList.add('expanded');
    }));
    document.addEventListener('pointerdown', event => {
      if (active && event.target instanceof Element && !event.target.closest('.hudToggle, .hud.expanded')) close();
    });
    this.el('toolsPanel').addEventListener('click', event => {
      if (event.target instanceof Element && event.target.closest('button')) close();
    });
    document.addEventListener('keydown', event => {
      if (active && event.key === 'Escape') { active.focus(); close(); }
    });
  }

  private cache = new Map<string, string>();
  private toastTimer = 0; private bannerTimer = 0;

  private el<T extends HTMLElement = HTMLElement>(id: string): T { return document.getElementById(id) as T; }
  private text(id: string, v: string): void {
    if (this.cache.get(id) === v) return;
    this.cache.set(id, v);
    const e = this.el(id); if (e) e.textContent = v;
  }
  private html(id: string, v: string): void {
    if (this.cache.get(id) === v) return;
    this.cache.set(id, v);
    const e = this.el(id); if (e) e.innerHTML = v;
  }
  private width(id: string, pct: number): void {
    const v = Math.round(pct) + '%';
    if (this.cache.get(id) === v) return;
    this.cache.set(id, v);
    const e = this.el(id); if (e) e.style.width = v;
  }

  setClock(s: string): void { this.text('clock', s); }
  setPlayer(name: string): void { this.text('playerLabel', name); }
  setGrade(grade: number): void { this.text('schoolGrade', grade + '. Sınıf'); }
  setDay(d: number): void { this.text('dayNum', String(d)); }
  setStats(money: number, energy: number, hunger: number, happy: number, study: number): void {
    this.text('money', '₺' + money);
    this.text('energyText', Math.round(energy) + '%'); this.width('energyBar', energy);
    this.text('hungerText', Math.round(hunger) + '%'); this.width('hungerBar', hunger);
    this.text('happyText', Math.round(happy) + '%'); this.width('happyBar', happy);
    this.text('studyText', String(study));
  }
  setCart(n: number, total: number): void { this.text('cartInfo', n ? `🛒 Sepet: ${n} ürün · ₺${total}` : '🛒 Sepet boş'); }
  setBall(made: number, shots: number): void { this.text('ballInfo', `🏀 Sayı: ${made} / ${shots}`); }
  setWeather(label: string): void { this.text('weatherInfo', label); }
  setLocation(name: string): void { this.text('location', '📍 ' + name); }
  setQuests(lines: QuestLine[]): void {
    const label: Record<string, string> = { offered: 'Teklif', active: 'Devam', done: 'Ödül hazır!', claimed: 'Alındı' };
    this.html('questList', lines.map(l =>
      `<div class="q ${l.state}"><span class="qp">${l.state === 'active' || l.state === 'done' ? l.progress : label[l.state]}</span><b>${l.giver}</b> · ${l.title}</div>`).join(''));
  }

  /** Etkileşim önerisi: [E] tuş ikonu + ikon + etiket (görünüm CSS'te). */
  setPrompt(name: string | null, icon = '✋'): void {
    const b = this.el('interact');
    if (!b) return;
    const key = name ? icon + '|' + name : '';
    if (this.cache.get('prompt') === key) return;
    this.cache.set('prompt', key);
    b.style.display = name ? 'flex' : 'none';
    b.replaceChildren();
    if (!name) return;
    const mk = (cls: string, t: string) => { const e = document.createElement('span'); e.className = cls; e.textContent = t; return e; };
    b.append(mk('pkey', 'E'), mk('pico', icon), mk('plabel', name));
    b.setAttribute('aria-label', name + ' (E)');
  }

  setStatus(msg: string | null): void {
    const e = this.el('statusBar');
    const v = msg ?? '';
    if (this.cache.get('status') === v) return;
    this.cache.set('status', v);
    e.style.display = msg ? 'block' : 'none'; e.textContent = v;
  }
  setRace(msg: string | null): void {
    const e = this.el('raceHud');
    const v = msg ?? '';
    if (this.cache.get('race') === v) return;
    this.cache.set('race', v);
    e.style.display = msg ? 'block' : 'none'; e.textContent = v;
  }
  /** Nişan göstergesi: null = gizli, false = nişan, true = iyi nişan. */
  setAim(state: null | boolean): void {
    const c = this.el('crosshair');
    const v = state === null ? '' : state ? 'aim aimok' : 'aim';
    if (this.cache.get('aim') === v) return;
    this.cache.set('aim', v);
    c.className = v;
  }

  toast(msg: string): void {
    const t = this.el('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => t.classList.remove('show'), 2800);
  }
  banner(html: string, ms = 1000): void {
    const b = this.el('banner');
    b.innerHTML = html; b.classList.add('show');
    clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => b.classList.remove('show'), ms);
  }

  fade(on: boolean): void { this.el('fade').classList.toggle('on', on); }
}
