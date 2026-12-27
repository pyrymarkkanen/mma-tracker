import React, { useEffect, useId, useRef, useState } from 'react';
import { Eye, EyeOff, Lock, Mail, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTraining } from '../context/TrainingContext';
import { Modal } from './Modal';
import { ReflexionLogo } from './ReflexionLogo';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAfterClose?: () => void;
}

type AuthMode = 'signin' | 'signup' | 'reset' | 'update_password';

const MIN_PASSWORD_LENGTH = 8;

const MODE_TITLES: Record<AuthMode, string> = {
  signin: 'Kirjaudu sisään',
  signup: 'Rekisteröidy',
  reset: 'Unohtunut salasana',
  update_password: 'Aseta uusi salasana',
};

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose, onAfterClose }) => {
  const { signIn, signUp, resetPassword, updatePassword, isPasswordRecovery, clearPasswordRecovery } =
    useAuth();
  const { showToast } = useTraining();
  const titleId = useId();

  const [mode, setMode] = useState<AuthMode>(() =>
    isPasswordRecovery ? 'update_password' : 'signin'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  const emailInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setInfoMessage(null);
    setResetSent(false);
    setShowPassword(false);
    setPassword('');
    setConfirmPassword('');
    if (isPasswordRecovery) {
      setMode('update_password');
    } else if (mode === 'update_password') {
      setMode('signin');
    }
  }, [open, isPasswordRecovery]);

  const handleClose = () => {
    setResetSent(false);
    if (isPasswordRecovery) {
      clearPasswordRecovery();
    }
    onClose();
  };

  const handleModeChange = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setInfoMessage(null);
    setResetSent(false);
    setShowPassword(false);
    if (nextMode !== mode) {
      setPassword('');
      setConfirmPassword('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (mode === 'update_password') {
      if (password.length < MIN_PASSWORD_LENGTH) {
        setError(`Salasanan tulee olla vähintään ${MIN_PASSWORD_LENGTH} merkkiä pitkä.`);
        return;
      }
      if (password !== confirmPassword) {
        setError('Salasanat eivät täsmää.');
        return;
      }
    } else {
      if (!email.trim()) {
        setError('Syötä sähköpostiosoite.');
        return;
      }
      if (mode === 'signup') {
        if (password.length < MIN_PASSWORD_LENGTH) {
          setError(`Salasanan tulee olla vähintään ${MIN_PASSWORD_LENGTH} merkkiä pitkä.`);
          return;
        }
        if (password !== confirmPassword) {
          setError('Salasanat eivät täsmää.');
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'update_password') {
        const res = await updatePassword(password);
        if (res.error) {
          setError(res.error);
          return;
        }
        showToast('Salasana päivitetty.');
        onClose();
      } else if (mode === 'signin') {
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
            'Tili luotu. Tarkista sähköpostisi ja vahvista osoitteesi linkistä, minkä jälkeen voit kirjautua sisään.'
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
        setResetSent(true);
      }
    } catch {
      setError('Yhteysvirhe. Tarkista internetyhteytesi ja yritä uudelleen.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      onAfterClose={onAfterClose}
      labelledBy={titleId}
      backdropClassName="modal-backdrop-auth"
      cardClassName="modal-card-auth"
      initialFocusRef={mode === 'update_password' ? passwordInputRef : emailInputRef}
      autoFocusDesktopOnly
    >
      <div className="auth-screen">
        <button
          type="button"
          className="auth-close-btn"
          onClick={handleClose}
          aria-label="Sulje ikkuna"
        >
          <X size={22} />
        </button>

        <h2 id={titleId} className="sr-only">
          {MODE_TITLES[mode]}
        </h2>

        <div className="auth-brand" aria-label="Reflexion">
          <ReflexionLogo size={72} className="auth-brand-logo" />
          <span className="auth-wordmark" aria-hidden="true">
            EFLEXION
          </span>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {mode !== 'update_password' && (
            <div className="auth-field">
              <Mail size={24} strokeWidth={1.75} className="auth-field-icon" aria-hidden="true" />
              <div className="auth-field-control">
                <label htmlFor="auth-email" className="sr-only">
                  Sähköposti
                </label>
                <input
                  ref={emailInputRef}
                  id="auth-email"
                  type="email"
                  className="auth-field-input"
                  placeholder="Sähköposti"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (resetSent) setResetSent(false);
                  }}
                  disabled={submitting}
                  required
                />
              </div>
            </div>
          )}

          {mode === 'reset' && resetSent && (
            <p className="auth-reset-notice" role="status">
              Ohjeet salasanan palautukseen on lähetetty tähän sähköpostiin.
            </p>
          )}

          {mode !== 'reset' && (
            <div className="auth-field">
              <Lock size={24} strokeWidth={1.75} className="auth-field-icon" aria-hidden="true" />
              <div className="auth-field-control">
                <label htmlFor="auth-password" className="sr-only">
                  {mode === 'update_password' ? 'Uusi salasana' : 'Salasana'}
                </label>
                <input
                  ref={passwordInputRef}
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  className="auth-field-input auth-field-input-password"
                  placeholder={mode === 'update_password' ? 'Uusi salasana' : 'Salasana'}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                  required
                />
                <button
                  type="button"
                  className="auth-field-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Piilota salasana' : 'Näytä salasana'}
                  aria-pressed={showPassword}
                  disabled={submitting}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
          )}

          {mode === 'signin' && (
            <div className="auth-forgot-row">
              <button
                type="button"
                className="auth-link-sm"
                onClick={() => handleModeChange('reset')}
              >
                Unohtuiko salasana?
              </button>
            </div>
          )}

          {(mode === 'signup' || mode === 'update_password') && (
            <div className="auth-field">
              <Lock size={24} strokeWidth={1.75} className="auth-field-icon" aria-hidden="true" />
              <div className="auth-field-control">
                <label htmlFor="auth-password-confirm" className="sr-only">
                  Salasana uudelleen
                </label>
                <input
                  id="auth-password-confirm"
                  type={showPassword ? 'text' : 'password'}
                  className="auth-field-input auth-field-input-password"
                  placeholder="Salasana uudelleen"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={submitting}
                  required
                />
              </div>
            </div>
          )}

          {error && (
            <div className="auth-alert auth-alert-error" role="alert">
              {error}
            </div>
          )}
          {infoMessage && (
            <div className="auth-alert auth-alert-success" role="status">
              {infoMessage}
            </div>
          )}

          <button type="submit" className="auth-cta-btn" disabled={submitting}>
            {submitting
              ? 'Odota…'
              : mode === 'update_password'
                ? 'Tallenna uusi salasana'
                : mode === 'signin'
                  ? 'Kirjaudu sisään'
                  : mode === 'signup'
                    ? 'Rekisteröidy'
                    : 'Palauta salasana'}
          </button>

          {mode === 'signin' && (
            <div className="auth-footer-row">
              <span>Ei käyttäjätiliä?</span>
              <button
                type="button"
                className="auth-link"
                onClick={() => handleModeChange('signup')}
              >
                Rekisteröidy
              </button>
            </div>
          )}

          {mode === 'signup' && (
            <div className="auth-footer-row">
              <span>Onko sinulla jo tili?</span>
              <button
                type="button"
                className="auth-link"
                onClick={() => handleModeChange('signin')}
              >
                Kirjaudu sisään
              </button>
            </div>
          )}

          {mode === 'reset' && (
            <div className="auth-footer-row">
              <button
                type="button"
                className="auth-link"
                onClick={() => handleModeChange('signin')}
              >
                Takaisin kirjautumiseen
              </button>
            </div>
          )}
        </form>
      </div>
    </Modal>
  );
};
