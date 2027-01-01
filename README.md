# 頑張りマッチョ

YouTubeの筋トレ動画を保存し、検索せずに再生できるiPhone向けアプリ(PWA)。アカウント登録は不要で、データは端末内だけに保存し、必要なときにファイルへ書き出してバックアップできる。

現在のバージョン:0.6.0([変更履歴](CHANGELOG.md))

## 資料

- [要件定義書](docs/要件定義書.md)
- [設計書](docs/設計書.md)
- [利用マニュアル](docs/利用マニュアル.md)

## PCで動かす

追加のインストールは不要。PowerShellで次を実行する。

```powershell
powershell -ExecutionPolicy Bypass -File tools\serve.ps1
```

- アプリ:http://localhost:8080/app/
- 自動テスト:http://localhost:8080/tests/ (開くと実行され、結果が表示される)

終了は `Ctrl + C`。このサーバーには、同じPCからしか接続できない。

## iPhoneで使う

GitHub Pagesで公開し、iPhoneのSafariで開いてホーム画面に追加する。

1. GitHubのリポジトリ `ganbari-macho` で「Add file」→「Upload files」を開き、このフォルダの**中身**をすべてドラッグして「Commit changes」を押す
2. 「Settings」→「Pages」で「Deploy from a branch」、`main`、`/ (root)` を選んで保存する
3. `https://<ユーザー名>.github.io/ganbari-macho/app/` を開く(末尾の `app/` を省いても自動で移動する)

無料プランではリポジトリをPublicにする必要があり、`docs` を含む全ファイルを誰でも見られる。登録した動画のデータは含まれない。

公開先のアドレスを後から変えると登録データが自動では引き継がれない(バックアップから復元はできる)ため、最初に決めたアドレスを使い続ける。

## 変更するとき

1. `app` のファイルを直す
2. 新しい番号を付けて、次を実行する(バージョンとファイルの照合値をまとめて書き換える)

   ```powershell
   powershell -ExecutionPolicy Bypass -File tools\release.ps1 -Version 0.4.1
   ```

   この後に `app` のファイルを直したら、もう一度実行する。忘れると利用者の端末が更新されない(自動テストで見つけられる)
3. 自動テストを実行する
4. `CHANGELOG.md` と、関係する `docs` の資料を更新する
5. 変更したファイルをGitHubにアップロードする。`app` の中身は必ず全部まとめて送る
