'use strict';

// アプリ更新のテスト。動画3本・メニュー1件がある状態から呼ばれる
async function testUpdate() {
  const before = localStorage.getItem(KEY);
  const appBase = new URL('../app/', location.href);
  const sw = await (await fetch(new URL('sw.js', appBase))).text();
  const updateJs = await (await fetch(new URL('js/update.js', appBase))).text();
  const version = /VERSION = '([^']+)'/.exec(sw)[1];
  check('アプリとService Workerのバージョンが同じ', /APP_VERSION = '([^']+)'/.exec(updateJs)[1], version);

  // release.ps1 の実行忘れを見つける
  const wrong = [];
  for (const [, file, expected] of sw.matchAll(/^ {2}'([^']+)': '([^']*)',/gm)) {
    const body = await (await fetch(new URL(file, appBase))).arrayBuffer();
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', body));
    if ([...digest].map((n) => n.toString(16).padStart(2, '0')).join('') !== expected) wrong.push(file);
  }
  check('sw.jsのハッシュが全ファイルと一致', wrong, []);

  const message = () => $('update-message').textContent;
  const button = (text) => [...doc.querySelectorAll('#view button')].find((b) => b.textContent.startsWith(text));
  let request = null;
  const checkWith = async (reply) => {
    win.fetch = async (url, options) => { request = [url.split('?')[0], options.cache]; return reply(); };
    button('最新版を確認').click();
    await until('確認の終了', () => !button('最新版を確認').disabled);
  };
  const serve = (v) => () => new Response(`const VERSION = '${v}';`);
  const [major, minor, patch] = version.split('.').map(Number);

  win.location.hash = '#settings';
  await until('設定画面', () => $('title').textContent === '設定');
  check('現在のバージョンを表示', $('app-version').textContent, version);
  const versionRow = $('app-version').closest('li');
  check('現在のバージョンは押せない情報として表示', versionRow.querySelectorAll('button, a').length, 0);
  const border = win.getComputedStyle(button('最新版を確認'));
  check('最新版を確認は枠線付きのボタン', [border.borderTopStyle, border.borderTopWidth, button('最新版を確認').offsetHeight >= 44], ['solid', '1px', true]);
  check('確認前は更新ボタンを出さない', !button('アップデートする'));

  await checkWith(serve(version));
  check('同じ版なら最新と表示', [message(), !button('アップデートする')], ['最新バージョンです', true]);
  check('キャッシュを使わずに確認する', request, ['sw.js', 'no-store']);
  await checkWith(serve('0.0.9'));
  check('配信側が古くても、古い版への更新をすすめない', [message(), !button('アップデートする')], ['最新バージョンです', true]);

  for (const [name, reply] of [
    ['圏外', () => { throw new TypeError('Failed to fetch'); }],
    ['サーバーのエラー', () => new Response('', { status: 503 })],
    ['想定外の内容', () => new Response('<html>')],
  ]) {
    await checkWith(reply);
    check('確認の失敗を知らせる:' + name, [message().startsWith('最新版を確認できませんでした'), !button('アップデートする')], [true, true]);
  }

  // 桁が増えても数値として比べる(0.4.10 は 0.4.9 より新しい)
  const next = `${major}.${minor}.${patch + 10}`;
  await checkWith(serve(next));
  check('新しい版があれば更新ボタンを出す', [message().includes(next), !!button('アップデートする')], [true, true]);

  // 更新に失敗したとき:再読み込みせず、今の版のまま使える
  Object.defineProperty(win.navigator, 'serviceWorker', {
    value: { getRegistration: async () => ({ update: async () => { throw new Error('通信エラー'); } }) }, configurable: true,
  });
  win.stillSamePage = true;
  button('アップデートする').click();
  await until('更新の失敗', () => message().startsWith('アップデートできませんでした'));
  check('更新に失敗しても再読み込みせず、やり直せる', [win.stillSamePage, button('アップデートする').disabled], [true, false]);
  check('更新の操作で保存データは変わらない', localStorage.getItem(KEY) === before);

  await open();
}
