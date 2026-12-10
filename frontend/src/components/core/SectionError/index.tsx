import { WarningFilled } from '@carbon/icons-react';
import type { FC, ReactNode } from 'react';

import './index.scss';

type Props = {
  /** The rule's message. Nothing renders when it is empty. */
  message?: ReactNode;
  /** Optional id, e.g. for a field's `aria-describedby`. */
  id?: string;
  className?: string;
  testId?: string;
};

/**
 * A client-side validation error that belongs to a section, group or table rather than one field
 * ("either the Appointment or the Exam section, not both", "add at least one site"). Render it where the
 * rule applies — under the section's subtitle or the group's table — in place of a page banner: the
 * banner is kept for API failures.
 *
 * It looks like Carbon's field error (`cds--form-requirement`), and its `--invalid` class is what
 * `utils/scrollToError` looks for, so a submit that fails only on this rule still scrolls to it.
 */
const SectionError: FC<Props> = ({ message, id, className, testId = 'section-error' }) => {
  if (message === undefined || message === null || message === '' || message === false) {
    return null;
  }
  return (
    <div
      id={id}
      role="alert"
      data-testid={testId}
      className={['scs-section-error', 'scs-section-error--invalid', className].filter(Boolean).join(' ')}
    >
      <WarningFilled size={16} className="scs-section-error__icon" aria-hidden="true" />
      <span className="cds--form-requirement scs-section-error__text">{message}</span>
    </div>
  );
};

export default SectionError;
