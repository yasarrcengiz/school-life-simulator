import type { ActivityId } from '../core/lessons';
import { ARCADE, ARCADE_IDS, TOURNAMENT_EVENTS, tournamentWins } from '../core/arcade';
import type { ArcadeId } from '../core/arcade';
import {
  EVENT_CYCLE, EVENT_IDS, EVENTS, GATE_STARS, PET_NAMES, PLANTS, SEASONS, TOY_ITEMS, WEATHER_LABELS, addUnique, climate,
  eventAvailable, eventCycle, readAdventure, weekOf, weeklyReady
} from '../core/adventure';
import type { AdventureSave, EventId, Plant, ToyId } from '../core/adventure';
import { BUS_STOPS, DISTRICT_NAMES, OUTDOOR, OUTDOOR_IDS, TREASURES, TREASURE_IDS } from '../world/district';
import type { TreasureId } from '../world/district';
import type { LocationId } from '../world/layout';
import { ArcadeUi } from './arcadeUi';
import { WorldUi, uiActions, uiButton, uiStatus, uiText } from './worldUi';

type Reward = { money?: number; study?: number; happiness?: number; hunger?: number; stars?: number };
interface AdventureHost {
  day(): number;
  minute(): number;
  stats(): { money: number; study: number; stars: number; friends: number };
  grant(reward: Reward): void;
  daily(key: string): boolean;
  mark(key: string): void;
  save(): void;
  toast(message: string): void;
  sound(note?: number): void;
  lesson(title: string, ids: readonly ActivityId[], passed?: () => string): void;
  wheel(): void;
  bus(index: number): void;
  kite(): void;
}

const SHOPS = {
  iceCream: [
    { name: 'Vanilyalı dondurma', price: 12, hunger: 14, happiness: 7 },
    { name: 'Meyveli dondurma', price: 15, hunger: 18, happiness: 8 }
  ],
  bakery: [
    { name: 'Peynirli poğaça', price: 12, hunger: 21, happiness: 3 },
    { name: 'Fırından simit', price: 8, hunger: 14, happiness: 2 },
    { name: 'Meyveli kek', price: 16, hunger: 22, happiness: 5 }
  ]
} as const;
const TOYS: { id: ToyId; price: number }[] = [
  { id: 'kite', price: 24 }, { id: 'robotToy', price: 32 }, { id: 'puzzleCube', price: 18 }
];

const placeName = (id: string): string => OUTDOOR_IDS.find(zone => zone === id) ?
  OUTDOOR[id as keyof typeof OUTDOOR].name : DISTRICT_NAMES[id as keyof typeof DISTRICT_NAMES] ?? id;

export class Adventure {
  state = readAdventure(undefined, 0);
  private ui = new WorldUi();
  private arcade = new ArcadeUi();
  private nextLook = 0;

  constructor(private host: AdventureHost) {}

  get isOpen(): boolean { return this.ui.isOpen || this.arcade.isOpen; }
  restore(saved: AdventureSave | undefined): void { this.state = readAdventure(saved, this.host.day()); }
  get conditions() { return climate(this.host.day(), this.host.minute()); }

  updateTimer(dt: number): void { this.arcade.update(dt); }

  trackTown(x: number, z: number, time: number): void {
    if (time < this.nextLook) return;
    this.nextLook = time + 0.38;
    for (const id of OUTDOOR_IDS) {
      const zone = OUTDOOR[id];
      if (Math.abs(x - zone.x) <= zone.w / 2 && Math.abs(z - zone.z) <= zone.d / 2) this.visit(id);
    }
  }

  dayChanged(): void {
    if (this.state.week !== weekOf(this.host.day())) this.state = readAdventure(this.state, this.host.day());
  }

  visit(id: LocationId | typeof OUTDOOR_IDS[number]): void {
    if (!(id in DISTRICT_NAMES) && !OUTDOOR_IDS.some(zone => zone === id)) return;
    const first = addUnique(this.state.visited, id);
    const weekly = addUnique(this.state.weekPlaces, id);
    if (first) {
      this.host.grant({ money: 3 });
      this.host.toast(`Yeni yer keşfettin: ${placeName(id)} · +₺3`);
    }
    if (first || weekly) this.host.save();
  }

  canEnter(id: LocationId): boolean {
    return id !== 'hideout' || (this.state.treasures.length >= 2 && this.host.stats().stars >= GATE_STARS);
  }

  interact(key: string): void {
    if (ARCADE_IDS.some(id => id === key)) { this.play(key as ArcadeId); return; }
    if (key.startsWith('treasure:')) {
      const id = TREASURE_IDS.find(item => 'treasure:' + item === key);
      if (id) this.treasure(id);
      return;
    }
    if (key.startsWith('garden:')) { this.garden(Number(key.slice(7))); return; }
    if (key.startsWith('clean:')) { this.clean(Number(key.slice(6))); return; }
    if (key.startsWith('bus:')) { this.bus(Number(key.slice(4))); return; }
    switch (key) {
      case 'calendar': this.calendar(); break;
      case 'hunt': this.hunt(); break;
      case 'lost': this.lost(); break;
      case 'lostItem': this.lostItem(); break;
      case 'recycle': this.recycle(); break;
      case 'pet': this.pet(true); break;
      case 'petHome': this.pet(false); break;
      case 'feed': this.feed(); break;
      case 'animals': this.animals(); break;
      case 'wheel': this.wheel(); break;
      case 'cityRead': this.host.lesson('Şehir kütüphanesi okuma masası', ['library']); break;
      case 'scienceShow': this.host.lesson('Bilim merkezi deney sergisi', ['science']); break;
      case 'memory': this.host.lesson('Oyuncakçı oyun masası', ['memory', 'puzzle']); break;
      case 'iceCream': case 'bakery': this.food(key); break;
      case 'toys': this.toys(); break;
      case 'robot': this.ui.robot('Robotik laboratuvarı', () => this.once('robot-code', { study: 3, money: 8 }, 'Robot hedefe ulaştı. +3 ders puanı ve ₺8.')); break;
      case 'keepsake': this.host.toast(this.keepsake('lookout')); break;
      case 'tournament': this.tournament(); break;
    }
  }

  journal(): void {
    const status = uiStatus();
    const where = this.conditions;
    const report = uiText('p', `${SEASONS[where.season].name} · ${WEATHER_LABELS[where.weather]} · ${this.state.visited.length} keşif · ${this.state.treasures.length}/${TREASURE_IDS.length} hazine`);
    const weekly = uiText('p', this.weekSummary());
    const reward = uiButton('Haftalık ödülü al', () => {
      if (!weeklyReady(this.state)) { status.textContent = 'Haftalık hedeflere ulaşınca ödülü alabilirsin.'; return; }
      this.state.weeklyClaimed = true;
      this.host.grant({ stars: 2, money: 24 }); this.host.sound(); this.host.save();
      weekly.textContent = this.weekSummary();
      reward.disabled = true;
      status.textContent = 'Haftalık görev tamamlandı. +2 yıldız · +₺24.';
    });
    reward.disabled = !weeklyReady(this.state);
    const collection = uiText('p', this.state.keepsakes.map(id => id === 'tournament' ? 'Okullar arası kupa' : 'Gözlem evi hatırası').join(' · '));
    collection.hidden = this.state.keepsakes.length === 0;
    this.ui.show('Şehir rehberi', report, collection, uiText('h3', 'Bu haftanın keşif görevi'), weekly, reward,
      uiActions(uiButton('Hazine avı', () => this.hunt()), uiButton('Etkinlik takvimi', () => this.calendar()),
        uiButton('Turnuva sonuçları', () => this.tournament()), uiButton('Oyuncaklarım', () => this.inventory())), status);
  }

  private weekSummary(): string {
    return this.state.weeklyClaimed ? 'Bu haftanın ödülü alındı.' :
      `Yer ${Math.min(4, this.state.weekPlaces.length)}/4 · Spor ${Math.min(2, this.state.weekSports.length)}/2 · Çevre ve bakım ${Math.min(2, this.state.weekCare.length)}/2`;
  }

  private play(id: ArcadeId, back?: () => void): void {
    this.ui.close();
    this.arcade.open(id, this.host.day() * 3607 + ARCADE_IDS.indexOf(id) * 19, score => {
      const before = this.state.records[id] ?? 0;
      this.state.records[id] = Math.max(before, score);
      const passed = score >= ARCADE[id].target;
      if (passed) addUnique(this.state.weekSports, id);
      const first = passed && !this.host.daily('arcade:' + id);
      if (first) {
        this.host.mark('arcade:' + id);
        this.host.grant({ money: 8, happiness: 6, ...(before < ARCADE[id].target ? { stars: 1 } : {}) });
        this.host.sound();
      }
      this.host.save();
      return `Sonuç ${score}/${ARCADE[id].total}. ` +
        (first ? 'Başardın! +₺8 · +6 mutluluk.' + (before < ARCADE[id].target ? ' İlk başarı: +1 yıldız.' : '') :
          passed ? 'Bugünkü ödülünü daha önce aldın.' : 'İstersen tekrar deneyebilirsin.');
    }, back);
  }

  private tournament(): void {
    const wins = tournamentWins(this.state.records);
    const status = uiStatus();
    const games = uiActions(...TOURNAMENT_EVENTS.map(id =>
      uiButton(`${ARCADE[id].title} · ${this.state.records[id] ?? 0}/${ARCADE[id].total}`, () => this.play(id, () => this.tournament()))));
    const claim = uiButton('Turnuva kupasını al', () => {
      if (wins < 3) { status.textContent = 'Kupa için beş branştan üçünde başarı hedefine ulaş.'; return; }
      status.textContent = this.keepsake('tournament');
      claim.disabled = true;
    });
    claim.disabled = wins < 3 || this.state.keepsakes.includes('tournament');
    this.ui.show('Okullar arası spor turnuvası', uiText('p', `Takımın ${wins}/5 branşta başarı hedefine ulaştı.`),
      uiText('p', 'Üç farklı branşta başarı göster ve okul takımına kupa kazandır.'), games, claim, status);
  }

  private hunt(): void {
    const list = document.createElement('ul'); list.className = 'activity-list';
    for (const id of TREASURE_IDS) {
      const item = uiText('li', '');
      const info = TREASURES[id];
      item.append(uiText('strong', (this.state.treasures.includes(id) ? '✓ ' : '') + info.name), uiText('p', info.clue));
      list.append(item);
    }
    this.ui.show('Hazine avı', uiText('p', 'İki hazine ve altı yıldız gizli gözlem evinin kapısını açar.'), list);
  }

  private treasure(id: TreasureId): void {
    if (this.state.treasures.includes(id)) { this.host.toast('Bu hazineyi daha önce buldun.'); return; }
    this.state.treasures.push(id);
    this.host.grant({ money: 6, stars: 1 }); this.host.sound(); this.host.save();
    this.host.toast(TREASURES[id].name + ' bulundu. +1 yıldız · +₺6.');
  }

  private bus(index: number): void {
    const stop = BUS_STOPS[index];
    if (!stop) return;
    this.ui.show('Okul servisi', uiText('p', 'Durak: ' + stop.name), uiActions(...BUS_STOPS.flatMap((item, i) =>
      i === index ? [] : [uiButton(item.name + ' yönüne bin', () => { this.ui.close(); this.host.bus(i); })])));
  }

  private lost(): void {
    const returned = this.host.daily('lost-returned');
    const found = this.host.daily('lost-found');
    const active = this.host.daily('lost-active');
    if (returned) { this.ui.show('Kayıp eşya kutusu', uiText('p', 'Bugünün ayracı sahibine ulaştı.')); return; }
    if (!found && active) {
      this.ui.show('Okulun kayıp ayracı', uiText('p', 'Yıldızlı ayraç okul kütüphanesinin sağ rafına düşmüş olabilir.'));
      return;
    }
    const action = found ? uiButton('Ayracı teslim et', () => {
      const result = this.once('lost-returned', { money: 7, happiness: 5, study: 1 }, 'Ayraç sahibine ulaştı. +₺7 · +1 ders puanı.');
      this.ui.show('Kayıp eşya kutusu', uiText('p', result));
    }) : uiButton('Ayracı aramaya başla', () => {
      this.host.mark('lost-active'); this.host.save(); this.lost();
    });
    this.ui.show('Okulun kayıp ayracı', uiText('p', found ? 'Yıldızlı ayracı buldun.' : 'Kütüphanede yıldız biçiminde bir ayraç kaybolmuş.'), action);
  }

  private lostItem(): void {
    if (!this.host.daily('lost-active')) { this.host.toast('Sınıftaki kayıp eşya kutusuna bak.'); return; }
    if (this.host.daily('lost-found')) { this.host.toast('Ayracı aldın. Sınıftaki kutuya dön.'); return; }
    this.host.mark('lost-found'); this.host.save(); this.host.toast('Yıldızlı ayracı buldun. Sınıftaki kutuya götür!');
  }

  private wheel(): void {
    this.ui.show('Lunapark · Dönme dolap', uiText('p', 'Şehri yukarıdan görmek için bir kabine bin.'), uiButton('Kabine bin · ₺5', () => {
      if (this.host.stats().money < 5) { this.ui.choices('Dönme dolap', 'Biniş için ₺5 gerekiyor.', []); return; }
      this.host.grant({ money: -5, happiness: 6 }); this.host.save(); this.ui.close(); this.host.wheel();
    }));
  }

  private food(key: keyof typeof SHOPS): void {
    const title = key === 'iceCream' ? 'Dondurmacı' : 'Pastane';
    const balance = uiText('p', 'Paran ₺' + this.host.stats().money);
    const status = uiStatus();
    const items = SHOPS[key];
    const menu = items.map(item => uiButton(`${item.name} · ₺${item.price}`, () => {
      if (this.host.stats().money < item.price) { status.textContent = 'Bu yiyecek için paran yetmiyor.'; return; }
      this.host.grant({ money: -item.price, hunger: item.hunger, happiness: item.happiness });
      this.host.save(); balance.textContent = 'Paran ₺' + this.host.stats().money;
      status.textContent = `${item.name} aldın. +${item.hunger} tokluk.`;
    }));
    this.ui.show(title, balance, uiActions(...menu), status);
  }

  private toys(): void {
    const status = uiStatus();
    const balance = uiText('p', 'Paran ₺' + this.host.stats().money);
    const menu = TOYS.map(item => {
      const control = uiButton(`${TOY_ITEMS[item.id]} · ₺${item.price}`, () => {
        if (this.state.toys.includes(item.id)) return;
        if (this.host.stats().money < item.price) { status.textContent = 'Bu oyuncak için paran yetmiyor.'; return; }
        this.state.toys.push(item.id); this.host.grant({ money: -item.price }); this.host.save(); this.host.sound();
        control.disabled = true; control.textContent = TOY_ITEMS[item.id] + ' · Alındı';
        balance.textContent = 'Paran ₺' + this.host.stats().money; status.textContent = 'Oyuncak çantana eklendi.';
      });
      control.disabled = this.state.toys.includes(item.id);
      if (control.disabled) control.textContent = TOY_ITEMS[item.id] + ' · Alındı';
      return control;
    });
    this.ui.show('Oyuncakçı', balance, uiActions(...menu), uiButton('Oyuncaklarım', () => this.inventory()), status);
  }

  private inventory(): void {
    const buttons = this.state.toys.map(id => uiButton(TOY_ITEMS[id] + ' ile oyna', () => {
      switch (id) {
        case 'kite': this.ui.close(); this.host.kite(); break;
        case 'robotToy': this.ui.robot('Oyuncak robot', () => 'Robotu hedefe ulaştırdın!'); break;
        case 'puzzleCube': this.ui.close(); this.host.lesson('Renk küpü bulmacası', ['puzzle']); break;
      }
    }));
    this.ui.show('Oyuncaklarım', uiText('p', buttons.length ? 'Oynamak için bir oyuncak seç.' : 'Henüz oyuncağın yok. Şehirdeki oyuncakçıya uğrayabilirsin.'), uiActions(...buttons));
  }

  private pet(adopt: boolean): void {
    if (!this.state.pet) {
      if (!adopt) { this.ui.show('Evcil hayvan köşesi', uiText('p', 'Hayvan bakım merkezinden bir kedi veya köpek sahiplenebilirsin.')); return; }
      this.ui.show('Hayvan bakım merkezi', uiText('p', 'Bir dost seç. Sahiplendiğin hayvanı evde ziyaret edebilirsin.'),
        uiActions(...(['cat', 'dog'] as const).map(pet => uiButton(PET_NAMES[pet] + ' sahiplen', () => {
          this.state.pet = pet; this.host.save(); this.host.sound(); this.pet(adopt);
        }))));
      return;
    }
    const pet = PET_NAMES[this.state.pet];
    this.ui.choices(pet + ' bakımı', `Bakım puanı: ${this.state.petCare}. Evcil hayvanın aile evinde.`, [
      { label: 'Mama ver', action: () => this.petCare('mama', 2) },
      { label: 'Oyna ve sev', action: () => this.petCare('oyun', 1) }
    ]);
  }

  private petCare(action: string, amount: number): string {
    const key = 'pet:' + action;
    if (this.host.daily(key)) return 'Bugün bunu yaptın. Yarın yeniden bakım yapabilirsin.';
    this.host.mark(key);
    this.state.petCare += amount; addUnique(this.state.weekCare, 'pet');
    this.host.grant({ happiness: 4 }); this.host.sound(); this.host.save();
    return `Birlikte vakit geçirdiniz. Bakım puanı: ${this.state.petCare}.`;
  }

  private feed(): void {
    this.ui.choices('Parktaki dostlar', 'Kedi ve köpek için bakıcının hazırladığı mama kapları burada.', [
      { label: 'Kedi kabını doldur', action: () => this.feedAnimal('kedi') },
      { label: 'Köpek kabını doldur', action: () => this.feedAnimal('köpek') }
    ]);
  }

  private feedAnimal(animal: string): string {
    addUnique(this.state.weekCare, 'feed');
    return this.once('feed:' + animal, { happiness: 5 }, 'Mama kabı doldu. +5 mutluluk.');
  }

  private animals(): void {
    this.ui.choices('Hayvan gözlemi', 'Tavşanlar ve ördekler kendi alanlarında dolaşıyor.', [
      { label: 'Tavşanı gözlemle', action: () => this.once('watch:rabbit', { study: 1 }, 'Tavşanlar tehlikeyi duymak için uzun kulaklarını kullanır. +1 ders puanı.') },
      { label: 'Ördeği gözlemle', action: () => this.once('watch:duck', { study: 1 }, 'Ördekler perdeli ayaklarıyla suyu iter. +1 ders puanı.') }
    ]);
  }

  private garden(index: number): void {
    if (!Number.isInteger(index) || index < 0 || index >= this.state.garden.length) return;
    const current = this.state.garden[index];
    const status = uiStatus();
    const planting = (plant: Plant) => {
      if (this.state.garden[index]?.day === this.host.day()) { status.textContent = 'Bugün bu alana zaten diktin.'; return; }
      this.state.garden[index] = { plant, day: this.host.day(), watered: this.host.day() };
      addUnique(this.state.weekCare, 'plant'); this.host.save(); this.host.sound(); this.garden(index);
    };
    const tools = uiActions(uiButton('Çiçek dik', () => planting('flower')), uiButton('Ağaç dik', () => planting('tree')));
    if (current) tools.append(uiButton('Sula', () => {
      if (current.watered === this.host.day()) { status.textContent = 'Toprak bugün sulandı.'; return; }
      current.watered = this.host.day(); addUnique(this.state.weekCare, 'plant'); this.host.save(); status.textContent = 'Bitkiyi suladın.';
    }));
    this.ui.show('Park bahçesi', uiText('p', current ? PLANTS[current.plant] + ' büyüyor. İstersen sula veya farklı bir tohum dik.' : 'Bu toprak boş. Bir bitki seç.'),
      tools, status);
  }

  private clean(index: number): void {
    const key = 'litter:' + index;
    if (this.host.daily(key)) { this.host.toast('Bu alan temiz.'); return; }
    this.host.mark(key);
    addUnique(this.state.weekCare, 'clean');
    this.host.grant({ money: 3 }); this.host.save(); this.host.toast('Çöpü aldın. Geri dönüşüm kutularında ayırabilirsin.');
  }

  private recycle(): void {
    this.ui.recycle(score => {
      if (score < 4) return 'Başarmak için en az dört nesneyi doğru ayır.';
      addUnique(this.state.weekCare, 'recycle');
      return this.once('recycle', { study: 2, money: 7 }, 'Çevre görevi tamamlandı. +2 ders puanı ve ₺7.');
    });
  }

  private calendar(): void {
    const today = this.host.day();
    const list = document.createElement('ul'); list.className = 'activity-list';
    for (const id of EVENT_IDS) {
      const event = EVENTS[id];
      const next = (event.day - today % EVENT_CYCLE + EVENT_CYCLE) % EVENT_CYCLE;
      const item = uiText('li', '');
      item.append(uiText('strong', event.name + (next ? ' · ' + next + ' gün sonra' : ' · Bugün')), uiText('p', event.hint));
      if (eventAvailable(id, today)) {
        const claimed = this.state.events[id] === eventCycle(today);
        item.append(uiButton(claimed ? 'Etkinliği tekrar aç' : 'Etkinliğe katıl', () => this.event(id)));
      }
      list.append(item);
    }
    this.ui.show('Okul etkinlik takvimi', uiText('p', `Oyun günü ${today + 1} · ${SEASONS[this.conditions.season].name}`), list);
  }

  private event(id: EventId): void {
    const event = EVENTS[id];
    const cycle = eventCycle(this.host.day());
    const finish = () => {
      if (this.state.events[id] === cycle) return 'Etkinliğin ödülünü bu takvim döneminde aldın.';
      this.state.events[id] = cycle;
      this.host.grant({ stars: 1, money: 10, happiness: 6 }); this.host.sound(); this.host.save();
      return event.name + ' tamamlandı! +1 yıldız · +₺10.';
    };
    const panel = (description: string, label: string, submit: () => string) =>
      this.ui.choices(event.name, description, [{ label, action: submit }]);
    switch (event.kind) {
      case 'rhythm': this.ui.rhythm(event.name, event.day + this.host.day() * 76, finish, index => this.host.sound(index)); break;
      case 'art': this.ui.art(event.name, finish); break;
      case 'robot': this.ui.robot(event.name, finish); break;
      case 'science': this.ui.close(); this.host.lesson('Bilim fuarı · Deney masası', ['science'], finish); break;
      case 'report': {
        const s = this.host.stats();
        panel(`Ders puanı ${s.study} · Arkadaş ${s.friends} · Spor branşı ${tournamentWins(this.state.records)} · Yıldız ${s.stars}`, 'Karnemi al', finish);
        break;
      }
      case 'visit': {
        const targets = event.targets;
        const reached = targets.filter(target => this.state.weekPlaces.includes(target));
        panel(event.hint + ' Bu hafta: ' + reached.length + '/' + targets.length + ' ziyaret.',
          'Etkinliği tamamla', () => reached.length === targets.length ? finish() : 'Kalan duraklar: ' + targets.filter(target => !reached.includes(target)).map(placeName).join(', ') + '.');
        break;
      }
    }
  }

  private keepsake(id: AdventureSave['keepsakes'][number]): string {
    if (this.state.keepsakes.includes(id)) return 'Bu hatıra koleksiyonuna eklendi.';
    this.state.keepsakes.push(id);
    const tournament = id === 'tournament';
    this.host.grant(tournament ? { money: 30, stars: 2 } : { stars: 1 });
    this.host.sound(); this.host.save();
    return tournament ? 'Okullar arası takım kupası senin! +2 yıldız · +₺30.' : 'Gözlem evi hatırası bulundu. +1 yıldız.';
  }

  private once(key: string, reward: Reward, message: string): string {
    if (this.host.daily(key)) return 'Bugünkü ödülü daha önce aldın.';
    this.host.mark(key); this.host.grant(reward); this.host.sound(); this.host.save();
    return message;
  }
}
