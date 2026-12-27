import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthModal } from './AuthModal';

const mockUseAuth = vi.fn();
const mockUseTraining = vi.fn();

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('../context/TrainingContext', () => ({
  useTraining: () => mockUseTraining(),
}));

function buildAuthMock(overrides: Record<string, unknown> = {}) {
  return {
    user: null,
    session: null,
    authLoading: false,
    isConfigured: true,
    isPasswordRecovery: false,
    signIn: vi.fn().mockResolvedValue({ error: null }),
    signUp: vi.fn().mockResolvedValue({ error: null, needsEmailConfirmation: false }),
    resetPassword: vi.fn().mockResolvedValue({ error: null }),
    updatePassword: vi.fn().mockResolvedValue({ error: null }),
    clearPasswordRecovery: vi.fn(),
    signOut: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe('AuthModal full-screen overlay', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseTraining.mockReturnValue({ showToast: vi.fn() });
  });

  afterEach(() => {
    cleanup();
  });

  it('renders signin form, submits credentials, shows toast, and closes on success', async () => {
    const signIn = vi.fn().mockResolvedValue({ error: null });
    const showToast = vi.fn();
    const onClose = vi.fn();
    mockUseAuth.mockReturnValue(buildAuthMock({ signIn }));
    mockUseTraining.mockReturnValue({ showToast });

    render(<AuthModal open onClose={onClose} />);

    expect(screen.getByLabelText('Reflexion')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Sähköposti'), {
      target: { value: 'fighter@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Salasana'), {
      target: { value: 'salasana123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Kirjaudu sisään' }));

    await waitFor(() => {
      expect(signIn).toHaveBeenCalledWith('fighter@example.com', 'salasana123');
      expect(showToast).toHaveBeenCalledWith('Kirjauduttu sisään — treenit synkronoidaan.');
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it('displays error message when signIn fails', async () => {
    const signIn = vi.fn().mockResolvedValue({ error: 'Virheellinen sähköposti tai salasana.' });
    const onClose = vi.fn();
    mockUseAuth.mockReturnValue(buildAuthMock({ signIn }));

    render(<AuthModal open onClose={onClose} />);

    fireEvent.change(screen.getByLabelText('Sähköposti'), {
      target: { value: 'fighter@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Salasana'), {
      target: { value: 'vaara1234' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Kirjaudu sisään' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Virheellinen sähköposti tai salasana.'
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it('switches to signup, validates matching passwords, handles email confirmation, and returns to signin', async () => {
    const signUp = vi.fn().mockResolvedValue({ error: null, needsEmailConfirmation: true });
    mockUseAuth.mockReturnValue(buildAuthMock({ signUp }));

    render(<AuthModal open onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Rekisteröidy' }));
    expect(screen.getByLabelText('Salasana uudelleen')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Sähköposti'), {
      target: { value: 'new@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Salasana'), {
      target: { value: 'salasana123' },
    });
    fireEvent.change(screen.getByLabelText('Salasana uudelleen'), {
      target: { value: 'eri12345' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Rekisteröidy' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Salasanat eivät täsmää.');
    expect(signUp).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Salasana uudelleen'), {
      target: { value: 'salasana123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Rekisteröidy' }));

    await waitFor(() => {
      expect(signUp).toHaveBeenCalledWith('new@example.com', 'salasana123');
    });
    expect(await screen.findByRole('status')).toHaveTextContent(
      /Tili luotu\. Tarkista sähköpostisi/i
    );

    fireEvent.click(screen.getByRole('button', { name: 'Kirjaudu sisään' }));
    expect(screen.queryByLabelText('Salasana uudelleen')).not.toBeInTheDocument();
  });

  it('handles password reset flow and shows confirmation notice below email field', async () => {
    const resetPassword = vi.fn().mockResolvedValue({ error: null });
    mockUseAuth.mockReturnValue(buildAuthMock({ resetPassword }));

    render(<AuthModal open onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Unohtuiko salasana?' }));
    expect(screen.queryByLabelText('Salasana')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Sähköposti'), {
      target: { value: 'reset@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Palauta salasana' }));

    await waitFor(() => {
      expect(resetPassword).toHaveBeenCalledWith('reset@example.com');
    });
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Ohjeet salasanan palautukseen on lähetetty tähän sähköpostiin.'
    );

    fireEvent.click(screen.getByRole('button', { name: 'Takaisin kirjautumiseen' }));
    expect(screen.getByLabelText('Salasana')).toBeInTheDocument();
    expect(
      screen.queryByText('Ohjeet salasanan palautukseen on lähetetty tähän sähköpostiin.')
    ).not.toBeInTheDocument();
  });

  it('renders update_password mode when isPasswordRecovery is true and clears recovery on close', async () => {
    const updatePassword = vi.fn().mockResolvedValue({ error: null });
    const clearPasswordRecovery = vi.fn();
    const showToast = vi.fn();
    const onClose = vi.fn();
    mockUseAuth.mockReturnValue(
      buildAuthMock({ isPasswordRecovery: true, updatePassword, clearPasswordRecovery })
    );
    mockUseTraining.mockReturnValue({ showToast });

    render(<AuthModal open onClose={onClose} />);

    expect(screen.getByLabelText('Uusi salasana')).toBeInTheDocument();
    expect(screen.getByLabelText('Salasana uudelleen')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Uusi salasana'), {
      target: { value: 'uusi12345' },
    });
    fireEvent.change(screen.getByLabelText('Salasana uudelleen'), {
      target: { value: 'vaara1234' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tallenna uusi salasana' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Salasanat eivät täsmää.');
    expect(updatePassword).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Salasana uudelleen'), {
      target: { value: 'uusi12345' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tallenna uusi salasana' }));

    await waitFor(() => {
      expect(updatePassword).toHaveBeenCalledWith('uusi12345');
      expect(showToast).toHaveBeenCalledWith('Salasana päivitetty.');
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Sulje ikkuna' }));
    expect(clearPasswordRecovery).toHaveBeenCalledTimes(1);
  });
});
