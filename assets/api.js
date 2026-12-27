// الاتصال بالخادم وتجهيز الصور
class ApiError extends Error {
  constructor(message, code, fields) { super(message); this.code = code; this.fields = fields; }
}

async function api(action, payload = {}) {
  if (!window.API_URL) throw new ApiError('النظام غير مربوط بعد. أضف رابط الخادم في الملف assets/config.js', 'config');
  let res;
  try {
    // نص عادي بدون ترويسات خاصة: Apps Script لا يدعم طلب OPTIONS المسبق
    res = await fetch(window.API_URL, { method: 'POST', body: JSON.stringify({ action, token: sessionStorage.getItem('token') || undefined, ...payload }) });
    res = await res.json();
  } catch (e) {
    throw new ApiError('تعذر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.', 'network');
  }
  if (!res.ok) throw new ApiError(res.error, res.code, res.fields);
  return res.data;
}

/** يصغر الصورة إلى 1280 بكسل ويرجعها JPG بصيغة base64. */
async function compressPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    try { await img.decode(); } catch (e) { throw new ApiError('تعذر فتح الصورة. استخدم صورة بصيغة JPG أو PNG.', 'photo'); }
    const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.8).split(',')[1];
  } finally { URL.revokeObjectURL(url); }
}
const jpegUrl = (b64) => 'data:image/jpeg;base64,' + b64;
