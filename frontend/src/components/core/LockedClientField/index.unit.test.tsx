import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));

import { apiMock, resetApiMock } from '@/config/tests/apiMock';
import { renderWithProviders } from '@/config/tests/renderWithProviders';

import LockedClientField from './index';

const pageOf = (content: unknown[]) =>
  ({ content, totalElements: content.length, totalPages: 1, pageNumber: 0, pageSize: 1 }) as never;

beforeEach(() => resetApiMock());

describe('LockedClientField', () => {
  it('shows the client number and name as read-only text, not an input', async () => {
    apiMock.client.searchClients.mockResolvedValue(
      pageOf([{ clientNumber: '00000001', clientLocnCode: '00', companyName: 'ACME LOGGING LTD.' }]),
    );
    const { container } = renderWithProviders(
      <LockedClientField label="Scaler (Client)" clientNumber="00000001" valueId="scalerClient" />,
    );

    expect(screen.getByText('Scaler (Client)')).toBeInTheDocument();
    await waitFor(() =>
      expect(container.querySelector('#scalerClient')).toHaveTextContent('00000001 · ACME LOGGING LTD.'),
    );
    expect(container.querySelector('input')).toBeNull();
  });

  it("uses a person's name when the client is an individual", async () => {
    apiMock.client.searchClients.mockResolvedValue(
      pageOf([{ clientNumber: '00000002', lastName: 'SMITH', firstName: 'JO' }]),
    );
    const { container } = renderWithProviders(<LockedClientField label="Client" clientNumber="00000002" valueId="c" />);

    await waitFor(() => expect(container.querySelector('#c')).toHaveTextContent('00000002 · SMITH, JO'));
  });

  it('shows the number alone when the name cannot be found', async () => {
    apiMock.client.searchClients.mockRejectedValue(new Error('down'));
    const { container } = renderWithProviders(<LockedClientField label="Client" clientNumber="00000003" valueId="c" />);

    await waitFor(() => expect(apiMock.client.searchClients).toHaveBeenCalled());
    expect(container.querySelector('#c')).toHaveTextContent(/^00000003$/);
  });
});
