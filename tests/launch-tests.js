'use strict';

// 起動画面と、お気に入りの部分更新のテスト。動画3本・メニュー1件がある状態から呼ばれる
async function testLaunch() {
  const appBase = new URL('../app/', location.href);
  const splash = doc.querySelector('.splash');
  check('ブラウザで開いたときは起動画面を出さない', win.getComputedStyle(splash).display, 'none');
  check('起動画面は読み上げと保存データに関わらない', [splash.getAttribute('aria-hidden'), saved().videos.length], ['true', 3]);

  // iPhone標準の起動画像:指定した画面の大きさと画像の大きさが一致しないと表示されない
  const wrong = [];
  const links = [...doc.querySelectorAll('link[rel="apple-touch-startup-image"]')];
  for (const link of links) {
    const [width, height, ratio] = link.media.match(/\d+/g).map(Number);
    const bytes = await (await fetch(new URL(link.getAttribute('href'), appBase))).arrayBuffer();
    const view = new DataView(bytes);
    if (view.getUint32(16) !== width * ratio || view.getUint32(20) !== height * ratio) wrong.push(link.getAttribute('href'));
  }
  check('起動画像がすべてあり、大きさが指定と一致', [links.length, wrong], [24, []]);

  const before = localStorage.getItem(KEY);
  const rows = () => [...doc.querySelectorAll('#view .row')];
  const first = rows()[0];
  const star = first.querySelector('.star');
  const image = first.querySelector('.thumb');
  const wasOn = saved().videos[0].favorite;
  star.focus();
  star.click();
  check('星を押しても行とサムネイルを作り直さない',
    [rows()[0] === first, first.querySelector('.thumb') === image, doc.activeElement === star], [true, true, true]);
  check('星の表示と保存内容が一致', [star.getAttribute('aria-pressed'), saved().videos[0].favorite], [String(!wasOn), !wasOn]);

  // 作り直さない行から編集を開いても、最新の内容が使われる
  first.querySelector('[aria-label^="編集:"]').click();
  check('編集画面に最新のお気に入りが出る', $('favorite').checked, !wasOn);
  $('video-save').click();
  check('編集の保存でお気に入りが元に戻らない', saved().videos[0].favorite, !wasOn);

  if (!saved().videos[0].favorite) rows()[0].querySelector('.star').click();
  clickChip('view', 'お気に入り');
  const count = rows().length;
  rows()[0].querySelector('.star').click();
  check('お気に入りの一覧では、外した動画がすぐ消える', rows().length, count - 1);

  localStorage.setItem(KEY, before);
  await open();
}
