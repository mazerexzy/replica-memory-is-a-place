import type { CartItem, FragranceId } from '../../types';
import { FRAGRANCE_MAP } from '../../data/fragrances';
import type { CartStore } from './CartStore';

export type BagSoundEvent =
  | 'open'
  | 'close'
  | 'stepper-up'
  | 'stepper-down'
  | 'remove'
  | 'checkout'
  | 'checkout-back'
  | 'clear';

export interface BagDrawerOptions {
  store: CartStore;
  getPortrait: (id: FragranceId) => string;
  onExploreMemories: () => void;
  onSoundEvent?: (event: BagSoundEvent) => void;
}

/**
 * Slide-over Luxury Shopping Bag Drawer with persistent quantity controls,
 * empty state, live WebGL bottle thumbnails, and an honest concept checkout stub.
 */
export class BagDrawer {
  private root: HTMLElement;
  private backdrop: HTMLElement;
  private drawer: HTMLElement;
  private toast: HTMLElement;
  private toastTimer = 0;
  private isOpen = false;
  private checkoutView = false;

  constructor(private container: HTMLElement, private opts: BagDrawerOptions) {
    this.root = document.createElement('div');
    this.root.className = 'bag-layer';
    this.root.innerHTML = `
      <div class="bag-backdrop" id="bag-backdrop"></div>
      <aside class="bag-drawer" id="bag-drawer" role="dialog" aria-modal="true" aria-label="Shopping Bag" aria-hidden="true">
        <div class="bag-drawer__head">
          <div>
            <span class="mono-tag bag-drawer__eyebrow">REPLICA ARCHIVE</span>
            <h2 class="bag-drawer__title" id="bag-drawer-title">YOUR BAG</h2>
          </div>
          <button class="bag-close" id="bag-close" type="button" aria-label="Close bag">CLOSE ✕</button>
        </div>

        <div class="bag-drawer__body" id="bag-body"></div>
        <div class="bag-drawer__foot" id="bag-foot"></div>
      </aside>
      <div class="bag-toast" id="bag-toast" role="status" aria-live="polite"></div>
    `;
    this.container.appendChild(this.root);

    this.backdrop = this.root.querySelector('#bag-backdrop')!;
    this.drawer = this.root.querySelector('#bag-drawer')!;
    this.toast = this.root.querySelector('#bag-toast')!;

    this.backdrop.addEventListener('click', () => this.close());
    this.root.querySelector('#bag-close')?.addEventListener('click', () => this.close());

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen) this.close();
    });

    this.opts.store.subscribe((items) => this.render(items));
  }

  public open(): void {
    const wasOpen = this.isOpen;
    this.isOpen = true;
    this.checkoutView = false;
    this.root.classList.add('is-open');
    this.drawer.setAttribute('aria-hidden', 'false');
    this.render(this.opts.store.getItems());
    if (!wasOpen) this.opts.onSoundEvent?.('open');
  }

  public close(): void {
    const wasOpen = this.isOpen;
    this.isOpen = false;
    this.checkoutView = false;
    // Return focus outside the drawer BEFORE hiding from assistive tech (prevents aria-hidden focus warning)
    if (this.drawer.contains(document.activeElement)) {
      const toggle = document.getElementById('bag-toggle');
      if (toggle) toggle.focus();
      else (document.activeElement as HTMLElement | null)?.blur();
    }
    this.root.classList.remove('is-open');
    this.drawer.setAttribute('aria-hidden', 'true');
    if (wasOpen) this.opts.onSoundEvent?.('close');
  }

  public isOpened(): boolean {
    return this.isOpen;
  }

  public showToast(message: string): void {
    this.toast.textContent = message;
    this.toast.classList.add('is-visible');
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toast.classList.remove('is-visible');
    }, 2600);
  }

  private render(items: CartItem[]): void {
    const countEl = document.getElementById('bag-count');
    if (countEl) countEl.textContent = String(this.opts.store.getTotalCount());

    const titleEl = this.root.querySelector('#bag-drawer-title')!;
    const bodyEl = this.root.querySelector('#bag-body')!;
    const footEl = this.root.querySelector('#bag-foot')!;

    if (items.length === 0) {
      this.checkoutView = false;
      titleEl.textContent = 'YOUR BAG (0)';
      bodyEl.innerHTML = `
        <div class="bag-empty">
          <span class="mono-tag">ARCHIVE EMPTY</span>
          <p class="bag-empty__lead">No memories have been selected yet.</p>
          <p class="bag-empty__sub">Explore the four fragrance spaces and inspect each flacon to compose your selection.</p>
          <button class="editorial-btn editorial-btn--compact" id="bag-explore-btn" type="button">
            <span class="editorial-btn__text">EXPLORE THE MEMORIES</span>
            <span class="editorial-btn__arrow">→</span>
          </button>
        </div>
      `;
      footEl.innerHTML = '';
      bodyEl.querySelector('#bag-explore-btn')?.addEventListener('click', () => {
        this.close();
        this.opts.onExploreMemories();
      });
      return;
    }

    const subtotal = this.opts.store.getSubtotalEur();
    const totalCount = this.opts.store.getTotalCount();

    if (this.checkoutView) {
      titleEl.textContent = 'CHECKOUT PREVIEW';
      bodyEl.innerHTML = `
        <div class="checkout-stub">
          <div class="checkout-stub__notice">
            <span class="mono-tag">CONCEPT STOREFRONT NOTICE</span>
            <p>This interactive showcase does not connect to a live payment gateway. No payment is processed and no real order will be charged.</p>
          </div>

          <div class="checkout-stub__section">
            <span class="mono-tag">ORDER SUMMARY (${totalCount} ${totalCount === 1 ? 'ITEM' : 'ITEMS'})</span>
            <ul class="checkout-stub__list">
              ${items
                .map((it) => {
                  const f = FRAGRANCE_MAP[it.fragranceId];
                  const vol = f.volumes.find((v) => v.id === it.volumeId) ?? f.volumes[0];
                  return `
                    <li>
                      <div>
                        <strong>${f.displayName}</strong>
                        <span class="mono-tag">${vol.label} × ${it.quantity}</span>
                      </div>
                      <span>€${vol.priceEur * it.quantity}</span>
                    </li>
                  `;
                })
                .join('')}
            </ul>
          </div>

          <div class="checkout-stub__totals">
            <div><span>Atelier Packaging</span><span>Complimentary</span></div>
            <div><span>Estimated Delivery</span><span>Concept Preview</span></div>
            <div class="checkout-stub__grand"><span>Estimated Total</span><strong>€${subtotal}</strong></div>
          </div>

          <p class="checkout-stub__foot mono-tag">
            TO PURCHASE OFFICIAL REPLICA FRAGRANCES, VISIT MAISON MARGIELA FRAGRANCES.
          </p>
        </div>
      `;
      footEl.innerHTML = `
        <div class="checkout-stub__actions">
          <button class="editorial-btn editorial-btn--compact bag-full-btn" id="checkout-back" type="button">
            <span class="editorial-btn__text">← BACK TO BAG</span>
          </button>
          <button class="editorial-link-btn" id="checkout-clear" type="button">
            <span>CLEAR DEMO SELECTION</span>
          </button>
        </div>
      `;
      footEl.querySelector('#checkout-back')?.addEventListener('click', () => {
        this.checkoutView = false;
        this.opts.onSoundEvent?.('checkout-back');
        this.render(this.opts.store.getItems());
      });
      footEl.querySelector('#checkout-clear')?.addEventListener('click', () => {
        this.opts.onSoundEvent?.('clear');
        this.opts.store.clear();
        this.showToast('DEMO BAG CLEARED');
      });
      return;
    }

    titleEl.textContent = `YOUR BAG (${totalCount})`;
    bodyEl.innerHTML = `
      <ul class="bag-list">
        ${items
          .map((it) => {
            const f = FRAGRANCE_MAP[it.fragranceId];
            const vol = f.volumes.find((v) => v.id === it.volumeId) ?? f.volumes[0];
            const thumb = this.isOpen ? this.opts.getPortrait(it.fragranceId) : '';
            return `
              <li class="bag-item">
                <div class="bag-item__thumb">
                  ${thumb ? `<img src="${thumb}" alt="${f.name} bottle" />` : ''}
                </div>
                <div class="bag-item__info">
                  <div class="bag-item__top">
                    <div>
                      <h3 class="bag-item__name">${f.displayName}</h3>
                      <span class="mono-tag bag-item__meta">${f.provenance}, ${f.year} · ${vol.label}</span>
                    </div>
                    <span class="bag-item__price">€${vol.priceEur * it.quantity}</span>
                  </div>
                  <div class="bag-item__controls">
                    <div class="qty-stepper" aria-label="Quantity">
                      <button type="button" data-qty-dec="${it.fragranceId}" data-vol="${it.volumeId}" aria-label="Decrease quantity">−</button>
                      <span>${it.quantity}</span>
                      <button type="button" data-qty-inc="${it.fragranceId}" data-vol="${it.volumeId}" aria-label="Increase quantity">+</button>
                    </div>
                    <button class="bag-item__remove mono-tag" type="button" data-remove="${it.fragranceId}" data-vol="${it.volumeId}">REMOVE</button>
                  </div>
                </div>
              </li>
            `;
          })
          .join('')}
      </ul>
    `;

    footEl.innerHTML = `
      <div class="bag-summary">
        <div class="bag-summary__row">
          <span class="mono-tag">SUBTOTAL</span>
          <strong class="bag-summary__total">€${subtotal}</strong>
        </div>
        <p class="bag-summary__note mono-tag">CONCEPT SHOWCASE · NO LIVE PAYMENT PROCESSED</p>
        <button class="editorial-btn bag-full-btn" id="bag-checkout-btn" type="button">
          <span class="editorial-btn__text">PROCEED TO CHECKOUT</span>
          <span class="editorial-btn__arrow">→</span>
        </button>
      </div>
    `;

    bodyEl.querySelectorAll<HTMLButtonElement>('[data-qty-dec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.opts.onSoundEvent?.('stepper-down');
        this.opts.store.updateQuantity(btn.dataset.qtyDec as FragranceId, btn.dataset.vol!, -1);
      });
    });
    bodyEl.querySelectorAll<HTMLButtonElement>('[data-qty-inc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.opts.onSoundEvent?.('stepper-up');
        this.opts.store.updateQuantity(btn.dataset.qtyInc as FragranceId, btn.dataset.vol!, 1);
      });
    });
    bodyEl.querySelectorAll<HTMLButtonElement>('[data-remove]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.opts.onSoundEvent?.('remove');
        this.opts.store.removeItem(btn.dataset.remove as FragranceId, btn.dataset.vol!);
      });
    });

    footEl.querySelector('#bag-checkout-btn')?.addEventListener('click', () => {
      this.checkoutView = true;
      this.opts.onSoundEvent?.('checkout');
      this.render(this.opts.store.getItems());
    });
  }
}
