import React, { useId, useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { Modal } from './Modal';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmVariant?: 'danger' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
  children?: React.ReactNode;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Vahvista',
  cancelLabel = 'Peruuta',
  confirmVariant = 'danger',
  onConfirm,
  onCancel,
  children,
}) => {
  const titleId = useId();
  const descId = useId();
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  return (
    <Modal
      open={open}
      onClose={onCancel}
      labelledBy={titleId}
      describedBy={descId}
      backdropClassName="modal-backdrop-confirm"
      initialFocusRef={cancelBtnRef}
    >
      <div className="modal-header modal-header-compact">
        <div className="modal-title-row">
          <div
            className={`modal-icon-badge ${
              confirmVariant === 'danger' ? 'modal-icon-badge-danger' : 'modal-icon-badge-info'
            }`}
          >
            <AlertTriangle size={16} />
          </div>
          <h2 id={titleId} className="card-title modal-title-reset">
            {title}
          </h2>
        </div>

        <button
          type="button"
          className="btn btn-ghost modal-close-btn"
          onClick={onCancel}
          aria-label="Sulje"
        >
          <X size={18} />
        </button>
      </div>

      <p id={descId} className="confirm-dialog-desc">
        {description}
      </p>

      {children && <div className="confirm-dialog-body">{children}</div>}

      <div className="confirm-dialog-actions">
        <button
          ref={cancelBtnRef}
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={onCancel}
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          className={`btn btn-sm ${confirmVariant === 'danger' ? 'btn-danger' : 'btn-primary'}`}
          onClick={onConfirm}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
};
