'use strict';

// 表示中のバージョン。tools/release.ps1 が sw.js と同時に書き換える
const APP_VERSION = '0.4.0';

// アプリの更新。登録データ(localStorage)には触れない
const Updater = (() => {
  const CACHE_PREFIX = 'ganbari-macho-';

  function isNewer(a, b) {
    const [x, y] = [a, b].map((v) => v.split('.').map(Number));
    const i = x.findIndex((n, k) => n !== y[k]);
    return i >= 0 && x[i] > y[i];
  }

  // 新しい版があればその番号、なければ null を返す。確認できなければ例外
  async function check() {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 10000);
    try {
      const response = await fetch('sw.js?check=' + Date.now(), { cache: 'no-store', signal: abort.signal });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const found = /VERSION = '(\d+\.\d+\.\d+)'/.exec(await response.text());
      if (!found) throw new Error('バージョンを読み取れません');
      return isNewer(found[1], APP_VERSION) ? found[1] : null;
    } finally {
      clearTimeout(timer);
    }
  }

  function untilActivated(worker) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('時間切れ')), 30000);
      const look = () => {
        if (worker.state !== 'activated' && worker.state !== 'redundant') return;
        clearTimeout(timer);
        if (worker.state === 'activated') resolve();
        else reject(new Error('新しい版を保存できませんでした'));
      };
      worker.addEventListener('statechange', look);
      look();
    });
  }

  // 指定した版を端末に保存し、有効にする。そろっていなければ例外にし、再読み込みはさせない
  async function apply(version) {
    const registration = await navigator.serviceWorker.getRegistration() || await register();
    const isSaved = () => caches.has(CACHE_PREFIX + version);
    if (!await isSaved()) await registration.update();
    const worker = registration.installing || registration.waiting;
    if (worker) await untilActivated(worker);
    if (!await isSaved()) throw new Error('新しい版がまだ配信されていません');
  }

  const register = () => navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });

  // 起動時に加え、アプリに戻ったときにも裏で更新を確認する。iPhoneでは再開しても起動扱いにならないため
  function watch() {
    register().catch((error) => console.error('オフライン対応を開始できませんでした', error));
    let checkedAt = Date.now();
    document.addEventListener('visibilitychange', async () => {
      if (document.visibilityState !== 'visible' || Date.now() - checkedAt < 10 * 60 * 1000) return;
      checkedAt = Date.now();
      try {
        await (await navigator.serviceWorker.getRegistration())?.update();
      } catch { /* 圏外など。次の機会に確認する */ }
    });
  }

  return { isNewer, check, apply, watch };
})();
