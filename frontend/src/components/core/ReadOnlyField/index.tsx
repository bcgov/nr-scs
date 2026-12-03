import type { FC, ReactNode } from 'react';

import './index.scss';

type Props = {
  label: string;
  /** The value as the user should read it — a decoded description, not a stored code. */
  value: ReactNode;
  /** Shown when there is no value. An em dash, unless the field deserves an explanation. */
  emptyText?: string;
  /**
   * Optional id on the value, for a field that was a read-only input and is still found by its id
   * (the E2E page objects read `#authorization-number` and the like). Omitted, the value has no id.
   */
  valueId?: string;
};

/**
 * One label-and-value pair, for a field the user may look at but not change.
 *
 * <p>The shape of a record's tombstone values: a small secondary-coloured label above the
 * value in body text. Deliberately <b>not</b> a disabled input — a greyed-out box invites a click
 * that does nothing, takes a tab stop for no reason, and sizes itself to the field it would have
 * been rather than to the value it holds.
 *
 * <p>An empty value reads as an em dash rather than as nothing at all, so a field with no answer
 * is visibly a field with no answer instead of a rendering fault.
 */
const ReadOnlyField: FC<Props> = ({ label, value, emptyText = '—', valueId }) => {
  const empty = value === null || value === undefined || value === '';
  return (
    <div className="read-only-field">
      <span className="read-only-field__label">{label}</span>
      <span className="read-only-field__value" id={valueId}>{empty ? emptyText : value}</span>
    </div>
  );
};

export default ReadOnlyField;
