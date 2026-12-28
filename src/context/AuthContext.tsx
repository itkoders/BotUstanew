import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { getTelegramWebApp, isInTelegram } from '../lib/telegram';
import type { UserProfile } from '../types/bot';

export type TelegramAuthMethod = 'webapp' | 'bot_link' | 'phone';

export interface TelegramAccountUser {
  id: string;
  firstName: string;
  lastName?: string;
  username?: string;
  phoneMasked?: string;
  photoUrl?: string;
  authMethod: TelegramAuthMethod;
  authenticatedAtMs: number;
}

interface AuthContextValue {
  /** Legacy compatibility field (always null — Telegram auth + Render SQL are used). */
  user: null;
  telegramUser: TelegramAccountUser | null;
  ownerKey: string;
  profile: UserProfile | null;
  isAdmin: boolean;
  botLoginConfigured: boolean;
  userbotConfigured: boolean;
  authProvidersConfigured: boolean;
  botUsername: string;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  refreshTelegramSession: () => Promise<TelegramAccountUser | null>;
  setTelegramUserLocal: (tgUser: TelegramAccountUser) => void;
  signOut: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function toProfile(u: TelegramAccountUser | null): UserProfile | null {
  if (!u) return null;
  const fullName = [u.firstName, u.lastName].filter(Boolean).join(' ').trim() || 'Telegram foydalanuvchi';
  return {
    uid: `tg_${u.id}`,
    displayName: fullName,
    email: u.username ? `@${u.username}` : u.phoneMasked || `ID: ${u.id}`,
    photoURL: u.photoUrl || '',
    plan: 'free',
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [telegramUser, setTelegramUser] = useState<TelegramAccountUser | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [botLoginConfigured, setBotLoginConfigured] = useState(false);
  const [userbotConfigured, setUserbotConfigured] = useState(false);
  const [authProvidersConfigured, setAuthProvidersConfigured] = useState(false);
  const [botUsername, setBotUsername] = useState('');
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const refreshTelegramSession = useCallback(async (): Promise<TelegramAccountUser | null> => {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = ctrl ? window.setTimeout(() => ctrl.abort(), 5000) : null;
    try {
      const res = await fetch('/api/auth/telegram/session', {
        credentials: 'same-origin',
        cache: 'no-store',
        signal: ctrl?.signal,
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        user?: TelegramAccountUser | null;
        isAdmin?: boolean;
        botLoginConfigured?: boolean;
        userbotConfigured?: boolean;
        authProvidersConfigured?: boolean;
        botUsername?: string;
      } | null;
      if (data?.ok) {
        setBotLoginConfigured(Boolean(data.botLoginConfigured));
        setUserbotConfigured(Boolean(data.userbotConfigured));
        setAuthProvidersConfigured(Boolean(data.authProvidersConfigured ?? data.botLoginConfigured));
        setBotUsername(String(data.botUsername || ''));
        setTelegramUser(data.user || null);
        setIsAdmin(Boolean(data.user && data.isAdmin));
        return data.user || null;
      }
    } catch {
      // Keep current state gracefully offline or timed out
    } finally {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    }
    return null;
  }, []);

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      const existing = await refreshTelegramSession();
      if (!active) return;

      // Silent verified login when opened directly inside Telegram Mini App
      if (!existing && isInTelegram()) {
        const wa = getTelegramWebApp();
        const initData = wa?.initData || '';
        if (initData) {
          setSigningIn(true);
          try {
            const res = await fetch('/api/auth/telegram/webapp', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'same-origin',
              cache: 'no-store',
              body: JSON.stringify({ initData }),
            });
            const data = (await res.json().catch(() => null)) as {
              ok?: boolean;
              user?: TelegramAccountUser;
              isAdmin?: boolean;
            } | null;
            if (active && data?.ok && data.user) {
              setTelegramUser(data.user);
              setIsAdmin(Boolean(data.isAdmin));
            }
          } catch {
            // Stay on mandatory Telegram login gate if verification fails
          } finally {
            if (active) setSigningIn(false);
          }
        }
      }
      if (active) setAuthReady(true);
    };
    void bootstrap();
    return () => {
      active = false;
    };
  }, [refreshTelegramSession]);

  const setTelegramUserLocal = useCallback(
    (tgUser: TelegramAccountUser) => {
      setTelegramUser(tgUser);
      setAuthError(null);
      // Re-verify server-side admin flag immediately after login
      void refreshTelegramSession();
    },
    [refreshTelegramSession],
  );

  const signOut = useCallback(async () => {
    try {
      await fetch('/api/auth/telegram/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
      });
    } catch {
      // Clear local session regardless
    }
    setTelegramUser(null);
    setIsAdmin(false);
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <AuthContext.Provider
      value={{
        user: null,
        telegramUser,
        ownerKey: telegramUser ? `tg_${telegramUser.id}` : 'guest',
        profile: toProfile(telegramUser),
        isAdmin,
        botLoginConfigured,
        userbotConfigured,
        authProvidersConfigured,
        botUsername,
        authReady,
        signingIn,
        authError,
        refreshTelegramSession,
        setTelegramUserLocal,
        signOut,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
