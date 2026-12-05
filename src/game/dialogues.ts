/** Tüm NPC'lerin diyalog ağaçları (seçenekli). Görevler ve ödüller QuestBoard üzerinden. */
import type { NpcDef } from '../world/layout';
import { QuestBoard, levelOf } from '../core/quests';
import { prizeFor } from '../core/race';
import type { DNode } from './dialogueUi';

export interface DialogueCtx {
  day: number;
  playerName: string;
  quests: QuestBoard;
  riding: boolean;
  /** Günlük bir kerelik eylemler için bayrak. */
  flag(key: string): boolean;
  setFlag(key: string): void;
  openLessons(): void;
  openAssignment(): void;
  friend?: {
    status(): string;
    taskLabel(): string;
    greet(): string;
    help(): string;
    play?: () => void;
  };
  grant(g: { money?: number; study?: number; happy?: number; hunger?: number }): void;
  /** Yarışı başlatır; başlatılamazsa nedenini döndürür. */
  startRace(): string | null;
  toast(msg: string): void;
}

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export interface Quiz { q: string; options: string[]; correct: number }

/** Günün sorusu: 5. sınıf düzeyi, gün ilerledikçe sayılar büyür. */
export function quizFor(day: number): Quiz {
  const r = rng(day * 7919 + 5), L = levelOf(day);
  const pick = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  let q = '', ans = 0;
  switch (day % 3) {
    case 0: { const a = pick(6, 9 + L), b = pick(3, 8 + L); q = `${a} × ${b} kaçtır?`; ans = a * b; break; }
    case 1: { const a = pick(3, 9 + L), b = pick(2, 8), c = pick(2, 5 + Math.min(L, 4)); q = `(${a} + ${b}) × ${c} işleminin sonucu kaçtır?`; ans = (a + b) * c; break; }
    default: { const b = pick(3, 8), c = pick(4, 9 + L); q = `${b * c} ÷ ${b} kaçtır?`; ans = c; break; }
  }
  const set = new Set<number>([ans]);
  while (set.size < 3) { const d = ans + (pick(1, 9) * (r() < 0.5 ? -1 : 1)); if (d > 0) set.add(d); }
  const opts = [...set].sort(() => r() - 0.5);
  return { q, options: opts.map(String), correct: opts.indexOf(ans) };
}

const pickLine = (lines: string[], day: number, salt: number) => lines[(day + salt) % lines.length];
const hash = (s: string) => [...s].reduce((a, c) => a + c.charCodeAt(0), 0);

export function buildDialogue(def: NpcDef, ctx: DialogueCtx): DNode {
  const bye = { label: 'Görüşürüz', go: () => null };
  const chat = (n: number): DNode => ({
    speaker: def.name, text: pickLine(def.lines, ctx.day, hash(def.id) + n),
    choices: [{ label: 'Başka bir şey anlat', go: () => chat(n + 1) }, { label: 'Geri dön', go: () => menu() }, bye]
  });
  const tipNode = (): DNode => ({ speaker: def.name, text: def.tip ?? 'Şehri keşfetmeye devam et!', choices: [{ label: 'Teşekkürler', go: () => menu() }] });

  const generic = (): DNode => ({
    speaker: def.name,
    text: `${pickLine(def.lines, ctx.day, hash(def.id))}`,
    choices: [
      { label: 'Sohbet et', go: () => chat(1) },
      ...(def.tip ? [{ label: 'Bir ipucu verir misin?', go: tipNode }] : []),
      bye
    ]
  });

  const menu = (): DNode => {
    switch (def.role) {
      case 'Anne': case 'Baba': return parent();
      case 'Öğretmen': return teacher();
      case 'Yarış görevlisi': return official();
      default: return ctx.friend ? student(ctx.friend) : generic();
    }
  };

  function student(friend: NonNullable<DialogueCtx['friend']>): DNode {
    const reply = (text: string): DNode => ({
      speaker: def.name, text,
      choices: [{ label: 'Tamam', go: () => menu() }, bye]
    });
    return {
      speaker: def.name,
      text: pickLine(def.lines, ctx.day, hash(def.id)) + ' · ' + friend.status(),
      choices: [
        { label: 'Sohbet et', go: () => reply(friend.greet()) },
        { label: friend.taskLabel(), go: () => reply(friend.help()) },
        ...(friend.play ? [{ label: 'Birlikte oyna', go: () => { queueMicrotask(friend.play!); return null; } }] : []),
        bye
      ]
    };
  }

  function parent(): DNode {
    const giver = def.role === 'Anne' ? 'Anne' : 'Baba';
    const q = ctx.quests.quests[giver];
    const name = ctx.playerName;
    const info = `${q.desc} (Ödül: ₺${q.reward})`;
    const extra = giver === 'Anne'
      ? { label: 'Karnım acıktı', go: (): DNode => {
          if (ctx.flag('meal')) return { speaker: def.name, text: 'Bugün yemeğini yedin bile, akşama kadar dayan canım.', choices: [{ label: 'Tamam', go: () => parent() }] };
          ctx.setFlag('meal'); ctx.grant({ hunger: 30, happy: 4 });
          return { speaker: def.name, text: 'Gel, sana sıcak bir şeyler hazırladım. Afiyet olsun!', choices: [{ label: 'Teşekkürler Anne', go: () => parent() }] };
        } }
      : { label: 'Yarış için tavsiye?', go: (): DNode => ({
          speaker: def.name,
          text: `Yarışta ilk 3 sıra para kazandırır: 1.'ye ₺${prizeFor(1, ctx.day)}, 2.'ye ₺${prizeFor(2, ctx.day)}, 3.'ye ₺${prizeFor(3, ctx.day)}. Köşelerde yavaşla, çitlere çarpma!`,
          choices: [{ label: 'Anladım', go: () => parent() }] }) };
    const small = { label: 'Nasılsın?', go: () => chat(0) };

    switch (q.state) {
      case 'offered': return {
        speaker: def.name,
        text: `${name}, bugün senden bir ricam var: ${info}`,
        choices: [
          { label: 'Kabul ediyorum', go: () => { ctx.quests.accept(giver); ctx.toast(`Görev alındı: ${q.title}`); return { speaker: def.name, text: 'Harika! Başardığında bana gel, ödülünü vereceğim.', choices: [{ label: 'Tamam', go: () => null }] }; } },
          { label: 'Sonra bakarım', go: () => null }, extra, small]
      };
      case 'active': return {
        speaker: def.name,
        text: `Görev nasıl gidiyor? ${q.title}: ${q.progress}/${q.target}. ${q.desc}`,
        choices: [extra, small, bye]
      };
      case 'done': return {
        speaker: def.name,
        text: `Aferin ${name}! Görevi tamamladın. Ödülün ₺${q.reward}.`,
        choices: [{ label: 'Ödülü al', go: () => { const m = ctx.quests.claim(giver); ctx.grant({ money: m, happy: 8 }); ctx.toast(`+₺${m} kazandın!`); return { speaker: def.name, text: 'Yarın yeni bir görevim olacak, zorluğu biraz artabilir. Hazır ol!', choices: [{ label: 'Tamam', go: () => null }] }; } }, extra]
      };
      default: return {
        speaker: def.name,
        text: 'Bugünlük bu kadar, çok iyi iş çıkardın. Yarın yeni bir görevim olacak.',
        choices: [extra, small, bye]
      };
    }
  }

  function teacher(): DNode {
    const quiz = (): DNode => {
      const z = quizFor(ctx.day);
      return {
        speaker: def.name, text: `Günün sorusu: ${z.q}`,
        choices: z.options.map((o, i) => ({
          label: o,
          go: (): DNode => {
            if (i !== z.correct) return { speaker: def.name, text: 'Hmm, tam değil. Bir daha düşün, acele etme.', choices: [{ label: 'Tekrar dene', go: quiz }, { label: 'Vazgeç', go: () => menu() }] };
            if (ctx.flag('quiz')) return { speaker: def.name, text: 'Doğru! Ama ödülü bugün zaten aldın, yarın yeni soru var.', choices: [{ label: 'Tamam', go: () => menu() }] };
            ctx.setFlag('quiz'); const m = 8 + levelOf(ctx.day) * 3; ctx.grant({ study: 2, money: m, happy: 5 });
            return { speaker: def.name, text: `Çok güzel, doğru cevap! Ders puanın arttı ve ₺${m} ödül kazandın.`, choices: [{ label: 'Teşekkürler', go: () => menu() }] };
          }
        }))
      };
    };
    return {
      speaker: def.name, text: pickLine(def.lines, ctx.day, 0),
      choices: [
        { label: 'Derse katıl', go: () => { queueMicrotask(ctx.openLessons); return null; } },
        { label: 'Öğretmenin günlük görevi', go: () => { queueMicrotask(ctx.openAssignment); return null; } },
        { label: 'Günün sorusunu sor', go: quiz },
        { label: 'Sohbet et', go: () => chat(1) },
        { label: 'Ders hakkında ipucu', go: tipNode },
        bye
      ]
    };
  }

  function official(): DNode {
    return {
      speaker: def.name, text: pickLine(def.lines, ctx.day, 0),
      choices: [
        { label: 'Yarışa katılmak istiyorum', go: () => {
          const err = ctx.startRace();
          return err ? { speaker: def.name, text: err, choices: [{ label: 'Tamam', go: () => menu() }] } : null;
        } },
        { label: 'Yarış kuralları', go: () => ({
          speaker: def.name,
          text: `Pist 2 tur, 3 rakip var. Ödüller: 1. ₺${prizeFor(1, ctx.day)}, 2. ₺${prizeFor(2, ctx.day)}, 3. ₺${prizeFor(3, ctx.day)}, 4. ₺${prizeFor(4, ctx.day)}. Çitlere çarpma, bisikletten inersen yarış iptal olur. Rakipler günler geçtikçe hızlanır.`,
          choices: [{ label: 'Anladım', go: () => menu() }] }) },
        bye
      ]
    };
  }

  return menu();
}
