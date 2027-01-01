'use strict';

// アプリをiframeで開き、実際に操作して確かめる。保存先は ?test 専用のキー
const KEY = 'ganbari-macho-test:data';
const BROKEN = 'ganbari-macho-test:broken';
const frame = document.getElementById('app');
const ID1 = 'aaaaaaaaaa1';
const ID2 = 'bbbbbbbbbb2';
const ID3 = 'cccccccccc3';
let failed = 0;
let total = 0;
let win;
let doc;

function check(name, actual, expected = true) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  total++;
  if (!ok) failed++;
  const li = document.createElement('li');
  li.className = ok ? 'ok' : 'ng';
  li.textContent = (ok ? 'OK ' : 'NG ') + name + (ok ? '' : ` 結果=${JSON.stringify(actual)} 期待=${JSON.stringify(expected)}`);
  document.getElementById('results').append(li);
}

async function until(name, condition) {
  for (let i = 0; i < 100; i++) {
    if (condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
  throw new Error('待ち時間切れ:' + name);
}

function open(url = '../app/?test') {
  return new Promise((resolve) => {
    frame.onload = () => {
      win = frame.contentWindow;
      doc = frame.contentDocument;
      // YouTubeには通信せず、決まった応答を返す
      win.fetch = async (request) => {
        const id = new URL(new URL(request).searchParams.get('url')).searchParams.get('v');
        if (id === ID3) return new Response('', { status: 404 });
        return Response.json({ title: 'テスト<b>動画</b> ' + id });
      };
      win.confirm = () => true;
      resolve();
    };
    frame.src = url + (url.includes('?') ? '&' : '?') + 'n=' + Math.random();
  });
}

const $ = (id) => doc.getElementById(id);
const saved = () => JSON.parse(localStorage.getItem(KEY));
const names = (selector) => [...doc.querySelectorAll(selector + ' .name')].map((n) => n.textContent);
const clickLabel = (label) => doc.querySelector(`[aria-label^="${label}"]`).click();
const clickChip = (root, text) => [...$(root).querySelectorAll('.chip')].find((c) => c.textContent === text).click();

function type(id, value) {
  $(id).value = value;
  $(id).dispatchEvent(new win.Event('input', { bubbles: true }));
}

async function addVideo(id, part) {
  $('add').click();
  type('url', 'https://youtu.be/' + id + '?si=xyz');
  await until('タイトル取得', () => !$('video-message').textContent.includes('取得しています'));
  if (part) clickChip('part-choices', part);
  $('video-save').click();
}

// 表示中の画面で、動画に付いた2つの再生ボタンを確かめる
async function testPlayButtons(id) {
  const screen = $('title').textContent + '画面:';
  const before = localStorage.getItem(KEY);
  const rows = [...doc.querySelectorAll('#view .row')];
  const [app, web] = rows[0].querySelectorAll('.play a');
  check(screen + 'すべての動画に2つのボタンがある', rows.map((row) => [...row.querySelectorAll('.play a')].map((a) => a.textContent)),
    rows.map(() => ['アプリで開く', 'Webで開く']));
  check(screen + 'アプリとWebのリンク先', [app.href, app.target, web.href, web.target, web.rel],
    ['youtube://www.youtube.com/watch?v=' + id, '', 'https://www.youtube.com/watch?v=' + id + '&noapp=1', '_blank', 'noopener']);
  const look = (link) => {
    const style = win.getComputedStyle(link);
    const box = link.getBoundingClientRect();
    return [style.backgroundColor, style.borderTopColor, style.borderTopWidth, style.borderRadius, style.color, style.fontSize, style.fontWeight,
      Math.round(box.width), Math.round(box.height)];
  };
  check(screen + '2つのボタンは同じ大きさ・同じ見た目', look(app), look(web));
  check(screen + '塗りつぶさず、細い枠線で囲む',
    [look(app)[0] === win.getComputedStyle(doc.querySelector('.list')).backgroundColor, look(app)[2]], [true, '1px']);
  const mark = (link) => [link.querySelector('use').getAttribute('href'), win.getComputedStyle(link.querySelector('.icon')).color];
  check(screen + 'アイコンの絵柄と色で見分けられる', [mark(app)[0], mark(web)[0], mark(app)[1] !== mark(web)[1]], ['#i-play', '#i-web', true]);

  // 実際には移動させず、1回のタップでリンクがそのまま働くことを確かめる
  for (const link of [app, web]) {
    let active = false;
    doc.addEventListener('click', (event) => { active = !event.defaultPrevented; event.preventDefault(); }, { once: true });
    link.click();
    check(screen + link.textContent + 'は1回のタップで開き、確認を出さない', [active, !doc.querySelector('dialog[open]')], [true, true]);
  }

  const width = frame.style.width;
  for (const size of [320, 375, 430]) {
    frame.style.width = size + 'px';
    await until('幅の変更', () => Math.abs(win.innerWidth - size) <= 2);
    const [a, b] = [app, web].map((link) => link.getBoundingClientRect());
    check(screen + `幅${size}pxで横並び・44px以上・間隔8px以上・文字切れなし`, [
      a.top === b.top, a.height >= 44 && b.height >= 44, b.left - a.right >= 8,
      [app, web].every((link) => link.scrollWidth <= link.clientWidth && link.getClientRects().length === 1),
      doc.documentElement.scrollWidth <= win.innerWidth,
    ], [true, true, true, true, true]);
  }
  frame.style.width = width;
  check(screen + '保存データは変わらない', localStorage.getItem(KEY) === before);
}

async function run() {
  localStorage.removeItem(KEY);
  localStorage.removeItem(BROKEN);
  await open();

  const parse = Youtube.parseId;
  for (const [text, expected] of [
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://m.youtube.com/watch?app=desktop&v=dQw4w9WgXcQ&t=30s', 'dQw4w9WgXcQ'],
    ['https://youtu.be/dQw4w9WgXcQ?si=abc', 'dQw4w9WgXcQ'],
    ['https://youtube.com/shorts/dQw4w9WgXcQ?feature=share', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/live/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['youtu.be/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['おすすめ「https://youtu.be/dQw4w9WgXcQ」です', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/playlist?list=PL1234567890', null],
    ['https://www.youtube.com/@channel', null],
    ['https://notyoutube.com/watch?v=dQw4w9WgXcQ', null],
    ['https://youtu.be/short', null],
    ['', null],
  ]) check('URL解析:' + (text || '(空)'), parse(text), expected);

  check('最初は空の案内が出る', $('view').textContent.includes('動画がありません'));

  // iPhoneのキーボード表示を模して、シートの位置を確かめる
  const setView = (height, offsetTop) => {
    Object.defineProperty(win.visualViewport, 'height', { value: height, configurable: true });
    Object.defineProperty(win.visualViewport, 'offsetTop', { value: offsetTop, configurable: true });
    win.visualViewport.dispatchEvent(new win.Event('resize'));
  };
  const inside = (id, top, bottom) => {
    const box = $(id).getBoundingClientRect();
    return box.height > 0 && box.top >= top && box.bottom <= bottom;
  };
  const addButton = () => {
    const style = win.getComputedStyle($('add'));
    return [style.width, style.height, style.borderRadius, style.color, style.backgroundColor];
  };
  check('動画の追加ボタンは48pxの円形で、アイコンは白', addButton(), ['48px', '48px', '50%', 'rgb(255, 255, 255)', 'rgb(143, 98, 0)']);
  const circle = $('add').getBoundingClientRect();
  const plus = $('add').querySelector('.icon').getBoundingClientRect();
  check('アイコンが中央にある',
    [plus.left + plus.width / 2 - circle.left, plus.top + plus.height / 2 - circle.top].map(Math.round), [24, 24]);
  const hit = (x, y) => $('add').contains(doc.elementFromPoint(circle.left + x, circle.top + y));
  check('円の端までタップできる', [hit(24, 2), hit(46, 24), hit(24, 46), hit(2, 24)], [true, true, true, true]);
  $('add').click();
  check('追加画面を開いても入力欄に自動フォーカスしない', doc.activeElement.tagName !== 'INPUT');
  check('開いた直後からタイトルとURL欄が見える', [inside('video-heading', 0, 700), inside('url', 0, 700)], [true, true]);
  $('url').focus();
  setView(340, 0);
  check('キーボード表示時もタイトルとURL欄が見える', [inside('video-heading', 0, 340), inside('url', 0, 340)], [true, true]);
  $('video-title').focus();
  setView(260, 90);
  check('画面がずれてもシートが追従し、入力中の欄が見える',
    [inside('video-heading', 90, 350), inside('video-title', 90, 350)], [true, true]);
  $('video-sheet').scrollTop = 200;
  check('シート自体はスクロールせず、見出しが隠れない', $('video-sheet').scrollTop, 0);
  setView(700, 0);
  check('キーボードを閉じると元の大きさに戻る', Math.round($('video-sheet').getBoundingClientRect().bottom), 700);
  doc.querySelector('#video-sheet .sheet-body').scrollTop = 999;
  doc.querySelector('#video-sheet [data-close]').click();

  $('add').click();
  check('開き直すと先頭から表示する', doc.querySelector('#video-sheet .sheet-body').scrollTop, 0);
  check('URLがないと保存できない', $('video-save').disabled);
  type('url', 'https://example.com/');
  check('YouTube以外は案内を出す', $('video-message').textContent.includes('YouTubeの動画'));
  doc.querySelector('#video-sheet [data-close]').click();

  await addVideo(ID1, '腕');
  check('タイトルを自動で保存し、HTMLとして扱わない', names('#view'), ['テスト<b>動画</b> ' + ID1]);
  await addVideo(ID2);
  check('部位なしは「その他」', saved().videos[0].parts, ['other']);
  check('新しい順に並ぶ', saved().videos.map((v) => v.id), [ID2, ID1]);
  await testPlayButtons(ID2);

  $('add').click();
  type('url', 'https://www.youtube.com/watch?v=' + ID1);
  check('二重登録を防ぐ', [$('video-save').disabled, $('video-message').textContent], [true, 'この動画は登録済みです。']);
  type('url', 'https://youtu.be/' + ID3);
  await until('エラー表示', () => $('video-message').textContent.includes('見つかりません'));
  type('video-title', '手入力');
  check('取得に失敗しても手入力で保存できる', $('video-save').disabled, false);
  $('video-save').click();
  check('手入力のタイトル', saved().videos[0].title, '手入力');

  clickLabel('お気に入り:手入力');
  check('お気に入り登録', saved().videos[0].favorite);
  clickChip('view', 'お気に入り');
  check('お気に入りで絞り込み', names('#view'), ['手入力']);
  clickChip('view', '腕');
  check('部位で絞り込み', names('#view'), ['テスト<b>動画</b> ' + ID1]);

  clickLabel('編集:');
  type('video-title', '腕トレ');
  clickChip('part-choices', '胸');
  $('video-save').click();
  check('編集', [saved().videos[2].title, saved().videos[2].parts], ['腕トレ', ['arm', 'chest']]);

  win.location.hash = '#menus';
  await until('メニュー画面', () => $('title').textContent === 'メニュー');
  check('メニューの追加ボタンも同じ円形', addButton(), ['48px', '48px', '50%', 'rgb(255, 255, 255)', 'rgb(143, 98, 0)']);
  const menuCircle = $('add').getBoundingClientRect();
  check('追加ボタンの位置が動画画面と同じ', [menuCircle.left, menuCircle.top], [circle.left, circle.top]);
  $('add').click();
  check('メニュー作成でも自動フォーカスしない', doc.activeElement.tagName !== 'INPUT');
  doc.querySelector('#menu-form [type=submit]').click();
  check('名前なしのメニューは保存できない', $('menu-message').textContent, 'メニュー名を入力してください。');
  type('menu-name', '月曜');
  doc.querySelector('#menu-candidates button').click();
  doc.querySelector('#menu-candidates button').click();
  doc.querySelector('#menu-candidates button').click();
  clickLabel('上へ:腕トレ');
  clickLabel('外す:手入力');
  doc.querySelector('#menu-form [type=submit]').click();
  check('メニューの順番', saved().menus[0].videoIds, [ID1, ID2]);
  await until('メニュー詳細', () => $('title').textContent === '月曜');
  await testPlayButtons(ID1);
  check('メニュー詳細の表示', names('#view')[0], '腕トレ');

  await open();
  check('開き直してもデータが残る', names('#view').length, 3);
  await testBackup();
  await testUpdate();
  await testLaunch();
  clickLabel('編集:腕トレ');
  $('video-delete').click();
  check('動画の削除でメニューからも外れる', [saved().videos.length, saved().menus[0].videoIds], [2, [ID2]]);

  win.location.hash = '#menu/' + saved().menus[0].id;
  await until('メニュー詳細', () => $('title').textContent === '月曜');
  $('edit-menu').click();
  $('menu-delete').click();
  check('メニューの削除', [saved().menus.length, saved().videos.length], [0, 2]);

  localStorage.setItem(KEY, '{壊れたデータ');
  await open();
  check('壊れたデータは退避して起動する',
    [localStorage.getItem(BROKEN), $('view').textContent.includes('動画がありません')], ['{壊れたデータ', true]);

  // 公開用の入口とPWAの設定
  await open('../index.html');
  await until('入口からの移動', () => frame.contentWindow.location.pathname.endsWith('/app/'));
  check('ルートを開くとアプリに移動する', frame.contentWindow.location.href, new URL('../app/', location.href).href);
  const manifestUrl = new URL('../app/manifest.webmanifest', location.href);
  const manifest = await (await fetch(manifestUrl)).json();
  check('PWAの識別子を固定せず、開始場所をappにする',
    ['id' in manifest, new URL(manifest.start_url, manifestUrl).href], [false, new URL('../app/', location.href).href]);

  // 更新時は古い保存分だけを消し、同じドメインの他アプリの保存分は残す
  await caches.open('ganbari-macho-0.0.0');
  await caches.open('other-app-test');

  // オフライン対応:保存分に目印を入れ、サーバーではなく保存分が表示されるか確かめる
  const registration = await navigator.serviceWorker.register('../app/sw.js');
  const worker = registration.installing || registration.waiting || registration.active;
  await until('オフライン用の保存', () => worker.state === 'activated');
  const cacheName = (await caches.keys()).find((n) => n.startsWith('ganbari-macho-'));
  const cache = await caches.open(cacheName);
  check('アプリ本体を端末に保存', (await cache.keys()).length, 11);
  check('古い保存分だけを削除', [await caches.has('ganbari-macho-0.0.0'), await caches.has('other-app-test')], [false, true]);
  await caches.delete('other-app-test');
  const appUrl = new URL('../app/', location.href).href;
  await cache.put(appUrl, new Response('<p id="mark">offline</p>', { headers: { 'Content-Type': 'text/html' } }));
  await open('../app/?test');
  check('保存分から起動する', doc.getElementById('mark')?.textContent, 'offline');
  await registration.unregister();
  await caches.delete(cacheName);
}

run()
  .catch((error) => check('途中で停止:' + error.message, false))
  .finally(() => {
    localStorage.removeItem(KEY);
    localStorage.removeItem(BROKEN);
    document.getElementById('summary').textContent = failed ? `失敗 ${failed} / ${total}` : `すべて成功(${total}件)`;
  });
