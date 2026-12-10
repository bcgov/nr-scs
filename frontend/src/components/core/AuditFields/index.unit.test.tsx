import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { AuthContext } from '@/context/auth/AuthContext';
import type { AuditDetails } from '@/services/audit.types';
import { renderWithProviders, testAuthContext, testUser } from '@/config/tests/renderWithProviders';

import AuditFields from './index';

const audit = (overrides: Partial<AuditDetails> = {}): AuditDetails =>
  ({
    entryUserid: 'IDIR\\JSMITH',
    entryTimestamp: '2026-01-31T14:30:22Z',
    updateUserid: 'IDIR\\ABROWN',
    updateTimestamp: '2026-02-01T09:05:00Z',
    revisionCount: 3,
    ...overrides,
  }) as AuditDetails;

/** Renders with an auth context whose user signed in through a non-IDIR provider. */
const renderAsBceid = (ui: React.ReactElement) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const user = { ...testUser([]), idpProvider: 'BCEIDBUSINESS' };
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={testAuthContext(user)}>{ui}</AuthContext.Provider>
    </QueryClientProvider>,
  );
};

/** The value under a field's label. */
const valueOf = (label: string) =>
  screen.getByText(label, { selector: '.read-only-field__label' }).nextElementSibling?.textContent;

describe('AuditFields', () => {
  it('shows the four audit fields, labelled, as cells of the host card\'s grid (UC-SYS-005)', () => {
    renderWithProviders(<AuditFields audit={audit()} />);

    const block = screen.getByTestId('audit-fields');
    // No box of its own: the fields continue the card's grid (display: contents), with no rule above.
    expect(block).toHaveClass('audit-fields--inline');
    expect(
      [...block.querySelectorAll('.read-only-field__label')].map((label) => label.textContent),
    ).toEqual(['Created On', 'Created By', 'Updated On', 'Updated By']);
    expect(valueOf('Created By')).toBe('IDIR\\JSMITH');
    expect(valueOf('Updated By')).toBe('IDIR\\ABROWN');
    expect(screen.queryByText('Revision Count')).not.toBeInTheDocument();
  });

  it('has a grid of its own where the host has none (standalone)', () => {
    renderWithProviders(<AuditFields audit={audit()} layout="standalone" />);

    expect(screen.getByTestId('audit-fields').querySelector('.record-card__fields')).not.toBeNull();
  });

  it('shows the timestamps in Pacific time as YYYY-MM-DD hh:mm:ss', () => {
    renderWithProviders(<AuditFields audit={audit()} />);

    // 14:30:22Z on 31 Jan is 06:30:22 in Vancouver (UTC-8, standard time).
    expect(valueOf('Created On')).toBe('2026-01-31 06:30:22');
    expect(valueOf('Updated On')).toBe('2026-02-01 01:05:00');
  });

  it('shows "—" for a field the record does not carry', () => {
    renderWithProviders(<AuditFields audit={audit({ updateUserid: null, updateTimestamp: null })} />);

    expect(valueOf('Updated By')).toBe('—');
    expect(valueOf('Updated On')).toBe('—');
  });

  it('shows a skeleton while the record loads', () => {
    const { container } = renderWithProviders(<AuditFields audit={undefined} loading />);

    expect(container.querySelector('.cds--skeleton__text')).not.toBeNull();
    expect(screen.queryByText('Created By')).not.toBeInTheDocument();
  });

  it('withholds the audit trail from a non-IDIR user — the user ids are other people\'s', () => {
    renderAsBceid(<AuditFields audit={audit()} />);

    expect(screen.queryByTestId('audit-fields')).not.toBeInTheDocument();
    expect(screen.queryByText('IDIR\\JSMITH')).not.toBeInTheDocument();
  });
});
