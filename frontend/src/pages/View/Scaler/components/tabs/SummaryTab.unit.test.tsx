import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));

import { resetApiMock } from '@/config/tests/apiMock';
import { renderWithProviders } from '@/config/tests/renderWithProviders';

import SummaryTab from './SummaryTab';

beforeEach(() => resetApiMock());

/** The value under a field's label in the card's grid. */
const valueOf = (label: string) =>
  screen.getByText(label, { selector: '.read-only-field__label' }).nextElementSibling as HTMLElement;

describe('Scaler record — Summary tab', () => {
  const summary = {
    scalerLicenceNo: 'S1234',
    clientNumber: '00012345',
    orgUnitName: 'Chilliwack',
    issuedDate: '2020-04-01',
    expiryDate: null,
    oathTakenInd: 'Y',
    licenceStatus: 'VALID',
    licenceTypes: [{ code: 'SCS', description: 'Scaling' }, { code: 'WA', description: 'Waste' }],
  };

  it('shows the record as label-over-value fields in one card, the old header band included', () => {
    renderWithProviders(
      <SummaryTab
        summary={summary}
        tombstone={{
          scalerLicenceNo: 'S1234',
          clientName: 'SMITH',
          legalFirstName: 'JANE',
          regionName: 'South Coast',
          districtName: 'Chilliwack',
        }}
      />,
    );

    const card = screen.getByTestId('scaler-summary');
    expect(within(card).getByRole('heading', { name: 'Summary' })).toBeInTheDocument();
    expect(valueOf('Licence #')).toHaveTextContent('S1234');
    expect(valueOf('Name')).toHaveTextContent('SMITH, JANE');
    expect(valueOf('Scaler (Client / Loc)')).toHaveTextContent('00012345 / 00');
    expect(valueOf('Region')).toHaveTextContent('South Coast');
    expect(valueOf('District')).toHaveTextContent('Chilliwack');
    expect(valueOf('Licence Type(s)')).toHaveTextContent('Scaling, Waste');
    expect(valueOf('Scaler Oath Taken?')).toHaveTextContent('Yes');
    expect(screen.getByTestId('scaler-licence-status')).toHaveTextContent('Valid');
  });

  it('shows an em dash for a field with no value, and no empty status pill', () => {
    renderWithProviders(<SummaryTab summary={{ ...summary, licenceStatus: null }} tombstone={null} />);

    expect(valueOf('Expiry Date')).toHaveTextContent('—');
    expect(valueOf('Name')).toHaveTextContent('—');
    expect(valueOf('Licence Status')).toHaveTextContent('—');
    expect(screen.queryByTestId('scaler-licence-status')).not.toBeInTheDocument();
    // No tombstone: the district falls back to the summary's org unit, as the header band did.
    expect(valueOf('District')).toHaveTextContent('Chilliwack');
  });
});
