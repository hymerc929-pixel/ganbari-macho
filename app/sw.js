'use strict';

// VERSION と FILES の値は tools/release.ps1 が書き換える。手で直さない
const VERSION = '0.6.0';
const PREFIX = 'ganbari-macho-';
const CACHE = PREFIX + VERSION;
// 保存するファイルと、その内容のSHA-256
const FILES = {
  './': '0ad775479eda18bdd391a458497c3fa11423d2f523bd64843db233ee690c391b',
  'manifest.webmanifest': '27be5e053991ecb1a0875a6670388b21265d2a8535935b7b9ad67256d8384a51',
  'css/style.css': 'd6e28277ef570d11c67c883b0064a76737958cb163b72c4c99a264a12f0690c2',
  'js/youtube.js': 'd757de73459b3fa0dadff24c5342e60023a568bc75dcac681bf9f6dbeccb88bd',
  'js/store.js': '23cd3d179cc583e4b1057ed492ad952e6a4875b375b77aa09f778d47dafdfc5a',
  'js/backup.js': '62d9700d88da1254a7d7d77e8b38fd8b0b40e99db4d694271f8eb9690d4d28e4',
  'js/update.js': '34407aec0abaf046d240a6fa4f31eea53928b56708cb24d7d3e1998c63e77d64',
  'js/app.js': '7e2aaa6c47f8521e9dc89f1b3c003a7e6e9393526a9deec1ba9205fc7d46c4d3',
  'icons/icon-180.png': 'a07918bb103e7079c332e60ccf9ac107f5365fa05b0aa9fb569e329f5495e431',
  'icons/icon-192.png': 'a8a307ab8af68b764297d1b69f2727a9b479bb409d609063812b60e682f061bd',
  'icons/icon-512.png': '3c07d57542cc83482840c4e5e2178c0d69b1082417cfcf27dbeb1c6c0866d0b0',
};

function isNewer(a, b) {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > y[i];
}

// 配信側に古いファイルが残っていることがあるため、内容がこの版のものか確かめる
async function download(file) {
  const response = await fetch(file, { cache: 'no-store' });
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
  const body = await response.arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', body));
  const hash = [...digest].map((n) => n.toString(16).padStart(2, '0')).join('');
  if (hash !== FILES[file]) throw new Error(`${file}: この版の内容ではありません`);
  return new Response(body, { headers: { 'Content-Type': response.headers.get('Content-Type') || '' } });
}

// 失敗したときは例外で終わり、今の版がそのまま使われ続ける
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    // 遅れて届いた古い版で、新しい版を置き換えない
    if (names.some((name) => name.startsWith(PREFIX) && isNewer(name.slice(PREFIX.length), VERSION))) {
      throw new Error('より新しい版が保存されています');
    }
    // 全ファイルがそろってから保存を始める
    const files = Object.keys(FILES);
    const responses = await Promise.all(files.map(download));
    try {
      const cache = await caches.open(CACHE);
      await Promise.all(files.map((file, i) => cache.put(file, responses[i])));
    } catch (error) {
      if (!names.includes(CACHE)) await caches.delete(CACHE);
      throw error;
    }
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
    const saved = await caches.match(request.mode === 'navigate' ? './' : request, { cacheName: CACHE, ignoreSearch: true });
    return saved || fetch(request);
  })());
});
