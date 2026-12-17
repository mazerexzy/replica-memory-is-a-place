import gsap from 'gsap';
import type { WorldId } from '../../types';
import type { PointOfInterest } from '../../scenes/CinematicCameraDirector';

export interface SpatialPoisCallbacks {
  getPois: (worldId: WorldId) => PointOfInterest[];
  project: (x: number, y: number, z: number) => { x: number; y: number; visible: boolean };
  onSelectPoi: (poiId: string) => void;
  onClearPoi: () => void;
}

/**
 * INTERACTIVE ENVIRONMENT — Subtle Discoverable Spatial Points of Interest.
 * Renders understated hairline museum nodes anchored in 3D world coordinates,
 * plus an archival placard caption when focused.
 */
export class SpatialPois {
  private root: HTMLElement;
  private markersWrap: HTMLElement;
  private placard: HTMLElement;
  private activeWorldId: WorldId = 'memory-room';
  private enabled = true;
  private markerEls: {
    poi: PointOfInterest;
    btn: HTMLButtonElement;
    lastX: number;
    lastY: number;
    lastVisible: boolean;
  }[] = [];
  private focusedPoiId: string | null = null;

  constructor(container: HTMLElement, private callbacks: SpatialPoisCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'spatial-pois';
    this.root.innerHTML = `
      <div class="spatial-pois__markers"></div>
      <div class="poi-placard is-hidden" aria-live="polite">
        <div class="poi-placard__top">
          <span class="mono-tag" id="poi-label">DETAIL</span>
          <button class="poi-placard__close mono-tag" id="poi-reset" type="button">← OVERVIEW</button>
        </div>
        <p class="poi-placard__caption" id="poi-caption"></p>
      </div>
    `;
    container.appendChild(this.root);

    this.markersWrap = this.root.querySelector('.spatial-pois__markers')!;
    this.placard = this.root.querySelector('.poi-placard')!;

    this.root.querySelector('#poi-reset')?.addEventListener('click', () => {
      this.callbacks.onClearPoi();
    });

    this.setWorld('memory-room');
  }

  public setWorld(worldId: WorldId): void {
    this.activeWorldId = worldId;
    this.focusedPoiId = null;
    this.placard.classList.add('is-hidden');

    const pois = this.callbacks.getPois(worldId);
    this.markersWrap.innerHTML = '';
    this.markerEls = pois.map((poi) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'poi-node';
      btn.setAttribute('aria-label', `Inspect ${poi.label}`);
      btn.innerHTML = `
        <span class="poi-node__ring"><i class="poi-node__plus"></i></span>
        <span class="poi-node__tag mono-tag">${poi.label}</span>
      `;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.focusedPoiId === poi.id) {
          this.callbacks.onClearPoi();
        } else {
          this.callbacks.onSelectPoi(poi.id);
        }
      });
      this.markersWrap.appendChild(btn);
      return { poi, btn, lastX: -9999, lastY: -9999, lastVisible: false };
    });
  }

  public setFocusedPoi(poi: PointOfInterest | null): void {
    this.focusedPoiId = poi ? poi.id : null;
    this.markerEls.forEach(({ poi: p, btn }) => {
      btn.classList.toggle('is-focused', p.id === this.focusedPoiId);
    });

    if (!poi) {
      this.placard.classList.add('is-hidden');
      return;
    }

    const labelEl = this.placard.querySelector('#poi-label')!;
    const capEl = this.placard.querySelector('#poi-caption')!;
    labelEl.textContent = poi.label;
    capEl.textContent = poi.caption;
    this.placard.classList.remove('is-hidden');

    gsap.fromTo(
      this.placard,
      { opacity: 0, y: 12 },
      { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out', overwrite: true }
    );
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.root.classList.toggle('is-hidden', !enabled);
    if (!enabled) {
      this.placard.classList.add('is-hidden');
    }
  }

  /**
   * Synchronized with ExperienceEngine's single RAF loop (eliminates redundant second RAF loop)
   * and skips DOM writes when projected screen coordinates changed by < 0.25px.
   */
  public syncPositions(): void {
    if (!this.enabled) return;

    for (let i = 0; i < this.markerEls.length; i++) {
      const item = this.markerEls[i];
      const [x, y, z] = item.poi.anchor3D;
      const proj = this.callbacks.project(x, y, z);
      if (!proj.visible) {
        if (item.lastVisible) {
          item.btn.style.opacity = '0';
          item.btn.style.pointerEvents = 'none';
          item.lastVisible = false;
        }
        continue;
      }
      if (!item.lastVisible) {
        item.btn.style.opacity = '';
        item.btn.style.pointerEvents = '';
        item.lastVisible = true;
      }
      if (Math.abs(proj.x - item.lastX) > 0.25 || Math.abs(proj.y - item.lastY) > 0.25) {
        item.lastX = proj.x;
        item.lastY = proj.y;
        item.btn.style.transform = `translate3d(${proj.x.toFixed(1)}px, ${proj.y.toFixed(1)}px, 0)`;
      }
    }
  }

  public dispose(): void {
    this.markerEls = [];
  }
}
