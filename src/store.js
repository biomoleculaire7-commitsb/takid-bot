// تخزين بسيط في ملف JSON — كافي للنسخة التجريبية (بضع آلاف طلبية)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export class Store {
  constructor(file) {
    this.file = file;
    this.orders = [];
    if (file && fs.existsSync(file)) {
      this.orders = JSON.parse(fs.readFileSync(file, 'utf8'));
    }
  }

  save() {
    if (!this.file) return; // في الاختبارات
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.orders, null, 2));
    fs.renameSync(tmp, this.file);
  }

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
