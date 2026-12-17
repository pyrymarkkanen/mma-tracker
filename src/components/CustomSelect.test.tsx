import '@testing-library/jest-dom/vitest';
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CustomSelect, CustomSelectOption } from './CustomSelect';
import { Modal } from './Modal';

const OPTIONS: readonly CustomSelectOption[] = [
  { value: 'a', label: 'Ensimmäinen' },
  { value: 'b', label: 'Toinen', badge: 4 },
  { value: 'c', label: 'Estetty', disabled: true },
  { value: 'd', label: 'Neljäs', tone: 'danger' },
];

function mockMatchMedia(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe('CustomSelect', () => {
  beforeEach(() => {
    mockMatchMedia(false);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('opens desktop popover on click and selects an option', () => {
    const onChange = vi.fn();
    render(
      <div>
        <label htmlFor="test-select">Valinta</label>
        <CustomSelect
          id="test-select"
          value="a"
          onChange={onChange}
          options={OPTIONS}
        />
      </div>
    );

    const trigger = screen.getByLabelText('Valinta');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    const listbox = screen.getByRole('listbox');
    expect(listbox).toBeInTheDocument();

    fireEvent.click(screen.getByRole('option', { name: /Toinen/i }));
    expect(onChange).toHaveBeenCalledWith('b');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('supports keyboard navigation (ArrowDown, ArrowUp, Enter, Escape)', () => {
    const Controlled = () => {
      const [val, setVal] = useState('a');
      return (
        <CustomSelect
          ariaLabel="Valinta"
          value={val}
          onChange={setVal}
          options={OPTIONS}
        />
      );
    };
    render(<Controlled />);

    const trigger = screen.getByRole('combobox', { name: 'Valinta' });
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    // Move from 'a' (0) -> 'b' (1), skipping disabled 'c' (2) -> 'd' (3)
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    fireEvent.keyDown(window, { key: 'Enter' });

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(trigger).toHaveTextContent('Neljäs');

    // Reopen and close with Escape
    fireEvent.keyDown(trigger, { key: 'ArrowUp' });
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('closes popover on Escape without closing parent Modal', () => {
    const onModalClose = vi.fn();
    const onChange = vi.fn();

    render(
      <Modal open={true} onClose={onModalClose} labelledBy="parent-modal-title">
        <h2 id="parent-modal-title">Modaali</h2>
        <CustomSelect
          ariaLabel="Aihealue"
          value="a"
          onChange={onChange}
          options={OPTIONS}
        />
      </Modal>
    );

    fireEvent.click(screen.getByRole('combobox', { name: 'Aihealue' }));
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onModalClose).not.toHaveBeenCalled();
  });

  it('renders a bottom sheet with sheetTitle in mobile viewport and selects an option', () => {
    mockMatchMedia(true);
    const onChange = vi.fn();

    render(
      <CustomSelect
        ariaLabel="Lihasryhmä"
        sheetTitle="Valitse lihasryhmä"
        value="a"
        onChange={onChange}
        options={OPTIONS}
      />
    );

    fireEvent.click(screen.getByRole('combobox', { name: 'Lihasryhmä' }));
    const sheetDialog = screen.getByRole('dialog', { name: 'Valitse lihasryhmä' });
    expect(sheetDialog).toBeInTheDocument();

    fireEvent.click(screen.getByRole('option', { name: /Toinen/i }));
    expect(onChange).toHaveBeenCalledWith('b');
    expect(screen.queryByRole('dialog', { name: 'Valitse lihasryhmä' })).not.toBeInTheDocument();
  });

  it('does not open when disabled', () => {
    render(
      <CustomSelect
        ariaLabel="Estetty valikko"
        disabled
        value="a"
        onChange={vi.fn()}
        options={OPTIONS}
      />
    );

    const trigger = screen.getByRole('combobox', { name: 'Estetty valikko' });
    expect(trigger).toBeDisabled();
    fireEvent.click(trigger);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});
