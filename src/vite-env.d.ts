/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  /** Supabase の URL(未設定なら既定のプロジェクト) */
  readonly VITE_SUPABASE_URL?: string;
  /** Supabase の publishable key(ブラウザに配ってよい鍵) */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  /** vocab-reader のエンドポイント(未設定なら SUPABASE_URL から作る) */
  readonly VITE_READER_ENDPOINT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
