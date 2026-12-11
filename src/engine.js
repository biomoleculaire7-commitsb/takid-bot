// منطق التأكيد — ما يعرفش WhatsApp، يخدم مع أي "transport" عندو send(phone, text)
import { normalizePhone } from './phone.js';
import { classify } from './classify.js';
import { confirmationMessage, reminderMessage, replies } from './messages.js';

export const STATUSES = {
  new: 'جديدة',
  awaiting: 'تستنى الرد',
  confirmed: 'مؤكدة',
  cancelled: 'ملغية',
  change_requested: 'يحب يبدل',
  needs_human: 'تحتاج تدخل',
  no_answer: 'ما جاوبش',
  invalid_phone: 'رقم غالط',
  send_failed: 'ما تبعثتش ⚠️',
};

export class Engine {
  constructor({ store, transport, config }) {
    this.store = store;
    this.transport = transport;
    this.config = config;
  }

  async addOrder(data) {
    const phone = normalizePhone(data.phone);
    const order = this.store.add({
      name: (data.name || '').trim(),
      phone,
      rawPhone: data.phone,
      product: data.product || '',
      qty: Number(data.qty || 1),
      total: Number(data.total || 0),
      wilaya: data.wilaya || '',
      commune: data.commune || '',
      address: data.address || '',
      delivery: data.delivery || null, // home | desk
      productId: data.productId || null,
      source: data.source || 'manual',
    });
    if (!phone) {
      this.store.update(order, { status: 'invalid_phone' });
      return order;
    }
    if (this.config.autoSend) await this.sendConfirmation(order);
    return order;
  }

  async sendConfirmation(order) {
    if (!order.phone) return order;
    const text = confirmationMessage(order, this.config.storeName);
    try {
      await this.transport.send(order.phone, text);
    } catch (e) {
      // نسجلو السبب باش البائع يشوفو في اللوحة ويعاود يبعث
      this.store.addLog(order, 'seller', `⚠️ الرسالة ما تبعثتش: ${e.message}`);
      return this.store.update(order, { status: 'send_failed', lastError: e.message });
    }
    this.store.addLog(order, 'bot', text);
    return this.store.update(order, {
      status: 'awaiting',
      attempts: (order.attempts || 0) + 1,
      lastSentAt: new Date().toISOString(),
    });
  }

  // رسالة جاية من زبون
  async onIncoming(phone, text) {
    const order = this.store.findOpenByPhone(phone);
    if (!order) return null; // ماشي زبون عندو طلبية مفتوحة — نخليوه للبائع
    this.store.addLog(order, 'customer', text);

    // إذا راهو في مرحلة التبديل ولا يستنى إنسان، نسجلو برك وما نجاوبوش
    if (order.status === 'change_requested' || order.status === 'needs_human') {
      this.store.update(order, { note: [order.note, text].filter(Boolean).join(' | ') });
      return order;
    }

    const { intent, by } = await classify(order, text);
    order.lastIntent = { intent, by, text };

    let reply, status;
    switch (intent) {
      case 'confirm': status = 'confirmed'; reply = replies.confirm(order); break;
      case 'cancel': status = 'cancelled'; reply = replies.cancel(order); break;
      case 'change': status = 'change_requested'; reply = replies.change(order); break;
      case 'question': status = 'needs_human'; reply = replies.question(order); break;
      default:
        order.unclearCount = (order.unclearCount || 0) + 1;
        if (order.unclearCount >= 2) { status = 'needs_human'; reply = replies.question(order); }
        else { status = order.status; reply = replies.unclear(order); }
    }
    await this.transport.send(phone, reply);
    this.store.addLog(order, 'bot', reply);
    return this.store.update(order, { status });
  }

  // تذكير اللي ما جاوبوش — تتنادى كل دقيقة
  async tick(now = Date.now()) {
    const waitMs = this.config.reminderHours * 3600_000;
    for (const o of this.store.orders) {
      if (o.status !== 'awaiting' || !o.lastSentAt) continue;
      if (now - Date.parse(o.lastSentAt) < waitMs) continue;
      if (o.attempts > this.config.maxReminders) {
        this.store.update(o, { status: 'no_answer' });
        continue;
      }
      const text = reminderMessage(o, this.config.storeName);
      await this.transport.send(o.phone, text);
      this.store.addLog(o, 'bot', text);
      this.store.update(o, { attempts: o.attempts + 1, lastSentAt: new Date(now).toISOString() });
    }
  }

  stats() {
    const s = Object.fromEntries(Object.keys(STATUSES).map((k) => [k, 0]));
    for (const o of this.store.orders) s[o.status] = (s[o.status] || 0) + 1;
    const decided = s.confirmed + s.cancelled + s.no_answer;
    return { ...s, total: this.store.orders.length, confirmRate: decided ? s.confirmed / decided : null };
  }
}
