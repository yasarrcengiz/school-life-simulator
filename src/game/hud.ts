/** DOM HUD: değerler değişmediyse DOM'a dokunmaz (mobilde performans). */
export class Hud {
  private cache = new Map<string, string>();
  private toastTimer = 0;

  private el<T extends HTMLElement = HTMLElement>(id: string): T { return document.getElementById(id) as T; }
  private text(id: string, v: string): void {
    if (this.cache.get(id) === v) return;
    this.cache.set(id, v);
    const e = this.el(id); if (e) e.textContent = v;
  }
  private width(id: string, pct: number): void {
    const v = Math.round(pct) + '%';
    if (this.cache.get(id) === v) return;
    this.cache.set(id, v);
    const e = this.el(id); if (e) e.style.width = v;
  }

  setClock(s: string): void { this.text('clock', s); }
  setStats(money: number, energy: number, hunger: number, happy: number, study: number): void {
    this.text('money', '₺' + money);
    this.text('energyText', Math.round(energy) + '%'); this.width('energyBar', energy);
    this.text('hungerText', Math.round(hunger) + '%'); this.width('hungerBar', hunger);
    this.text('happyText', Math.round(happy) + '%'); this.width('happyBar', happy);
    this.text('studyText', String(study));
  }
  setCart(n: number, total: number): void { this.text('cartInfo', n ? `🛒 Sepet: ${n} ürün · ₺${total}` : '🛒 Sepet boş'); }
  setQuest(title: string, body: string): void { this.text('questTitle', title); this.text('questText', body); }
  setLocation(name: string): void { this.text('location', '📍 ' + name); }

  setPrompt(name: string | null): void {
    const b = this.el('interact');
    if (!b) return;
    const label = name ? 'E · ' + name.toLocaleUpperCase('tr-TR') : '';
    if (this.cache.get('prompt') === label) return;
    this.cache.set('prompt', label);
    b.style.display = name ? 'block' : 'none';
    b.textContent = label;
  }

  toast(msg: string): void {
    const t = this.el('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => t.classList.remove('show'), 2600);
  }

  fade(on: boolean): void { this.el('fade').classList.toggle('on', on); }
}
