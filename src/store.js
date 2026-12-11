// الطلبيات: في الذاكرة، وتتحفظ في KV (ملف ولا MongoDB)
import crypto from 'node:crypto';
import { Persister } from './kv.js';

export class Store {
  // kv = null في الاختبارات (ذاكرة برك)
  constructor(kv = null, key = 'orders') {
    this.kv = kv; this.key = key;
    this.orders = [];
    this.persister = new Persister(kv, key, () => this.orders);
  }

  async load() {
    if (!this.kv) return this;
    const raw = await this.kv.get(this.key);
    if (raw) this.orders = JSON.parse(raw);
    return this;
  }

  save() { this.persister.schedule(); }
  flush() { return this.persister.flush(); }

  add(data) {
    const order = {
      id: crypto.randomBytes(4).toString('hex'),
      createdAt: new Date().toISOString(),
      status: 'new',
      attempts: 0,
      lastSentAt: null,
      unclearCount: 0,
      log: [],
      ...data,
    };
    this.orders.push(order);
    this.save();
    return order;
  }

  get(id) {
    return this.orders.find((o) => o.id === id);
  }

  // آخر طلبية تستنى رد من هذا الرقم
  findOpenByPhone(phone) {
    const open = ['awaiting', 'change_requested', 'needs_human'];
    return [...this.orders].reverse().find((o) => o.phone === phone && open.includes(o.status));
  }

  update(order, patch) {
    Object.assign(order, patch, { updatedAt: new Date().toISOString() });
    this.save();
    return order;
  }

  addLog(order, who, text) {
    order.log.push({ at: new Date().toISOString(), who, text });
    this.save();
  }

  list() {
    return [...this.orders].reverse();
  }
}
