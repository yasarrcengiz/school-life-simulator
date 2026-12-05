import { BADGES, BADGE_IDS, REWARDS } from '../core/progress';
import type { Progress } from '../core/progress';
import type { Appearance } from '../entities/character';
import type { Settings } from './persistence';

interface Actions {
  equip: (appearance: Appearance) => void;
  settings: (settings: Settings) => boolean;
  save: () => string;
  sample: () => void;
}

export class ProgressUi {
  private panel = document.querySelector<HTMLDialogElement>('#progressPanel')!;
  private stars = document.querySelector<HTMLElement>('#starCount')!;
  private title = document.querySelector<HTMLElement>('#progressTitle')!;
  private badges = document.querySelector<HTMLElement>('#badgeList')!;
  private wardrobe = document.querySelector<HTMLElement>('#wardrobe')!;
  private status = document.querySelector<HTMLElement>('#progressStatus')!;
  private collection = document.querySelector<HTMLElement>('#collectionView')!;
  private settingsView = document.querySelector<HTMLElement>('#settingsView')!;
  private volume = document.querySelector<HTMLInputElement>('#gameVolume')!;
  private volumeValue = document.querySelector<HTMLOutputElement>('#volumeValue')!;
  private quality = document.querySelector<HTMLSelectElement>('#gameQuality')!;
  private minimap = document.querySelector<HTMLInputElement>('#showMinimap')!;

  constructor(private actions: Actions) {
    document.querySelector('#closeProgress')!.addEventListener('click', () => this.panel.close());
    document.querySelector('#saveGame')!.addEventListener('click', () => { this.status.textContent = actions.save(); });
    document.querySelector('#testSound')!.addEventListener('click', () => {
      if (Number(this.volume.value) === 0) {
        this.status.textContent = 'Sesi duymak için ses düzeyini yükselt.';
        return;
      }
      this.status.textContent = '';
      actions.sample();
    });
    const update = () => {
      const volume = Number(this.volume.value);
      this.volumeValue.value = String(volume) + '%';
      const ok = actions.settings({ volume, quality: this.quality.value as Settings['quality'], minimap: this.minimap.checked });
      this.status.textContent = ok ? '' : 'Ayarlar tarayıcıya kaydedilemedi.';
    };
    this.volume.addEventListener('input', update);
    this.quality.addEventListener('change', update);
    this.minimap.addEventListener('change', update);
  }

  get isOpen(): boolean { return this.panel.open; }

  updateStars(total: number): void {
    const label = `⭐ ${total}`;
    if (this.stars.textContent !== label) this.stars.textContent = label;
  }

  show(view: 'collection' | 'settings', progress: Progress, appearance: Appearance, settings: Settings): void {
    this.title.textContent = view === 'collection' ? 'Başarılar ve ödüller' : 'Oyun ayarları';
    this.collection.hidden = view !== 'collection';
    this.settingsView.hidden = view !== 'settings';
    this.status.textContent = '';
    if (view === 'collection') this.renderCollection(progress, appearance);
    else {
      this.volume.value = String(settings.volume);
      this.volumeValue.value = settings.volume + '%';
      this.quality.value = settings.quality;
      this.minimap.checked = settings.minimap;
    }
    this.panel.showModal();
  }

  private renderCollection(progress: Progress, appearance: Appearance): void {
    document.querySelector('#collectionStars')!.textContent = `${progress.stars} yıldız · ${progress.badges.size}/${BADGE_IDS.length} rozet`;
    this.badges.replaceChildren(...BADGE_IDS.map(id => {
      const badge = BADGES[id];
      const earned = progress.badges.has(id);
      const item = document.createElement('li');
      const title = document.createElement('strong');
      title.textContent = (earned ? '✓ ' : '') + badge.title;
      const hint = document.createElement('span');
      hint.textContent = badge.hint + ` · +${badge.stars} yıldız`;
      item.append(title, hint);
      return item;
    }));
    const items: { label: string; stars: number; selected: boolean; equip?: () => Appearance }[] = [
      { label: 'Kulüp ceketi', stars: REWARDS.varsity, selected: appearance.style === 'varsity',
        equip: () => ({ ...appearance, style: appearance.style === 'varsity' ? 'tshirt' : 'varsity' }) },
      { label: 'Altın madalya', stars: REWARDS.medal, selected: appearance.accessory === 'medal',
        equip: () => ({ ...appearance, accessory: appearance.accessory === 'medal' ? 'none' : 'medal' }) },
      { label: 'Kulüp evi', stars: REWARDS.club, selected: false }
    ];
    this.wardrobe.replaceChildren(...items.map(reward => {
      const row = document.createElement('li');
      const title = document.createElement('strong');
      title.textContent = reward.label;
      row.append(title);
      if (progress.stars >= reward.stars && reward.equip) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = reward.selected ? 'Çıkar' : 'Kuşan';
        button.setAttribute('aria-label', reward.label + (reward.selected ? ' çıkar' : ' kuşan'));
        const equip = reward.equip;
        button.addEventListener('click', () => {
          const next = equip();
          this.actions.equip(next);
          this.renderCollection(progress, next);
          const buttons = this.wardrobe.querySelectorAll('button');
          const updated = [...buttons].find(item => item.getAttribute('aria-label')?.startsWith(reward.label));
          updated?.focus();
        });
        row.append(button);
      } else {
        const detail = document.createElement('span');
        detail.textContent = progress.stars < reward.stars ? `${reward.stars} yıldız gerekli` : 'Açık · Haritada Kulüp Evi';
        row.append(detail);
      }
      return row;
    }));
  }
}
