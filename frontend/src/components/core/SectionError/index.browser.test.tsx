import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import SectionError from './index';

describe('SectionError', () => {
  it('renders the message as an alert carrying the class scrollToError looks for', () => {
    render(<SectionError message="Add at least one site." />);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Add at least one site.');
    expect(alert.className).toContain('--invalid');
  });

  it('renders nothing without a message', () => {
    const { container } = render(<SectionError message={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
