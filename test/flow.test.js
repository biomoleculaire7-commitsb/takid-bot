import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyRules } from '../src/classify.js';
import { normalizePhone } from '../src/phone.js';
import { Store } from '../src/store.js';
import { Engine } from '../src/engine.js';
import { MockTransport } from '../src/whatsapp.js';

test('أرقام الهاتف', () => {
  assert.equal(normalizePhone('0555 12 34 56'), '213555123456');
  assert.equal(normalizePhone('+213 661-234-567'), '213661234567');
  assert.equal(normalizePhone('00213770000000'), '213770000000');
  assert.equal(normalizePhone('021123456'), null); // ثابت
});

test('فهم الردود', () => {
  const cases = {
    confirm: ['1', 'واه', 'إيه نأكد', 'oui', 'wah', 'ok ابعثوها', '👍', 'أكيد خويا', '١', 'safi', 'D\'accord'],
    cancel: ['2', 'لا', 'ما نحبش', 'ما بقيتش حابها', 'non merci', 'annuler', 'la khouya', 'بلاش'],
    change: ['3', 'نبدل العنوان', 'adresse jdida', 'بدل الولاية لوهران'],
    question: ['شحال التوصيل؟', 'وقتاش توصل', 'combien la livraison'],
    unclear: ['السلام عليكم', 'لاباس عليك', 'شكون نتا'],
  };
  for (const [intent, texts] of Object.entries(cases))
    for (const t of texts) assert.equal(classifyRules(t), intent, `"${t}" لازم تكون ${intent}`);
});

function setup() {
  const store = new Store(null);
  const transport = new MockTransport();
  const config = { storeName: 'متجر تجربة', autoSend: true, reminderHours: 6, maxReminders: 2 };
  return { store, transport, engine: new Engine({ store, transport, config }) };
}
const order = { name: 'أحمد', phone: '0555123456', product: 'ساعة', total: 3500, wilaya: 'وهران' };

test('تأكيد كامل', async () => {
  const { engine, transport } = setup();
  const o = await engine.addOrder(order);
  assert.equal(o.status, 'awaiting');
  assert.match(transport.sent[0].text, /3[\s .,]?500 دج/);
  assert.match(transport.sent[0].text, /رسالة آلية/);
  await engine.onIncoming('213555123456', 'واه نأكد');
  assert.equal(o.status, 'confirmed');
  assert.equal(transport.sent.length, 2);
});

test('إلغاء + تبديل + غموض', async () => {
  const { engine, store } = setup();
  const a = await engine.addOrder(order);
  await engine.onIncoming('213555123456', 'لا');
  assert.equal(a.status, 'cancelled');

  const b = await engine.addOrder(order);
  await engine.onIncoming('213555123456', 'نبدل العنوان');
  assert.equal(b.status, 'change_requested');
  await engine.onIncoming('213555123456', 'حي 500 مسكن بئر الجير');
  assert.equal(b.note, 'حي 500 مسكن بئر الجير');

  const c = await engine.addOrder({ ...order, phone: '0661000000' });
  await engine.onIncoming('213661000000', 'السلام');
  assert.equal(c.status, 'awaiting');
  await engine.onIncoming('213661000000', 'هههه');
  assert.equal(c.status, 'needs_human');

  assert.equal(await engine.onIncoming('213770999999', 'واه'), null); // رقم ما عندوش طلبية
  assert.equal(store.orders.length, 3);
});

test('التذكير ثم "ما جاوبش"', async () => {
  const { engine, transport } = setup();
  const o = await engine.addOrder(order);
  const t0 = Date.parse(o.lastSentAt);
  await engine.tick(t0 + 7 * 3600_000);
  assert.equal(o.attempts, 2);
  await engine.tick(t0 + 14 * 3600_000);
  assert.equal(o.attempts, 3);
  await engine.tick(t0 + 21 * 3600_000);
  assert.equal(o.status, 'no_answer');
  assert.equal(transport.sent.length, 3);
});

test('رقم غالط ما يتبعثلوش', async () => {
  const { engine, transport } = setup();
  const o = await engine.addOrder({ ...order, phone: '123' });
  assert.equal(o.status, 'invalid_phone');
  assert.equal(transport.sent.length, 0);
});

import { ProductStore, priceOrder } from '../src/products.js';
import { WILAYAS } from '../src/wilayas.js';

test('المنتجات وحساب الثمن', () => {
  const ps = new ProductStore(null);
  const p = ps.add({ name: 'Sac à main', price: 3500, deliveryHome: 600, deliveryDesk: 400 });
  assert.match(p.slug, /^sac-a-main-[0-9a-f]{4}$/);
  assert.deepEqual(priceOrder(p, { qty: 2, delivery: 'home' }), { qty: 2, fee: 600, total: 7600 });
  assert.equal(priceOrder(p, { qty: 99, delivery: 'desk' }).total, 35400); // الكمية محدودة بـ 10
  assert.equal(priceOrder(p, { qty: -3, delivery: 'x' }).total, 4100);
  assert.throws(() => ps.add({ name: '', price: 0 }));
  assert.equal(WILAYAS.length, 69);
});

test('فشل الإرسال يبان في اللوحة', async () => {
  const store = new Store(null);
  const transport = { send: async () => { throw new Error('WhatsApp ماشي مربوط'); } };
  const engine = new Engine({ store, transport, config: { storeName: 'x', autoSend: true, reminderHours: 6, maxReminders: 2 } });
  const o = await engine.addOrder({ name: 'a', phone: '0555123456', product: 'p', total: 1 });
  assert.equal(o.status, 'send_failed');
  assert.match(o.log[0].text, /ماشي مربوط/);
});

import { MemoryKV, FileKV } from '../src/kv.js';
import { useKVAuthState } from '../src/authState.js';
import os from 'node:os';
import fsp from 'node:fs/promises';
import pathm from 'node:path';

test('الطلبيات ما تروحش كي يعاود يشعل (KV)', async () => {
  for (const kv of [new MemoryKV(), new FileKV(await fsp.mkdtemp(pathm.join(os.tmpdir(), 'takid-')))]) {
    await kv.init();
    const s1 = await new Store(kv).load();
    s1.add({ name: 'أ', phone: '213555123456' });
    s1.add({ name: 'ب', phone: '213555000000' });
    await s1.flush();
    const s2 = await new Store(kv).load(); // "إعادة تشغيل"
    assert.equal(s2.orders.length, 2, kv.kind);
    const p1 = await new ProductStore(kv).load();
    p1.add({ name: 'x', price: 10 }); await p1.flush();
    assert.equal((await new ProductStore(kv).load()).items.length, 1, kv.kind);
  }
});

test('جلسة WhatsApp تتحفظ وترجع كيما هي', async () => {
  const kv = new MemoryKV();
  const a = await useKVAuthState(kv);
  await a.saveCreds();
  await a.state.keys.set({ 'pre-key': { 1: { public: Buffer.from([1, 2, 3]), private: Buffer.from([4]) } } });
  const b = await useKVAuthState(kv); // "إعادة تشغيل"
  assert.deepEqual(b.state.creds.noiseKey.public, a.state.creds.noiseKey.public);
  assert.ok(Buffer.isBuffer(b.state.creds.noiseKey.public));
  const k = await b.state.keys.get('pre-key', ['1', '2']);
  assert.deepEqual([...k['1'].public], [1, 2, 3]);
  assert.equal(k['2'], undefined);
  await b.state.keys.set({ 'pre-key': { 1: null } });
  assert.deepEqual(await b.state.keys.get('pre-key', ['1']), {});
  await b.logout();
  assert.equal(kv.m.size, 0);
});

import { Visits, sourceOf } from '../src/visits.js';

test('عدّاد الزيارات', async () => {
  const req = (ua, ip, q = {}, ref = '') => ({ ip, query: q, get: (h) => ({ 'user-agent': ua, referer: ref }[h.toLowerCase()]) });
  const v = new Visits(null);
  const phone = 'Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile';
  v.track(req(phone, '1.1.1.1', { fbclid: 'x' }), '/join');
  v.track(req(phone, '1.1.1.1', { fbclid: 'x' }), '/join'); // نفس الزائر
  v.track(req(phone, '2.2.2.2'), '/join');
  v.track(req('facebookexternalhit/1.1', '3.3.3.3'), '/join'); // معاينة الرابط: ما تتحسبش
  v.track(req('Mozilla/5.0 (compatible; UptimeRobot/2.0)', '4.4.4.4'), '/join');
  const [s] = v.summary();
  assert.equal(s.views, 3);
  assert.equal(s.visitors, 2);
  assert.equal(s.src['فيسبوك'], 2);
  assert.equal(sourceOf(req('x [FBAN/FB4A;FBAV/400]', '5.5.5.5')), 'فيسبوك');
});
