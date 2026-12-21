import React, { useEffect, useId, useRef, useState } from 'react';
import { Cloud, Eye, EyeOff, Lock, Mail, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTraining } from '../context/TrainingContext';
import { Modal } from './Modal';
import { SegmentedControl } from './SegmentedControl';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAfterClose?: () => void;
}

type AuthMode = 'signin' | 'signup' | 'reset' | 'update_password';

const MIN_PASSWORD_LENGTH = 8;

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

  const emailInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setInfoMessage(null);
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
    if (isPasswordRecovery) {
      clearPasswordRecovery();
    }
    onClose();
  };

  const handleModeChange = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setInfoMessage(null);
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
      if (mode === 'signup' && password.length < MIN_PASSWORD_LENGTH) {
        setError(`Salasanan tulee olla vähintään ${MIN_PASSWORD_LENGTH} merkkiä pitkä.`);
        return;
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
        setInfoMessage(
          'Salasanan palautuslinkki on lähetetty sähköpostiisi, jos osoitteella löytyy tili.'
        );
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
      initialFocusRef={mode === 'update_password' ? passwordInputRef : emailInputRef}
      autoFocusDesktopOnly
    >
      <div className="modal-header">
        <div className="modal-title-row">
          <div className="modal-icon-badge modal-icon-badge-info">
            <Cloud size={16} />
          </div>
          <div>
            <h2 id={titleId} className="card-title modal-title-reset">
              {mode === 'update_password' ? 'Aseta uusi salasana' : 'Pilvisynkronointi'}
            </h2>
            <p className="card-subtitle">
              {mode === 'update_password'
                ? 'Valitse uusi salasana tilillesi'
                : 'Synkronoi treenit ja tekniikat laitteiden välillä'}
            </p>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-ghost modal-close-btn"
          onClick={handleClose}
          aria-label="Sulje ikkuna"
        >
          <X size={18} />
        </button>
      </div>

      {mode === 'signin' || mode === 'signup' ? (
        <SegmentedControl<'signin' | 'signup'>
          role="group"
          ariaLabel="Kirjautumistapa"
          fullWidth
          className="auth-mode-switch"
          layoutGroupId="auth-mode-tab"
          value={mode === 'signup' ? 'signup' : 'signin'}
          onChange={(next) => handleModeChange(next)}
          options={[
            { value: 'signin', label: 'Kirjaudu sisään' },
            { value: 'signup', label: 'Luo tili' },
          ]}
        />
      ) : mode === 'reset' ? (
        <p className="card-subtitle auth-reset-subtitle">
          Syötä sähköpostiosoitteesi saadaksesi salasanan palautuslinkin.
        </p>
      ) : (
        <p className="card-subtitle auth-reset-subtitle">
          Syötä uusi salasana (vähintään {MIN_PASSWORD_LENGTH} merkkiä).
        </p>
      )}

      <form onSubmit={handleSubmit} className="form-stack form-stack-compact">
        {mode !== 'update_password' && (
          <div>
            <label htmlFor="auth-email" className="field-label">
              <Mail size={13} className="field-label-icon" />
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
        )}

        {mode !== 'reset' && (
          <div>
            <div className="field-label-row">
              <label htmlFor="auth-password" className="field-label field-label-inline">
                <Lock size={13} className="field-label-icon" />
                {mode === 'update_password' ? 'Uusi salasana' : 'Salasana'}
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
            <div className="password-field-wrap">
              <input
                ref={passwordInputRef}
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                className="input password-field-input"
                placeholder={
                  mode === 'signin' ? 'Salasanasi' : `Vähintään ${MIN_PASSWORD_LENGTH} merkkiä`
                }
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
                required
              />
              <button
                type="button"
                className="password-toggle-btn"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Piilota salasana' : 'Näytä salasana'}
                aria-pressed={showPassword}
                disabled={submitting}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>
        )}

        {mode === 'update_password' && (
          <div>
            <label htmlFor="auth-password-confirm" className="field-label">
              <Lock size={13} className="field-label-icon" />
              Vahvista uusi salasana
            </label>
            <input
              id="auth-password-confirm"
              type={showPassword ? 'text' : 'password'}
              className="input"
              placeholder="Syötä salasana uudelleen"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={submitting}
              required
            />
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

        {(mode === 'signin' || mode === 'signup') && (
          <p className="card-subtitle modal-subtitle-reset">
            Laitteen paikalliset treenit yhdistetään tilillesi kirjautuessa.
          </p>
        )}

        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting
            ? 'Odota…'
            : mode === 'update_password'
              ? 'Tallenna uusi salasana'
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
    </Modal>
  );
};
