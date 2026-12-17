import gsap from 'gsap';
import type { FragranceConfig, FragranceId, WorldId } from '../../types';
import { FRAGRANCES, FRAGRANCE_MAP } from '../../data/fragrances';

export interface WorldHudCallbacks {
  onSelectWorld: (worldId: WorldId) => void;
  onInspectBottle: (fragranceId: FragranceId) => void;
  onQuickAddBag: (fragranceId: FragranceId) => void;
  availableWorlds: () => WorldId[];
}

/**
 * Editorial HUD displayed during the 4 Interactive Fragrance Worlds.
 * Features choreographed line-masked typography synchronized with the camera director's arrival.
 */
export class WorldHud {
  private container: HTMLElement;
  private el: HTMLElement;
  private activeId: FragranceId | null = null;
  private visible = false;

  constructor(container: HTMLElement, private callbacks: WorldHudCallbacks) {
    this.container = container;
    this.el = document.createElement('section');
    this.el.className = 'world-hud is-hidden';
    this.el.setAttribute('aria-label', 'Memory World Details');
    this.el.innerHTML = this.renderShell();
    this.container.appendChild(this.el);
    this.bindEvents();
  }

  private renderShell(): string {
    const railItems = FRAGRANCES.map(
      (f) => `
        <button class="memory-rail__item" type="button" data-world-target="${f.id}">
          <span class="memory-rail__num mono-tag">${f.number}</span>
          <span class="memory-rail__name">${f.displayName}</span>
        </button>`
    ).join('');

    return `
      <div class="world-hud__content">
        <div class="world-hud__meta">
          <span class="mono-tag" id="wh-index">01 / 04</span>
          <span class="world-hud__sep" aria-hidden="true"></span>
          <span class="mono-tag" id="wh-provenance">CHAMONIX, 1971</span>
        </div>

        <h2 class="world-hud__title" id="wh-title"></h2>
        <div class="mask-line"><p class="world-hud__tagline" id="wh-tagline"></p></div>

        <div class="world-hud__notes" id="wh-notes" aria-label="Olfactory Notes"></div>

        <div class="world-hud__actions">
          <button class="editorial-btn editorial-btn--compact" id="wh-inspect" type="button">
            <span class="editorial-btn__text">THE REVEAL</span>
            <span class="editorial-btn__arrow" aria-hidden="true">↗</span>
          </button>
          <button class="editorial-link-btn" id="wh-add" type="button">
            <span>ADD 100 ML — €145</span>
          </button>
        </div>
      </div>

      <div class="world-hud__bottom">
        <div class="memory-rail" role="tablist" aria-label="Memory Worlds">
          <button class="memory-rail__item memory-rail__item--room" type="button" data-world-target="memory-room">
            <span class="memory-rail__num mono-tag">00</span>
            <span class="memory-rail__name">ROOM</span>
          </button>
          ${railItems}
        </div>

        <div class="world-hud__arrows">
          <button class="icon-step-btn" id="wh-prev" type="button" aria-label="Previous memory">←</button>
          <button class="icon-step-btn" id="wh-next" type="button" aria-label="Next memory">→</button>
        </div>
      </div>
    `;
  }

  private bindEvents(): void {
    this.el.querySelectorAll<HTMLButtonElement>('[data-world-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.worldTarget as WorldId;
        if (target) this.callbacks.onSelectWorld(target);
      });
    });

    this.el.querySelector('#wh-inspect')?.addEventListener('click', () => {
      if (this.activeId) this.callbacks.onInspectBottle(this.activeId);
    });

    this.el.querySelector('#wh-add')?.addEventListener('click', () => {
      if (this.activeId) this.callbacks.onQuickAddBag(this.activeId);
    });

    this.el.querySelector('#wh-prev')?.addEventListener('click', () => this.step(-1));
    this.el.querySelector('#wh-next')?.addEventListener('click', () => this.step(1));
  }

  private step(dir: -1 | 1): void {
    const order = this.callbacks.availableWorlds();
    const cur: WorldId = this.activeId ?? 'memory-room';
    const idx = order.indexOf(cur);
    const nextIdx = (idx + dir + order.length) % order.length;
    this.callbacks.onSelectWorld(order[nextIdx]);
  }

  public showFragrance(id: FragranceId): void {
    const f: FragranceConfig = FRAGRANCE_MAP[id];
    this.activeId = id;
    this.visible = true;
    this.el.classList.remove('is-hidden');

    const indexEl = this.el.querySelector('#wh-index')!;
    const provEl = this.el.querySelector('#wh-provenance')!;
    const titleEl = this.el.querySelector('#wh-title')!;
    const tagEl = this.el.querySelector('#wh-tagline')!;
    const notesEl = this.el.querySelector('#wh-notes')!;
    const addBtn = this.el.querySelector('#wh-add span')!;

    indexEl.textContent = `${f.number} / 04`;
    provEl.textContent = `${f.provenance.toUpperCase()}, ${f.year}`;

    // Split display title into masked words/lines for editorial baseline-rise choreography
    const words = f.displayName.split(' ');
    const lines: string[] = [];
    if (words.length <= 2) {
      lines.push(f.displayName);
    } else {
      const splitIdx = Math.ceil(words.length / 2);
      lines.push(words.slice(0, splitIdx).join(' '));
      lines.push(words.slice(splitIdx).join(' '));
    }
    titleEl.innerHTML = lines
      .map((line) => `<span class="mask-line"><span class="mask-line__inner">${line}</span></span>`)
      .join('');

    tagEl.textContent = f.tagline;
    notesEl.innerHTML = f.notes.signature
      .map(
        (n, i) =>
          `<span class="note-token">${n}</span>${
            i < f.notes.signature.length - 1 ? '<i class="note-token">·</i>' : ''
          }`
      )
      .join('');

    const vol100 = f.volumes[f.volumes.length - 1];
    addBtn.textContent = `ADD ${vol100.label} — €${vol100.priceEur}`;

    this.el.querySelectorAll<HTMLButtonElement>('[data-world-target]').forEach((btn) => {
      const target = btn.dataset.worldTarget as WorldId;
      const available = this.callbacks.availableWorlds().includes(target);
      btn.classList.toggle('is-active', target === id);
      btn.disabled = !available;
      btn.classList.toggle('is-disabled', !available);
    });

    // Pre-hide all elements immediately at t=0 so no empty note border lines show during arrival pan!
    const metaEl = this.el.querySelector('.world-hud__meta');
    const actionsEl = this.el.querySelector('.world-hud__actions');
    const titleLines = titleEl.querySelectorAll('.mask-line__inner');
    const noteTokens = notesEl.querySelectorAll('.note-token');

    gsap.killTweensOf([metaEl, titleLines, tagEl, notesEl, noteTokens, actionsEl]);
    gsap.set([metaEl, notesEl, actionsEl], { opacity: 0, y: 12 });
    gsap.set(titleLines, { yPercent: 115 });
    gsap.set(tagEl, { yPercent: 112, opacity: 0 });
    gsap.set(noteTokens, { opacity: 0, y: 6 });

    // Synchronize editorial typography entrance with the camera director's arrival pan
    const delay = id === 'fireplace' ? 1.05 : 0.32;
    const tl = gsap.timeline({ delay });

    tl.to(metaEl, { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out' }, 0)
      .to(
        titleLines,
        { yPercent: 0, duration: 1.0, stagger: 0.11, ease: 'power4.out' },
        0.08
      )
      .to(
        tagEl,
        { yPercent: 0, opacity: 0.92, duration: 0.85, ease: 'power3.out' },
        0.3
      )
      .to(notesEl, { opacity: 1, y: 0, duration: 0.55, ease: 'power2.out' }, 0.42)
      .to(
        noteTokens,
        { opacity: 1, y: 0, duration: 0.55, stagger: 0.05, ease: 'power2.out' },
        0.46
      )
      .to(
        actionsEl,
        { opacity: 1, y: 0, duration: 0.75, ease: 'power3.out' },
        0.58
      );
  }

  public setPoiDimmed(dimmed: boolean): void {
    this.el.classList.toggle('is-poi-focused', dimmed);
  }

  public hide(): void {
    this.visible = false;
    this.el.classList.add('is-hidden');
  }

  public isVisible(): boolean {
    return this.visible;
  }
}
