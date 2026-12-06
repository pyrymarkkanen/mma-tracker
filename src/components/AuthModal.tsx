import React, { useEffect, useRef, useState } from 'react';
import { Cloud, Lock, Mail, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTraining } from '../context/TrainingContext';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

type AuthMode = 'signin' | 'signup' | 'reset';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose }) => {
  const { signIn, signUp, resetPassword } = useAuth();
  const { showToast } = useTraining();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setInfoMessage(null);

    const previouslyFocused = document.activeElement as HTMLElement | null;
    emailInputRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleModeChange = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setInfoMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (!email.trim()) {
      setError('Syötä sähköpostiosoite.');
      return;
    }
    if (mode === 'signup' && password.length < 6) {
      setError('Salasanan tulee olla vähintään 6 merkkiä pitkä.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        const res = await signIn(email, password);
        if (res.error) {
          setError(res.error);
          return;
        }
        showToast('Kirjauduttu sisään — treenit synkronoidaan.');
        onClose();
      } else if (mode === 'signup') {
        const res = await signUp(email, password);
        if (res.error) {
          setError(res.error);
          return;
        }
        if (res.needsEmailConfirmation) {
          setInfoMessage(
            'Tili luotu! Tarkista sähköpostisi ja vahvista osoitteesi linkistä, minkä jälkeen voit kirjautua sisään.'
          );
        } else {
          showToast('Tili luotu ja kirjattu sisään — treenit synkronoidaan.');
          onClose();
        }
      } else {
        const res = await resetPassword(email);
        if (res.error) {
          setError(res.error);
          return;
        }
        setInfoMessage(
          'Salasanan palautuslinkki on lähetetty sähköpostiisi, jos osoitteella löytyy tili.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="brand-badge" style={{ width: 30, height: 30, fontSize: 14 }}>
              <Cloud size={16} />
            </div>
            <div>
              <h2 id="auth-modal-title" className="card-title" style={{ margin: 0 }}>
                Pilvisynkronointi
              </h2>
              <p className="card-subtitle">Synkronoi treenit ja tekniikat laitteiden välillä</p>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            aria-label="Sulje ikkuna"
          >
            <X size={18} />
          </button>
        </div>

        <div className="segmented-control" style={{ width: '100%', marginBottom: 16 }}>
          <button
            type="button"
            className={`segmented-btn ${mode === 'signin' ? 'active' : ''}`}
            style={{ flex: 1 }}
            onClick={() => handleModeChange('signin')}
          >
            Kirjaudu sisään
          </button>
          <button
            type="button"
            className={`segmented-btn ${mode === 'signup' ? 'active' : ''}`}
            style={{ flex: 1 }}
            onClick={() => handleModeChange('signup')}
          >
            Luo tili
          </button>
        </div>

        <form onSubmit={handleSubmit} className="form-stack" style={{ gap: 14 }}>
          <div>
            <label htmlFor="auth-email" className="field-label">
              <Mail size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
              Sähköposti
            </label>
            <input
              ref={emailInputRef}
              id="auth-email"
              type="email"
              className="input"
              placeholder="nimi@esimerkki.fi"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
              required
            />
          </div>

          {mode !== 'reset' && (
            <div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 8,
                }}
              >
                <label htmlFor="auth-password" className="field-label" style={{ marginBottom: 0 }}>
                  <Lock size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                  Salasana
                </label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => handleModeChange('reset')}
                  >
                    Unohtuiko salasana?
                  </button>
                )}
              </div>
              <input
                id="auth-password"
                type="password"
                className="input"
                placeholder={mode === 'signup' ? 'Vähintään 6 merkkiä' : 'Salasanasi'}
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
                required
              />
            </div>
          )}

          {error && <div className="auth-alert auth-alert-error">{error}</div>}
          {infoMessage && <div className="auth-alert auth-alert-success">{infoMessage}</div>}

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting
              ? 'Odota…'
              : mode === 'signin'
                ? 'Kirjaudu sisään'
                : mode === 'signup'
                  ? 'Luo tili ja synkronoi'
                  : 'Lähetä palautuslinkki'}
          </button>

          {mode === 'reset' && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => handleModeChange('signin')}
            >
              Takaisin kirjautumiseen
            </button>
          )}
        </form>
      </div>
    </div>
  );
};
