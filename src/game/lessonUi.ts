import { ACTIVITIES, MEMORY_ICONS, MEMORY_NAMES, MemoryGame, passedActivity, questionsFor } from '../core/lessons';
import type { ActivityId, Question } from '../core/lessons';
import './lessonUi.css';

interface LessonSource {
  title: string;
  activities: readonly ActivityId[];
  day: number;
  rewarded: (id: ActivityId) => boolean;
  complete: (id: ActivityId) => string;
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text: string, action: () => void, className?: string): HTMLButtonElement {
  const node = element('button', text, className);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

export class LessonUi {
  private panel = document.querySelector<HTMLDialogElement>('#lessonDialog')!;
  private title = document.querySelector<HTMLElement>('#lessonTitle')!;
  private body = document.querySelector<HTMLElement>('#lessonBody')!;
  private source!: LessonSource;
  private memoryTimer?: number;
  private attempts = 0;

  constructor() {
    document.querySelector('#closeLesson')!.addEventListener('click', () => this.panel.close());
    this.panel.addEventListener('close', () => this.clearTimer());
  }

  get isOpen(): boolean { return this.panel.open; }

  show(source: LessonSource): void {
    this.source = source;
    this.menu(false);
    this.panel.showModal();
  }

  private clearTimer(): void {
    window.clearTimeout(this.memoryTimer);
    this.memoryTimer = undefined;
  }

  private menu(focus = true): void {
    this.clearTimer();
    this.title.textContent = this.source.title;
    const grid = element('div', undefined, 'lesson-grid');
    for (const id of this.source.activities) {
      const activity = ACTIVITIES[id];
      const entry = button('', () => this.start(id), 'lesson-entry');
      const icon = element('span', activity.symbol, 'lesson-icon');
      icon.setAttribute('aria-hidden', 'true');
      const label = element('div');
      label.append(element('strong', activity.name), element('span', activity.detail));
      if (this.source.rewarded(id)) label.append(element('small', 'Bugünün ödülü alındı'));
      entry.append(icon, label);
      grid.append(entry);
    }
    this.body.replaceChildren(grid);
    if (focus) grid.querySelector('button')?.focus();
  }

  private start(id: ActivityId): void {
    this.clearTimer();
    this.title.textContent = ACTIVITIES[id].name;
    if (id === 'memory') {
      this.memory(new MemoryGame(this.source.day + this.attempts++ * 997));
      return;
    }
    this.questions(id, questionsFor(id, this.source.day));
  }

  private questions(id: Exclude<ActivityId, 'memory'>, questions: Question[]): void {
    const answers: number[] = [];
    const draw = () => {
      const i = answers.length;
      const q = questions[i];
      const meta = element('p', `Soru ${i + 1} / ${questions.length}`, 'lesson-step');
      const progress = element('progress');
      progress.max = questions.length;
      progress.value = i;
      progress.setAttribute('aria-label', 'Etkinlik ilerlemesi');
      const prompt = element('h3', q.prompt, 'lesson-prompt');
      prompt.tabIndex = -1;
      const choices = element('div', undefined, 'lesson-choices');
      const submit = (answer: number) => {
        answers.push(answer);
        progress.value = answers.length;
        const next = () => {
          if (answers.length < questions.length) draw();
          else {
            const correct = answers.filter((value, index) => value === questions[index].correct).length;
            this.result(id, correct, questions.length, id === 'exam' ? questions : [], answers);
          }
        };
        if (id === 'exam') { next(); return; }
        controls.forEach(control => { control.disabled = true; });
        controls[q.correct].classList.add('lesson-correct');
        if (answer !== q.correct) controls[answer].classList.add('lesson-chosen');
        if (experiment) experiment.dataset.tested = 'yes';
        const feedback = element('p', (q.experiment ? 'Gözlem: ' : answer === q.correct ? 'Doğru! ' : 'Birlikte bakalım. ') + q.feedback, 'lesson-feedback');
        feedback.setAttribute('role', 'status');
        const forward = button(answers.length < questions.length ? 'Sonraki soru' : 'Sonucu gör', next, 'lesson-primary');
        this.body.append(feedback, forward);
        forward.focus();
      };
      const controls = q.options.map((option, answer) => button(option, () => submit(answer)));
      choices.append(...controls);
      this.body.replaceChildren(meta, progress);
      if (q.reading) {
        const [heading, text] = q.reading.split('\n');
        const book = element('article', undefined, 'lesson-book');
        book.append(element('h3', heading), element('p', text));
        this.body.append(book);
      }
      let experiment: HTMLElement | undefined;
      if (q.experiment && id === 'science') {
        experiment = element('div', undefined, 'lesson-experiment');
        experiment.dataset.experiment = q.experiment;
        experiment.setAttribute('aria-hidden', 'true');
        experiment.append(element('span', undefined, 'lesson-object'), element('span', undefined, 'lesson-observation'));
        this.body.append(experiment);
      }
      this.body.append(prompt, choices, button('Etkinliklere dön', () => this.menu(), 'lesson-back'));
      prompt.focus();
    };
    draw();
  }

  private memory(game: MemoryGame): void {
    const summary = element('p', undefined, 'lesson-step');
    summary.setAttribute('role', 'status');
    const grid = element('div', undefined, 'lesson-cards');
    const result = button('Sonucu gör', () => this.result('memory', game.pairs, MEMORY_ICONS.length), 'lesson-primary');
    result.hidden = true;
    const cards = game.cards.map((icon, i) => button('', () => {
      game.flip(i);
      paint();
      if (game.open.length === 2 && this.memoryTimer === undefined) {
        this.memoryTimer = window.setTimeout(() => {
          this.memoryTimer = undefined;
          game.clear();
          paint();
        }, 800);
      }
    }));
    const paint = () => {
      summary.textContent = `${game.pairs} / ${MEMORY_ICONS.length} eş · ${game.turns} hamle`;
      cards.forEach((card, i) => {
        const matched = game.matched.has(i);
        const faceUp = matched || game.open.includes(i);
        const icon = game.cards[i];
        card.textContent = faceUp ? MEMORY_ICONS[icon] : '?';
        card.setAttribute('aria-label', `Kart ${i + 1}${faceUp ? ': ' + MEMORY_NAMES[icon] : ', kapalı'}${matched ? ', eşleşti' : ''}`);
        card.setAttribute('aria-disabled', String(faceUp));
        card.classList.toggle('lesson-matched', matched);
      });
      result.hidden = game.pairs !== MEMORY_ICONS.length;
      if (!result.hidden) result.focus();
    };
    grid.append(...cards);
    this.body.replaceChildren(summary, grid, button('Etkinliklere dön', () => this.menu(), 'lesson-back'), result);
    paint();
    cards[0].focus();
  }

  private result(id: ActivityId, correct: number, total: number, questions: Question[] = [], answers: number[] = []): void {
    const passed = passedActivity(id, correct, total);
    const score = id === 'memory' ? `${correct} / ${total} eş` :
      id === 'challenge' ? `${correct * 100} / ${total * 100} puan` : `${correct} / ${total} doğru`;
    const result = element('h3', score, 'lesson-result');
    result.tabIndex = -1;
    const detail = passed ? this.source.complete(id) : 'Biraz daha pratik yapıp tekrar deneyebilirsin.';
    this.body.replaceChildren(result, element('p', detail, 'lesson-feedback'));
    if (questions.length) {
      const list = element('ol', undefined, 'lesson-review');
      questions.forEach((q, i) => {
        const row = element('li');
        row.append(element('strong', (answers[i] === q.correct ? 'Doğru · ' : 'Tekrar bak · ') + q.prompt), element('p', q.feedback));
        list.append(row);
      });
      this.body.append(list);
    }
    this.body.append(button('Tekrar oyna', () => this.start(id), 'lesson-primary'), button('Etkinliklere dön', () => this.menu(), 'lesson-back'));
    result.focus();
  }
}
