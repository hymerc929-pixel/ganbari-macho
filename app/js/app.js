'use strict';

const $ = (id) => document.getElementById(id);

let filter = 'all'; // 動画一覧の絞り込み:'all' | 'favorite' | 部位のキー

/* ---------- 部品 ---------- */

// 要素を作る。文字は必ずテキストとして入れる(HTMLとして解釈させない)
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key in node) node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const use = document.createElementNS(ns, 'use');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', '#i-' + name);
  svg.append(use);
  return svg;
}

function iconButton(name, label, onclick, className = '') {
  return el('button', { type: 'button', className: 'icon-button ' + className, 'aria-label': label, onclick }, icon(name));
}

function thumbImage(id) {
  const img = el('img', { alt: '', loading: 'lazy', decoding: 'async' });
  img.onerror = () => img.remove();
  img.src = Youtube.thumbUrl(id);
  return img;
}

function videoSummary(video) {
  return [
    el('span', { className: 'thumb' }, thumbImage(video.id)),
    el('span', { className: 'text' },
      el('span', { className: 'name' }, video.title),
      el('span', { className: 'sub' }, video.parts.map((p) => PARTS[p]).filter(Boolean).join('・'))),
  ];
}

// タップすると再生方法の選択を開く
function playButton(video) {
  return el('button', {
    type: 'button', className: 'row-main', 'aria-haspopup': 'dialog', onclick: () => openPlaySheet(video),
  }, ...videoSummary(video));
}

let toastTimer;
function toast(...content) {
  $('toast').replaceChildren(...content);
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 6000);
}

const matches = (video, key) =>
  key === 'all' || (key === 'favorite' ? video.favorite : video.parts.includes(key));

// 絞り込みボタン。動画がある部位だけ並べる
function filterChips(current, onSelect) {
  const keys = ['all', 'favorite', ...Object.keys(PARTS).filter((p) => Store.videos().some((v) => v.parts.includes(p)))];
  return keys.map((key) => el('button', {
    type: 'button', className: 'chip', 'aria-pressed': String(key === current), onclick: () => onSelect(key),
  }, key === 'all' ? 'すべて' : key === 'favorite' ? 'お気に入り' : PARTS[key]));
}

const emptyNote = (title, text) =>
  el('div', { className: 'empty' }, el('p', { className: 'empty-title' }, title), el('p', {}, text));

// 保存処理を実行し、失敗したら知らせる
function trySave(action, showError) {
  try {
    action();
    return true;
  } catch (error) {
    console.error(error);
    showError('保存できませんでした。iPhoneの空き容量やSafariの設定を確認してください。');
    return false;
  }
}

/* ---------- 画面 ---------- */

function render() {
  const [screen, id] = location.hash.slice(1).split('/');
  const menu = screen === 'menu' ? Store.menu(id) : null;
  const inMenus = screen === 'menus' || screen === 'menu';
  const inSettings = screen === 'settings';

  $('back').hidden = !menu;
  $('edit-menu').hidden = !menu;
  $('add').hidden = !!menu || inSettings;
  $('add').setAttribute('aria-label', inMenus ? 'メニューを作成' : '動画を追加');
  $('title').textContent = menu ? menu.name : inSettings ? '設定' : inMenus ? 'メニュー' : '動画';
  $('tab-videos').toggleAttribute('aria-current', !inMenus && !inSettings);
  $('tab-menus').toggleAttribute('aria-current', inMenus);
  $('tab-settings').toggleAttribute('aria-current', inSettings);

  $('view').replaceChildren(...(menu ? menuDetail(menu) : inSettings ? settings() : inMenus ? menuList() : videoList()));
}

function videoList() {
  const videos = Store.videos();
  if (!videos.length) return [emptyNote('動画がありません', '右上の「+」から、YouTubeのURLを登録できます。')];
  if (filter !== 'favorite' && !videos.some((v) => matches(v, filter))) filter = 'all';

  const scrollLeft = $('view').querySelector('.chips')?.scrollLeft || 0;
  const chips = el('div', { className: 'chips' }, ...filterChips(filter, (key) => { filter = key; render(); }));
  requestAnimationFrame(() => { chips.scrollLeft = scrollLeft; });

  const shown = videos.filter((v) => matches(v, filter));
  if (!shown.length) return [chips, emptyNote('お気に入りはまだありません', '動画の星をタップすると、ここに表示されます。')];
  return [chips, el('ul', { className: 'list' }, ...shown.map(videoRow))];
}

function videoRow(video) {
  const star = iconButton('star', 'お気に入り:' + video.title, () => {
    if (!trySave(() => Store.toggleFavorite(video.id), toast)) return;
    render();
    $('view').querySelector(`[data-star="${video.id}"]`)?.focus({ preventScroll: true });
  }, 'star');
  star.setAttribute('aria-pressed', String(video.favorite));
  star.dataset.star = video.id;
  return el('li', { className: 'row' }, playButton(video),
    el('span', { className: 'row-tools' }, star,
      iconButton('more', '編集:' + video.title, () => openVideoSheet(video))));
}

function menuList() {
  const menus = Store.menus();
  if (!menus.length) return [emptyNote('メニューがありません', '右上の「+」から、動画を組み合わせたメニューを作れます。')];
  return [el('ul', { className: 'list' }, ...menus.map((menu) => el('li', { className: 'row' },
    el('a', { className: 'row-main menu-row', href: '#menu/' + menu.id },
      el('span', { className: 'text' },
        el('span', { className: 'name' }, menu.name),
        el('span', { className: 'sub' }, `${menu.videoIds.length}本`)),
      icon('next')))))];
}

function menuDetail(menu) {
  const videos = menu.videoIds.map(Store.video).filter(Boolean);
  if (!videos.length) return [emptyNote('動画が入っていません', '右上の「編集」から追加できます。')];
  return [el('ol', { className: 'list numbered' }, ...videos.map((v) => el('li', { className: 'row' }, playButton(v))))];
}

/* ---------- 設定(バックアップ) ---------- */

let backupMessage = '';

const countText = ({ videos, menus }) => `動画${videos.length}本・メニュー${menus.length}件`;

function showBackupMessage(text) {
  backupMessage = text;
  if (location.hash === '#settings') render();
}

function settings() {
  const row = (name, sub, onclick, disabled = false) => el('li', { className: 'row' },
    el('button', { type: 'button', className: 'row-main menu-row', onclick, disabled },
      el('span', { className: 'text' }, el('span', { className: 'name' }, name), el('span', { className: 'sub' }, sub))));
  const now = Store.snapshot();
  const isEmpty = !now.videos.length && !now.menus.length;
  return [
    el('h2', { className: 'section' }, 'バックアップ'),
    el('ul', { className: 'list' },
      row('バックアップを書き出す', isEmpty ? '保存する動画がまだありません' : countText(now), exportBackup, isEmpty),
      row('バックアップから復元', '書き出したファイルを選びます', () => $('backup-file').click())),
    el('p', { id: 'backup-message', className: 'message', role: 'status' }, backupMessage),
    el('p', { className: 'help' }, '共有の画面で「"ファイル"に保存」を選ぶと、iCloud DriveやiPhoneの中に保存できます。機種変更やアプリの削除に備えるときは、iCloud Driveがおすすめです。'),
    el('h2', { className: 'section' }, 'アプリの更新'),
    el('ul', { className: 'list' },
      el('li', { className: 'row' }, el('div', { className: 'row-main menu-row' },
        el('span', { className: 'text name' }, '現在のバージョン'), el('span', { id: 'app-version' }, APP_VERSION))),
      ...(update.latest
        ? [row('アップデートする', `バージョン${update.latest}にします。登録した内容は消えません`, applyUpdate, update.busy)] : []),
      row('最新版を確認', '通信が必要です', checkUpdate, update.busy)),
    el('p', { id: 'update-message', className: 'message', role: 'status' }, update.message),
  ];
}

const update = { busy: false, latest: null, message: '' };

function showUpdate(changes) {
  Object.assign(update, changes);
  if (location.hash === '#settings') render();
}

async function checkUpdate() {
  showUpdate({ busy: true, latest: null, message: '確認しています…' });
  try {
    const latest = await Updater.check();
    showUpdate({ busy: false, latest, message: latest ? `新しいバージョン${latest}があります。` : '最新バージョンです' });
  } catch (error) {
    console.error(error);
    showUpdate({ busy: false, message: '最新版を確認できませんでした。通信状態を確認して、もう一度お試しください。' });
  }
}

// 再読み込みは、利用者がボタンを押し、新しい版がそろったときの1回だけ
const UPDATING = 'ganbari-macho:updating';

async function applyUpdate() {
  showUpdate({ busy: true, message: 'アップデートしています…' });
  try {
    await Updater.apply(update.latest);
    sessionStorage.setItem(UPDATING, update.latest);
    location.reload();
  } catch (error) {
    console.error(error);
    showUpdate({ busy: false, message: 'アップデートできませんでした。今のバージョンのまま使えます。数分後に、もう一度お試しください。' });
  }
}

// 再読み込みの後に結果を知らせる。失敗していても自動ではやり直さない
function reportUpdate() {
  const target = sessionStorage.getItem(UPDATING);
  if (!target) return;
  sessionStorage.removeItem(UPDATING);
  update.message = Updater.isNewer(target, APP_VERSION)
    ? '新しいバージョンに切り替わりませんでした。アプリを完全に終了して、開き直してください。'
    : `バージョン${APP_VERSION}にアップデートしました。`;
}

async function exportBackup() {
  try {
    showBackupMessage(await Backup.save(Backup.createFile()) ? 'バックアップを書き出しました。' : '');
  } catch (error) {
    console.error(error);
    showBackupMessage('書き出せませんでした。もう一度お試しください。');
  }
}

$('backup-file').addEventListener('change', async () => {
  const file = $('backup-file').files[0];
  if (!file) return;
  try {
    const { data, exportedAt } = await Backup.read(file);
    const now = Store.snapshot();
    const date = Number.isNaN(exportedAt.getTime()) ? '' : `(${exportedAt.toLocaleString('ja-JP', { dateStyle: 'medium', timeStyle: 'short' })})`;
    const hasData = now.videos.length || now.menus.length;
    if (hasData && !confirm(`今のデータをすべて置き換えます。元には戻せません。\n\n今のデータ:${countText(now)}\nバックアップ:${countText(data)}${date}\n\n復元しますか?`)) {
      showBackupMessage('復元を中止しました。データは変わっていません。');
      return;
    }
    const restored = trySave(() => Store.replace(data), () => {
      showBackupMessage('保存できなかったため、復元を中止しました。今のデータは変わっていません。');
    });
    if (!restored) return;
    filter = 'all';
    showBackupMessage(`復元しました。${countText(data)}`);
  } catch (error) {
    console.error(error);
    showBackupMessage(error.message + ' 今のデータは変わっていません。');
  } finally {
    $('backup-file').value = ''; // 同じファイルをもう一度選べるようにする
  }
});

/* ---------- シート共通 ---------- */

// 入力欄には自動でフォーカスしない。iOSではキーボードが開き、画面全体がずれるため
function openSheet(name) {
  const sheet = $(name + '-sheet');
  fitSheet();
  sheet.showModal();
  sheet.querySelector('.sheet-body').scrollTop = 0;
  $(name + '-heading').focus({ preventScroll: true });
}

// キーボードを除いた「見えている範囲」にシートを合わせる(iOSではCSSだけでは縮まない)
function fitSheet() {
  const view = window.visualViewport;
  if (!view || view.scale > 1.01) return; // 指で拡大しているときは動かさない
  const style = document.documentElement.style;
  style.setProperty('--view-top', Math.max(0, view.offsetTop) + 'px');
  style.setProperty('--view-height', view.height + 'px');

  // 入力中の欄がシートの外に出たら、シートの中だけをスクロールして見せる
  const input = document.activeElement;
  const body = input?.matches('input[type=text]') && input.closest('.sheet-body');
  if (!body) return;
  const field = input.getBoundingClientRect();
  const area = body.getBoundingClientRect();
  if (field.bottom > area.bottom - 16) body.scrollTop += field.bottom - area.bottom + 16;
  else if (field.top < area.top + 32) body.scrollTop -= area.top + 32 - field.top;
}
window.visualViewport?.addEventListener('resize', fitSheet);
window.visualViewport?.addEventListener('scroll', fitSheet);

/* ---------- 再生方法の選択 ---------- */

// 選択肢は通常のリンクにする。スクリプトから開くと、iOSに止められることがあるため
let playOpenedAt = 0;

function openPlaySheet(video) {
  $('play-title').textContent = video.title;
  $('play-app').href = Youtube.appUrl(video.id);
  $('play-browser').href = Youtube.browserUrl(video.id);
  $('play-sheet').showModal();
  $('play-heading').focus({ preventScroll: true });
  playOpenedAt = performance.now();
}

// 動画を素早く2回タップしたとき、2回目が選択肢に当たるのを防ぐ
$('play-sheet').addEventListener('click', (event) => {
  if (performance.now() - playOpenedAt > 350) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}, true);
// 選んだとき、または外側をタップしたときに閉じる
$('play-sheet').addEventListener('click', (event) => {
  if (event.target === $('play-sheet') || event.target.closest('a')) $('play-sheet').close();
});

/* ---------- 動画シート ---------- */

let videoDraft; // { id, editing, loading, duplicate, titleTouched }

function openVideoSheet(video) {
  videoDraft = { id: video?.id || null, editing: !!video, loading: false, duplicate: false, titleTouched: !!video };
  $('video-heading').textContent = video ? '動画を編集' : '動画を追加';
  $('url-field').hidden = !!video;
  $('url').value = '';
  $('video-title').value = video?.title || '';
  $('favorite').checked = !!video?.favorite;
  $('video-delete').hidden = !video;
  $('video-message').textContent = '';
  $('part-choices').replaceChildren(...Object.entries(PARTS).map(([key, label]) =>
    el('label', { className: 'chip' },
      el('input', { type: 'checkbox', name: 'part', value: key, checked: !!video?.parts.includes(key) }), label)));
  showPreview();
  openSheet('video');
}

function showPreview() {
  const { id, loading, duplicate } = videoDraft;
  $('preview').hidden = !id;
  if ($('preview').dataset.id !== (id || '')) {
    $('preview').dataset.id = id || '';
    $('preview').replaceChildren(...(id ? [thumbImage(id)] : []));
  }
  $('video-save').disabled = !id || duplicate || (loading && !$('video-title').value.trim());
}

$('url').addEventListener('input', async () => {
  const draft = videoDraft;
  const id = Youtube.parseId($('url').value);
  if (id && id === draft.id) return;
  Object.assign(draft, { id, loading: false, duplicate: !!(id && Store.video(id)) });
  if (!draft.titleTouched) $('video-title').value = '';

  const message = (text) => { $('video-message').textContent = text; };
  if (!id) {
    message($('url').value.trim() ? 'YouTubeの動画のURLを貼り付けてください。' : '');
  } else if (draft.duplicate) {
    message('この動画は登録済みです。');
  } else {
    draft.loading = true;
    message('タイトルを取得しています…');
  }
  showPreview();
  if (!draft.loading) return;

  let title = '';
  let result = '';
  try {
    title = await Youtube.fetchTitle(id);
  } catch (error) {
    result = error.notFound
      ? '動画が見つかりません。URLを確認してください。'
      : 'タイトルを取得できませんでした。手で入力してください。';
  }
  // 待っている間にURLが変わった、またはシートを開き直したときは捨てる
  if (videoDraft !== draft || draft.id !== id) return;
  draft.loading = false;
  if (title && !draft.titleTouched) $('video-title').value = title;
  message(result);
  showPreview();
});

$('video-title').addEventListener('input', () => {
  videoDraft.titleTouched = $('video-title').value !== '';
  showPreview();
});

$('video-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if ($('video-save').disabled) return;
  const { id, editing } = videoDraft;
  const values = {
    title: $('video-title').value.trim() || 'タイトルなし',
    parts: [...$('part-choices').querySelectorAll('input:checked')].map((input) => input.value),
    favorite: $('favorite').checked,
  };
  const saved = trySave(
    () => (editing ? Store.updateVideo(id, values) : Store.addVideo({ id, ...values })),
    (text) => { $('video-message').textContent = text; });
  if (!saved) return;
  // 端末の空きが減ったときに自動で消されにくくする
  if (!editing) navigator.storage?.persist?.().catch(() => {});
  // 追加した動画が絞り込みで隠れないようにする
  if (!editing && !matches(Store.video(id), filter)) filter = 'all';
  $('video-sheet').close();
  render();
});

$('video-delete').addEventListener('click', () => {
  if (!confirm('この動画を削除しますか?\nメニューからも外れます。')) return;
  if (!trySave(() => Store.removeVideo(videoDraft.id), (text) => { $('video-message').textContent = text; })) return;
  $('video-sheet').close();
  render();
});

/* ---------- メニューシート ---------- */

let menuDraft; // { id, videoIds, filter }

function openMenuSheet(menu) {
  menuDraft = { id: menu?.id || null, videoIds: [...(menu?.videoIds || [])], filter: 'all' };
  $('menu-heading').textContent = menu ? 'メニューを編集' : 'メニューを作成';
  $('menu-name').value = menu?.name || '';
  $('menu-message').textContent = '';
  $('menu-delete').hidden = !menu;
  renderMenuDraft();
  openSheet('menu');
}

function renderMenuDraft() {
  const ids = menuDraft.videoIds;
  const move = (from, to) => {
    ids.splice(to, 0, ...ids.splice(from, 1));
    renderMenuDraft();
  };

  $('menu-chosen').replaceChildren(...(ids.length ? ids.map((id, i) => {
    const video = Store.video(id);
    const up = iconButton('up', '上へ:' + video.title, () => move(i, i - 1));
    const down = iconButton('down', '下へ:' + video.title, () => move(i, i + 1));
    up.disabled = i === 0;
    down.disabled = i === ids.length - 1;
    return el('li', { className: 'row compact' },
      el('span', { className: 'row-main' }, ...videoSummary(video)),
      up, down,
      iconButton('remove', '外す:' + video.title, () => { ids.splice(i, 1); renderMenuDraft(); }));
  }) : [el('li', { className: 'note' }, '下の一覧から動画をタップして追加します。')]));

  $('menu-filter').replaceChildren(...filterChips(menuDraft.filter, (key) => { menuDraft.filter = key; renderMenuDraft(); }));

  const candidates = Store.videos().filter((v) => !ids.includes(v.id) && matches(v, menuDraft.filter));
  $('menu-candidates').replaceChildren(...(candidates.length ? candidates.map((video) =>
    el('li', { className: 'row compact' },
      el('button', { type: 'button', className: 'row-main', onclick: () => { ids.push(video.id); renderMenuDraft(); } },
        ...videoSummary(video), icon('plus')))) : [el('li', { className: 'note' }, '追加できる動画がありません。')]));
}

$('menu-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const showError = (text) => { $('menu-message').textContent = text; };
  const name = $('menu-name').value.trim();
  if (!name) {
    showError('メニュー名を入力してください。');
    $('menu-name').focus();
    return;
  }
  let id;
  if (!trySave(() => { id = Store.saveMenu({ id: menuDraft.id, name, videoIds: menuDraft.videoIds }); }, showError)) return;
  $('menu-sheet').close();
  if (menuDraft.id) render();
  else location.hash = '#menu/' + id;
});

$('menu-delete').addEventListener('click', () => {
  if (!confirm('このメニューを削除しますか?\n動画は削除されません。')) return;
  if (!trySave(() => Store.removeMenu(menuDraft.id), (text) => { $('menu-message').textContent = text; })) return;
  $('menu-sheet').close();
  location.replace('#menus');
});

/* ---------- 起動 ---------- */

$('add').addEventListener('click', () => {
  if (location.hash.startsWith('#menu')) openMenuSheet();
  else openVideoSheet();
});
$('edit-menu').addEventListener('click', () => openMenuSheet(Store.menu(location.hash.split('/')[1])));
for (const button of document.querySelectorAll('[data-close]')) {
  button.addEventListener('click', () => button.closest('dialog').close());
}
window.addEventListener('hashchange', () => {
  backupMessage = '';
  if (!update.busy) update.message = '';
  render();
  window.scrollTo(0, 0);
});
// 別の画面で変更されたら読み直す
window.addEventListener('storage', (event) => {
  if (event.key !== Store.KEY) return;
  Store.reload();
  if (!document.querySelector('dialog[open]')) render();
});

reportUpdate();
render();

// PCでの開発中は古いファイルが残らないよう、localhostでは登録しない
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  Updater.watch();
}
