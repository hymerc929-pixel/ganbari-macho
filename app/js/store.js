'use strict';

const PARTS = {
  arm: '腕', shoulder: '肩', chest: '胸', back: '背中', leg: '脚',
  hip: 'お尻', abs: '腹筋', full: '全身', other: 'その他',
};

// データの読み書き(端末内のlocalStorage)
const Store = (() => {
  // ?test 付きで開いたときは別のキーを使い、本番のデータに触れない
  const prefix = new URLSearchParams(location.search).has('test') ? 'ganbari-macho-test:' : 'ganbari-macho:';
  const KEY = prefix + 'data';
  const empty = () => ({ version: 1, videos: [], menus: [] });
  let data = load();

  function load() {
    let raw = null;
    try {
      raw = localStorage.getItem(KEY);
      if (raw === null) return empty();
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed.videos) || !Array.isArray(parsed.menus)) throw new Error('形式が違います');
      return parsed;
    } catch (error) {
      console.error('保存データを読めませんでした', error);
      // 読めないデータは上書きで失わないよう退避する
      try {
        if (raw !== null) localStorage.setItem(prefix + 'broken', raw);
      } catch { /* 退避できなくても起動は続ける */ }
      return empty();
    }
  }

  // 保存に成功したときだけ画面側のデータも切り替える。失敗時は例外
  function update(change) {
    const next = JSON.parse(JSON.stringify(data));
    change(next);
    localStorage.setItem(KEY, JSON.stringify(next));
    data = next;
  }

  const normalizeParts = (parts) => (parts.length ? parts : ['other']);

  return {
    KEY,
    reload() { data = load(); },
    videos: () => data.videos,
    menus: () => data.menus,
    video: (id) => data.videos.find((v) => v.id === id),
    menu: (id) => data.menus.find((m) => m.id === id),
    snapshot: () => JSON.parse(JSON.stringify(data)),
    // 全データを置き換える。検証済みの内容だけを渡すこと
    replace(next) {
      update((d) => Object.assign(d, { version: next.version, videos: next.videos, menus: next.menus }));
    },

    addVideo({ id, title, parts, favorite }) {
      if (Store.video(id)) throw new Error('登録済みの動画です');
      update((d) => d.videos.unshift({ id, title, parts: normalizeParts(parts), favorite, createdAt: Date.now() }));
    },
    updateVideo(id, { title, parts, favorite }) {
      update((d) => Object.assign(d.videos.find((v) => v.id === id), { title, parts: normalizeParts(parts), favorite }));
    },
    toggleFavorite(id) {
      update((d) => {
        const video = d.videos.find((v) => v.id === id);
        video.favorite = !video.favorite;
      });
    },
    removeVideo(id) {
      update((d) => {
        d.videos = d.videos.filter((v) => v.id !== id);
        for (const menu of d.menus) menu.videoIds = menu.videoIds.filter((v) => v !== id);
      });
    },

    // idがなければ新規作成。メニューのidを返す
    saveMenu({ id, name, videoIds }) {
      const menuId = id || 'm-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      update((d) => {
        const menu = d.menus.find((m) => m.id === menuId);
        if (menu) Object.assign(menu, { name, videoIds });
        else d.menus.unshift({ id: menuId, name, videoIds, createdAt: Date.now() });
      });
      return menuId;
    },
    removeMenu(id) {
      update((d) => { d.menus = d.menus.filter((m) => m.id !== id); });
    },
  };
})();
