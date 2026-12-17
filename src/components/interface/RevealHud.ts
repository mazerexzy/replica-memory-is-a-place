import gsap from 'gsap';
import type { FragranceId, RevealPresetId } from '../../types';
import { FRAGRANCE_MAP } from '../../data/fragrances';

export interface RevealHudCallbacks {
  onExit: () => void;
  onSelectPreset: (preset: RevealPresetId) => void;
  onReplayFilm: () => void;
  onAddToBag: (fragranceId: FragranceId, volumeId: string, quantity: number) => void;
  onSelectVolume?: (volumeId: string) => void;
  onStepQuantity?: (delta: -1 | 1) => void;
}

/**
 * THE REVEAL — Choreographed Commercial Presentation & Interactive Inspection HUD.
 * During the 3.3s commercial light-sweep & orbital crane ('cinema' stage), keeps side panels
 * cleanly out of the frame so the bottle owns 100% of the screen, then smoothly animates
 * the editorial product story, macro presets, Replay Film trigger, and purchase controls in!
 */
export class RevealHud {
  private el: HTMLElement;
  private activeFragrance: FragranceId = 'fireplace';
  private selectedVolumeId = '100ml';
  private quantity = 1;
  private activePreset: RevealPresetId = 'silhouette';
  private stage: 'cinema' | 'interactive' = 'interactive';

  constructor(private container: HTMLElement, private callbacks: RevealHudCallbacks) {
    this.el = document.createElement('section');
    this.el.className = 'reveal-hud is-hidden';
    this.el.setAttribute('aria-label', 'Product Bottle Inspection');
    this.container.appendChild(this.el);
  }

  public open(fragranceId: FragranceId, initialStage: 'cinema' | 'interactive' = 'cinema'): void {
    this.activeFragrance = fragranceId;
    this.selectedVolumeId = '100ml';
    this.quantity = 1;
    this.activePreset = 'silhouette';
    this.stage = initialStage;
    this.render();
    this.el.classList.remove('is-hidden');
    this.applyStageClass(initialStage, false);
  }

  public setStage(stage: 'cinema' | 'interactive'): void {
    if (this.stage === stage) return;
    this.stage = stage;
    this.applyStageClass(stage, true);
  }

  private applyStageClass(stage: 'cinema' | 'interactive', animate: boolean): void {
    this.el.classList.toggle('is-cinema-stage', stage === 'cinema');

    if (stage === 'interactive' && animate) {
      const leftItems = this.el.querySelectorAll(
        '.reveal-back, .reveal-head, .reveal-pyramid > div, .reveal-presets'
      );
      const rightPanel = this.el.querySelector('.reveal-hud__right');

      gsap.fromTo(
        leftItems,
        { opacity: 0, y: 16 },
        { opacity: 1, y: 0, duration: 0.78, stagger: 0.06, ease: 'power3.out', overwrite: true }
      );
      if (rightPanel) {
        gsap.fromTo(
          rightPanel,
          { opacity: 0, y: 20 },
          { opacity: 1, y: 0, duration: 0.85, delay: 0.12, ease: 'power3.out', overwrite: true }
        );
      }
    }
  }

  public close(): void {
    this.el.classList.add('is-hidden');
    this.el.classList.remove('is-cinema-stage');
  }

  private render(): void {
    const f = FRAGRANCE_MAP[this.activeFragrance];
    const vol = f.volumes.find((v) => v.id === this.selectedVolumeId) ?? f.volumes[0];
    const totalPrice = vol.priceEur * this.quantity;

    const presets: { id: RevealPresetId; num: string; label: string }[] = [
      { id: 'silhouette', num: '01', label: 'SILHOUETTE' },
      { id: 'label', num: '02', label: 'THE LABEL' },
      { id: 'neck', num: '03', label: 'COTTON NECK' },
      { id: 'liquid', num: '04', label: 'LIQUID CORE' },
    ];

    this.el.innerHTML = `
      <div class="reveal-cinema-caption" aria-hidden="true">
        <span class="mono-tag">MAISON MARGIELA · ${f.displayName}</span>
        <span class="mono-tag reveal-cinema-caption__hint">DRAG ANYTIME TO INTERACT</span>
      </div>

      <div class="reveal-hud__left">
        <button class="reveal-back mono-tag" id="rv-back" type="button">← RETURN TO MEMORY</button>

        <div class="reveal-head">
          <span class="mono-tag">${f.provenance.toUpperCase()}, ${f.year} · ${f.olfactoryFamily}</span>
          <h2 class="reveal-title">${f.displayName}</h2>
          <p class="reveal-lead">${f.storyLead}</p>
        </div>

        <dl class="reveal-pyramid">
          <div><dt class="mono-tag">TOP</dt><dd>${f.notes.top.join(', ')}</dd></div>
          <div><dt class="mono-tag">HEART</dt><dd>${f.notes.heart.join(', ')}</dd></div>
          <div><dt class="mono-tag">BASE</dt><dd>${f.notes.base.join(', ')}</dd></div>
        </dl>

        <div class="reveal-presets" role="group" aria-label="Camera inspection angles">
          <div class="reveal-presets__head">
            <span class="mono-tag reveal-presets__cap">CAMERA ANGLES</span>
            <button class="replay-film-btn mono-tag" id="rv-replay" type="button">▶ REPLAY FILM</button>
          </div>
          <div class="reveal-presets__list">
            ${presets
              .map(
                (p) => `
                <button class="preset-pill ${p.id === this.activePreset ? 'is-active' : ''}" type="button" data-preset="${p.id}">
                  <span class="mono-tag">${p.num}</span>
                  <span>${p.label}</span>
                </button>`
              )
              .join('')}
          </div>
        </div>
      </div>

      <div class="reveal-hud__right">
        <div class="reveal-orbit-hint mono-tag">DRAG TO ROTATE · SCROLL TO ZOOM</div>

        <div class="reveal-buy-panel">
          <div class="reveal-volumes" role="radiogroup" aria-label="Bottle volume">
            ${f.volumes
              .map(
                (v) => `
                <button class="vol-btn ${v.id === this.selectedVolumeId ? 'is-active' : ''}" type="button" data-vol="${v.id}">
                  <span>${v.label}</span>
                  <span class="mono-tag">€${v.priceEur}</span>
                </button>`
              )
              .join('')}
          </div>

          <div class="reveal-buy-row">
            <div class="qty-stepper qty-stepper--reveal" aria-label="Quantity">
              <button type="button" id="rv-dec" aria-label="Decrease quantity">−</button>
              <span id="rv-qty">${this.quantity}</span>
              <button type="button" id="rv-inc" aria-label="Increase quantity">+</button>
            </div>

            <button class="editorial-btn editorial-btn--compact reveal-add-btn" id="rv-add" type="button">
              <span class="editorial-btn__text">ADD TO BAG — €${totalPrice}</span>
            </button>
          </div>

          <p class="reveal-notice mono-tag">${f.conceptNotice}</p>
        </div>
      </div>
    `;

    this.el.classList.toggle('is-cinema-stage', this.stage === 'cinema');

    this.el.querySelector('#rv-back')?.addEventListener('click', () => this.callbacks.onExit());
    this.el.querySelector('#rv-replay')?.addEventListener('click', () => {
      this.activePreset = 'silhouette';
      this.callbacks.onReplayFilm();
    });

    this.el.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.dataset.preset as RevealPresetId;
        this.activePreset = preset;
        this.callbacks.onSelectPreset(preset);
        this.el.querySelectorAll('[data-preset]').forEach((b) => {
          b.classList.toggle('is-active', (b as HTMLElement).dataset.preset === preset);
        });
      });
    });

    this.el.querySelectorAll<HTMLButtonElement>('[data-vol]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextVol = btn.dataset.vol!;
        this.selectedVolumeId = nextVol;
        this.callbacks.onSelectVolume?.(nextVol);
        this.render();
      });
    });

    this.el.querySelector('#rv-dec')?.addEventListener('click', () => {
      const next = Math.max(1, this.quantity - 1);
      if (next !== this.quantity) {
        this.quantity = next;
        this.callbacks.onStepQuantity?.(-1);
        this.render();
      }
    });
    this.el.querySelector('#rv-inc')?.addEventListener('click', () => {
      const next = Math.min(10, this.quantity + 1);
      if (next !== this.quantity) {
        this.quantity = next;
        this.callbacks.onStepQuantity?.(1);
        this.render();
      }
    });

    this.el.querySelector('#rv-add')?.addEventListener('click', () => {
      this.callbacks.onAddToBag(this.activeFragrance, this.selectedVolumeId, this.quantity);
    });
  }
}
