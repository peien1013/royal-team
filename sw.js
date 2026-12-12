/* 皇家團隊 APP — 背景程式
 * 只保存 APP 畫面本身，讓手機加到主畫面後打開更快、沒網路時也能顯示提示。
 * 後端資料與照片一律直接連網，不經過這裡。
 * 畫面採「先連網、失敗才用舊版」，所以更新後夥伴不用手動清除快取。 */
const CACHE = 'royal-20261212192409';
/* 🧩 一起滑滑（2026-12-13 她：「這個做飛機也可以玩嗎」「應該不會消耗太多網速？」）：
 * 遊戲的圖、音樂、程式（m3art/）用過一次就存在手機（royal-m3，APP 更新也不刪），再玩不用再下載、沒網路也能玩。
 * 存過的照樣先用手機裡的；超過一天才順便回頭看一次有沒有新版（有網路才看）。聲音的分段讀取（Range）不經過這裡。 */
const M3 = 'royal-m3', M3_DAY = 864e5;
const SHELL = ['./', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== M3 && k.indexOf('royal-manual-') !== 0).map((k) => caches.delete(k)))).then(() => self.clients.claim()));   // 看過的手冊（royal-manual-）留著
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put('./', copy)); return r; })
        .catch(() => caches.match('./'))
    );
    return;
  }
  if (url.pathname.indexOf('/m3art/') >= 0) {   // 🧩 一起滑滑的圖、音樂、程式
    if (e.request.headers.has('range')) return;
    e.respondWith(m3Get(e));
    return;
  }
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});
function m3Get(e) {
  const req = e.request;
  return caches.open(M3).then((c) => c.match(req).then((hit) => {
    const get = () => fetch(req).then((r) => {
      if (r && r.status === 200 && r.type === 'basic') {
        const done = r.clone().blob().then((b) => {
          const h = new Headers(r.headers); h.set('x-m3-t', String(Date.now()));
          return c.put(req, new Response(b, { status: 200, headers: h }));
        }).then(() => {   // 遊戲程式換版本（game.js?v=…）：舊版本刪掉，手機不會越存越多
          if (new URL(req.url).pathname.slice(-8) !== '/game.js') return;
          return c.keys().then((ks) => Promise.all(ks.filter((k) => k.url !== req.url && new URL(k.url).pathname.slice(-8) === '/game.js').map((k) => c.delete(k))));
        }).catch(() => {});
        try { e.waitUntil(done); } catch (_) {}
      }
      return r;
    });
    if (!hit) return get();
    if (Date.now() - (+hit.headers.get('x-m3-t') || 0) > M3_DAY) { try { e.waitUntil(get().catch(() => {})); } catch (_) {} }
    return hit;
  }));
}

/* 🔴 圖示紅點數字＋「皇家小幫手提醒您」（2026-12-09）
 * 後端只敲門（不帶內容）→ 這裡向後端問「這支手機幾件沒看」→ 圖示掛數字、跳通知。
 * iPhone 規定：每次被敲門都一定要跳一則通知，所以問不到也跳一則「皇家有新東西」。 */
const API_URL = 'https://script.google.com/macros/s/AKfycbzHoJ7zxBYWzp8q9OyLZwo_Fd72zUtr-r0M_Bgu8MKOWaZvFaLOdDF1xbkdaTa3FmJqvw/exec';
self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let n = { count: 1, title: '皇家小幫手提醒您', body: '' };
    try {
      const sub = await self.registration.pushManager.getSubscription();
      if (API_URL && API_URL.indexOf('https://') === 0 && sub) {
        const r = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'push.count', token: '', payload: { endpoint: sub.endpoint } }) });
        const j = await r.json();
        if (j && j.ok && j.result) n = Object.assign(n, j.result);
      }
    } catch (_) {}
    try { if (self.navigator.setAppBadge) { if (n.count > 0) await self.navigator.setAppBadge(n.count); else await self.navigator.clearAppBadge(); } } catch (_) {}
    await self.registration.showNotification(n.title || '皇家小幫手提醒您', {
      body: n.body || '皇家有新東西，點開看看 ✨', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'royal-news', renotify: true, data: { url: './' } });
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of cs) { if ('focus' in c) return c.focus(); }
    return self.clients.openWindow('./');
  })());
});
