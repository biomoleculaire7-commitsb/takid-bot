// صفحة الطلب العمومية اللي يحطها البائع في الإشهار
import { WILAYAS } from './wilayas.js';
import { deliveryOptions } from './products.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Number(n).toLocaleString('fr-DZ');

export function orderPage(p, storeName, baseUrl = '') {
  // فيسبوك يحتاج رابط كامل للصورة باش يبين المعاينة
  const opt = deliveryOptions(p);
  const first = opt.home ? 'home' : 'desk';
  const absImg = p.image && p.image.startsWith('/') ? baseUrl + p.image : p.image;
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.name)} — ${esc(storeName)}</title>
<meta property="og:title" content="${esc(p.name)} — ${fmt(p.price)} دج">
${absImg ? `<meta property="og:image" content="${esc(absImg)}">` : ''}
<style>
  * { box-sizing: border-box; }
  body { margin:0; font-family:"Segoe UI",Tahoma,sans-serif; background:#f4f5f7; color:#1d2230; }
  .wrap { max-width:520px; margin:auto; background:#fff; min-height:100vh; }
  .top { padding:12px 16px; font-weight:700; color:#0f766e; border-bottom:1px solid #eee; }
  img.hero { width:100%; display:block; aspect-ratio:1/1; object-fit:cover; background:#eee; }
  .body { padding:16px; }
  h1 { font-size:22px; margin:0 0 6px; }
  .price { font-size:26px; font-weight:800; color:#0f766e; }
  .old { text-decoration:line-through; color:#9ca3af; margin-right:8px; font-size:18px; }
  .desc { color:#4b5563; white-space:pre-line; line-height:1.7; }
  .cod { background:#ecfdf5; color:#065f46; padding:10px; border-radius:10px; margin:12px 0; font-size:14px; }
  form { display:grid; gap:10px; margin-top:12px; }
  label { font-size:14px; color:#374151; }
  input, select { width:100%; font:inherit; padding:12px; border:1px solid #d1d5db; border-radius:10px; background:#fff; }
  .opts { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
  .opt { border:1px solid #d1d5db; border-radius:10px; padding:10px; text-align:center; cursor:pointer; }
  .opt input { display:none; } .opt:has(input:checked) { border:2px solid #0f766e; background:#f0fdfa; }
  .qty { display:flex; align-items:center; gap:10px; } .qty button { width:44px; height:44px; font-size:22px; border:1px solid #d1d5db; background:#fff; border-radius:10px; }
  .qty span { min-width:30px; text-align:center; font-size:18px; font-weight:700; }
  .sum { background:#f9fafb; border-radius:10px; padding:12px; line-height:1.9; }
  .sum b { float:left; }
  .go { background:#0f766e; color:#fff; border:none; padding:16px; font-size:18px; font-weight:700; border-radius:12px; cursor:pointer; }
  .go:disabled { opacity:.6; }
  .hp { position:absolute; width:1px; height:1px; padding:0; border:0; opacity:0; overflow:hidden; pointer-events:none; }
  html, body { overflow-x:hidden; }
  .err { color:#b91c1c; font-size:14px; min-height:1em; }
  .done { text-align:center; padding:40px 20px; } .done h2 { color:#0f766e; }
</style></head>
<body><div class="wrap">
  <div class="top">${esc(storeName)}</div>
  ${p.image ? `<img class="hero" src="${esc(p.image)}" alt="" onerror="this.remove()">` : ''}
  <div class="body" id="main">
    <h1>${esc(p.name)}</h1>
    <div><span class="price">${fmt(p.price)} دج</span>${p.oldPrice ? `<span class="old">${fmt(p.oldPrice)} دج</span>` : ''}</div>
    ${p.description ? `<p class="desc">${esc(p.description)}</p>` : ''}
    <div class="cod">💵 الدفع عند الاستلام — ما تخلص حتى توصلك السلعة ليدك</div>

    <form id="f">
      <input class="hp" name="website" tabindex="-1" autocomplete="off">
      <div><label>الاسم واللقب</label><input name="name" required autocomplete="name"></div>
      <div><label>رقم الهاتف (فيه WhatsApp)</label><input name="phone" type="tel" inputmode="tel" required placeholder="05 / 06 / 07 ..." dir="ltr"></div>
      <div><label>الولاية</label><select name="wilaya" required><option value="">اختار الولاية</option>
        ${WILAYAS.map((w) => `<option>${w}</option>`).join('')}</select></div>
      <div><label>البلدية</label><input name="commune" required></div>
      ${opt.home && opt.desk ? '' : `<div class="cod" style="background:#fff7ed;color:#9a3412">${opt.desk ? '🏢 التوصيل للمكتب (Stop desk) برك — تستلم الطرد من مكتب شركة التوصيل في ولايتك' : '🏠 التوصيل للدار برك'}</div>`}
      <div class="opts" ${opt.home && opt.desk ? '' : 'style="grid-template-columns:1fr"'}>
        ${opt.home ? `<label class="opt"><input type="radio" name="delivery" value="home" ${first === 'home' ? 'checked' : ''}>🏠 للدار<br><small>${fmt(p.deliveryHome)} دج</small></label>` : ''}
        ${opt.desk ? `<label class="opt"><input type="radio" name="delivery" value="desk" ${first === 'desk' ? 'checked' : ''}>🏢 للمكتب (Stop desk)<br><small>${fmt(p.deliveryDesk)} دج</small></label>` : ''}
      </div>
      <div id="addrBox"><label>العنوان</label><input name="address"></div>
      <div class="qty"><label>الكمية</label><button type="button" id="minus">−</button><span id="q">1</span><button type="button" id="plus">+</button></div>
      <div class="sum">المنتج <b id="sp"></b><br>التوصيل <b id="sf"></b><br><strong>المجموع <b id="st"></b></strong></div>
      <div class="err" id="err"></div>
      <button class="go" id="go">اطلب الآن ✅</button>
    </form>
  </div>
</div>
<script>
const P = ${JSON.stringify({ price: p.price, home: p.deliveryHome, desk: p.deliveryDesk, slug: p.slug })};
const f = document.getElementById('f'); let qty = 1;
const fmt = (n) => n.toLocaleString('fr-DZ') + ' دج';
function calc() {
  const fee = f.delivery.value === 'desk' ? P.desk : P.home;
  document.getElementById('q').textContent = qty;
  document.getElementById('sp').textContent = fmt(P.price * qty);
  document.getElementById('sf').textContent = fmt(fee);
  document.getElementById('st').textContent = fmt(P.price * qty + fee);
  document.getElementById('addrBox').hidden = f.delivery.value === 'desk';
}
document.getElementById('minus').onclick = () => { qty = Math.max(1, qty - 1); calc(); };
document.getElementById('plus').onclick = () => { qty = Math.min(10, qty + 1); calc(); };
f.addEventListener('change', calc); calc();
f.addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = document.getElementById('err'); err.textContent = '';
  const phone = f.phone.value.replace(/\\D/g, '');
  if (!/^(0|213|00213)?[567]\\d{8}$/.test(phone)) { err.textContent = 'رقم الهاتف غالط، لازم يبدا بـ 05 ولا 06 ولا 07'; return; }
  const go = document.getElementById('go'); go.disabled = true; go.textContent = '...';
  try {
    const r = await fetch('/api/public/order/' + P.slug, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...Object.fromEntries(new FormData(f)), qty }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || 'خطأ');
    document.getElementById('main').innerHTML = '<div class="done"><h2>✅ شكراً، طلبيتك وصلت!</h2><p>راح توصلك رسالة WhatsApp باش تأكد الطلبية. جاوب عليها باش نبعثوهالك في أقرب وقت.</p></div>';
  } catch (x) { err.textContent = x.message; go.disabled = false; go.textContent = 'اطلب الآن ✅'; }
});
</script></body></html>`;
}

export const notFoundPage = () =>
  '<!DOCTYPE html><html lang="ar" dir="rtl"><meta charset="utf-8"><body style="font-family:sans-serif;text-align:center;padding:60px">هذا المنتج ما بقاش متوفر.</body></html>';
