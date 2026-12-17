import type { CartItem, FragranceId } from '../../types';
import { FRAGRANCE_MAP } from '../../data/fragrances';

const STORAGE_KEY = 'replica_memory_bag_v1';

type CartListener = (items: CartItem[]) => void;

/**
 * Persistent localStorage shopping bag store for the Replica collection.
 */
export class CartStore {
  private items: CartItem[] = [];
  private listeners = new Set<CartListener>();

  constructor() {
    this.items = this.load();
  }

  private load(): CartItem[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (item): item is CartItem =>
          item &&
          typeof item.fragranceId === 'string' &&
          item.fragranceId in FRAGRANCE_MAP &&
          typeof item.volumeId === 'string' &&
          typeof item.quantity === 'number' &&
          item.quantity > 0
      );
    } catch {
      return [];
    }
  }

  private save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.items));
    } catch {
      /* ignore storage quota errors */
    }
  }

  private emit(): void {
    this.save();
    const snapshot = this.getItems();
    this.listeners.forEach((cb) => cb(snapshot));
  }

  public subscribe(cb: CartListener): () => void {
    this.listeners.add(cb);
    cb(this.getItems());
    return () => this.listeners.delete(cb);
  }

  public getItems(): CartItem[] {
    return this.items.map((it) => ({ ...it }));
  }

  public getTotalCount(): number {
    return this.items.reduce((sum, it) => sum + it.quantity, 0);
  }

  public getSubtotalEur(): number {
    return this.items.reduce((sum, it) => {
      const f = FRAGRANCE_MAP[it.fragranceId];
      const vol = f.volumes.find((v) => v.id === it.volumeId) ?? f.volumes[0];
      return sum + vol.priceEur * it.quantity;
    }, 0);
  }

  public addItem(fragranceId: FragranceId, volumeId = '100ml', quantity = 1): void {
    const existing = this.items.find(
      (i) => i.fragranceId === fragranceId && i.volumeId === volumeId
    );
    if (existing) {
      existing.quantity = Math.min(20, existing.quantity + quantity);
    } else {
      this.items.push({ fragranceId, volumeId, quantity: Math.max(1, quantity) });
    }
    this.emit();
  }

  public updateQuantity(fragranceId: FragranceId, volumeId: string, delta: number): void {
    const idx = this.items.findIndex(
      (i) => i.fragranceId === fragranceId && i.volumeId === volumeId
    );
    if (idx === -1) return;
    const nextQty = this.items[idx].quantity + delta;
    if (nextQty <= 0) {
      this.items.splice(idx, 1);
    } else {
      this.items[idx].quantity = Math.min(20, nextQty);
    }
    this.emit();
  }

  public removeItem(fragranceId: FragranceId, volumeId: string): void {
    this.items = this.items.filter(
      (i) => !(i.fragranceId === fragranceId && i.volumeId === volumeId)
    );
    this.emit();
  }

  public clear(): void {
    this.items = [];
    this.emit();
  }
}
