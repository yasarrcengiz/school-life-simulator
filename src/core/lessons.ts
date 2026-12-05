import { seededRandom } from '../world/layout';

export const ACTIVITIES = {
  math: { name: 'Matematik', detail: 'İşlemleri çöz ve sonucu bul.', symbol: '➗' },
  turkish: { name: 'Türkçe', detail: 'Kelimeler, anlamlar ve yazım.', symbol: '✍️' },
  english: { name: 'İngilizce', detail: 'Günlük İngilizce kelimeleri eşleştir.', symbol: '💬' },
  science: { name: 'Fen deneyleri', detail: 'Tahmin et, gözlemle ve sonucu öğren.', symbol: '🔬' },
  exam: { name: 'Mini sınav', detail: 'Dört dersten karışık soruları cevapla.', symbol: '📝' },
  challenge: { name: 'Bilgi yarışması', detail: 'Beş soruda sınıfın 400 puan hedefine ulaş.', symbol: '🏆' },
  memory: { name: 'Hafıza kartları', detail: 'Kapalı kartları aç ve eşlerini bul.', symbol: '🃏' },
  puzzle: { name: 'Örüntü bulmacası', detail: 'Sıradaki eksik parçayı seç.', symbol: '🧩' },
  library: { name: 'Kütüphane', detail: 'Kısa metinleri oku ve soruları yanıtla.', symbol: '📚' }
} as const;
export type ActivityId = keyof typeof ACTIVITIES;
export const SCHOOL_LESSONS = ['math', 'turkish', 'english', 'science', 'exam', 'challenge'] as const;
export const BOARD_ACTIVITIES = [...SCHOOL_LESSONS, 'memory', 'puzzle'] as const;
export const MEMORY_ICONS = ['🐱', '🍎', '🎈', '🐢', '🌼', '🎒'] as const;
export const MEMORY_NAMES = ['Kedi', 'Elma', 'Balon', 'Kaplumbağa', 'Çiçek', 'Çanta'] as const;

export interface Question {
  prompt: string;
  options: string[];
  correct: number;
  feedback: string;
  reading?: string;
  experiment?: 'float' | 'shadow' | 'ice';
}

interface Card {
  prompt: string;
  answers: readonly [string, string, string];
  feedback: string;
  reading?: string;
  experiment?: Question['experiment'];
}

const TURKISH: Card[] = [
  { prompt: '“Konuk” kelimesinin eş anlamlısı hangisidir?', answers: ['Misafir', 'Komşu', 'Yolcu'], feedback: 'Konuk ve misafir aynı anlamda kullanılır.' },
  { prompt: '“Geniş” kelimesinin zıt anlamlısı hangisidir?', answers: ['Dar', 'Uzak', 'Derin'], feedback: 'Geniş bir yerin tersi dar bir yerdir.' },
  { prompt: '“Kuşlar bahçede ötüyor.” cümlesinde eylem hangisidir?', answers: ['Ötüyor', 'Bahçede', 'Kuşlar'], feedback: 'Ötüyor, kuşların ne yaptığını anlatır.' },
  { prompt: 'Hangi kelime çoğuldur?', answers: ['Kitaplar', 'Kalemim', 'Defterde'], feedback: 'Kitaplar kelimesindeki -lar eki birden çok kitabı anlatır.' },
  { prompt: 'Bir soru cümlesinin sonuna hangi işaret konur?', answers: ['Soru işareti', 'Virgül', 'İki nokta'], feedback: 'Soru cümlelerinin sonunda ? işareti kullanılır.' },
  { prompt: 'Hangi kelimede dört hece vardır?', answers: ['Kelebekler', 'Papatya', 'Defter'], feedback: 'Ke-le-bek-ler dört hecedir.' }
];

const ENGLISH: Card[] = [
  { prompt: '“Notebook” hangi okul eşyasıdır?', answers: ['Defter', 'Cetvel', 'Silgi'], feedback: 'Notebook, defter demektir.' },
  { prompt: '“Apple” hangi meyvedir?', answers: ['Elma', 'Armut', 'Üzüm'], feedback: 'Apple, elma demektir.' },
  { prompt: '“Good morning!” ne demek?', answers: ['Günaydın!', 'İyi geceler!', 'Teşekkürler!'], feedback: 'Good morning sabah söylenen bir selamlamadır.' },
  { prompt: 'Yeşil rengin İngilizcesi hangisi?', answers: ['Green', 'Blue', 'Yellow'], feedback: 'Green yeşil, blue mavi, yellow sarı demektir.' },
  { prompt: '“Library” ne demek?', answers: ['Kütüphane', 'Bahçe', 'Spor salonu'], feedback: 'Library, kitapların okunabildiği kütüphanedir.' },
  { prompt: '“I have two pencils.” Kaç kalemim var?', answers: ['İki', 'Bir', 'Üç'], feedback: 'Two sayısı iki demektir.' }
];

const SCIENCE: Card[] = [
  { prompt: 'Kuru bir mantar tıpayı suya bırakıyoruz. Ne gözlemleriz?', answers: ['Su yüzeyinde kalır.', 'Doğrudan dibe iner.', 'Bir anda erir.'],
    feedback: 'Mantar tıpa sudan daha düşük yoğunlukta olduğu için yüzer.', experiment: 'float' },
  { prompt: 'El feneri, oyuncak ve duvar aynı hizada. Oyuncağı fenere yaklaştırırsak gölge nasıl değişir?',
    answers: ['Gölge büyür.', 'Gölge küçülür.', 'Gölge aynı kalır.'],
    feedback: 'Oyuncak ışığa yaklaştıkça duvardaki gölgesi büyür.', experiment: 'shadow' },
  { prompt: 'Bir buz küpünü oda sıcaklığındaki tabağa koyuyoruz. Bir süre sonra ne olur?',
    answers: ['Sıvı suya dönüşür.', 'Daha büyük bir buz olur.', 'Hiç değişmez.'],
    feedback: 'Buz çevresinden ısı alır ve eriyip sıvı suya dönüşür.', experiment: 'ice' }
];

const BOOKS: Card[] = [
  { reading: 'Tohum Takvimi\nEce, okul bahçesine üç fasulye tohumu ekti. Her sabah toprağa baktı. Yalnızca toprak kuruduğunda su verdi. Bir hafta sonra toprağın üzerinden iki yeşil filiz çıkmıştı.',
    prompt: 'Ece tohumlara ne zaman su verdi?', answers: ['Toprak kuruduğunda', 'Her sabah', 'Filizleri gördükten sonra'], feedback: 'Ece her gün kontrol etti ve toprak kuruyunca suladı.' },
  { reading: 'Kayıp Ayraç\nDeniz kitap ayracını ararken kitaplığı inceledi. Sonra dün kitabı arkadaşı Mina’ya verdiğini hatırladı. Mina, ayracı kitabın ortasında buldu ve Deniz’e geri verdi.',
    prompt: 'Ayraç nerede bulundu?', answers: ['Kitabın ortasında', 'Kitaplığın arkasında', 'Deniz’in çantasında'], feedback: 'Mina ayracı kitabın ortasında buldu.' },
  { reading: 'Birlikte Daha Güzel\nSınıfça bir kuş gözlem defteri hazırladılar. Ela kuşları çizdi, Bora renklerini yazdı, Zeynep ise gözlem tarihlerini işaretledi. Defter, herkesin emeğiyle tamamlandı.',
    prompt: 'Bora gözlem defterine ne ekledi?', answers: ['Kuşların renklerini', 'Gözlem tarihlerini', 'Kuşların çizimlerini'], feedback: 'Bora renkleri yazdı. Çizimleri Ela, tarihleri Zeynep ekledi.' }
];

export function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function mathCards(random: () => number): Card[] {
  const number = (max: number) => Math.floor(random() * max) + 2;
  const a = number(25), b = number(45), c = number(7), d = number(8);
  return [
    { prompt: `${a} + ${b} kaç eder?`, answers: [String(a + b), String(a + b + 5), String(a + b - 1)], feedback: `${a} ile ${b} toplamı ${a + b} eder.` },
    { prompt: `${c} × ${d} kaç eder?`, answers: [String(c * d), String(c * d + c), String(c * d + 1)], feedback: `${c} grubun her birinde ${d} nesne varsa toplam ${c * d} nesne olur.` },
    { prompt: `${c * d} çıkartmayı ${c} kişiye eşit dağıtırsak kişi başına kaç çıkartma düşer?`,
      answers: [String(d), String(d + 1), String(d - 1)], feedback: `${c * d} ÷ ${c} = ${d}.` }
  ];
}

const PUZZLES: Card[] = [
  { prompt: '🔵 🟡 🟡  🔵 🟡 ❔', answers: ['🟡 Sarı', '🔵 Mavi', '🟢 Yeşil'], feedback: 'Her grup mavi, sarı ve sarı şeklinde tekrar ediyor.' },
  { prompt: '3, 7, 11, 15, ❔', answers: ['19', '17', '20'], feedback: 'Bir sonraki sayıyı bulmak için her adımda 4 ekle.' },
  { prompt: '▲ ■ ●  ▲ ■ ❔', answers: ['● Daire', '▲ Üçgen', '■ Kare'], feedback: 'Üçgen, kare ve daire aynı sırada tekrar ediyor.' },
  { prompt: '32, 16, 8, 4, ❔', answers: ['2', '1', '3'], feedback: 'Her adımda sayıyı ikiye böl.' }
];

export function questionsFor(id: Exclude<ActivityId, 'memory'>, day: number): Question[] {
  const random = seededRandom(day * 5701 + 83);
  const math = mathCards(random);
  const turkish = shuffled(TURKISH, random);
  const english = shuffled(ENGLISH, random);
  const science = shuffled(SCIENCE, random);
  const mixed = [math[0], turkish[0], english[0], science[0], math[1]];
  const bank: Record<typeof id, Card[]> = {
    math, turkish: turkish.slice(0, 3), english: english.slice(0, 3), science,
    exam: shuffled(mixed.slice(0, 4), random), challenge: shuffled([math[2], turkish[1], english[1], science[1], math[1]], random),
    puzzle: shuffled(PUZZLES, random).slice(0, 3), library: BOOKS
  };
  return bank[id].map(({ answers, ...q }) => {
    const options = shuffled(answers, random);
    return { ...q, options, correct: options.indexOf(answers[0]) };
  });
}

export function passedActivity(id: ActivityId, correct: number, total: number): boolean {
  const minimum = id === 'memory' ? total : id === 'challenge' ? 4 : id === 'exam' ? 3 : 2;
  return total > 0 && correct >= minimum;
}

export function activityReward(id: ActivityId, alreadyRewarded: boolean): { study: number; money: number } | null {
  if (alreadyRewarded) return null;
  if (id === 'exam' || id === 'challenge') return { study: 4, money: 12 };
  if (id === 'memory' || id === 'puzzle') return { study: 1, money: 4 };
  return { study: 2, money: 6 };
}

export class MemoryGame {
  readonly cards: number[];
  readonly matched = new Set<number>();
  readonly open: number[] = [];
  turns = 0;

  constructor(day: number) {
    const icons = MEMORY_ICONS.map((_, i) => i);
    this.cards = shuffled([...icons, ...icons], seededRandom(day * 8677 + 141));
  }

  flip(index: number): void {
    if (!Number.isInteger(index) || index < 0 || index >= this.cards.length ||
      this.open.length === 2 || this.open.includes(index) || this.matched.has(index)) return;
    this.open.push(index);
    if (this.open.length === 1) return;
    this.turns++;
    const [a, b] = this.open;
    if (this.cards[a] === this.cards[b]) {
      this.matched.add(a);
      this.matched.add(b);
      this.clear();
    }
  }

  clear(): void { this.open.length = 0; }
  get pairs(): number { return this.matched.size / 2; }
}
