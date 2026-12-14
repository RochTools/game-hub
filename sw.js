/* Games Hub: ایک ہی مرکزی Service Worker (کیش کا پورا سیٹ اپ صرف یہیں ہے)
   - ہب اور تمام گیم ایک ہی کیش "games-hub-<version>" استعمال کرتے ہیں
   - گیمز کی اپنی sw.js / service-worker.js فائلیں ختم کر دی گئی ہیں
   - کوئی بھی فائل بدلیں تو صرف نیچے والا VERSION بڑھا دیں */
'use strict';

const VERSION = 'v10';
const CACHE = 'games-hub-' + VERSION;

// ہب کی اپنی فائلیں
const SHELL = [
  './', './index.html', './style.css', './home.css', './header.jpg', './app.js', './games.json',
  './manifest.json', './icon-192.png', './icon-512.png'
];

// باہر کی وہ سائٹیں جن کی لائبریری/فونٹ گیمز استعمال کرتے ہیں (ایک بار آن لائن کھلنے پر محفوظ ہو جائیں گی)
const CDN_HOSTS = [
  'cdn.jsdelivr.net', 'cdnjs.cloudflare.com',
  'fonts.googleapis.com', 'fonts.gstatic.com'
];

// جو ریکویسٹ کیش میں جانی ہی نہیں چاہیے (آن لائن/لائیو سروسز)
const SKIP = /firebase|firebaseio|googleapis\.com\/(?!css)|openrouter\.ai|anthropic\.com/i;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const urls = SHELL.slice();
    // games.json سے ہر مقامی گیم کا index.html اور آئیکن بھی پہلے ہی محفوظ کر لو
    try {
      const res = await fetch('./games.json', { cache: 'reload' });
      const games = await res.json();
      for (const g of games) {
        if (g.url && g.url.startsWith('./')) urls.push(g.url);
        if (g.icon && g.icon.startsWith('./')) urls.push(g.icon);
      }
    } catch (_) {}
    // ایک فائل نہ ملے تو باقی پر اثر نہ پڑے
    await Promise.all(urls.map(async (u) => {
      try {
        const r = await fetch(u, { cache: 'reload' });
        if (r.ok) await cache.put(u, r);
      } catch (_) {}
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // پرانے ہر کیش کو ہٹا دو (پرانی گیمز کے الگ الگ کیش بھی یہیں صاف ہو جائیں گے)
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n !== CACHE).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (req.headers.has('range')) return;           // آواز/ویڈیو کی رینج ریکویسٹ براہِ راست نیٹ ورک سے
  if (SKIP.test(req.url)) return;

  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  if (!sameOrigin && !CDN_HOSTS.includes(url.hostname)) return;

  // صفحات (ہب اور گیمز): پہلے نیٹ ورک، نہ ہو تو کیش
  if (req.mode === 'navigate' || req.destination === 'document') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      } catch (_) {
        return (await cache.match(req, { ignoreSearch: true })) ||
               (req.mode === 'navigate' && sameOrigin && url.pathname.indexOf('/games/') === -1
                 ? await cache.match('./index.html') : null) ||
               new Response('Offline: this page has not been saved yet. Open it once while online.', {
                 status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
               });
      }
    })());
    return;
  }

  // باقی سب (تصویر، آواز، اسکرپٹ، ماڈل): پہلے کیش، ساتھ پس منظر میں تازہ کاری
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: sameOrigin });
    const fresh = fetch(req).then((res) => {
      if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
      return res;
    }).catch(() => null);
    if (hit) { event.waitUntil(fresh); return hit; }
    return (await fresh) || new Response('', { status: 503, statusText: 'Offline' });
  })());
});
