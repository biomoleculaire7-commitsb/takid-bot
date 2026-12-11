// تحويل أرقام الهاتف الجزائرية لصيغة دولية: 0555123456 -> 213555123456
export function normalizePhone(raw) {
  if (!raw) return null;
  let d = String(raw).replace(/[^\d]/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('213')) d = d.slice(3);
  if (d.startsWith('0')) d = d.slice(1);
  // رقم نقال جزائري: 9 أرقام يبدا بـ 5 ولا 6 ولا 7
  if (/^[567]\d{8}$/.test(d)) return '213' + d;
  return null;
}

export const toJid = (phone) => `${phone}@s.whatsapp.net`;

// يرجع الرقم من JID كيما 213555123456@s.whatsapp.net (ويتجاهل @lid)
export function phoneFromJid(jid) {
  if (!jid || !jid.endsWith('@s.whatsapp.net')) return null;
  return jid.split('@')[0].split(':')[0];
}
