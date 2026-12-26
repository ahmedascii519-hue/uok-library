// Service worker لمكتبة هندسة كردفان
// - الصفحة الرئيسية: من النت الأول (عشان أي ملف جديد يظهر على طول)، ولو مفيش نت تفتح من النسخة المحفوظة.
// - ملفات PDF: أي ملف اتفتح مرة بيتحفظ على الموبايل ويفتح بعد كده من غير نت.
// - الصور والأيقونات والخطوط: بتتحفظ وبتتحدّث في الخلفية.
// لما تغيّر الملف ده، زوّد رقم VERSION.
const VERSION = 'v3';   // v3: التثبيت مابيفشلش لو صورة ماحمّلتش على نت ضعيف
const SHELL = 'shell-' + VERSION;
const FILES = 'files-v1';           // ملفات PDF (مابنمسحهاش مع كل إصدار)
const STATIC = 'static-' + VERSION;
const CORE = ['./', 'index.html'];      // لازم تتحفظ
const EXTRA = ['manifest.webmanifest', 'icons/icon-192.png', 'img/batch23.jpg'];   // لو واحدة فشلت نكمّل عادي

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(CORE)
    .then(() => Promise.all(EXTRA.map(u => c.add(u).catch(() => {}))))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  const keep = [SHELL, FILES, STATIC];
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => !keep.includes(k)).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const isPdf = url => url.pathname.endsWith('.pdf');

async function networkFirst(req) {
  const c = await caches.open(SHELL);
  try {
    const res = await fetch(req);
    if (res.ok) c.put('index.html', res.clone());
    return res;
  } catch (_) {
    return (await c.match('index.html')) || (await c.match('./')) || Response.error();
  }
}

async function pdfCacheFirst(req) {
  const c = await caches.open(FILES);
  const key = new URL(req.url).pathname;
  const hit = await c.match(key);
  if (hit) return hit;
  const res = await fetch(req.url);       // من غير Range عشان نحفظ الملف كله
  if (res.ok && res.status === 200) c.put(key, res.clone());
  return res;
}

async function staleWhileRevalidate(req) {
  const c = await caches.open(STATIC);
  const hit = (await c.match(req)) || (await caches.match(req));
  const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
  return hit || net;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.endsWith('goatcounter.com') || url.hostname === 'gc.zgo.at') return;   // الإحصائيات دايمًا من النت
  if (url.origin === location.origin) {
    if (isPdf(url)) return e.respondWith(pdfCacheFirst(req));
    if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('index.html'))
      return e.respondWith(networkFirst(req));
    return e.respondWith(staleWhileRevalidate(req));
  }
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com')
    return e.respondWith(staleWhileRevalidate(req));
});
