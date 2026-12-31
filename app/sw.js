'use strict';

// ファイルを変更して公開するときは、必ずこの番号を上げる
const VERSION = '0.2.2';
const PREFIX = 'ganbari-macho-';
const CACHE = PREFIX + VERSION;
const FILES = [
  './',
  'manifest.webmanifest',
  'css/style.css',
  'js/youtube.js',
  'js/store.js',
  'js/backup.js',
  'js/app.js',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

// アプリ本体は端末の保存分を優先する。YouTubeへの通信には関与しない
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: true });
    return saved || fetch(request);
  })());
});
