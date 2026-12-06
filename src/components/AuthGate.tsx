import { useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { redirectUrl, supabase } from '../lib/supabase';
import { checkAccess, ReaderError } from '../lib/reader';

// Google ログイン(Supabase Auth)のゲート。
// 本当の守りはサーバー側(vocab-reader がトークンの署名と許可メールを確かめる)。
// この画面は「ログインしていない人にアプリを見せない」ための入口。
// 学習データは端末内にあるので、一度確認できた端末はオフラインでもそのまま使える。
const CHECKED_KEY = 'auth-checked-user';

type View =
  | { kind: 'loading' }
  | { kind: 'signedOut'; error?: string }
  | { kind: 'denied'; email: string }
  | { kind: 'ok' };

export function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [view, setView] = useState<View>({ kind: 'loading' });

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;
  useEffect(() => {
    if (session === undefined) return;
    if (!session) {
      localStorage.removeItem(CHECKED_KEY);
      setView((v) => (v.kind === 'signedOut' ? v : { kind: 'signedOut' }));
      return;
    }
    const email = session.user.email ?? '';
    // 確認済みの端末はすぐ開き、裏でもう一度確かめる
    const cached = localStorage.getItem(CHECKED_KEY) === session.user.id;
    if (cached) setView({ kind: 'ok' });
    else setView({ kind: 'loading' });

    let cancelled = false;
    checkAccess()
      .then(() => {
        if (cancelled) return;
        localStorage.setItem(CHECKED_KEY, session.user.id);
        setView({ kind: 'ok' });
      })
      .catch(async (e: unknown) => {
        if (cancelled) return;
        const status = e instanceof ReaderError ? e.status : 0;
        if (status === 403) {
          localStorage.removeItem(CHECKED_KEY);
          setView({ kind: 'denied', email });
        } else if (status === 401) {
          // トークンが無効(取り消し・期限切れ)。ログインし直してもらう
          await supabase.auth.signOut({ scope: 'local' });
        } else {
          // オフライン・サーバーの不調では締め出さない(鍵の要る機能はサーバー側で止まる)
          setView({ kind: 'ok' });
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session === undefined, userId]);

  if (view.kind === 'ok') return <>{children}</>;

  async function login() {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: redirectUrl() },
    });
    if (error) setView({ kind: 'signedOut', error: 'ログインを始められませんでした。もう一度試してください' });
  }

  async function logout() {
    await supabase.auth.signOut({ scope: 'local' });
  }

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 18,
        padding: 24,
        textAlign: 'center',
      }}
    >
      <div style={{ fontSize: '2.4rem' }}>🔒</div>
      <h1 style={{ margin: 0 }}>第二外国語アプリ</h1>
      {view.kind === 'loading' && <p style={{ color: 'var(--text-dim)', margin: 0 }}>確認中…</p>}
      {view.kind === 'signedOut' && (
        <>
          <p style={{ color: 'var(--text-dim)', margin: 0, maxWidth: 320 }}>Google アカウントでログインしてください</p>
          <button type="button" onClick={() => void login()} style={buttonStyle}>
            Google でログイン
          </button>
          {view.error && <span style={{ color: 'var(--red)', fontSize: '0.85rem' }}>{view.error}</span>}
        </>
      )}
      {view.kind === 'denied' && (
        <>
          <p style={{ color: 'var(--text-dim)', margin: 0, maxWidth: 320 }}>
            {view.email || 'このアカウント'} ではこのアプリを使えません
          </p>
          <button type="button" onClick={() => void logout()} style={buttonStyle}>
            別のアカウントでログイン
          </button>
        </>
      )}
    </main>
  );
}

const buttonStyle = {
  padding: '12px 18px',
  fontSize: '1rem',
  borderRadius: 'var(--radius)',
  border: 'none',
  background: 'var(--accent)',
  color: '#fff',
  cursor: 'pointer',
  minWidth: 220,
} as const;
