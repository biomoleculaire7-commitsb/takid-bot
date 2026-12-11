// تخزين بسيط "مفتاح ← قيمة" (نص). ثلاث نسخ بنفس الواجهة:
//   FileKV   : ملفات في مجلد (للـ PC ولا VPS)
//   MongoKV  : MongoDB Atlas (مجاني) — البيانات ما تروحش كي Render يعاود يشعل
//   MemoryKV : للاختبارات
import fs from 'node:fs/promises';
import path from 'node:path';

const safe = (k) => k.replace(/[^\w.-]/g, (c) => '_' + c.charCodeAt(0).toString(16));

export class FileKV {
  constructor(dir) { this.dir = dir; this.kind = 'file'; }
  async init() { await fs.mkdir(this.dir, { recursive: true }); }
  file(k) { return path.join(this.dir, safe(k) + '.json'); }
  async get(k) {
    try { return await fs.readFile(this.file(k), 'utf8'); }
    catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  }
  async set(k, v) {
    const f = this.file(k);
    await fs.writeFile(f + '.tmp', v);
    await fs.rename(f + '.tmp', f);
  }
  async del(k) { await fs.unlink(this.file(k)).catch((e) => { if (e.code !== 'ENOENT') throw e; }); }
  async delPrefix(prefix) {
    const p = safe(prefix);
    for (const f of await fs.readdir(this.dir).catch(() => [])) {
      if (f.startsWith(p) && f.endsWith('.json')) await fs.unlink(path.join(this.dir, f)).catch(() => {});
    }
  }
}

export class MongoKV {
  constructor(uri, dbName = 'takid') { this.uri = uri; this.dbName = dbName; this.kind = 'mongo'; }
  async init() {
    const { MongoClient } = await import('mongodb');
    this.client = new MongoClient(this.uri, { serverSelectionTimeoutMS: 15000 });
    await this.client.connect();
    this.col = this.client.db(this.dbName).collection('kv');
  }
  async get(k) { const d = await this.col.findOne({ _id: k }); return d ? d.v : null; }
  async set(k, v) { await this.col.updateOne({ _id: k }, { $set: { v, at: new Date() } }, { upsert: true }); }
  async del(k) { await this.col.deleteOne({ _id: k }); }
  async delPrefix(prefix) {
    const esc = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    await this.col.deleteMany({ _id: { $regex: '^' + esc } });
  }
}

export class MemoryKV {
  constructor() { this.m = new Map(); this.kind = 'memory'; }
  async init() {}
  async get(k) { return this.m.has(k) ? this.m.get(k) : null; }
  async set(k, v) { this.m.set(k, v); }
  async del(k) { this.m.delete(k); }
  async delPrefix(p) { for (const k of [...this.m.keys()]) if (k.startsWith(p)) this.m.delete(k); }
}

// كتابة "آخر نسخة" بلا ما نخنقو القاعدة: إذا كانت كتابة جارية، نكتبو مرة أخرى بعدها برك
export class Persister {
  constructor(kv, key, getValue, delayMs = 300) {
    Object.assign(this, { kv, key, getValue, delayMs });
    this.timer = null; this.running = null; this.dirty = false;
  }
  schedule() {
    if (!this.kv) return;
    this.dirty = true;
    if (!this.timer) this.timer = setTimeout(() => { this.timer = null; this.flush(); }, this.delayMs);
  }
  async flush() {
    if (!this.kv) return;
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    while (this.running) await this.running;
    if (!this.dirty) return;
    this.dirty = false;
    this.running = this.kv.set(this.key, JSON.stringify(this.getValue()))
      .catch((e) => { this.dirty = true; console.error(`[save ${this.key}]`, e.message); })
      .finally(() => { this.running = null; });
    await this.running;
  }
}
