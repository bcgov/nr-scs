import React from 'react';

/**
 * A required field's label: the text and a red asterisk. The asterisk always carries the global
 * `required-asterisk` class (styles/_cbr-layout.scss), so it is red wherever the field is — a dialog
 * renders outside its page's container, where a page-scoped class would not reach. `className` is
 * kept for callers that space or target their own.
 */
export const requiredLabel = (text: string, className?: string): React.ReactElement => (
  <span>
    {text}
    <span className={['required-asterisk', className].filter(Boolean).join(' ')} aria-hidden="true">
      *
    </span>
  </span>
);

/**
 * A label that carries the asterisk only while the field is required in the form's current state —
 * e.g. a section required only when the record has no appointment or exam yet. Derive `required` from
 * the same rule the form validates with, so the asterisk and the "is required" message agree.
 */
export const requiredLabelIf = (
  required: boolean,
  text: string,
  className?: string,
): React.ReactElement | string => (required ? requiredLabel(text, className) : text);
