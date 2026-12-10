import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import ExternalLink from './index';

describe('ExternalLink', () => {
  it('opens an in-app route in a new tab, safely, and says so to a screen reader', () => {
    render(
      <MemoryRouter>
        <ExternalLink to="/scalers/view/0001">0001</ExternalLink>
      </MemoryRouter>,
    );
    const link = screen.getByRole('link', { name: '0001 (opens in a new tab)' });
    expect(link).toHaveAttribute('href', '/scalers/view/0001');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('opens an outside address in a new tab', () => {
    render(<ExternalLink href="https://example.org">Help</ExternalLink>);
    expect(screen.getByRole('link', { name: 'Help (opens in a new tab)' })).toHaveAttribute('target', '_blank');
  });
});
