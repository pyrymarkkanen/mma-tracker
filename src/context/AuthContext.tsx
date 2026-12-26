import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getSupabase, isSupabaseConfigured } from '../lib/supabase';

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
  const [authLoading, setAuthLoading] = useState<boolean>(isSupabaseConfigured);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(false);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setAuthLoading(false);
      return;
    }

    let mounted = true;
    let unsubscribe: (() => void) | null = null;

    void getSupabase()
      .then((client) => {
        if (!mounted) return;
        if (!client) {
          setAuthLoading(false);
          return;
        }

        let hasAuthEvent = false;

        const {
          data: { subscription },
        } = client.auth.onAuthStateChange((event, nextSession) => {
          if (!mounted) return;
          hasAuthEvent = true;
          if (event === 'PASSWORD_RECOVERY') {
            setIsPasswordRecovery(true);
          } else if (event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
            setIsPasswordRecovery(false);
          }
          setSession(nextSession);
          setAuthLoading(false);
        });
        unsubscribe = () => subscription.unsubscribe();

        client.auth
          .getSession()
          .then(({ data }) => {
            if (!mounted || hasAuthEvent) return;
            setSession(data.session ?? null);
            setAuthLoading(false);
          })
          .catch(() => {
            if (!mounted || hasAuthEvent) return;
            setSession(null);
            setAuthLoading(false);
          });
      })
      .catch(() => {
        if (!mounted) return;
        setSession(null);
        setAuthLoading(false);
      });

    return () => {
      mounted = false;
      unsubscribe?.();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    try {
      const client = await getSupabase();
      if (!client) {
        return { error: 'Supabase-yhteyttä ei ole määritetty.' };
      }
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
  }, []);

  const signUp = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    try {
      const client = await getSupabase();
      if (!client) {
        return { error: 'Supabase-yhteyttä ei ole määritetty.' };
      }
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
  }, []);

  const resetPassword = useCallback(async (email: string): Promise<AuthResult> => {
    try {
      const client = await getSupabase();
      if (!client) {
        return { error: 'Supabase-yhteyttä ei ole määritetty.' };
      }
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
  }, []);

  const updatePassword = useCallback(async (newPassword: string): Promise<AuthResult> => {
    try {
      const client = await getSupabase();
      if (!client) {
        return { error: 'Supabase-yhteyttä ei ole määritetty.' };
      }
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
  }, []);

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
