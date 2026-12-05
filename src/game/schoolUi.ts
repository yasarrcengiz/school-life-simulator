import { BATONS, CANTEEN_MENU, FRIENDS, RecessGame, SCHOOL_SCHEDULE, STUDENTS, friendLabel, schoolTime } from '../core/school';
import type { FriendLevels, RecessMode, StudentId } from '../core/school';
import './schoolUi.css';

function text<K extends 'li' | 'p' | 'strong' | 'h3'>(tag: K, content: string): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.textContent = content;
  return el;
}

function button(label: string, action: () => void): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = label;
  el.addEventListener('click', action);
  return el;
}

export class SchoolUi {
  private panel = document.querySelector<HTMLDialogElement>('#schoolDialog')!;
  private title = document.querySelector<HTMLElement>('#schoolTitle')!;
  private body = document.querySelector<HTMLElement>('#schoolBody')!;
  private periodLabel = document.querySelector<HTMLElement>('#schoolPeriod')!;

  constructor() {
    document.querySelector('#closeSchool')!.addEventListener('click', () => this.panel.close());
  }

  get isOpen(): boolean { return this.panel.open; }

  updatePeriod(label: string, onCampus: boolean): void {
    const visible = onCampus ? label : '';
    if (this.periodLabel.textContent !== visible) this.periodLabel.textContent = visible;
  }

  private show(title: string, ...nodes: HTMLElement[]): void {
    this.title.textContent = title;
    this.panel.scrollTop = 0;
    this.body.replaceChildren(...nodes);
    if (!this.panel.open) this.panel.showModal();
    else this.panel.querySelector<HTMLButtonElement>('#closeSchool')!.focus();
  }

  journal(period: string, next: number | undefined, levels: FriendLevels, taskStatus: (id: StudentId) => string,
    wait: () => void): void {
    const schedule = document.createElement('ul');
    for (const slot of SCHOOL_SCHEDULE) schedule.append(text('li', schoolTime(slot.start) + ' · ' + slot.label));
    schedule.className = 'school-schedule';
    const friends = document.createElement('ul');
    for (const id of STUDENTS) {
      const item = text('li', '');
      item.append(text('strong', FRIENDS[id].name + ' · ' + friendLabel(levels[id] ?? 0)),
        text('p', FRIENDS[id].trait), text('p', taskStatus(id)));
      friends.append(item);
    }
    const heading = text('p', 'Şu an: ' + period);
    const nodes: HTMLElement[] = [heading, schedule];
    if (next !== undefined) nodes.push(button('Sonraki okul zilini bekle · ' + schoolTime(next), () => { this.panel.close(); wait(); }));
    nodes.push(text('h3', 'Arkadaşlar'), friends);
    this.show('Okul ve arkadaşlar', ...nodes);
  }

  canteen(current: () => { money: number; hunger: number }, purchase: (index: number) => string): void {
    const balance = text('p', '');
    const status = text('p', '');
    status.setAttribute('role', 'status');
    const update = () => {
      const { money, hunger } = current();
      balance.textContent = `Paran ₺${money} · Tokluk %${Math.round(hunger)}`;
    };
    update();
    const menu = document.createElement('div');
    menu.className = 'school-options';
    CANTEEN_MENU.forEach((item, index) => menu.append(button(`${item.name} · ₺${item.price} · +${item.fullness} tokluk`, () => {
      status.textContent = purchase(index);
      update();
    })));
    this.show('Kantin', balance, menu, status);
  }

  recess(students: readonly StudentId[], celebration: (() => string) | null, start: (id: StudentId, mode: RecessMode) => void): void {
    const description = text('p', 'Sıradaki rengi bul. Arkadaşınla paslaş ya da karşılıklı puan topla.');
    const options = document.createElement('div');
    options.className = 'school-options';
    for (const id of students) {
      const name = FRIENDS[id].name;
      options.append(button(name + ' ile takım kur', () => start(id, 'team')),
        button(name + ' ile dostluk yarışı', () => start(id, 'race')));
    }
    if (celebration) {
      const status = text('p', '');
      status.setAttribute('role', 'status');
      options.append(button('Cuma kutlamasına katıl', () => { status.textContent = celebration(); }), status);
    }
    this.show('Teneffüs oyun masası', description, options);
  }

  playRecess(id: StudentId, game: RecessGame, finish: (game: RecessGame) => string, back: () => void): void {
    const name = FRIENDS[id].name;
    const heading = game.mode === 'team' ? name + ' ile takım oyunu' : name + ' ile dostluk yarışı';
    const status = text('p', 'Desendeki sıradaki rengi seç.');
    status.setAttribute('role', 'status');
    const progress = text('p', '');
    const pattern = text('h3', '');
    const options = document.createElement('div');
    options.className = 'school-colors';
    const paint = () => {
      const color = game.course[game.leg];
      const other = (color + 1 + game.leg % 3) % BATONS.length;
      pattern.textContent = game.mode === 'team'
        ? `${BATONS[other]} → ${BATONS[color]} → ${BATONS[other]} → ?`
        : `${BATONS[color]} → ${BATONS[other]} → ${BATONS[other]} → ?`;
      progress.textContent = `Etap ${game.leg + 1} / ${game.course.length} · Doğru pas ${game.score}`;
    };
    BATONS.forEach((color, index) => options.append(button(color, () => {
      const success = game.pass(index);
      if (!success) return;
      status.textContent = (success.correct ? 'Doğru pas!' : 'Bu pas kaçtı, sıradakini dene.') +
        (success.helped ? ' ' + name + ' takım pasını tamamladı.' : '');
      if (game.completed) {
        const total = game.mode === 'team' ? game.score + game.partnerPasses : game.score;
        const result = game.mode === 'team' ? `Takımınız ${total} / ${game.course.length} pas tamamladı.`
          : `Sen ${game.score}, ${name} ${game.rival} puan aldı. ${game.score === game.rival ? 'Berabere!' : game.score > game.rival ? 'Bu yarışı sen kazandın!' : name + ' bu yarışı kazandı.'}`;
        this.show(heading, text('h3', result), text('p', finish(game)), button('Oyun masasına dön', back));
      } else paint();
    })));
    paint();
    this.show(heading, progress, pattern, options, status, button('Oyun masasına dön', back));
  }
}
