import { Appearance, DEFAULT_APPEARANCE, Gender, HairStyle, OutfitStyle } from '../entities/character';

const KEY = 'sls.appearance.v1';

const SHIRTS = [0x3979b9, 0xc85f83, 0x4a8a65, 0xe0a33d, 0x765aa8, 0xd94f45, 0x2fa3a8, 0x4a4f5c];
const PANTS = [0x28364a, 0x333333, 0x6c7650, 0x7a5a3a, 0x5a3f7a, 0x8a8f99];
const SKINS = [0xf3cfae, 0xe5b88f, 0xd09a73, 0xa8704a, 0x7a4d32, 0x58361f];
const HAIRS = [0x49352c, 0x171717, 0xd6a64c, 0xa94e35, 0xb9b9b9, 0x3a4aa8, 0xc85f83];

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

function load(): Appearance {
  try { const s = localStorage.getItem(KEY); if (s) return { ...DEFAULT_APPEARANCE, ...JSON.parse(s) }; } catch { /* kayıt yok */ }
  return { ...DEFAULT_APPEARANCE };
}
function save(a: Appearance): void { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* özel mod */ } }

/** Giriş ekranı: ad, cinsiyet, kıyafet, saç, aksesuar. Her değişiklik canlı önizlemeye yansır. */
export function setupCreator(onChange: (a: Appearance) => void, onStart: (a: Appearance) => void): Appearance {
  const card = document.getElementById('creatorCard')!;
  const a = load();
  card.innerHTML = '<h1>🎒 Okul Hayatına Başla</h1><p>Karakterini oluştur; solda canlı önizlemesini görürsün.</p>';

  const field = (label: string): HTMLElement => {
    const f = document.createElement('div'); f.className = 'cfield';
    const l = document.createElement('label'); l.textContent = label; f.appendChild(l); card.appendChild(f); return f;
  };
  const apply = () => { save(a); onChange(a); };

  const nameF = field('Karakter adı');
  const input = document.createElement('input');
  input.type = 'text'; input.maxLength = 14; input.value = a.name; input.placeholder = 'Adını yaz';
  input.addEventListener('input', () => { a.name = input.value.trim() || 'Öğrenci'; apply(); });
  nameF.appendChild(input);

  function options<T extends string>(label: string, list: [T, string][], get: () => T, set: (v: T) => void): void {
    const f = field(label), row = document.createElement('div'); row.className = 'opts'; f.appendChild(row);
    const btns: HTMLButtonElement[] = [];
    const paint = () => btns.forEach((b, i) => b.classList.toggle('sel', list[i][0] === get()));
    list.forEach(([v, t]) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = t;
      b.addEventListener('click', () => { set(v); paint(); apply(); });
      row.appendChild(b); btns.push(b);
    });
    paint();
    (row as HTMLElement & { repaint?: () => void }).repaint = paint;
    repaints.push(paint);
  }
  const repaints: (() => void)[] = [];

  function swatches(label: string, list: number[], get: () => number, set: (v: number) => void): void {
    const f = field(label), row = document.createElement('div'); row.className = 'swatches'; f.appendChild(row);
    const btns: HTMLButtonElement[] = [];
    const paint = () => btns.forEach((b, i) => b.classList.toggle('sel', list[i] === get()));
    list.forEach(c => {
      const b = document.createElement('button'); b.type = 'button'; b.style.background = hex(c); b.setAttribute('aria-label', hex(c));
      b.addEventListener('click', () => { set(c); paint(); apply(); });
      row.appendChild(b); btns.push(b);
    });
    paint();
  }

  options<Gender>('Cinsiyet', [['boy', 'Erkek'], ['girl', 'Kız'], ['other', 'Belirtmek istemiyorum']], () => a.gender, v => {
    a.gender = v;
    if (v === 'girl' && a.hairStyle === 'short') a.hairStyle = 'long';
    if (v === 'boy' && a.hairStyle === 'long') a.hairStyle = 'short';
    repaints.forEach(p => p());
  });
  options<OutfitStyle>('Kıyafet', [['tshirt', 'Tişört'], ['hoodie', 'Kazak'], ['uniform', 'Okul önlüğü'], ['dress', 'Elbise']], () => a.style, v => { a.style = v; });
  swatches('Üst kıyafet rengi', SHIRTS, () => a.shirt, v => { a.shirt = v; });
  swatches('Alt kıyafet rengi', PANTS, () => a.pants, v => { a.pants = v; });
  swatches('Ten rengi', SKINS, () => a.skin, v => { a.skin = v; });
  options<HairStyle>('Saç stili', [['short', 'Kısa'], ['long', 'Uzun'], ['ponytail', 'At kuyruğu']], () => a.hairStyle, v => { a.hairStyle = v; });
  swatches('Saç rengi', HAIRS, () => a.hair, v => { a.hair = v; });
  options<string>('Aksesuar', [['none', 'Yok'], ['cap', 'Şapka'], ['glasses', 'Gözlük'], ['headphones', 'Kulaklık'], ['bow', 'Toka']], () => a.accessory, v => { a.accessory = v; });

  const start = document.createElement('button');
  start.id = 'startGame'; start.type = 'button'; start.textContent = 'OYUNA BAŞLA';
  start.addEventListener('click', () => { save(a); onStart(a); });
  card.appendChild(start);
  return a;
}
