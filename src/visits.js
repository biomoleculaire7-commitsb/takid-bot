// عدّاد زيارات بسيط: شحال من واحد فتح /join وصفحات المنتجات، ومن وين جا
// ما نحفظوش الـ IP: نحفظو بصمة مقطوعة منو برك باش نحسبو الزوار المختلفين في النهار
import crypto from 'node:crypto';
import { Persister } from './kv.js';

const BOTS = /bot|crawl|spider|facebookexternalhit|whatsapp|preview|slurp|uptimerobot|headless/i;

export function sourceOf(req) {
  const q = req.query || {};
  const ref = String(req.get('referer') || '');
  const ua = String(req.get('user-agent') || '');
  if (q.fbclid || /facebook\.com|fb\.com|FBAN|FBAV/i.test(ref + ua)) return 'فيسبوك';
  if (/instagram/i.test(ref + ua)) return 'إنستغرام';
  if (/tiktok/i.test(ref + ua)) return 'تيك توك';
  if (q.utm_source) return String(q.utm_source).slice(0, 20);
  if (ref) { try { return new URL(ref).hostname.replace(/^www\./, '').slice(0, 30); } catch { /* */ } }
  return 'مباشر';
}

export class Visits {
  constructor(kv) {
    this.kv = kv;
    this.days = {}; // { '2026-12-13': { '/join': { views, uniq: [hash...], src: {فيسبوك: n} } } }
    this.persister = new Persister(kv, 'visits', () => this.days, 2000);
  }
  async load() {
    if (this.kv) this.days = JSON.parse((await this.kv.get('visits')) || '{}');
    return this;
  }
  track(req, page) {
    const ua = String(req.get('user-agent') || '');
    if (!ua || BOTS.test(ua)) return; // ما نحسبوش الروبوتات ولا معاينة الروابط
    const day = new Date().toISOString().slice(0, 10);
    const d = (this.days[day] ||= {});
    const p = (d[page] ||= { views: 0, uniq: [], src: {} });
    p.views++;
    const h = crypto.createHash('sha256').update(day + (req.ip || '') + ua).digest('hex').slice(0, 10);
    if (!p.uniq.includes(h)) p.uniq.push(h);
    const s = sourceOf(req);
    p.src[s] = (p.src[s] || 0) + 1;
    // نخليو آخر 60 يوم برك
    const keys = Object.keys(this.days).sort();
    while (keys.length > 60) delete this.days[keys.shift()];
    this.persister.schedule();
  }
  // ملخص لآخر N أيام
  summary(n = 14) {
    const out = [];
    for (const day of Object.keys(this.days).sort().reverse().slice(0, n)) {
      for (const [page, p] of Object.entries(this.days[day])) {
        out.push({ day, page, views: p.views, visitors: p.uniq.length, src: p.src });
      }
    }
    return out;
  }
}
