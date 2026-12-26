import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Session, SupabaseClient, User } from '@supabase/supabase-js';
import { getSupabase, hasLikelySupabaseSession, isSupabaseConfigured } from '../lib/supabase';

interface AuthResult {
  error: string | null;
  needsEmailConfirmation?: boolean;
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  authLoading: boolean;
  isConfigured: boolean;
  isPasswordRecovery: boolean;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (email: string, password: string) => Promise<AuthResult>;
  resetPassword: (email: string) => Promise<AuthResult>;
  updatePassword: (newPassword: string) => Promise<AuthResult>;
  clearPasswordRecovery: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Virheellinen sähköposti tai salasana.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Vahvista ensin sähköpostiosoitteesi sähköpostiin lähetetystä linkistä.';
  }
  if (lower.includes('user already registered')) {
    return 'Tilin luonti ei onnistunut. Tarkista sähköpostiosoite tai kokeile kirjautua sisään.';
  }
  if (lower.includes('password should be at least')) {
    return 'Salasanan tulee olla vähintään 8 merkkiä pitkä.';
  }
  if (lower.includes('new password should be different')) {
    return 'Uuden salasanan tulee erota nykyisestä salasanasta.';
  }
  if (lower.includes('unable to validate email address') || lower.includes('invalid email')) {
    return 'Tarkista sähköpostiosoitteen muoto.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Liikaa yrityksiä. Odota hetki ja yritä uudelleen.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Verkkovirhe. Tarkista internetyhteytesi.';
  }
  return 'Kirjautumistoiminto epäonnistui. Yritä hetken kuluttua uudelleen.';
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(
    () => isSupabaseConfigured && hasLikelySupabaseSession()
  );
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(false);

  const mountedRef = useRef(true);
  const listenerBoundRef = useRef(false);
  const hasAuthEventRef = useRef(false);
  const unsubscribeRef = useRef<(() => void) | null>(null);

  const bindAuthListener = useCallback((client: SupabaseClient) => {
    if (listenerBoundRef.current) return;
    listenerBoundRef.current = true;
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, nextSession) => {
      if (!mountedRef.current) return;
      hasAuthEventRef.current = true;
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      } else if (event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        setIsPasswordRecovery(false);
      }
      setSession(nextSession);
      setAuthLoading(false);
    });
    unsubscribeRef.current = () => {
      listenerBoundRef.current = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    if (!isSupabaseConfigured || !hasLikelySupabaseSession()) {
      setAuthLoading(false);
      return () => {
        mountedRef.current = false;
        unsubscribeRef.current?.();
        unsubscribeRef.current = null;
      };
    }

    let cancelled = false;
    let rafId: number | null = null;
    let timerId: number | null = null;

    const hydrate = () => {
      if (cancelled || !mountedRef.current) return;
      void getSupabase()
        .then((client) => {
          if (cancelled || !mountedRef.current) return;
          if (!client) {
            setAuthLoading(false);
            return;
          }

          bindAuthListener(client);

          client.auth
            .getSession()
            .then(({ data }) => {
              if (cancelled || !mountedRef.current || hasAuthEventRef.current) return;
              setSession(data.session ?? null);
              setAuthLoading(false);
            })
            .catch(() => {
              if (cancelled || !mountedRef.current || hasAuthEventRef.current) return;
              setSession(null);
              setAuthLoading(false);
            });
        })
        .catch(() => {
          if (cancelled || !mountedRef.current) return;
          setSession(null);
          setAuthLoading(false);
        });
    };

    const isJsdom = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent ?? '');
    if (isJsdom || typeof window.requestAnimationFrame !== 'function') {
      hydrate();
    } else {
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        timerId = window.setTimeout(() => {
          timerId = null;
          hydrate();
        }, 0);
      });
    }

    return () => {
      cancelled = true;
      mountedRef.current = false;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (timerId !== null) window.clearTimeout(timerId);
      unsubscribeRef.current?.();
      unsubscribeRef.current = null;
    };
  }, [bindAuthListener]);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    try {
      const client = await getSupabase();
      if (!client) {
        return { error: 'Supabase-yhteyttä ei ole määritetty.' };
      }
      bindAuthListener(client);
      const { error } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        return { error: translateAuthError(error.message) };
      }
      return { error: null };
    } catch (err) {
      return {
        error: translateAuthError(
          err instanceof Error ? err.message : 'Verkkovirhe. Tarkista internetyhteytesi.'
        ),
      };
    }
  }, [bindAuthListener]);

  const signUp = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    try {
      const client = await getSupabase();
      if (!client) {
        return { error: 'Supabase-yhteyttä ei ole määritetty.' };
      }
      bindAuthListener(client);
      const base = import.meta.env.BASE_URL || '/';
      const emailRedirectTo = new URL(base, window.location.origin).toString();
      const { data, error } = await client.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo,
        },
      });
      if (error) {
        return { error: translateAuthError(error.message) };
      }
      const needsEmailConfirmation = !data.session;
      return { error: null, needsEmailConfirmation };
    } catch (err) {
      return {
        error: translateAuthError(
          err instanceof Error ? err.message : 'Verkkovirhe. Tarkista internetyhteytesi.'
        ),
      };
    }
  }, [bindAuthListener]);

  const resetPassword = useCallback(async (email: string): Promise<AuthResult> => {
    try {
      const client = await getSupabase();
      if (!client) {
        return { error: 'Supabase-yhteyttä ei ole määritetty.' };
      }
      bindAuthListener(client);
      const base = import.meta.env.BASE_URL || '/';
      const redirectTo = new URL(base, window.location.origin).toString();
      const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
        redirectTo,
      });
      if (error) {
        return { error: translateAuthError(error.message) };
      }
      return { error: null };
    } catch (err) {
      return {
        error: translateAuthError(
          err instanceof Error ? err.message : 'Verkkovirhe. Tarkista internetyhteytesi.'
        ),
      };
    }
  }, [bindAuthListener]);

  const updatePassword = useCallback(async (newPassword: string): Promise<AuthResult> => {
    try {
      const client = await getSupabase();
      if (!client) {
        return { error: 'Supabase-yhteyttä ei ole määritetty.' };
      }
      bindAuthListener(client);
      const { error } = await client.auth.updateUser({ password: newPassword });
      if (error) {
        return { error: translateAuthError(error.message) };
      }
      setIsPasswordRecovery(false);
      return { error: null };
    } catch (err) {
      return {
        error: translateAuthError(
          err instanceof Error ? err.message : 'Verkkovirhe. Tarkista internetyhteytesi.'
        ),
      };
    }
  }, [bindAuthListener]);

  const clearPasswordRecovery = useCallback(() => {
    setIsPasswordRecovery(false);
  }, []);

  const signOut = useCallback(async (): Promise<void> => {
    setIsPasswordRecovery(false);
    try {
      const client = await getSupabase();
      if (!client) return;
      const { error } = await client.auth.signOut();
      if (error) {
        try {
          await client.auth.signOut({ scope: 'local' });
        } catch {
          // Ignore secondary local sign-out error
        }
      }
    } catch {
      try {
        const client = await getSupabase();
        await client?.auth.signOut({ scope: 'local' });
      } catch {
        // Allow local sign-out flow to proceed even if network/chunk loading fails
      }
    } finally {
      setSession(null);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      session,
      authLoading,
      isConfigured: isSupabaseConfigured,
      isPasswordRecovery,
      signIn,
      signUp,
      resetPassword,
      updatePassword,
      clearPasswordRecovery,
      signOut,
    }),
    [
      session,
      authLoading,
      isPasswordRecovery,
      signIn,
      signUp,
      resetPassword,
      updatePassword,
      clearPasswordRecovery,
      signOut,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
