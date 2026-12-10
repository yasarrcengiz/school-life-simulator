/**
 * Sohbet butonlarının görünümü (saf mantık): etiketten ikon ve öncelik türetilir,
 * konuşan NPC için avatar bilgisi üretilir. Böylece tüm diyaloglar tek tip görünür.
 */
export type ChoiceKind = 'primary' | 'default' | 'ghost';
export interface ChoiceStyle { icon: string; kind: ChoiceKind }

const tr = (s: string) => s.toLocaleLowerCase('tr-TR');

/** Sırayla denenir; ilk eşleşen kazanır. */
const RULES: { re: RegExp; icon: string; kind: ChoiceKind }[] = [
  { re: /görüşürüz|hoşça|kendine iyi/, icon: '👋', kind: 'ghost' },
  { re: /geri dön/, icon: '↩️', kind: 'ghost' },
  { re: /sonra bakarım|vazgeç|şimdi değil/, icon: '⏳', kind: 'ghost' },
  { re: /kabul/, icon: '✅', kind: 'primary' },
  { re: /ödülü al|ödül/, icon: '🎁', kind: 'primary' },
  { re: /derse katıl|dersleri?/, icon: '🎓', kind: 'primary' },
  { re: /günlük görev|görevi/, icon: '📋', kind: 'primary' },
  { re: /yarışa katıl/, icon: '🏁', kind: 'primary' },
  { re: /birlikte oyna|oyna/, icon: '🎮', kind: 'primary' },
  { re: /yardım/, icon: '🤝', kind: 'primary' },
  { re: /günün sorusu|soru/, icon: '❓', kind: 'primary' },
  { re: /tekrar dene/, icon: '🔁', kind: 'default' },
  { re: /karnım|yemek|acık/, icon: '🍲', kind: 'default' },
  { re: /kurallar/, icon: '📘', kind: 'default' },
  { re: /ipucu|tavsiye|öner/, icon: '💡', kind: 'default' },
  { re: /nasılsın|nasıl gidiyor/, icon: '🙂', kind: 'default' },
  { re: /sohbet|başka bir şey|anlat/, icon: '💬', kind: 'default' },
  { re: /teşekkür|anladım|tamam|devam/, icon: '👍', kind: 'default' }
];

/** Etiketten ikon ve öncelik. Sayısal (quiz cevabı) seçeneklerde ikon yoktur. */
export function styleFor(label: string): ChoiceStyle {
  const l = tr(label.trim());
  if (/^[\d\s.,+\-×÷/:=%]+$/.test(l) || l.length <= 3) return { icon: '', kind: 'default' };
  for (const r of RULES) if (r.re.test(l)) return { icon: r.icon, kind: r.kind };
  return { icon: '💬', kind: 'default' };
}

const ROLE_ICON: Record<string, string> = {
  'Anne': '👩', 'Baba': '👨', 'Öğretmen': '👩‍🏫', 'Öğrenci': '🧒', 'Antrenör': '🏅', 'Kasiyer': '🧾', 'Müşteri': '🛍️',
  'Şehir sakini': '🙂', 'Postacı': '📮', 'Trafik polisi': '👮', 'Yarış görevlisi': '🏁', 'Yarışçı': '🚴'
};

export interface SpeakerMeta { name: string; role?: string; icon: string; color: number }

/** Konuşan karakter: rol adı isimle aynıysa tekrar edilmez ("Anne / Anne" gibi). */
export function speakerMeta(def: { name: string; role: string; look: { shirt: number } }): SpeakerMeta {
  return { name: def.name, role: tr(def.role) === tr(def.name) ? undefined : def.role, icon: ROLE_ICON[def.role] ?? '💬', color: def.look.shirt };
}

/** Etkileşim önerisi (E tuşu) için ikon. */
export function promptIcon(label: string): string {
  const l = tr(label);
  if (/ile konuş/.test(l)) return '💬';
  if (/kapı/.test(l)) return '🚪';
  if (/bisiklet/.test(l)) return '🚲';
  if (/bank|otur/.test(l)) return '🪑';
  if (/yatak/.test(l)) return '🛏️';
  if (/gardırop/.test(l)) return '👕';
  if (/masa|pano|kitap/.test(l)) return '📚';
  if (/kasa/.test(l)) return '🧾';
  if (/top|şut/.test(l)) return '🏀';
  if (/kalk|çıkış|in$/.test(l)) return '⬆️';
  return '✋';
}

const TITLE_WORDS = new Set(['antrenör', 'kasiyer', 'postacı', 'komşu', 'trafik', 'polisi', 'yarış', 'görevlisi', 'öğretmen', 'amca', 'teyze']);
/** Avatar harfi: unvanlar atlanır ("Trafik Polisi Murat" → M, "Hasan Amca" → H). */
export function initialOf(name: string): string {
  const words = name.trim().split(/\s+/);
  const w = words.find(x => !TITLE_WORDS.has(tr(x))) ?? words[0] ?? '?';
  return w.charAt(0).toLocaleUpperCase('tr-TR');
}
