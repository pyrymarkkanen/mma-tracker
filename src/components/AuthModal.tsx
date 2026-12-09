import React, { useEffect, useId, useRef, useState } from 'react';
import { Cloud, Eye, EyeOff, Lock, Mail, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTraining } from '../context/TrainingContext';
import { Modal } from './Modal';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

type AuthMode = 'signin' | 'signup' | 'reset';

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose }) => {
  const { signIn, signUp, resetPassword } = useAuth();
  const { showToast } = useTraining();
  const titleId = useId();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const emailInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setInfoMessage(null);
    setShowPassword(false);
  }, [open]);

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
    <Modal
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      initialFocusRef={emailInputRef}
      autoFocusDesktopOnly
    >
      <div className="modal-header">
        <div className="modal-title-row">
          <div className="brand-badge modal-brand-badge">
            <Cloud size={16} />
          </div>
          <div>
            <h2 id={titleId} className="card-title modal-title-reset">
              Pilvisynkronointi
            </h2>
            <p className="card-subtitle">Synkronoi treenit ja tekniikat laitteiden välillä</p>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-ghost modal-close-btn"
          onClick={onClose}
          aria-label="Sulje ikkuna"
        >
          <X size={18} />
        </button>
      </div>

      {mode !== 'reset' ? (
        <div
          className="segmented-control segmented-control-full auth-mode-switch"
          role="group"
          aria-label="Kirjautumistapa"
        >
          <button
            type="button"
            aria-pressed={mode === 'signin'}
            className={`segmented-btn flex-1 ${mode === 'signin' ? 'active' : ''}`}
            onClick={() => handleModeChange('signin')}
          >
            Kirjaudu sisään
          </button>
          <button
            type="button"
            aria-pressed={mode === 'signup'}
            className={`segmented-btn flex-1 ${mode === 'signup' ? 'active' : ''}`}
            onClick={() => handleModeChange('signup')}
          >
            Luo tili
          </button>
        </div>
      ) : (
        <p className="card-subtitle auth-reset-subtitle">
          Syötä sähköpostiosoitteesi saadaksesi salasanan palautuslinkin.
        </p>
      )}

      <form onSubmit={handleSubmit} className="form-stack form-stack-compact">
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

        {mode !== 'reset' && (
          <div>
            <div className="field-label-row">
              <label htmlFor="auth-password" className="field-label field-label-inline">
                <Lock size={13} className="field-label-icon" />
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
            <div className="password-field-wrap">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                className="input password-field-input"
                placeholder={mode === 'signup' ? 'Vähintään 6 merkkiä' : 'Salasanasi'}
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

        {mode !== 'reset' && (
          <p className="card-subtitle modal-subtitle-reset">
            Tämän laitteen paikalliset treenit yhdistetään tilillesi kirjautuessa. Jos vaihdat
            toiseen tiliin, paikallinen näkymä päivittyy kyseisen tilin tietoihin.
          </p>
        )}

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
    </Modal>
  );
};
