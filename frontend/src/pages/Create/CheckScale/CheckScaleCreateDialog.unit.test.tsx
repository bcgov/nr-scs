import { QueryClient } from '@tanstack/react-query';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));

const navigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigate };
});

import { apiMock, resetApiMock } from '@/config/tests/apiMock';
import { renderWithProviders } from '@/config/tests/renderWithProviders';
import ScaleSiteCheckScalesTab from '@/pages/View/ScaleSite/components/tabs/CheckScalesTab';
import ScalerCheckScalesTab from '@/pages/View/Scaler/components/tabs/CheckScalesTab';

import AddCheckScaleButton from './CheckScaleCreateDialog';

beforeEach(() => {
  resetApiMock();
  navigate.mockClear();
  apiMock.lov.getStaticLov.mockResolvedValue([{ code: 'F', description: 'Field' }]);
});

const dialog = () => screen.getByTestId('add-check-scale-dialog');
const byId = <T extends HTMLElement = HTMLInputElement>(id: string): T => {
  const el = dialog().querySelector<T>(`#${id}`);
  if (!el) {
    throw new Error(`No control #${id} in the dialog.`);
  }
  return el;
};
const button = (name: string) => within(dialog()).getByRole('button', { name: new RegExp(`^${name}$`) });

const openDialog = async () => {
  await userEvent.click(screen.getByRole('button', { name: /^Add Check Scale$/ }));
  await waitFor(() => expect(dialog()).toBeInTheDocument());
};

const fillStepOne = () => {
  fireEvent.click(byId('rt-log'));
  fireEvent.change(byId('ddn-check'), { target: { value: 'C123' } });
  fireEvent.change(byId('ddv-check'), { target: { value: '1' } });
  fireEvent.change(byId('ddn-orig'), { target: { value: 'O123' } });
  fireEvent.change(byId('ddv-orig'), { target: { value: '2' } });
};

const toStepTwo = async () => {
  apiMock.checkScale.validateCheckScale.mockResolvedValue({
    ok: true,
    checkScale: { timberMark: 'TM1234', scaleSiteIdNmbr: 'SS-1', speciesSummary: [] },
  });
  fillStepOne();
  await userEvent.click(button('Next'));
  await waitFor(() => expect(dialog().querySelector('#check-scale-type')).not.toBeNull());
};

const fillStepTwo = async () => {
  await waitFor(() => expect(byId<HTMLSelectElement>('check-scale-type').options.length).toBeGreaterThan(1));
  fireEvent.change(byId('check-scale-type'), { target: { value: 'F' } });
  fireEvent.change(byId('followed-good-practices'), { target: { value: 'Yes' } });
  fireEvent.change(byId('original-within-standard'), { target: { value: 'No' } });
  fireEvent.change(byId('orig-net'), { target: { value: '1000' } });
  fireEvent.change(byId('check-net'), { target: { value: '1010' } });
};

describe('Add Check Scale dialog', () => {
  it("shows a field's error once it is left, on either step, before Next / Add", async () => {
    renderWithProviders(<AddCheckScaleButton />);
    await openDialog();

    fireEvent.focusOut(byId('ddn-check'));
    expect(within(dialog()).getAllByText('Required.')).toHaveLength(1);

    await toStepTwo();
    expect(within(dialog()).queryByText(/is required/i)).not.toBeInTheDocument();
    fireEvent.focusOut(byId('original-within-standard'));
    expect(within(dialog()).getByText('Original within Standard is required.')).toBeInTheDocument();
    expect(within(dialog()).queryByText('Followed Good Practices is required.')).not.toBeInTheDocument();
  });

  it('opens on the page, without navigating, at step one', async () => {
    renderWithProviders(<AddCheckScaleButton />);

    await openDialog();

    expect(within(dialog()).getByText('Add Check Scale')).toBeInTheDocument();
    expect(byId('rt-log')).toBeInTheDocument();
    expect(byId('ddn-check')).toBeInTheDocument();
    expect(button('Cancel')).toBeInTheDocument();
    expect(button('Next')).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('shows step one errors in the dialog and calls nothing', async () => {
    renderWithProviders(<AddCheckScaleButton />);
    await openDialog();

    await userEvent.click(button('Next'));

    // Under each field, with no banner.
    expect((await within(dialog()).findAllByText('Required.')).length).toBeGreaterThan(0);
    expect(within(dialog()).queryByText('Please fix the errors below.')).toBeNull();
    expect(dialog().querySelector('.cds--inline-notification--error')).toBeNull();
    expect(apiMock.checkScale.validateCheckScale).not.toHaveBeenCalled();
  });

  it('closes on Cancel with nothing saved', async () => {
    renderWithProviders(<AddCheckScaleButton />);
    await openDialog();
    fillStepOne();

    await userEvent.click(button('Cancel'));

    await waitFor(() => expect(screen.queryByTestId('add-check-scale-dialog')).toBeNull());
    expect(apiMock.checkScale.validateCheckScale).not.toHaveBeenCalled();
    expect(apiMock.checkScale.createCheckScale).not.toHaveBeenCalled();
  });

  it('starts empty every time it opens: nothing typed before Cancel is remembered', async () => {
    renderWithProviders(<AddCheckScaleButton />);
    await openDialog();
    // Past Next too: step one's values used to be kept in the session and refill the next opening.
    await toStepTwo();
    await userEvent.click(button('Cancel'));
    await waitFor(() => expect(screen.queryByTestId('add-check-scale-dialog')).toBeNull());

    await openDialog();

    expect(byId('ddn-check')).toHaveValue('');
    expect(byId('ddv-check')).toHaveValue('');
    expect(byId('ddn-orig')).toHaveValue('');
    expect(byId('ddv-orig')).toHaveValue('');
    expect(sessionStorage.getItem('checkScaleDraft')).toBeNull();
  });

  it('goes to step two on Next, and back to step one on Back', async () => {
    renderWithProviders(<AddCheckScaleButton />);
    await openDialog();

    await toStepTwo();
    expect(byId('timber-mark')).toHaveTextContent('TM1234');
    expect(button('Add')).toBeInTheDocument();
    // Only what can change is an input; the values step one fixed read as ReadOnlyFields in the dialog's grid.
    expect(byId('timber-mark')).toHaveClass('read-only-field__value');
    expect(byId('ddn-check')).toHaveClass('read-only-field__value');
    expect(byId('orig-date')).toHaveClass('read-only-field__value');
    expect(byId('timber-mark').closest('.scs-dialog__fields')).not.toBeNull();
    expect(byId('orig-net').tagName).toBe('INPUT');
    expect(byId('check-scale-type').tagName).toBe('SELECT');

    await userEvent.click(button('Back'));
    await waitFor(() => expect(dialog().querySelector('#rt-log')).not.toBeNull());
    expect(byId('ddn-check')).toHaveValue('C123');
  });

  it('refuses to add while the step two fields are incomplete', async () => {
    renderWithProviders(<AddCheckScaleButton />);
    await openDialog();
    await toStepTwo();

    await userEvent.click(button('Add'));

    expect((await within(dialog()).findAllByText(/is required/i)).length).toBeGreaterThan(0);
    expect(apiMock.checkScale.createCheckScale).not.toHaveBeenCalled();
  });

  it('creates the check scale, drops the tab lists and opens the new record', async () => {
    apiMock.checkScale.createCheckScale.mockResolvedValue({ checkScaleId: 77 });
    const queryClient = new QueryClient();
    queryClient.setQueryData(['scaler-check-scales', 'L1', 'All'], { checkScales: [] });
    queryClient.setQueryData(['scale-site-check-scales', 'S1', ''], { checkScales: [] });
    renderWithProviders(<AddCheckScaleButton />, { queryClient });
    await openDialog();
    await toStepTwo();
    await fillStepTwo();

    await userEvent.click(button('Add'));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/check-scales/view/77'));
    expect(apiMock.checkScale.createCheckScale.mock.calls[0][0]).toMatchObject({
      checkScaleTypeCode: 'F',
      followedGoodPracticeInd: 'Y',
      originalWithinStandardInd: 'N',
      originalScaleNetValue: 1000,
      checkScaleNetValue: 1010,
      chkLogTallyDocNo: 'C123',
      orgLogTallyDocNo: 'O123',
    });
    expect(queryClient.getQueryData(['scaler-check-scales', 'L1', 'All'])).toBeUndefined();
    expect(queryClient.getQueryData(['scale-site-check-scales', 'S1', ''])).toBeUndefined();
    await waitFor(() => expect(screen.queryByTestId('add-check-scale-dialog')).toBeNull());
  });

  it('keeps a failed create in the dialog with its error', async () => {
    apiMock.checkScale.createCheckScale.mockRejectedValue(new Error('Create refused.'));
    renderWithProviders(<AddCheckScaleButton />);
    await openDialog();
    await toStepTwo();
    await fillStepTwo();

    await userEvent.click(button('Add'));

    expect((await within(dialog()).findAllByText(/Create refused\./i)).length).toBeGreaterThan(0);
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe('Add Check Scale from the record tabs', () => {
  it.each([
    ['Scaler', () => <ScalerCheckScalesTab isActive scalerLicenceNo="1234" />],
    ['Scale Site', () => <ScaleSiteCheckScalesTab isActive scaleSiteIdNmbr="520" />],
  ])('opens the dialog from the %s Check Scales tab', async (_name, ui) => {
    apiMock.checkScale.getScalerCheckScales.mockResolvedValue({ checkScales: [] });
    apiMock.checkScale.getScaleSiteCheckScales.mockResolvedValue({ checkScales: [] });
    renderWithProviders(ui());

    await openDialog();

    expect(byId('ddn-check')).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('withholds the button from a role without CHECK_SCALE_CREATE', () => {
    renderWithProviders(<ScalerCheckScalesTab isActive scalerLicenceNo="1234" />, { roles: [] });

    expect(screen.queryByRole('button', { name: /^Add Check Scale$/ })).toBeNull();
  });
});
