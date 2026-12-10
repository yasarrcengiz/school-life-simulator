import { describe, it, expect } from 'vitest';
import { initialOf, promptIcon, speakerMeta, styleFor } from '../src/game/dialogueStyle';
import { buildDialogue, DialogueCtx } from '../src/game/dialogues';
import type { DNode } from '../src/game/dialogueUi';
import { QuestBoard } from '../src/core/quests';
import { NPCS } from '../src/world/layout';

function stubCtx(day: number, over: Partial<DialogueCtx> = {}): DialogueCtx {
  const q = new QuestBoard(); q.sync(day);
  const flags = new Set<string>();
  return {
    day, playerName: 'Deniz', quests: q, riding: false,
    flag: k => flags.has(k), setFlag: k => { flags.add(k); },
    openLessons() {}, openAssignment() {},
    friend: { status: () => 'Yeni arkadaş', taskLabel: () => 'Yardım edeyim mi?', greet: () => 'Selam!', help: () => 'Yardım ettin.', play: () => {} },
    grant() {}, startRace: () => null, toast() {},
    ...over
  } as DialogueCtx;
}

/** Tüm seçenekleri çalıştırarak ağacı gezer (derinlik sınırlı). */
function walk(root: DNode, depth = 5): DNode[] {
  const out: DNode[] = [], seen = new Set<string>();
  const visit = (n: DNode, d: number) => {
    const key = n.speaker + '|' + n.text + '|' + (n.choices ?? []).map(c => c.label).join(',');
    if (seen.has(key) || d > depth) return; seen.add(key); out.push(n);
    for (const c of n.choices ?? []) { const next = c.go(); if (next) visit(next, d + 1); }
  };
  visit(root, 0); return out;
}

describe('Sohbet butonu stilleri', () => {
  it('etiketten uygun ikon ve öncelik çıkarır', () => {
    expect(styleFor('Sohbet et')).toEqual({ icon: '💬', kind: 'default' });
    expect(styleFor('Kabul ediyorum').kind).toBe('primary');
    expect(styleFor('Ödülü al').icon).toBe('🎁');
    expect(styleFor('Görüşürüz').kind).toBe('ghost');
    expect(styleFor('Geri dön').kind).toBe('ghost');
    expect(styleFor('Bir ipucu verir misin?').icon).toBe('💡');
    expect(styleFor('Derse katıl').kind).toBe('primary');
    expect(styleFor('Karnım acıktı').icon).toBe('🍲');
  });
  it('sayısal (quiz cevabı) seçeneklerde ikon yok', () => {
    expect(styleFor('56').icon).toBe(''); expect(styleFor('3/4').icon).toBe(''); expect(styleFor('12,5').icon).toBe('');
  });
  it('konuşan bilgisi: rol isimle aynıysa tekrar edilmez, avatar harfi unvansız', () => {
    expect(speakerMeta({ name: 'Anne', role: 'Anne', look: { shirt: 1 } }).role).toBeUndefined();
    expect(speakerMeta({ name: 'Ayşe Öğretmen', role: 'Öğretmen', look: { shirt: 1 } }).role).toBe('Öğretmen');
    expect(initialOf('Trafik Polisi Murat')).toBe('M'); expect(initialOf('Hasan Amca')).toBe('H'); expect(initialOf('Yarış Görevlisi Selin')).toBe('S');
    expect(initialOf('Ayşe Öğretmen')).toBe('A'); expect(initialOf('Anne')).toBe('A'); expect(initialOf('İpek')).toBe('İ');
  });
  it('etkileşim önerisi ikonları', () => {
    expect(promptIcon('Anne ile konuş')).toBe('💬'); expect(promptIcon('Ev kapısı')).toBe('🚪');
    expect(promptIcon('Bankta otur')).toBe('🪑'); expect(promptIcon('Bisiklet')).toBe('🚲'); expect(promptIcon('Bilinmeyen şey')).toBe('✋');
  });
});

describe('Tüm NPC diyalogları (butonlar tutarlı)', () => {
  for (const day of [0, 3]) for (const def of NPCS) {
    it(`${def.name} (gün ${day}): seçenekler ikonlu, kısa, tekrarsız`, () => {
      const nodes = walk(buildDialogue(def, stubCtx(day)));
      expect(nodes.length).toBeGreaterThan(0);
      for (const n of nodes) {
        expect(n.text.trim().length).toBeGreaterThan(0);
        const labels = (n.choices ?? []).map(c => c.label);
        expect(labels.length).toBeLessThanOrEqual(6);
        expect(new Set(labels).size).toBe(labels.length);
        for (const l of labels) {
          expect(l.length).toBeLessThanOrEqual(40);
          expect(/^\d+\s*[.)]/.test(l), `etiket numara içermemeli: ${l}`).toBe(false);
          const st = styleFor(l);
          if (!/^[\d\s.,+\-×÷/:=%]+$/.test(l) && l.length > 3) expect(st.icon.length, `ikonsuz etiket: ${l}`).toBeGreaterThan(0);
        }
      }
    });
  }
  it('her konuşmada çıkış yolu (kapatan seçenek) var', () => {
    for (const def of NPCS) {
      const root = buildDialogue(def, stubCtx(0));
      const closes = (n: DNode) => (n.choices ?? []).some(c => c.go() === null);
      expect(closes(root) || walk(root).some(closes), def.name).toBe(true);
    }
  });
});
