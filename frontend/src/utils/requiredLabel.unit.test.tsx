import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { requiredLabelIf } from './requiredLabel';

describe('requiredLabelIf', () => {
  it('adds the red asterisk only when required', () => {
    const { container: required } = render(<>{requiredLabelIf(true, 'Appointment')}</>);
    expect(required.querySelector('.required-asterisk')).not.toBeNull();
    expect(required.textContent).toBe('Appointment*');

    const { container: optional } = render(<>{requiredLabelIf(false, 'Appointment')}</>);
    expect(optional.querySelector('.required-asterisk')).toBeNull();
    expect(optional.textContent).toBe('Appointment');
  });
});
