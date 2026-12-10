import { Modal, type ModalProps } from '@carbon/react';
import type { FC, ReactNode } from 'react';

import './index.scss';

type DialogProps = Omit<ModalProps, 'passiveModal' | 'modalHeading' | 'children'> & {
  /** The dialog's heading: what it does, e.g. "Add Authorization" or "Edit appointment". */
  heading: ReactNode;
  children: ReactNode;
  /**
   * 'form' (default): nr-cbr's form dialog — about 60% of a wide screen, room for a row of fields.
   * 'confirm': Carbon's small dialog, for a sentence and two buttons.
   * 'wide': a dialog holding a search and its results table.
   */
  variant?: 'form' | 'confirm' | 'wide';
  /** On the dialog root, for tests and page objects. */
  'data-testid'?: string;
};

/** Carbon's Modal size for each variant, when the caller does not pass one. */
const VARIANT_SIZE: Record<NonNullable<DialogProps['variant']>, ModalProps['size']> = {
  form: 'md',
  confirm: 'sm',
  wide: 'lg',
};

/**
 * A dialog as nr-cbr draws them (its `components/Modal` and the Structure page's monitoring-item
 * dialog): Carbon's Modal without Carbon's footer — the dialog's own buttons sit bottom-right in
 * {@link DialogActions} — that does not close on a click outside it (a half-filled form is not thrown
 * away by a stray click), and that puts focus in its first field rather than on the close button.
 *
 * <p>Lay fields out in `scs-dialog__fields` (a grid: two or three to a row, one on a narrow screen),
 * a full-width field (a comment) in `scs-dialog__wide`.
 */
const Dialog: FC<DialogProps> = ({
  heading,
  children,
  variant = 'form',
  className,
  size,
  preventCloseOnClickOutside = true,
  ...rest
}) => (
  <Modal
    // The first field the user can type in: read-only and disabled fields (an Issue # or a key shown for
    // reference) are skipped.
    selectorPrimaryFocus="input:not([type='hidden']):not([readonly]):not([disabled]), select:not([disabled]), textarea:not([readonly]):not([disabled]), button:not(.cds--modal-close)"
    {...rest}
    modalHeading={heading}
    passiveModal
    preventCloseOnClickOutside={preventCloseOnClickOutside}
    size={size ?? VARIANT_SIZE[variant]}
    className={['scs-dialog', `scs-dialog--${variant}`, className].filter(Boolean).join(' ')}
  >
    {children}
  </Modal>
);

/**
 * The dialog's buttons, bottom-right — the eye lands on the fields first and finishes on the action:
 * Cancel (tertiary) then the dialog's action (primary: "Add", "Save"; danger for a delete).
 */
export const DialogActions: FC<{ children: ReactNode }> = ({ children }) => (
  <div className="scs-dialog__actions">{children}</div>
);

export default Dialog;
