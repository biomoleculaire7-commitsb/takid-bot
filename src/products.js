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
      // وين يتوصّل: للدار و/ولا للمكتب (Stop desk). لازم واحد على الأقل
      homeEnabled: d.homeEnabled === undefined ? true : toBool(d.homeEnabled),
      deskEnabled: d.deskEnabled === undefined ? true : toBool(d.deskEnabled),
      active: true,
      createdAt: new Date().toISOString(),
    };
    if (!p.name || !p.price) throw new Error('الاسم والسعر لازمين');
    if (!p.homeEnabled && !p.deskEnabled) throw new Error('اختار نوع توصيل واحد على الأقل');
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

export const toBool = (v) => v === true || v === 'true' || v === 'on' || v === '1' || v === 1;

// أنواع التوصيل المتاحة للمنتج (المنتجات القديمة: الجوج)
export function deliveryOptions(p) {
  const home = p.homeEnabled !== false, desk = p.deskEnabled !== false;
  return home || desk ? { home, desk } : { home: true, desk: true };
}

// حساب الثمن من السيرفر (ما نثقوش في الثمن اللي يجي من المتصفح)
export function priceOrder(p, { qty, delivery }) {
  const q = Math.min(Math.max(parseInt(qty, 10) || 1, 1), 10);
  const opt = deliveryOptions(p);
  let d = delivery === 'desk' ? 'desk' : 'home';
  if (!opt[d]) d = d === 'desk' ? 'home' : 'desk'; // نوع ماشي متاح → المتاح
  const fee = d === 'desk' ? p.deliveryDesk : p.deliveryHome;
  return { qty: q, fee, total: p.price * q + fee, delivery: d };
}
