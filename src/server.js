import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { Store } from './store.js';
import { Engine, STATUSES } from './engine.js';
import { WhatsAppTransport, MockTransport } from './whatsapp.js';
import { ProductStore, priceOrder, toBool } from './products.js';
import { orderPage, notFoundPage } from './orderPage.js';
import { normalizePhone } from './phone.js';
import { FileKV, MongoKV, Persister } from './kv.js';
import { joinPage } from './joinPage.js';
import { Visits } from './visits.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const kv = config.mongoUri ? new MongoKV(config.mongoUri, config.mongoDb) : new FileKV(config.dataDir);
await kv.init();
console.log(kv.kind === 'mongo' ? '🗄️ البيانات في MongoDB Atlas' : `🗄️ البيانات في المجلد ${config.dataDir}`);

const store = await new Store(kv).load();
const products = await new ProductStore(kv).load();

// طلبات التجربة من البائعين (صفحة /join)
const visits = await new Visits(kv).load();
const leads = { items: JSON.parse((await kv.get('leads')) || '[]') };
leads.persister = new Persister(kv, 'leads', () => leads.items);
const transport = config.waMode === 'mock' ? new MockTransport() : new WhatsAppTransport(config, kv);
const engine = new Engine({ store, transport, config });
transport.onMessage = (phone, text) => engine.onIncoming(phone, text);

const app = express();
app.use(express.json({ limit: '3mb' })); // الصور المرفوعة تجي base64
app.use(express.text({ type: 'text/*', limit: '2mb' }));
app.set('trust proxy', 1); // Render / Railway يمرو عبر proxy
app.use(express.static(path.join(__dirname, '..', 'public')));

// حماية بسيطة: إذا API_KEY معمر، لازم يكون في الهيدر x-api-key ولا ?key=
const guard = (req, res, next) => {
  if (!config.apiKey) return next();
  if (req.get('x-api-key') === config.apiKey || req.query.key === config.apiKey) return next();
  res.status(401).json({ error: 'مفتاح API غالط' });
};

const safe = (fn) => (req, res) => fn(req, res).catch((e) => res.status(500).json({ error: e.message }));

app.get('/api/info', (req, res) =>
  res.json({ store: config.storeName, mode: config.waMode, wa: transport.state, statuses: STATUSES, stats: engine.stats() }));

app.get('/api/orders', guard, (req, res) => res.json(store.list()));

// طلبية وحدة ولا مجموعة (من الموقع، Google Forms، Zapier...)
app.post('/api/orders', guard, safe(async (req, res) => {
  const items = Array.isArray(req.body) ? req.body : [req.body];
  const out = [];
  for (const it of items) out.push(await engine.addOrder(it));
  res.json(out);
}));

// لصق CSV: name,phone,product,qty,total,wilaya,commune,address
app.post('/api/orders/csv', guard, safe(async (req, res) => {
  const lines = String(req.body || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const cols = ['name', 'phone', 'product', 'qty', 'total', 'wilaya', 'commune', 'address'];
  const out = [];
  for (const line of lines) {
    const parts = line.split(/[,;\t]/).map((s) => s.trim());
    if (/phone|هاتف|الهاتف/i.test(parts[1] || '')) continue; // سطر العناوين
    const o = Object.fromEntries(cols.map((c, i) => [c, parts[i] || '']));
    out.push(await engine.addOrder({ ...o, source: 'csv' }));
  }
  res.json({ added: out.length });
}));

app.post('/api/orders/:id/send', guard, safe(async (req, res) => {
  const o = store.get(req.params.id);
  if (!o) return res.status(404).json({ error: 'ما كاينش' });
  res.json(await engine.sendConfirmation(o));
}));

app.post('/api/orders/:id/status', guard, safe(async (req, res) => {
  const o = store.get(req.params.id);
  if (!o || !STATUSES[req.body.status]) return res.status(400).json({ error: 'طلب غالط' });
  store.addLog(o, 'seller', `الحالة → ${STATUSES[req.body.status]}`);
  res.json(store.update(o, { status: req.body.status }));
}));

// ===== المنتجات (للبائع) =====
app.get('/api/products', guard, (req, res) => res.json(products.list()));
app.post('/api/products', guard, safe(async (req, res) => res.json(products.add(req.body))));
app.post('/api/products/:id', guard, safe(async (req, res) => {
  const p = products.get(req.params.id);
  if (!p) return res.status(404).json({ error: 'ما كاينش' });
  const allowed = ['name', 'price', 'oldPrice', 'description', 'image', 'deliveryHome', 'deliveryDesk', 'active', 'homeEnabled', 'deskEnabled'];
  const patch = Object.fromEntries(Object.entries(req.body).filter(([k]) => allowed.includes(k)));
  for (const k of ['price', 'oldPrice', 'deliveryHome', 'deliveryDesk']) if (k in patch) patch[k] = Number(patch[k]) || 0;
  for (const k of ['homeEnabled', 'deskEnabled', 'active']) if (k in patch) patch[k] = toBool(patch[k]);
  const home = 'homeEnabled' in patch ? patch.homeEnabled : p.homeEnabled !== false;
  const desk = 'deskEnabled' in patch ? patch.deskEnabled : p.deskEnabled !== false;
  if (!home && !desk) return res.status(400).json({ error: 'لازم نوع توصيل واحد على الأقل' });
  res.json(products.update(p, patch));
}));
app.delete('/api/products/:id', guard, (req, res) => { products.remove(req.params.id); res.json({ ok: true }); });

// ===== صفحة البائعين: /join (هذا الرابط تحطو في الإشهار تاعك) =====
app.get('/join', (req, res) => { visits.track(req, '/join'); res.send(joinPage(config)); });
app.get('/api/visits', guard, (req, res) => res.json(visits.summary(14)));

app.post('/api/public/lead', safe(async (req, res) => {
  const b = req.body || {};
  if (b.website) return res.json({ ok: true }); // فخ للروبوتات
  if (rateLimited(req.ip)) return res.status(429).json({ error: 'عاود من بعد شوية' });
  const phone = normalizePhone(b.phone);
  if (!phone) return res.status(400).json({ error: 'رقم الهاتف غالط' });
  if (!b.name) return res.status(400).json({ error: 'اكتب اسمك' });
  if (!leads.items.some((l) => l.phone === phone)) {
    leads.items.push({
      id: Date.now().toString(36), at: new Date().toISOString(), status: 'new',
      name: String(b.name).slice(0, 80), phone, rawPhone: String(b.phone).slice(0, 30),
      page: String(b.page || '').slice(0, 200), orders: String(b.orders || '').slice(0, 30),
      wilaya: String(b.wilaya || '').slice(0, 40),
    });
    leads.persister.schedule();
    console.log('📥 طلب تجربة جديد:', b.name, phone);
  }
  res.json({ ok: true });
}));

app.get('/api/leads', guard, (req, res) => res.json([...leads.items].reverse()));
app.post('/api/leads/:id', guard, (req, res) => {
  const l = leads.items.find((x) => x.id === req.params.id);
  if (!l) return res.status(404).json({ error: 'ما كاينش' });
  if (['new', 'contacted', 'trial', 'paying', 'lost'].includes(req.body.status)) l.status = req.body.status;
  leads.persister.schedule();
  res.json(l);
});

// ===== صور المنتجات: تتحفظ في KV (MongoDB) باش ما تروحش كي يعاود السيرفر يشعل =====
const imgCache = new Map();
app.post('/api/upload', guard, safe(async (req, res) => {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body?.data || ''));
  if (!m) return res.status(400).json({ error: 'الصورة لازم تكون JPG ولا PNG ولا WEBP' });
  const bytes = Math.floor(m[2].length * 3 / 4);
  if (bytes > 1_500_000) return res.status(413).json({ error: 'الصورة كبيرة بزاف' });
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const ext = m[1].split('/')[1].replace('jpeg', 'jpg');
  await kv.set('img:' + id, JSON.stringify({ type: m[1], b64: m[2] }));
  res.json({ url: `/img/${id}.${ext}` });
}));

app.get('/img/:file', safe(async (req, res) => {
  const id = req.params.file.replace(/\.\w+$/, '');
  if (!/^[a-z0-9]{6,30}$/.test(id)) return res.status(404).end();
  let img = imgCache.get(id);
  if (!img) {
    const raw = await kv.get('img:' + id);
    if (!raw) return res.status(404).end();
    const { type, b64 } = JSON.parse(raw);
    img = { type, buf: Buffer.from(b64, 'base64') };
    if (imgCache.size > 200) imgCache.delete(imgCache.keys().next().value);
    imgCache.set(id, img);
  }
  res.set('Content-Type', img.type).set('Cache-Control', 'public, max-age=31536000, immutable').send(img.buf);
}));

// ===== صفحة الطلب العمومية =====
app.get('/p/:slug', (req, res) => {
  const p = products.bySlug(req.params.slug);
  if (!p || !p.active) return res.status(404).send(notFoundPage());
  visits.track(req, '/p/' + p.slug);
  res.send(orderPage(p, config.storeName, `${req.protocol}://${req.get('host')}`));
});

// حماية بسيطة من السبام: 5 طلبيات كل 10 دقائق لكل IP
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now(), win = 10 * 60_000;
  const list = (hits.get(ip) || []).filter((t) => now - t < win);
  list.push(now); hits.set(ip, list);
  return list.length > 5;
}

app.post('/api/public/order/:slug', safe(async (req, res) => {
  const p = products.bySlug(req.params.slug);
  if (!p || !p.active) return res.status(404).json({ error: 'المنتج ما بقاش متوفر' });
  const b = req.body || {};
  if (b.website) return res.json({ ok: true }); // فخ للروبوتات
  if (rateLimited(req.ip)) return res.status(429).json({ error: 'طلبيات بزاف، عاود من بعد شوية' });
  const phone = normalizePhone(b.phone);
  if (!phone) return res.status(400).json({ error: 'رقم الهاتف غالط' });
  if (!b.name || !b.wilaya) return res.status(400).json({ error: 'عمّر الاسم والولاية' });
  // نفس الزبون ونفس المنتج في آخر 10 دقائق = نفس الطلبية (ضغط مرتين)
  const dup = store.orders.find((o) => o.phone === phone && o.productId === p.id && Date.now() - Date.parse(o.createdAt) < 600_000);
  if (dup) return res.json({ ok: true });
  const { qty, total, delivery } = priceOrder(p, { qty: b.qty, delivery: b.delivery });
  // ما نستناوش الإرسال (الطابور فيه تأخير) باش الزبون يشوف "شكراً" فوراً
  engine.addOrder({
    name: String(b.name).slice(0, 80), phone: b.phone, product: p.name, productId: p.id, qty, total,
    wilaya: String(b.wilaya).slice(0, 40), commune: String(b.commune || '').slice(0, 60),
    address: String(b.address || '').slice(0, 200), delivery, source: 'page',
  }).catch((e) => console.error('[order page]', e.message));
  res.json({ ok: true });
}));

// في وضع التجربة: نحاكيو رد زبون
app.post('/api/mock/incoming', safe(async (req, res) => {
  if (config.waMode !== 'mock') return res.status(400).json({ error: 'غير في وضع mock' });
  const { phone, text } = req.body;
  res.json(await engine.onIncoming(normalizePhone(phone), text));
}));

await transport.start();
setInterval(() => engine.tick().catch((e) => console.error('[tick]', e.message)), 60_000);
app.listen(config.port, () => console.log(`🚀 لوحة التحكم: http://localhost:${config.port}`));

// كي Render يحبّس السيرفر: نكملو الحفظ قبل ما نخرجو
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, async () => {
    await Promise.allSettled([store.flush(), products.flush(), leads.persister.flush(), visits.persister.flush()]);
    process.exit(0);
  });
}
