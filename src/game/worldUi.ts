import { RECYCLE, ROBOT_COURSE, ROBOT_DIRECTIONS, ROBOT_LABELS, runRobot } from '../core/adventure';
import type { RobotDirection } from '../core/adventure';
import { seededRandom } from '../world/layout';
import './worldUi.css';

export function uiText<K extends keyof HTMLElementTagNameMap>(tag: K, text: string): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag); el.textContent = text; return el;
}

export function uiButton(label: string, action: () => void): HTMLButtonElement {
  const el = uiText('button', label); el.type = 'button'; el.addEventListener('click', action); return el;
}

export function uiActions(...buttons: HTMLElement[]): HTMLDivElement {
  const el = document.createElement('div'); el.className = 'activity-actions'; el.append(...buttons); return el;
}

export function uiStatus(): HTMLParagraphElement {
  const el = uiText('p', ''); el.setAttribute('role', 'status'); return el;
}

export class WorldUi {
  private panel = document.querySelector<HTMLDialogElement>('#worldDialog')!;
  private title = document.querySelector<HTMLElement>('#worldTitle')!;
  private body = document.querySelector<HTMLElement>('#worldBody')!;

  constructor() { document.querySelector('#worldClose')!.addEventListener('click', () => this.close()); }
  get isOpen(): boolean { return this.panel.open; }
  close(): void { this.panel.close(); }

  show(title: string, ...items: HTMLElement[]): void {
    this.title.textContent = title;
    this.body.replaceChildren(...items);
    this.panel.scrollTop = 0;
    if (!this.panel.open) this.panel.showModal();
    else this.panel.querySelector<HTMLButtonElement>('#worldClose')?.focus();
  }

  choices(title: string, note: string, items: { label: string; action: () => string }[]): void {
    const status = uiStatus();
    this.show(title, uiText('p', note), uiActions(...items.map(item => uiButton(item.label, () => { status.textContent = item.action(); }))), status);
  }

  recycle(complete: (score: number) => string): void {
    let index = 0, score = 0;
    const question = uiText('h3', '');
    const status = uiStatus();
    const controls = uiActions(...['Kâğıt', 'Cam', 'Plastik'].map(bin => uiButton(bin, () => {
      const item = RECYCLE[index++];
      if (item.bin === bin) { score++; status.textContent = 'Doğru kutu!'; }
      else status.textContent = item.item + ' için doğru kutu: ' + item.bin + '.';
      draw();
    })));
    const draw = () => {
      if (index >= RECYCLE.length) {
        question.textContent = `${score} / ${RECYCLE.length} doğru`;
        status.textContent += ' ' + complete(score);
        controls.replaceChildren(uiButton('Tekrar ayır', () => this.recycle(complete)));
        controls.querySelector('button')?.focus();
      } else question.textContent = `${index + 1} / ${RECYCLE.length} · ${RECYCLE[index].item} hangi kutuya gider?`;
    };
    draw();
    this.show('Geri dönüşüm', question, controls, status);
  }

  robot(title: string, complete: () => string): void {
    const grid = document.createElement('div'); grid.className = 'robot-grid';
    const commands = uiText('p', 'Komut dizisi boş.');
    const status = uiStatus();
    const program: RobotDirection[] = [];
    let reached = false;
    const run = () => {
      if (reached) return;
      const result = runRobot(program);
      paint(result.path);
      if (result.reached) {
        reached = true; status.textContent = complete(); controls.querySelectorAll('button').forEach(button => { button.disabled = true; });
      } else status.textContent = 'Robot hedefe ulaşmadı. Rotayı düzenleyip tekrar çalıştır.';
    };
    const commandButtons = ROBOT_DIRECTIONS.map(direction => uiButton(ROBOT_LABELS[direction], () => {
      if (program.length >= 16) { status.textContent = 'En fazla 16 komut ekleyebilirsin.'; return; }
      program.push(direction); paint([]);
    }));
    const controls = uiActions(...commandButtons, uiButton('Son komutu sil', () => { program.pop(); paint([]); }), uiButton('Programı çalıştır', run));
    const cells = Array.from({ length: 25 }, () => uiText('span', ''));
    const paint = (path: number[]) => {
      const last = path[path.length - 1] ?? ROBOT_COURSE.start;
      cells.forEach((cell, i) => {
        const wall = ROBOT_COURSE.walls.some(value => value === i);
        const y = Math.floor(i / ROBOT_COURSE.width) + 1, x = i % ROBOT_COURSE.width + 1;
        const type = i === last ? 'Robot' : i === ROBOT_COURSE.goal ? 'Hedef' : wall ? 'Engel' : path.includes(i) ? 'İz' : 'Boş';
        cell.textContent = i === last ? '🤖' : i === ROBOT_COURSE.goal ? '🏁' : wall ? '■' : path.includes(i) ? '·' : '';
        cell.setAttribute('aria-label', `${y}. sıra, ${x}. sütun: ${type}`);
      });
      commands.textContent = program.length ? program.map(item => ROBOT_LABELS[item]).join(' · ') : 'Komut dizisi boş.';
    };
    grid.append(...cells); paint([]);
    this.show(title, uiText('p', 'Robotu yeşil bitiş bayrağına götürecek komutları sırala. Kareler, soldan sağa ve yukarıdan aşağıya okunur.'), grid, commands, controls, status);
  }

  rhythm(title: string, seed: number, complete: () => string, tone: (index: number) => void): void {
    const labels = ['Do', 'Mi', 'Sol', 'La'];
    const rng = seededRandom(seed);
    const sequence = Array.from({ length: 5 }, () => Math.floor(rng() * labels.length));
    const prompt = uiText('p', '');
    const status = uiStatus();
    let position = -1;
    let done = false;
    const inputs = labels.map((label, index) => uiButton(label, () => {
      if (position < 0 || done) return;
      tone(index);
      if (sequence[position] !== index) {
        status.textContent = 'Bu adım farklıydı. Diziyi yeniden inceleyebilirsin.';
        reset();
        return;
      }
      position++;
      if (position === sequence.length) {
        done = true;
        prompt.textContent = 'Bütün adımlar doğru!';
        status.textContent = complete();
        inputs.forEach(b => { b.disabled = true; });
      } else prompt.textContent = `${position} / ${sequence.length} adım doğru`;
    }));
    const start = uiButton('Hazırım', () => {
      position = 0; start.disabled = true; inputs.forEach(b => { b.disabled = false; });
      prompt.textContent = 'Diziyi sırayla tekrarla.';
      status.textContent = '';
      inputs[0].focus();
    });
    const reset = () => {
      position = -1;
      prompt.textContent = sequence.map(index => labels[index]).join(' → ');
      start.disabled = false; inputs.forEach(b => { b.disabled = true; });
    };
    reset();
    this.show(title, uiText('p', 'Beş adımı aklında tut ve aynı sırayla tekrar et.'), prompt, start, uiActions(...inputs), status);
  }

  art(title: string, complete: () => string): void {
    const palette = [
      { name: 'Mavi', color: '#69b9ea' }, { name: 'Yeşil', color: '#77c58b' }, { name: 'Sarı', color: '#ffcf66' },
      { name: 'Pembe', color: '#ed91b0' }, { name: 'Mor', color: '#9278cf' }, { name: 'Silgi', color: '' }
    ];
    const choices = uiActions();
    const grid = document.createElement('div'); grid.className = 'art-grid';
    const status = uiStatus();
    let picked = 0;
    const pixels = Array.from({ length: 36 }, () => '');
    const options = palette.map(({ name, color }, i) => uiButton(name, () => {
      picked = i; status.textContent = name + ' seçili.';
      options.forEach((control, index) => control.setAttribute('aria-pressed', String(index === picked)));
    }));
    options.forEach((control, index) => control.setAttribute('aria-pressed', String(index === 0)));
    choices.append(...options);
    const cells = pixels.map((_, i) => {
      const label = `${Math.floor(i / 6) + 1}. sıra, ${i % 6 + 1}. sütun`;
      const square = uiButton('', () => {
        pixels[i] = palette[picked].color;
        square.style.backgroundColor = pixels[i];
        square.setAttribute('aria-label', label + ': ' + (pixels[i] ? palette[picked].name : 'Boş'));
      });
      square.setAttribute('aria-label', label + ': Boş');
      return square;
    });
    grid.append(...cells);
    const submit = uiButton('Resmi sergiye gönder', () => {
      if (pixels.filter(Boolean).length < 8 || new Set(pixels.filter(Boolean)).size < 2) {
        status.textContent = 'En az iki renkle sekiz kareyi boya.';
        return;
      }
      submit.disabled = true;
      cells.forEach(cell => { cell.disabled = true; });
      status.textContent = complete();
    });
    this.show(title, uiText('p', 'Bir renk seç, ardından karelere dokunarak desenini çiz.'), choices, grid, submit, status);
  }
}
