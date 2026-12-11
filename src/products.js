// منتجات البائع — كل منتج عندو صفحة طلب: /p/<slug>
import crypto from 'node:crypto';
import { Persister } from './kv.js';

export function slugify(s) {
  const base = String(s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return (base || 'p') + '-' + crypto.randomBytes(2).toString('hex');
}

export class ProductStore {
  constructor(kv = null, key = 'products') {
    this.kv = kv; this.key = key;
    this.items = [];
    this.persister = new Persister(kv, key, () => this.items);
  }
  async load() {
    if (!this.kv) return this;
    const raw = await this.kv.get(this.key);
    if (raw) this.items = JSON.parse(raw);
    return this;
  }
  save() { this.persister.schedule(); }
  flush() { return this.persister.flush(); }
  add(d) {
    const p = {
      id: crypto.randomBytes(4).toString('hex'),
      slug: d.slug ? String(d.slug).toLowerCase().replace(/[^a-z0-9-]/g, '') : slugify(d.name),
      name: String(d.name || '').trim(),
      price: Number(d.price || 0),
      oldPrice: Number(d.oldPrice || 0) || null,
      description: String(d.description || '').trim(),
      image: String(d.image || '').trim(),
      deliveryHome: Number(d.deliveryHome ?? 600),
      deliveryDesk: Number(d.deliveryDesk ?? 400),
      active: true,
      createdAt: new Date().toISOString(),
    };
    if (!p.name || !p.price) throw new Error('الاسم والسعر لازمين');
    if (this.bySlug(p.slug)) throw new Error('الرابط مستعمل');
    this.items.push(p);
    this.save();
    return p;
  }
  bySlug(slug) { return this.items.find((p) => p.slug === slug); }
  get(id) { return this.items.find((p) => p.id === id); }
  update(p, patch) { Object.assign(p, patch); this.save(); return p; }
  remove(id) { this.items = this.items.filter((p) => p.id !== id); this.save(); }
  list() { return [...this.items].reverse(); }
}

// حساب الثمن من السيرفر (ما نثقوش في الثمن اللي يجي من المتصفح)
export function priceOrder(p, { qty, delivery }) {
  const q = Math.min(Math.max(parseInt(qty, 10) || 1, 1), 10);
  const fee = delivery === 'desk' ? p.deliveryDesk : p.deliveryHome;
  return { qty: q, fee, total: p.price * q + fee };
}
