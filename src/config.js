// كل الإعدادات تجي من ملف .env (شوف .env.example)
const num = (v, d) => (v === undefined || v === '' ? d : Number(v));

export const config = {
  port: num(process.env.PORT, 3000),
  storeName: process.env.STORE_NAME || 'متجرنا',
  // mock = بلا WhatsApp (للتجربة)، whatsapp = ربط حقيقي
  waMode: process.env.WA_MODE || 'whatsapp',
  authDir: process.env.WA_AUTH_DIR || './data/wa-auth',
  dataFile: process.env.DATA_FILE || './data/orders.json',
  productsFile: process.env.PRODUCTS_FILE || '',
  // مفتاح يحمي الـ API (للربط مع Google Forms / الموقع). فارغ = بلا حماية
  apiKey: process.env.API_KEY || '',
  // بعثة الرسالة أوتوماتيكياً كي تدخل الطلبية
  autoSend: (process.env.AUTO_SEND || 'true') === 'true',
  reminderHours: num(process.env.REMINDER_HOURS, 6),
  maxReminders: num(process.env.MAX_REMINDERS, 2),
  // تأخير عشوائي بين الرسائل (بالثواني) باش ما يتبلوكاش الرقم
  sendDelayMin: num(process.env.SEND_DELAY_MIN, 4),
  sendDelayMax: num(process.env.SEND_DELAY_MAX, 10),
  // الذكاء الاصطناعي لفهم الردود الصعيبة: gemini | anthropic | none
  llmProvider: process.env.LLM_PROVIDER || 'none',
  geminiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  anthropicKey: process.env.ANTHROPIC_API_KEY || '',
  anthropicModel: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5',
};
