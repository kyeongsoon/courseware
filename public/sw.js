// Hello, Class! 서비스 워커 — 홈 화면에 앱으로 설치할 수 있게 하는 최소한의 것
// - 화면(HTML)은 항상 인터넷에서 새로 받음 (배포하면 바로 새 버전). 끊겼을 때만 마지막으로 받은 화면을 보여 줌
// - 학급 자료(Firestore)·로그인은 건드리지 않음
const CACHE = 'hc-shell-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // 로그인 처리 화면(/__/auth/…) 같은 Firebase 예약 주소는 그대로 둠
  if (req.method !== 'GET' || req.mode !== 'navigate' || url.origin !== self.location.origin || url.pathname.startsWith('/__/')) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put('/', copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match('/').then((r) => r ?? new Response('<h1>인터넷 연결을 확인해 주세요</h1>', { headers: { 'content-type': 'text/html; charset=utf-8' } }))),
  );
});
