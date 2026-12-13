// صفحة عمومية للبائعين: تشرح الخدمة + زر WhatsApp + فورم "اطلب تجربة مجانية"
// هذا هو الرابط اللي تحطو في الإشهار تاعك: https://SERVER/join
import { normalizePhone } from './phone.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function joinPage(config) {
  const wa = normalizePhone(config.contactWhatsapp);
  const waText = encodeURIComponent('السلام عليكم، شفت الإشهار تاع بوت تأكيد الطلبيات وحبيت نجرب الشهر المجاني');
  const waLink = wa ? `https://wa.me/${wa}?text=${waText}` : '';
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>تأكيد — بوت تأكيد الطلبيات بالدارجة</title>
<meta property="og:title" content="تأكيد — بوت يأكد طلبياتك في WhatsApp بالدارجة">
<meta property="og:description" content="قلل الطلبيات المرجوعة. شهر مجاني لأول 5 بائعين.">
<meta name="theme-color" content="#0f766e">
<link rel="icon" href="/icon-192.png">
<style>
  * { box-sizing: border-box; }
  html, body { overflow-x: hidden; }
  body { margin: 0; font-family: "Segoe UI", Tahoma, sans-serif; color: #1d2230; background: #f6f7f9; }
  .hero { background: radial-gradient(120% 90% at 50% 0%, #14b8a6, #0f766e 55%, #083d39); color: #fff; padding: 36px 20px 44px; text-align: center; }
  .logo { width: 72px; height: 72px; border-radius: 20px; background: #fff; color: #0f766e; font-size: 46px; font-weight: 900; display: inline-flex; align-items: center; justify-content: center; }
  h1 { font-size: 30px; margin: 16px 0 8px; line-height: 1.4; }
  .sub { font-size: 18px; opacity: .92; line-height: 1.7; margin: 0 auto; max-width: 520px; }
  .offer { display: inline-block; margin-top: 20px; background: #fde047; color: #1d2230; font-weight: 800; padding: 12px 20px; border-radius: 14px; font-size: 18px; }
  .wrap { max-width: 560px; margin: auto; padding: 18px; }
  .card { background: #fff; border-radius: 16px; padding: 20px; margin-bottom: 14px; border: 1px solid #e5e7eb; }
  h2 { font-size: 20px; margin: 0 0 12px; }
  ol { margin: 0; padding-right: 20px; line-height: 2; font-size: 16px; }
  ul.f { list-style: none; padding: 0; margin: 0; line-height: 2.1; font-size: 16px; }
  .wa { display: block; text-align: center; background: #16a34a; color: #fff; text-decoration: none; font-size: 20px; font-weight: 800; padding: 16px; border-radius: 14px; margin-bottom: 14px; }
  form { display: grid; gap: 10px; }
  label { font-size: 14px; color: #374151; }
  input, select { width: 100%; font: inherit; padding: 12px; border: 1px solid #d1d5db; border-radius: 10px; background: #fff; }
  button { background: #0f766e; color: #fff; border: none; font: inherit; font-size: 18px; font-weight: 800; padding: 15px; border-radius: 12px; cursor: pointer; }
  button:disabled { opacity: .6; }
  .hp { position: absolute; width: 1px; height: 1px; opacity: 0; overflow: hidden; pointer-events: none; }
  .err { color: #b91c1c; font-size: 14px; min-height: 1em; }
  .ok { text-align: center; padding: 20px 0; } .ok b { display: block; font-size: 22px; color: #0f766e; margin-bottom: 8px; }
  .price { font-size: 15px; color: #4b5563; line-height: 1.9; }
  footer { text-align: center; color: #9ca3af; font-size: 13px; padding: 20px; }
</style></head>
<body>
<div class="hero">
  <div class="logo">✓</div>
  <h1>الطلبيات المرجوعة راهي تاكل ربحك؟</h1>
  <p class="sub"><b>تأكيد</b> بوت يأكد طلبيات الدفع عند الاستلام في WhatsApp <b>بالدارجة</b>، وحدو، 24/24. بلا ما تعيط لحتى واحد.</p>
  <div class="offer">🎁 شهر مجاني لأول 5 بائعين</div>
</div>
<div class="wrap">
  ${waLink ? `<a class="wa" href="${esc(waLink)}" target="_blank" rel="noopener">💬 تواصل معايا في WhatsApp</a>` : ''}

  <div class="card">
    <h2>كيفاش يخدم؟</h2>
    <ol>
      <li>تزيد المنتج وتاخذ <b>رابط طلب</b> تحطو في الإشهار.</li>
      <li>الزبون يطلب، و<b>توصلو رسالة WhatsApp</b> فيها الطلبية والسعر.</li>
      <li>يجاوب "واه" ولا "لا"، و<b>الطلبية تتحدّث وحدها</b>.</li>
      <li>انت تبعث <b>المؤكدين برك</b> مع شركة التوصيل.</li>
    </ol>
  </div>

  <div class="card">
    <h2>واش تربح؟</h2>
    <ul class="f">
      <li>✅ طلبيات مرجوعة أقل ودراهم توصيل ما تضيعش</li>
      <li>✅ تذكير أوتوماتيكي للي ما جاوبش</li>
      <li>✅ يفهم الدارجة والفرنسية: واه، oui، 1، إيه أكيد…</li>
      <li>✅ تتبّع كلشي من تيليفونك</li>
      <li>✅ أنا نركبهولك بيدي، انت ما تدير والو</li>
    </ul>
  </div>

  <div class="card" id="formCard">
    <h2>اطلب التجربة المجانية</h2>
    <form id="f">
      <input class="hp" name="website" tabindex="-1" autocomplete="off">
      <div><label>الاسم</label><input name="name" required autocomplete="name"></div>
      <div><label>رقم الهاتف (WhatsApp)</label><input name="phone" type="tel" inputmode="tel" required dir="ltr" placeholder="05 / 06 / 07 ..."></div>
      <div><label>صفحة المتجر (فيسبوك، إنستغرام…) — اختياري</label><input name="page" dir="ltr" placeholder="facebook.com/..."></div>
      <div><label>شحال من طلبية تجيك في النهار؟</label>
        <select name="orders"><option value="">اختار</option><option>أقل من 10</option><option>10 حتى 30</option><option>30 حتى 100</option><option>أكثر من 100</option></select></div>
      <div class="err" id="err"></div>
      <button id="go">ابعث الطلب ✅</button>
    </form>
  </div>

  <div class="card price">
    <h2>الأسعار من بعد الشهر المجاني</h2>
    • حتى 300 طلبية: <b><bdi dir="ltr">3 000</bdi> دج / شهر</b><br>
    • حتى 1000 طلبية: <b><bdi dir="ltr">6 000</bdi> دج / شهر</b><br>
    • بلا حدود: <b><bdi dir="ltr">10 000</bdi> دج / شهر</b><br>
    الخلاص بـ BaridiMob ولا CCP.
  </div>
</div>
<footer>تأكيد · ${esc(config.contactName)}</footer>
<script>
const f = document.getElementById('f');
f.addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = document.getElementById('err'); err.textContent = '';
  const phone = f.phone.value.replace(/\\D/g, '');
  if (!/^(0|213|00213)?[567]\\d{8}$/.test(phone)) { err.textContent = 'رقم الهاتف غالط، لازم يبدا بـ 05 ولا 06 ولا 07'; return; }
  const go = document.getElementById('go'); go.disabled = true; go.textContent = '...';
  try {
    const r = await fetch('/api/public/lead', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(f))) });
    const j = await r.json(); if (!r.ok) throw new Error(j.error || 'خطأ');
    document.getElementById('formCard').innerHTML = '<div class="ok"><b>✅ وصلني طلبك!</b>نتصل بيك في WhatsApp في أقرب وقت باش نركبولك البوت.</div>';
  } catch (x) { err.textContent = x.message; go.disabled = false; go.textContent = 'ابعث الطلب ✅'; }
});
</script>
</body></html>`;
}
