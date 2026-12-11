import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { Store } from './store.js';
import { Engine, STATUSES } from './engine.js';
import { WhatsAppTransport, MockTransport } from './whatsapp.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const store = new Store(config.dataFile);
const transport = config.waMode === 'mock' ? new MockTransport() : new WhatsAppTransport(config);
const engine = new Engine({ store, transport, config });
transport.onMessage = (phone, text) => engine.onIncoming(phone, text);

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(express.text({ type: 'text/*', limit: '2mb' }));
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

// في وضع التجربة: نحاكيو رد زبون
app.post('/api/mock/incoming', safe(async (req, res) => {
  if (config.waMode !== 'mock') return res.status(400).json({ error: 'غير في وضع mock' });
  const { phone, text } = req.body;
  const { normalizePhone } = await import('./phone.js');
  res.json(await engine.onIncoming(normalizePhone(phone), text));
}));

await transport.start();
setInterval(() => engine.tick().catch((e) => console.error('[tick]', e.message)), 60_000);
app.listen(config.port, () => console.log(`🚀 لوحة التحكم: http://localhost:${config.port}`));
