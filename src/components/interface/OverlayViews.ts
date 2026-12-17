import type { AppView, FragranceId } from '../../types';
import { BRAND_META, FRAGRANCES } from '../../data/fragrances';

export interface OverlayViewsCallbacks {
  getPortrait: (id: FragranceId) => string;
  onEnterWorld: (id: FragranceId) => void;
  onInspectProduct: (id: FragranceId) => void;
  onAddToBag: (id: FragranceId, volumeId: string) => void;
  onCloseToExperience: () => void;
  onToggleLiteMode: (lite: boolean) => void;
  isLiteMode: () => boolean;
  onSelectVolume?: (volumeId: string) => void;
}

/**
 * Editorial Fullscreen Overlay Views:
 * 1. COLLECTION — "EVERY SCENT HAS A STORY" asymmetrical fashion-magazine lookbook
 *    featuring live WebGL studio photography of each Replica flacon.
 * 2. ABOUT — Philosophy of Memory Is A Place, bottle craft, and performance controls.
 */
export class OverlayViews {
  private el: HTMLElement;
  private activeView: AppView = 'experience';
  private selectedVolumes: Record<FragranceId, string> = {
    fireplace: '100ml',
    'sailing-day': '100ml',
    'jazz-club': '100ml',
    'lazy-sunday': '100ml',
  };

  constructor(private container: HTMLElement, private callbacks: OverlayViewsCallbacks) {
    this.el = document.createElement('div');
    this.el.className = 'overlay-views';
    this.container.appendChild(this.el);
  }

  public show(view: AppView): void {
    this.activeView = view;
    if (view === 'experience') {
      this.el.classList.remove('is-visible');
      this.el.innerHTML = '';
      return;
    }

    if (view === 'collection') {
      this.renderCollection();
    } else if (view === 'about') {
      this.renderAbout();
    }
    this.el.scrollTop = 0;
    this.el.classList.add('is-visible');
  }

  public getActiveView(): AppView {
    return this.activeView;
  }

  private renderCollection(): void {
    const chapters = FRAGRANCES.map((f, idx) => {
      const portrait = this.callbacks.getPortrait(f.id);
      const volId = this.selectedVolumes[f.id];
      const vol = f.volumes.find((v) => v.id === volId) ?? f.volumes[1];
      const isEven = idx % 2 === 1;

      return `
        <article class="story-chapter ${isEven ? 'story-chapter--flip' : ''}">
          <div class="story-chapter__visual" style="background: linear-gradient(160deg, ${f.palette.backdropGradient[0]}, ${f.palette.backdropGradient[1]});">
            <div class="story-chapter__frame">
              <img src="${portrait}" alt="Replica ${f.name} 3D Bottle" />
            </div>
            <div class="story-chapter__visual-meta">
              <span class="mono-tag">${f.number} / 04</span>
              <span class="mono-tag">${f.memoryLocation}</span>
            </div>
          </div>

          <div class="story-chapter__editorial">
            <div class="story-chapter__eyebrow">
              <span class="mono-tag">${f.provenance.toUpperCase()}, ${f.year}</span>
              <span class="story-chapter__sep"></span>
              <span class="mono-tag">${f.olfactoryFamily}</span>
            </div>

            <h3 class="story-chapter__name">${f.displayName}</h3>
            <p class="story-chapter__subtitle"><em>${f.editorialTitle}</em></p>
            <p class="story-chapter__body">${f.storyBody}</p>

            <div class="story-chapter__notes">
              <span class="mono-tag story-chapter__notes-label">SIGNATURE NOTES</span>
              <p class="mono-tag">${f.notes.signature.join(' · ')}</p>
            </div>

            <div class="story-chapter__purchase">
              <div class="story-vols">
                ${f.volumes
                  .map(
                    (v) => `
                    <button class="story-vol-btn ${v.id === volId ? 'is-active' : ''}" type="button" data-story-vol="${f.id}:${v.id}">
                      ${v.label} — €${v.priceEur}
                    </button>`
                  )
                  .join('')}
              </div>

              <div class="story-actions">
                <button class="editorial-btn editorial-btn--compact" type="button" data-enter-world="${f.id}">
                  <span class="editorial-btn__text">ENTER 3D WORLD</span>
                  <span class="editorial-btn__arrow">→</span>
                </button>
                <button class="editorial-link-btn" type="button" data-inspect-id="${f.id}">
                  <span>INSPECT BOTTLE</span>
                </button>
                <button class="editorial-link-btn" type="button" data-add-id="${f.id}">
                  <span>ADD TO BAG (€${vol.priceEur})</span>
                </button>
              </div>
            </div>
          </div>
        </article>
      `;
    }).join('');

    this.el.innerHTML = `
      <div class="editorial-shell">
        <header class="editorial-hero">
          <div class="editorial-hero__top">
            <span class="mono-tag">ARCHIVE EDITION · 04 CHAPTERS</span>
            <button class="editorial-link-btn" id="ov-return" type="button"><span>← RETURN TO 3D SPACE</span></button>
          </div>
          <h1 class="editorial-hero__title">EVERY SCENT<br /><em>HAS A STORY.</em></h1>
          <p class="editorial-hero__lead">
            Four distinct olfactory places captured as interactive architectural worlds — from alpine woodsmoke in Chamonix to bright morning linen in Florence.
          </p>
        </header>

        <div class="story-list">${chapters}</div>

        <footer class="editorial-footer">
          <p class="mono-tag">${BRAND_META.disclaimer}</p>
          <button class="editorial-link-btn" id="ov-return-bottom" type="button"><span>RETURN TO THE MEMORY ROOM ↑</span></button>
        </footer>
      </div>
    `;

    this.el.querySelector('#ov-return')?.addEventListener('click', () => this.callbacks.onCloseToExperience());
    this.el.querySelector('#ov-return-bottom')?.addEventListener('click', () => this.callbacks.onCloseToExperience());

    this.el.querySelectorAll<HTMLButtonElement>('[data-story-vol]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [fid, vid] = btn.dataset.storyVol!.split(':') as [FragranceId, string];
        this.selectedVolumes[fid] = vid;
        this.callbacks.onSelectVolume?.(vid);
        this.renderCollection();
      });
    });

    this.el.querySelectorAll<HTMLButtonElement>('[data-enter-world]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onEnterWorld(btn.dataset.enterWorld as FragranceId);
      });
    });

    this.el.querySelectorAll<HTMLButtonElement>('[data-inspect-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onInspectProduct(btn.dataset.inspectId as FragranceId);
      });
    });

    this.el.querySelectorAll<HTMLButtonElement>('[data-add-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fid = btn.dataset.addId as FragranceId;
        this.callbacks.onAddToBag(fid, this.selectedVolumes[fid]);
      });
    });
  }

  private renderAbout(): void {
    const lite = this.callbacks.isLiteMode();
    this.el.innerHTML = `
      <div class="editorial-shell editorial-shell--narrow">
        <header class="editorial-hero">
          <div class="editorial-hero__top">
            <span class="mono-tag">MANIFESTO · MAISON MARGIELA REPLICA</span>
            <button class="editorial-link-btn" id="ab-return" type="button"><span>← RETURN TO 3D SPACE</span></button>
          </div>
          <h1 class="editorial-hero__title">MEMORY IS<br /><em>A PLACE.</em></h1>
          <p class="editorial-hero__lead">
            Inspired by the iconic apothecary flacons and garment-tag codes of the Replica collection, this digital installation transforms four familiar scents into navigable architectural atmospheres.
          </p>
        </header>

        <div class="about-grid">
          <div class="about-block">
            <span class="mono-tag">01 · THE VESSEL</span>
            <h3>Apothecary Glass &amp; Cotton Twine</h3>
            <p>Each bottle echoes classic apothecary glass with a weighted crystal base, brushed stainless spray head, and raw hand-wrapped cotton cord referencing the white basting stitches of the Replica fashion archive.</p>
          </div>
          <div class="about-block">
            <span class="mono-tag">02 · THE LABEL</span>
            <h3>Written Like a Garment Tag</h3>
            <p>Printed on tactile woven cotton paper in typewriter monospace, every label records provenance, period, olfactory description, and memory — turning scent into an archival artifact.</p>
          </div>
          <div class="about-block">
            <span class="mono-tag">03 · FOUR SPACES</span>
            <h3>Atmosphere &amp; Light</h3>
            <p>From crackling hearth embers in Chamonix and Aegean water caustics in Paros to low brass jazz haze in Brooklyn and billowing linen in Florence, each space is rendered in real-time WebGL with custom GLSL shaders and spatial soundscapes.</p>
          </div>
          <div class="about-block">
            <span class="mono-tag">04 · PERFORMANCE &amp; ACCESSIBILITY</span>
            <h3>Adaptive Graphics Mode</h3>
            <p>Switch between Full Cinema 3D rendering and Simplified Performance Mode for lower-powered or battery-constrained devices.</p>
            <button class="editorial-btn editorial-btn--compact about-lite-btn" id="toggle-lite-btn" type="button">
              <span class="editorial-btn__text">${lite ? 'SWITCH TO FULL CINEMA 3D' : 'ENABLE SIMPLIFIED LITE MODE'}</span>
            </button>
          </div>
        </div>

        <footer class="editorial-footer">
          <p class="mono-tag">${BRAND_META.disclaimer}</p>
        </footer>
      </div>
    `;

    this.el.querySelector('#ab-return')?.addEventListener('click', () => this.callbacks.onCloseToExperience());
    this.el.querySelector('#toggle-lite-btn')?.addEventListener('click', () => {
      this.callbacks.onToggleLiteMode(!lite);
      this.renderAbout();
    });
  }
}
