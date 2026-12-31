'use strict';

// YouTubeのURL解析、タイトル取得、再生用URL
const Youtube = {
  // 文字列の中から最初のYouTube動画を探し、動画IDを返す。なければ null
  parseId(text) {
    for (const found of String(text).match(/(?:https?:\/\/)?[\w.-]+\/\S+/gi) || []) {
      let url;
      try {
        url = new URL(/^https?:/i.test(found) ? found : 'https://' + found);
      } catch {
        continue;
      }
      const host = url.hostname;
      const path = url.pathname.split('/');
      let id = null;
      if (host === 'youtu.be') {
        id = path[1];
      } else if (/(^|\.)youtube(-nocookie)?\.com$/.test(host)) {
        id = ['shorts', 'live', 'embed'].includes(path[1]) ? path[2] : url.searchParams.get('v');
      }
      const match = /^([\w-]{11})(?![\w-])/.exec(id || '');
      if (match) return match[1];
    }
    return null;
  },

  webUrl: (id) => `https://www.youtube.com/watch?v=${id}`,
  // YouTubeアプリの起動を試みるURL。アプリがなければiOSがエラーを表示する
  appUrl: (id) => `youtube://www.youtube.com/watch?v=${id}`,
  // noapp を付けたURLは、YouTube側の設定でアプリの対象から外されている
  browserUrl: (id) => `https://www.youtube.com/watch?v=${id}&noapp=1`,
  thumbUrl: (id) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,

  // タイトルを返す。失敗時は例外。動画が存在しないときは error.notFound が true
  async fetchTitle(id) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 6000);
    try {
      const response = await fetch(
        'https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(Youtube.webUrl(id)),
        { signal: abort.signal, credentials: 'omit' }
      );
      if (!response.ok) {
        const error = new Error('oEmbed ' + response.status);
        error.notFound = response.status === 400 || response.status === 404;
        throw error;
      }
      return String((await response.json()).title || '');
    } finally {
      clearTimeout(timer);
    }
  },
};
