// الربط مع WhatsApp عبر Baileys (يربط رقم البائع بمسح QR كيما WhatsApp Web)
import makeWASocket, { DisconnectReason, fetchLatestBaileysVersion, Browsers } from '@whiskeysockets/baileys';
import { useKVAuthState } from './authState.js';
import pino from 'pino';
import QRCode from 'qrcode';
import { toJid, phoneFromJid } from './phone.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// طابور إرسال: رسالة وحدة في كل مرة مع تأخير عشوائي (يحمي الرقم من البلوك)
class SendQueue {
  constructor(minS, maxS) { this.minS = minS; this.maxS = maxS; this.chain = Promise.resolve(); }
  push(fn) {
    const p = this.chain.then(async () => {
      const r = await fn();
      await sleep((this.minS + Math.random() * (this.maxS - this.minS)) * 1000);
      return r;
    });
    this.chain = p.catch(() => {});
    return p;
  }
}

export class WhatsAppTransport {
  constructor(config, kv) {
    this.config = config;
    this.kv = kv;
    this.queue = new SendQueue(config.sendDelayMin, config.sendDelayMax);
    this.state = { connected: false, qr: null, me: null };
    this.onMessage = async () => {};
  }

  async start() {
    const { state, saveCreds, logout } = await useKVAuthState(this.kv);
    this.logout = logout;
    const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }));
    const sock = makeWASocket({
      version,
      auth: state,
      logger: pino({ level: 'warn' }),
      browser: Browsers.ubuntu('Takid'),
      markOnlineOnConnect: false,
    });
    this.sock = sock;
    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (u) => {
      if (u.qr) {
        this.state.qr = await QRCode.toDataURL(u.qr);
        console.log('\n📱 امسح الـ QR من لوحة التحكم: http://localhost:' + this.config.port + '\n');
      }
      if (u.connection === 'open') {
        this.state = { connected: true, qr: null, me: sock.user?.id };
        console.log('✅ WhatsApp مربوط:', sock.user?.id);
      }
      if (u.connection === 'close') {
        this.state.connected = false;
        const code = u.lastDisconnect?.error?.output?.statusCode;
        if (code === DisconnectReason.loggedOut) {
          console.log('⚠️ الرقم خرج من WhatsApp — نمسحو الجلسة ونعطيو QR جديد...');
          await this.logout().catch(() => {});
          setTimeout(() => this.start(), 2000);
        } else {
          console.log('🔄 الاتصال انقطع، نعاود...', code);
          setTimeout(() => this.start(), 3000);
        }
      }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return;
      for (const m of messages) {
        if (m.key.fromMe || !m.message) continue;
        const text =
          m.message.conversation ||
          m.message.extendedTextMessage?.text ||
          m.message.buttonsResponseMessage?.selectedDisplayText ||
          m.message.reactionMessage?.text ||
          '';
        if (!text) continue;
        const phone = await this.resolvePhone(m.key);
        if (!phone) continue; // مجموعات ولا أرقام مخفية
        try { await this.onMessage(phone, text); } catch (e) { console.error('[incoming]', e); }
      }
    });
  }

  // WhatsApp ولا يبعث معرف LID بلاصة الرقم — نرجعو للرقم الحقيقي
  async resolvePhone(key) {
    const jid = key.remoteJid || '';
    if (jid.endsWith('@g.us') || jid === 'status@broadcast') return null;
    return (
      phoneFromJid(jid) ||
      phoneFromJid(key.remoteJidAlt) ||
      phoneFromJid(key.senderPn) ||
      phoneFromJid(await this.sock.signalRepository?.lidMapping?.getPNForLID?.(jid).catch(() => null))
    );
  }

  send(phone, text) {
    return this.queue.push(async () => {
      if (!this.state.connected) throw new Error('WhatsApp ماشي مربوط — امسح الـ QR');
      const [r] = (await this.sock.onWhatsApp(toJid(phone)).catch(() => null)) || [];
      if (r && !r.exists) throw new Error('هذا الرقم ما عندوش WhatsApp');
      const me = (this.sock.user?.id || '').split(':')[0].split('@')[0];
      if (me === phone) throw new Error('هذا هو الرقم المربوط نفسو — جرّب برقم آخر');
      await this.sock.sendMessage(r?.jid || toJid(phone), { text });
      console.log('📤 تبعثت لـ', phone);
    });
  }
}

// للتجربة بلا WhatsApp: الرسائل تتسجل برك
export class MockTransport {
  constructor() { this.sent = []; this.state = { connected: true, qr: null, me: 'mock' }; this.onMessage = async () => {}; }
  async start() { console.log('🧪 وضع التجربة (mock): ما كاين حتى رسالة حقيقية.'); }
  async send(phone, text) { this.sent.push({ phone, text }); console.log(`→ ${phone}:\n${text}\n`); }
}
