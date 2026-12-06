# 語彙トレ — 第二外国語 語彙強化PWA

日本語話者向けの、第二外国語(中国語・タイ語・ロシア語)の語彙を間隔反復(SRS)で強化するインストール可能なWebアプリ(PWA)です。静的ホスティングで動き、ログインと「読む」・DeepL 翻訳だけ Supabase を使います。

## 主な機能

- **読む(ロシア語)** — 記事の URL を貼ると本文だけを表示。知らない単語を**長押し**すると、辞書形(アクセント付き)・日本語訳・この文での形(格・数・人称など)とその理由・支配する格・体のペアを表示し、その単語を単語帳(ロシア語)に「未学習」で追加します。単語帳にある語は本文中に下線で表示。`/read?url=…` で開くとその記事をすぐ読み込みます(iOS のショートカットや共有から使えます)

- **体トレーニング(ロシア語)** — 完了体・不完了体の選択を15のルール(過程・反復・結果・否定命令…)別に練習。ルールごとの正答率を出し、苦手なルールだけ出題できる(`src/data/aspectRu.ts`)
- **検定クイズ(ロシア語)** — ロシア語能力検定 4〜2級レベルの文法問題(各級30問・`src/data/kenteiRu.ts`)。間違えた問題を優先して出題し、2回連続正解で習得。結果は IndexedDB の `kentei` テーブルに保存

- **単語の翻訳・検索** — 内蔵辞書(中国語 HSK1〜2 約300語 / タイ語基礎 約220語)を優先検索し、見つからない単語は翻訳API(MyMemory・キー不要)へフォールバック。中国語のAPI結果にはピンインを自動付与
- **学習DB** — 翻訳した単語・学習中の単語・出題履歴をすべて端末内の IndexedDB に保存(オフラインで動作)
- **SRS(SM-2)による差分学習** — 学習者の習熟状況とアプリ辞書の「差分」を、毎日のクイズで自動的に埋めていきます。新規語は辞書からレベル順(HSK1→HSK2→…)に1日10語(設定可)ずつ自動投入
- **学習段階に応じた出題形式** — 未学習: 提示カード+選択式(認識)→ 学習中: 選択式(認識/想起)→ 復習中: 選択式/タイピング → 習得済み: タイピング(産出)
- **タイピングの柔軟な判定** — ピンインは声調記号・数字・無声調いずれも受理(設定で厳格化可)。タイ語はローマ字またはタイ文字
- **夜のリマインダー通知** — 設定した時刻(既定21:00)に未消化の復習があれば通知
- **統計** — 連続学習日数(ストリーク)、学習段階の内訳、直近30日のレビュー数
- **発音再生(TTS)** — ブラウザの SpeechSynthesis を使用(対応音声がない端末ではボタンが無効化)

## 開発

```bash
npm install
npm run dev      # 開発サーバー
npm test         # ユニットテスト(SRSエンジン・回答判定)
npm run build    # 型チェック + 本番ビルド
npm run preview  # 本番ビルドの確認(SW・通知のテストはこちらで)
```

> Service Worker と通知は本番ビルド(`npm run preview`)でのみ動作します。

## 公開とログイン(Google)

`claude/language-vocab-app-qnyfyp` / `main` への push で GitHub Pages に自動デプロイされます
(`.github/workflows/deploy.yml`)。公開URLは `https://microwave00631.github.io/2nd-foreign-lang-app/` です。

アプリを開くと **Google でログイン**(Supabase Auth)を求めます。合言葉・アクセスキーはありません。

- 本当の守りはサーバー側です。Edge Function `vocab-reader` が、ログインのトークン(Supabase Auth が ES256 で署名した JWT)を公開鍵で確かめ、
  メールアドレスが Secret `ALLOWED_EMAILS` に入っているときだけ記事の取得・Claude の解説・DeepL 翻訳を行います
- アプリの入口でも同じ確認(`mode: "me"`)をして、許可されていないアカウントには画面を見せません。一度確認できた端末はオフラインでもそのまま使えます
- Supabase の URL と publishable key はブラウザに配る公開前提の値です(コード内に既定値。リポジトリ変数 `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` で差し替え可)

### 初回の設定(一度だけ)

1. **Google Cloud** で OAuth クライアント(種類: ウェブ アプリケーション)を作る
   - 承認済みのリダイレクト URI: `https://hhuusudriibtpghdimzq.supabase.co/auth/v1/callback`
   - OAuth 同意画面は「外部」+「テスト中」にして、テストユーザーに自分の Google アカウントだけを入れておくと、他人はそもそもログインできない
2. **Supabase**(Authentication → Sign In / Providers → Google)で Google を有効にし、1 のクライアント ID とシークレットを入れる
3. **Supabase**(Authentication → URL Configuration)の Redirect URLs に追加
   - `https://microwave00631.github.io/2nd-foreign-lang-app/**`
   - `http://localhost:5173/**`(開発用。必要なら)
4. **Supabase**(Edge Functions → Secrets)に `ALLOWED_EMAILS` = 使ってよい Google アカウントのメール(カンマ区切り)
5. `vocab-reader` をデプロイしてから、このブランチをマージ(順番が逆だと、古い関数が新しいアプリのログインを弾く)

ローカル開発(`npm run dev`)でも同じログインを使います(3 の localhost を登録しておく)。

## スマホで使う(外部サーバー不要・PC+スマホで完結)

このアプリはバックエンドを持たないため、PCをLAN内の配信元にすればスマホだけで使えます。
**一度PWAとしてインストールすればアプリ全体がスマホ内にキャッシュされるので、以後はPCの電源が入っていなくてもスマホ単体でオフライン動作します**(PCが必要なのは初回とアップデート時のみ)。

PWA機能(Service Worker・通知・インストール)はHTTPSが必須なので、[mkcert](https://github.com/FiloSottile/mkcert) でLAN用証明書を作ります:

```bash
# --- PC側(一度だけ) ---
mkcert -install                      # ローカルCAを作成
mkdir certs
mkcert -cert-file certs/cert.pem -key-file certs/key.pem \
  localhost 192.168.x.x              # ← 自分のPCのLAN IPに置き換え(ip addr / ipconfig で確認)

# --- 配信 ---
npm run serve:lan                    # build + HTTPSでLANに公開
```

```text
# --- スマホ側(一度だけ) ---
1. mkcert -CAROOT で表示されるフォルダの rootCA.pem をスマホに送る(AirDrop・メール等)
2. CA証明書として信頼させる
   - Android: 設定 → セキュリティ → 認証情報のインストール → CA証明書
   - iOS: プロファイルをインストール → 設定 → 一般 → 情報 → 証明書信頼設定 でON
3. ブラウザで https://192.168.x.x:4173 を開く
4. 「ホーム画面に追加」(Android Chrome はインストールバナー、iOS Safari は共有メニューから)
```

Android + USBケーブルがある場合は証明書なしの近道もあります(`localhost` は特例でHTTPS不要):

```bash
adb reverse tcp:4173 tcp:4173   # USBデバッグ有効のAndroidをUSB接続して実行
# スマホのChromeで http://localhost:4173 を開く
```

注意点:
- 学習データは端末ごとに独立して保存されます(PCとスマホのデータは同期されません)
- 通知のフル機能(アプリを閉じた状態での Periodic Background Sync)は Android Chrome のみ。iOS は16.4以降でホーム画面に追加した場合に通知が使えます
- PCのIPアドレスが変わったら証明書を作り直してください(ルーターでPCのIPを固定すると楽です)

## 通知の仕組みと制約

PWA単体では「アプリを完全に閉じた状態への定時プッシュ」はできないため、3層構成にしています:

1. **アプリ内バナー** — 起動時に通知時刻を過ぎていて復習が残っていれば表示(常に動作)
2. **フォアグラウンド通知** — タブ/アプリが開いている間、通知時刻から1時間以内に1日1回 OS 通知
3. **Periodic Background Sync** — Chrome でインストール済みの場合のみ、アプリを閉じていても OS のタイミングで通知(ベストエフォート)

確実なクローズ状態への配信が必要になったら、Web Push サーバー(例: Cloudflare Worker + `web-push`、50行程度)を追加するのが次のステップです。

## 読む(ロシア語)のサーバー

記事の取得(CORS 回避)と単語の解説は Supabase Edge Function `vocab-reader`(`supabase/functions/vocab-reader/`)が行います。

- 解説は Claude(既定 `claude-haiku-5-5`、Secret `READER_MODEL` で変更可)。API キーは Secret `READER_ANTHROPIC_API_KEY`(このアプリ専用。未設定なら `ANTHROPIC_API_KEY`)
- 解説の呼び出しは1日 300 回まで(日本時間で日付が変わるとリセット。Secret `READER_DAILY_LIMIT` で変更可)。回数は `vocab_reader_usage` テーブル
- 認証: Google ログインのトークン + Secret `ALLOWED_EMAILS`(上の「公開とログイン」参照)。以前の `app_secrets.vocab_reader_key` は使いません
- エンドポイントはビルド時の `VITE_READER_ENDPOINT` で変更可能

## 翻訳API

- **MyMemory**(既定): 無料・キー不要。設定でメールアドレスを登録すると1日あたりの利用枠が増えます
- **DeepL**(任意): サーバー(`vocab-reader` の `translate`)経由で呼びます。キーは Edge Function の Secret `DEEPL_API_KEY` にだけ置き、端末には保存しません(未設定なら MyMemory にフォールバック)。中国語・ロシア語のみ(DeepLはタイ語非対応のため、タイ語は常にMyMemory)
- タイ語のAPI翻訳結果には自動でローマ字読みが付かないため、保存前に読みを手入力します

## 技術スタック

React 18 + TypeScript + Vite / Dexie(IndexedDB)/ vite-plugin-pwa(injectManifest + カスタムSW)/ pinyin-pro(遅延ロード)/ Vitest

## データについて

辞書データ(`public/dict/*.json`)は初回起動時に IndexedDB へ取り込まれ、`version` フィールドの更新時のみ再インポートされます。学習データはすべて端末内に保存され、外部に送信されません(翻訳API利用時の検索語を除く)。
