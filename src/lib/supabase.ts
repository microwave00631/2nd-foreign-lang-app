// Supabase(ログインと「読む」サーバー)のクライアント
// URL と publishable key は公開前提の値(ブラウザに配る鍵)。ビルド時の環境変数で差し替え可能
import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL: string =
  import.meta.env.VITE_SUPABASE_URL || 'https://hhuusudriibtpghdimzq.supabase.co';
const SUPABASE_PUBLISHABLE_KEY: string =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_0SeqlHl15nfXlkXQpTqb6g_dupRe--F';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    flowType: 'pkce', // Google から戻ったときの ?code= を自動で交換する
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

/**
 * ログイン後に戻ってくる URL。いま開いているページ(/read?url=… など)にそのまま戻す。
 * Supabase の Redirect URLs に `https://<ホスト>/2nd-foreign-lang-app/**` を登録しておくこと
 */
export function redirectUrl(): string {
  const u = new URL(window.location.href);
  u.hash = '';
  // サブパス外に出ていたら(念のため)アプリのトップに戻す
  const base = new URL(import.meta.env.BASE_URL, window.location.origin);
  return u.pathname.startsWith(base.pathname) ? u.toString() : base.toString();
}

/** いまのアクセストークン(期限が近ければ supabase-js が更新してから返す)。未ログインなら null */
export async function accessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}
