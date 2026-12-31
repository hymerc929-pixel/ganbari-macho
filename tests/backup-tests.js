'use strict';

// バックアップのテスト。tests.js の途中で、動画3本・メニュー1件がある状態から呼ばれる
async function testBackup() {
  const before = localStorage.getItem(KEY);
  const message = () => $('backup-message').textContent;
  const button = (text) => [...doc.querySelectorAll('#view button')].find((b) => b.textContent.startsWith(text));
  let confirms = [];
  let answer = true;
  win.confirm = (text) => { confirms.push(text); return answer; };
  const restore = async (content) => {
    confirms = [];
    $('backup-message').textContent = '';
    const files = new win.DataTransfer();
    files.items.add(new win.File([content], 'backup.json', { type: 'application/json' }));
    $('backup-file').files = files.files;
    $('backup-file').dispatchEvent(new win.Event('change'));
    await until('復元の結果', () => message());
  };

  win.location.hash = '#settings';
  await until('設定画面', () => $('title').textContent === '設定');
  check('設定では追加ボタンを出さない', $('add').hidden);

  // 共有シートでの書き出し
  let shared = null;
  const setShare = (canShare, share) => {
    Object.defineProperty(win.navigator, 'canShare', { value: canShare, configurable: true });
    Object.defineProperty(win.navigator, 'share', { value: share, configurable: true });
  };
  setShare(() => true, async (data) => { shared = data; });
  button('バックアップを書き出す').click();
  await until('書き出し', () => message());
  const text = await shared.files[0].text();
  const backup = JSON.parse(text);
  check('書き出しは共有シートにJSONファイルだけを渡す',
    [Object.keys(shared), shared.files.length, shared.files[0].type, /^ganbari-macho-backup-[\d-]+\.json$/.test(shared.files[0].name)],
    [['files'], 1, 'application/json', true]);
  check('動画・部位・お気に入り・メニューをすべて含む', backup.data, JSON.parse(before));

  $('backup-message').textContent = '前の表示';
  setShare(() => true, async () => { throw new win.DOMException('', 'AbortError'); });
  button('バックアップを書き出す').click();
  await until('共有の中止', () => message() !== '前の表示');
  check('共有を中止してもエラーにしない', message(), '');

  let downloaded = null;
  const anchor = win.HTMLAnchorElement.prototype;
  anchor.click = function () { downloaded = [this.download.endsWith('.json'), this.href.startsWith('blob:')]; };
  setShare(() => false, null);
  button('バックアップを書き出す').click();
  await until('ダウンロード', () => message());
  delete anchor.click;
  check('共有できない環境ではダウンロードする', downloaded, [true, true]);

  // 不正なファイル:確認画面も出さず、今のデータを変えない
  const broken = (change) => { const copy = JSON.parse(text); change(copy); return JSON.stringify(copy); };
  for (const [name, content] of [
    ['空のファイル', ''],
    ['途中で切れたファイル', text.slice(0, -40)],
    ['JSONのnull', 'null'],
    ['別のアプリのファイル', '{"videos":[],"menus":[]}'],
    ['新しい形式', broken((b) => { b.format = 2; })],
    ['データなし', broken((b) => { delete b.data; })],
    ['動画の一覧なし', broken((b) => { delete b.data.videos; })],
    ['動画IDが不正', broken((b) => { b.data.videos[0].id = '"><script>'; })],
    ['タイトルが文字でない', broken((b) => { b.data.videos[0].title = 1; })],
    ['知らない部位', broken((b) => { b.data.videos[0].parts = ['toString']; })],
    ['お気に入りが不正', broken((b) => { b.data.videos[0].favorite = 'yes'; })],
    ['動画の重複', broken((b) => { b.data.videos.push(b.data.videos[0]); })],
    ['存在しない動画を含むメニュー', broken((b) => { b.data.menus[0].videoIds.push('zzzzzzzzzzz'); })],
    ['大きすぎるファイル', ' '.repeat(5 * 1024 * 1024 + 1)],
  ]) {
    await restore(content);
    check('不正なファイルで変わらない:' + name,
      [localStorage.getItem(KEY) === before, confirms.length, message().includes('今のデータは変わっていません')], [true, 0, true]);
  }

  // 上書きの確認
  const other = broken((b) => { b.data.videos = [b.data.videos[0]]; b.data.menus = []; });
  answer = false;
  await restore(other);
  check('確認でキャンセルすると変わらない', [localStorage.getItem(KEY) === before, confirms.length], [true, 1]);
  check('確認画面に件数を表示', ['動画3本・メニュー1件', '動画1本・メニュー0件'].every((t) => confirms[0].includes(t)));

  answer = true;
  const storage = win.Storage.prototype;
  const original = storage.setItem;
  storage.setItem = () => { throw new Error('容量不足'); };
  await restore(other);
  storage.setItem = original;
  check('保存に失敗しても今のデータが残る',
    [localStorage.getItem(KEY) === before, message().includes('今のデータは変わっていません'), button('バックアップを書き出す').textContent.includes('動画3本')],
    [true, true, true]);

  await restore(other);
  check('確認後に置き換える', [saved().videos.length, saved().menus.length], [1, 0]);

  // データが空の状態(機種変更後)からの復元
  localStorage.removeItem(KEY);
  await open();
  win.confirm = (t) => { confirms.push(t); return true; };
  win.location.hash = '#settings';
  await until('設定画面', () => $('title').textContent === '設定');
  check('データがないときは書き出せない', button('バックアップを書き出す').disabled);
  await restore('\uFEFF' + text);
  check('空の状態には確認なしで復元し、元と完全に一致', [saved(), confirms.length], [JSON.parse(before), 0]);
  win.location.hash = '#videos';
  await until('動画一覧', () => $('title').textContent === '動画');
  check('復元した動画が一覧に出る', names('#view').length, 3);
}
