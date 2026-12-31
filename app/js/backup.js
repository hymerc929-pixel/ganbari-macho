'use strict';

// バックアップの書き出しと、読み込んだ内容の検証
const Backup = (() => {
  const APP = 'ganbari-macho';
  const FORMAT = 1;
  const MAX_SIZE = 5 * 1024 * 1024;

  function createFile() {
    const now = new Date();
    const two = (n) => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}`;
    const content = { app: APP, format: FORMAT, exportedAt: now.toISOString(), data: Store.snapshot() };
    return new File([JSON.stringify(content, null, 2)], `ganbari-macho-backup-${stamp}.json`, { type: 'application/json' });
  }

  // 共有シートを開く。使えない環境ではダウンロードする。中止されたら false
  async function save(file) {
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return true;
      } catch (error) {
        if (error.name === 'AbortError') return false;
        console.error('共有できないためダウンロードします', error);
      }
    }
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return true;
  }

  // 1か所でもおかしければ例外にし、一部だけを復元することはしない
  async function read(file) {
    if (file.size > MAX_SIZE) throw new Error('ファイルが大きすぎます。バックアップのファイルか確認してください。');
    let content;
    try {
      content = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
    } catch {
      throw new Error('ファイルを読み取れません。壊れているか、バックアップのファイルではありません。');
    }
    if (content?.app !== APP) throw new Error('頑張りマッチョのバックアップではありません。');
    if (content.format !== FORMAT || content.data?.version !== 1) {
      throw new Error('このバージョンのアプリでは復元できない形式です。アプリを最新にしてください。');
    }
    const data = clean(content.data);
    if (!data) throw new Error('バックアップの内容が壊れているため、復元できません。');
    return { data, exportedAt: new Date(content.exportedAt) };
  }

  // 正しい項目だけを取り出して返す。不正な内容があれば null
  function clean({ videos, menus }) {
    if (!Array.isArray(videos) || !Array.isArray(menus)) return null;
    const isText = (value) => typeof value === 'string' && value.trim() !== '' && value.length <= 1000;
    const isUnique = (list) => new Set(list).size === list.length;

    const videosOk = videos.every((v) => v
      && typeof v.id === 'string' && /^[\w-]{11}$/.test(v.id)
      && isText(v.title)
      && Array.isArray(v.parts) && v.parts.length > 0 && isUnique(v.parts)
      && v.parts.every((p) => typeof p === 'string' && Object.hasOwn(PARTS, p))
      && typeof v.favorite === 'boolean'
      && Number.isFinite(v.createdAt));
    if (!videosOk || !isUnique(videos.map((v) => v.id))) return null;

    const ids = new Set(videos.map((v) => v.id));
    const menusOk = menus.every((m) => m
      && typeof m.id === 'string' && /^[\w-]{1,64}$/.test(m.id)
      && isText(m.name)
      && Array.isArray(m.videoIds) && isUnique(m.videoIds) && m.videoIds.every((id) => ids.has(id))
      && Number.isFinite(m.createdAt));
    if (!menusOk || !isUnique(menus.map((m) => m.id))) return null;

    return {
      version: 1,
      videos: videos.map(({ id, title, parts, favorite, createdAt }) => ({ id, title, parts, favorite, createdAt })),
      menus: menus.map(({ id, name, videoIds, createdAt }) => ({ id, name, videoIds, createdAt })),
    };
  }

  return { createFile, save, read };
})();
