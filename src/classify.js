// فهم رد الزبون: confirm | cancel | change | question | unclear
// 1) قواعد سريعة (دارجة، عربية، فرنسية، عربيزي) — مجانية وتغطي أغلب الردود
// 2) إذا الرد صعيب، نسقسيو الذكاء الاصطناعي (اختياري)
import { config } from './config.js';

const INTENTS = ['confirm', 'cancel', 'change', 'question', 'unclear'];

export function normalize(text) {
  return String(text || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '') // é -> e
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '') // التشكيل والهمزات المفككة والتطويل
    .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/لا\s*باس/g, ' ')        // "لاباس" تحية، ماشي "لا"
    .replace(/(^|\s)ما\s+/g, '$1ما')  // "ما نحبش" -> "مانحبش"
    .replace(/['’]/g, '')
    .trim();
}

const CONFIRM = new Set([
  '1', 'نعم', 'ايه', 'ايوه', 'ايه', 'واه', 'وه', 'اه', 'اكيد', 'ناكد', 'اكدت', 'ماكد', 'نكونفيرمي', 'موافق',
  'صح', 'صحيح', 'ابعث', 'ابعثها', 'ابعثوها', 'ابعثوهالي', 'بعثها', 'ارسل', 'ارسلها', 'مليح', 'دير', 'خلاص',
  'ok', 'okay', 'oki', 'okey', 'oui', 'ouii', 'wah', 'wa', 'wih', 'ih', 'iyeh', 'eyh', 'yes', 'daccord',
  'confirm', 'confirme', 'confirmer', 'nconfirmi', 'akid', 'safi', 'mrigl', 'mriguel',
]);
const CANCEL = new Set([
  '2', 'لا', 'لالا', 'نلغي', 'الغي', 'الغيها', 'الغاء', 'ملغي', 'منحبش', 'مانحبش', 'مابقيتش', 'مبقيتش',
  'ماتبعثش', 'متبعثش', 'ماتبعثوش', 'بلاش', 'non', 'no', 'nn', 'annuler', 'annule', 'annulez', 'la', 'lala',
  'manhabech', 'mabghitch', 'mabqitch',
]);
const CHANGE = new Set([
  '3', 'بدل', 'نبدل', 'نبدلو', 'تبديل', 'بدلو', 'العنوان', 'عنوان', 'الولايه', 'ولايه', 'البلديه', 'بلديه',
  'ستوب', 'stopdesk', 'adresse', 'changer', 'change', 'modifier', 'nbadel', 'badel',
]);
const QUESTION = new Set([
  'شحال', 'وقتاش', 'كيفاش', 'علاش', 'وين', 'واش', 'combien', 'quand', 'prix', 'pourquoi', 'chhal', 'wa9tach', 'wektach',
]);

export function classifyRules(text) {
  const raw = String(text || '');
  if (/👍|👌|✅/.test(raw) && raw.replace(/\s|👍|👌|✅/g, '') === '') return 'confirm';
  if (/👎|❌/.test(raw) && raw.replace(/\s|👎|❌/g, '') === '') return 'cancel';

  const t = normalize(raw);
  const tokens = t.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (tokens.length === 0) return 'unclear';
  if (tokens.length === 1 && ['1', '2', '3'].includes(tokens[0])) {
    return { 1: 'confirm', 2: 'cancel', 3: 'change' }[tokens[0]];
  }

  const has = (set) => tokens.some((w) => set.has(w));
  if (has(CHANGE)) return 'change';
  // كلمة سؤال (شحال، وقتاش...) تغلب: الزبون مازال ما قررش
  if (has(QUESTION)) return 'question';
  const c = has(CONFIRM), x = has(CANCEL);
  if (c && !x) return 'confirm';
  if (x && !c) return 'cancel';
  if (/[?؟]/.test(raw)) return 'question';
  return 'unclear';
}

const PROMPT = (order, text) => `أنت تصنف ردود زبائن جزائريين على رسالة تأكيد طلبية (الدفع عند الاستلام).
الطلبية: ${order?.product || ''} — ${order?.total || ''} دج.
الرسالة طلبت منه: 1 = تأكيد، 2 = إلغاء، 3 = تبديل معلومة.
رد الزبون (قد يكون بالدارجة أو العربية أو الفرنسية أو العربيزي):
"""${text}"""
أرجع JSON فقط: {"intent": "confirm" | "cancel" | "change" | "question" | "unclear"}
- change: يحب يبدل العنوان أو الكمية أو اللون أو المقاس أو التوقيت.
- question: يسقسي سؤال ولم يقرر بعد.
- unclear: ما تقدرش تحكم.`;

async function classifyLLM(order, text) {
  const prompt = PROMPT(order, text);
  if (config.llmProvider === 'gemini' && config.geminiKey) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${config.geminiModel}:generateContent?key=${config.geminiKey}`;
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0 },
      }),
    });
    const j = await r.json();
    return JSON.parse(j.candidates[0].content.parts[0].text).intent;
  }
  if (config.llmProvider === 'anthropic' && config.anthropicKey) {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': config.anthropicKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: config.anthropicModel,
        max_tokens: 50,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    const j = await r.json();
    const out = j.content[0].text;
    return JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)).intent;
  }
  return null;
}

export async function classify(order, text) {
  const rule = classifyRules(text);
  if (rule !== 'unclear' && rule !== 'question') return { intent: rule, by: 'rules' };
  try {
    const ai = await classifyLLM(order, text);
    if (INTENTS.includes(ai)) return { intent: ai, by: 'ai' };
  } catch (e) {
    console.error('[classify] AI error:', e.message);
  }
  return { intent: rule, by: 'rules' };
}
