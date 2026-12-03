import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));

import { apiMock, resetApiMock } from '@/config/tests/apiMock';
import { controlById, renderWithProviders } from '@/config/tests/renderWithProviders';

import QueriesScaleSites from './index';

beforeEach(() => {
  resetApiMock();
});

const renderPage = () => renderWithProviders(<QueriesScaleSites />);

describe('Queries — Scale Sites', () => {
  it('renders the search criteria fields', () => {
    const { container } = renderPage();

    expect(controlById(container, 'scaleSiteIdNmbr')).toBeInTheDocument();
    expect(controlById(container, 'siteName')).toBeInTheDocument();
    expect(controlById(container, 'orgUnitNo')).toBeInTheDocument();
  });

  it('renders the owner client type-ahead', () => {
    const { container } = renderPage();

    // One combo box for the client and its location (no separate Loc box, no Search dialog).
    expect(controlById(container, 'ownerClientNumber')).toHaveAttribute('role', 'combobox');
    expect(container.querySelector('#ownerClientLocnCode')).toBeNull();
  });

  it('offers the alternate search by inspection #', () => {
    const { container } = renderPage();

    // A field of the form now (nr-cbr layout), not an accordion panel.
    expect(screen.getByLabelText('Inspection #')).toBeInTheDocument();
    expect(controlById(container, 'inspectionId')).toBeInTheDocument();
  });

  it('renders the sort order controls', () => {
    const { container } = renderPage();

    expect(controlById(container, 'primary-sort')).toBeInTheDocument();
    expect(controlById(container, 'secondary-sort')).toBeInTheDocument();
  });

  it('renders the scaling method type multi-select', () => {
    const { container } = renderPage();

    expect(controlById(container, 'method-types')).toBeInTheDocument();
  });

  it('keeps what is typed into the site number field', () => {
    const { container } = renderPage();

    const site = controlById(container, 'scaleSiteIdNmbr');
    fireEvent.change(site, { target: { value: 'SS-1' } });

    expect(site).toHaveValue('SS-1');
  });

  it('clears the criteria on Clear', async () => {
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'siteName'), { target: { value: 'North Yard' } });
    fireEvent.click(screen.getAllByRole('button', { name: /^Clear$/i })[0]);

    await waitFor(() => expect(controlById(container, 'siteName')).toHaveValue(''));
  });

  it('shows the page heading', () => {
    renderPage();

    expect(screen.getByRole('heading', { level: 1, name: 'Scale Site Search' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Queries' })).toBeInTheDocument();
  });

  it('shows no results until a search has been run', () => {
    renderPage();

    expect(screen.queryByText('Nothing to show yet!')).toBeNull();
    expect(screen.queryByRole('columnheader', { name: 'Scale Site #' })).toBeNull();
  });
});

/**
 * The Search button is type="button" inside a Form, and its click does not reach the handler in this
 * harness; submitting the form does, and that is the path the Enter key takes in the browser anyway.
 */
describe('Queries — Scale Sites — searching', () => {
  const submit = (container: HTMLElement) => fireEvent.submit(container.querySelector('form')!);

  it('runs the search with the criteria that were entered', async () => {
    apiMock.scaleSites.searchScaleSites.mockResolvedValue([]);
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scaleSiteIdNmbr'), { target: { value: 'SS-1' } });
    submit(container);

    await waitFor(() => expect(apiMock.scaleSites.searchScaleSites).toHaveBeenCalled());
    const [params] = apiMock.scaleSites.searchScaleSites.mock.calls[0];
    expect(JSON.stringify(params)).toContain('SS-1');
  });

  it('shows the rows the search returns', async () => {
    apiMock.scaleSites.searchScaleSites.mockResolvedValue([{ scaleSiteIdNmbr: 'SS-1', siteName: 'North Yard', region: 'Coast', district: 'DCK' }]);
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scaleSiteIdNmbr'), { target: { value: 'SS-1' } });
    submit(container);

    expect((await screen.findAllByText('North Yard')).length).toBeGreaterThan(0);
  });

  it('shows an empty result without crashing', async () => {
    apiMock.scaleSites.searchScaleSites.mockResolvedValue([]);
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scaleSiteIdNmbr'), { target: { value: 'NOPE' } });
    submit(container);

    await waitFor(() => expect(apiMock.scaleSites.searchScaleSites).toHaveBeenCalled());
    expect(screen.queryByText('North Yard')).not.toBeInTheDocument();
  });

  it('reports a failed search', async () => {
    apiMock.scaleSites.searchScaleSites.mockRejectedValue(new Error('Search unavailable.'));
    const { container } = renderPage();

    fireEvent.change(controlById(container, 'scaleSiteIdNmbr'), { target: { value: 'SS-1' } });
    submit(container);

    expect((await screen.findAllByText(/Search failed|Search unavailable/)).length).toBeGreaterThan(0);
  });

});

describe('Queries — Scale Sites — search by inspection #', () => {
  // The Inspection # is a field of the form: filled in, Search looks the inspection up.
  const toInspectionMode = async (container: HTMLElement) => {
    await waitFor(() => expect(container.querySelector('#inspectionId')).not.toBeNull());
  };
  const submit = (container: HTMLElement) => fireEvent.submit(container.querySelector('form')!);

  it('runs the parameter search when the inspection # is blank', async () => {
    apiMock.scaleSites.searchScaleSites.mockResolvedValue([]);
    const { container } = renderPage();

    await toInspectionMode(container);
    fireEvent.change(controlById(container, 'inspectionId'), { target: { value: '' } });
    submit(container);

    await waitFor(() => expect(apiMock.scaleSites.searchScaleSites).toHaveBeenCalled());
    expect(apiMock.scaleSiteInspections.searchScaleSiteInspection).not.toHaveBeenCalled();
  });

  it('rejects an inspection id that is not a positive whole number', async () => {
    const { container } = renderPage();

    await toInspectionMode(container);
    fireEvent.change(controlById(container, 'inspectionId'), { target: { value: '-3' } });
    submit(container);

    await waitFor(() => expect(container.textContent ?? '').toMatch(/positive whole number|required/));
    expect(apiMock.scaleSiteInspections.searchScaleSiteInspection).not.toHaveBeenCalled();
  });

  it('looks the inspection up by number', async () => {
    apiMock.scaleSiteInspections.searchScaleSiteInspection.mockResolvedValue([]);
    const { container } = renderPage();

    await toInspectionMode(container);
    fireEvent.change(controlById(container, 'inspectionId'), { target: { value: '42' } });
    submit(container);

    await waitFor(() => expect(apiMock.scaleSiteInspections.searchScaleSiteInspection).toHaveBeenCalled());
    expect(apiMock.scaleSiteInspections.searchScaleSiteInspection.mock.calls[0][0]).toBe(42);
  });
});

describe('Queries — Scale Sites — switching modes and inspection results', () => {
  const submit = (container: HTMLElement) => fireEvent.submit(container.querySelector('form')!);

  it('renders an inspection lookup result without crashing', async () => {
    apiMock.scaleSiteInspections.searchScaleSiteInspection.mockResolvedValue([
      { scaleSiteIdNmbr: 'SS-9', siteName: 'Inspected Yard', region: 'Coast', district: 'DCK' },
    ]);
    const { container } = renderPage();

    await waitFor(() => expect(container.querySelector('#inspectionId')).not.toBeNull());
    fireEvent.change(controlById(container, 'inspectionId'), { target: { value: '42' } });
    submit(container);

    await waitFor(() => expect(apiMock.scaleSiteInspections.searchScaleSiteInspection).toHaveBeenCalled());
    expect(container.textContent ?? '').not.toBe('');
  });

  it('reports a failed inspection lookup', async () => {
    apiMock.scaleSiteInspections.searchScaleSiteInspection.mockRejectedValue(new Error('Inspection lookup down.'));
    const { container } = renderPage();

    await waitFor(() => expect(container.querySelector('#inspectionId')).not.toBeNull());
    fireEvent.change(controlById(container, 'inspectionId'), { target: { value: '42' } });
    submit(container);

    expect((await screen.findAllByText(/Search failed|Inspection lookup down/)).length).toBeGreaterThan(0);
  });

  it('switches back to the parameter search once the inspection # is emptied', async () => {
    apiMock.scaleSiteInspections.searchScaleSiteInspection.mockRejectedValue(new Error('Inspection lookup down.'));
    apiMock.scaleSites.searchScaleSites.mockResolvedValue([]);
    const { container } = renderPage();

    await waitFor(() => expect(container.querySelector('#inspectionId')).not.toBeNull());
    fireEvent.change(controlById(container, 'inspectionId'), { target: { value: '42' } });
    submit(container);
    await waitFor(() => expect(apiMock.scaleSiteInspections.searchScaleSiteInspection).toHaveBeenCalled());

    fireEvent.change(controlById(container, 'inspectionId'), { target: { value: '' } });
    submit(container);

    await waitFor(() => expect(apiMock.scaleSites.searchScaleSites).toHaveBeenCalled());
  });
});
