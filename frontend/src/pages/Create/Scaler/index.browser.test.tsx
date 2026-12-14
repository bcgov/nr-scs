import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../../../config/tests/setup-env';
import type { AuthContextType } from '../../../context/auth/AuthContext';
import * as authModule from '../../../context/auth/useAuth';
import { SYS_ADMIN_ROLE } from '@/context/auth/types';
import * as lovOptionsModule from '../../../hooks/useLovOptions';
import { REGION_DISTRICT_LOV } from '../../../hooks/useCurrentDistricts';
import { GRADING_CODE_APPOINTMENT_TYPE_LOV } from '../../../utils/lovCache';

import ScalerCreatePage from './index';

type ClientLocComboMockProps = {
  id: string;
  titleText?: ReactNode;
  clientNumber: string;
  clientLocnCode: string;
  onChange: (clientNumber: string, clientLocnCode: string) => void;
  fixedLocnCode?: string;
  invalid?: boolean;
  invalidText?: string;
};

type DateInputMockProps = {
  id: string;
  value?: string;
  onChange?: (value: string) => void;
  ariaLabel?: string;
  invalid?: boolean;
  invalidText?: string;
};

type DistrictSelectMockProps = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  labelText?: ReactNode;
  invalid?: boolean;
  invalidText?: string;
};

const mockNavigate = vi.fn();
const mockCreateScaler = vi.fn();
/** The existing-scaler lookup by client number; by default the client has none. */
const mockSearchScalers = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');

  return Object.assign({}, actual, {
    ['useNavigate']: () => mockNavigate,
  });
});

vi.mock('@/context/auth/useAuth', () => ({
  useAuth: vi.fn(),
}));

vi.mock('@/hooks/useLovOptions', () => ({
  useLovOptions: vi.fn(),
}));

vi.mock('@/services/APIs', () => ({
  default: {
    scalers: {
      createScaler: (...args: unknown[]) => mockCreateScaler(...args),
      searchScalers: (...args: unknown[]) => mockSearchScalers(...args),
    },
    lov: {
      getGradingCodeAppointmentTypeLov: vi.fn(),
      getScalerTrainingTypeLov: vi.fn(),
    },
  },
}));

// Renders the title's children too: the page actions sit beside the title (`page-title-actions`).
vi.mock('@/components/core/PageTitle', () => ({
  default: ({ title, children }: { title: string; children?: import('react').ReactNode }) => (
    <div>
      {title}
      {children}
    </div>
  ),
}));

vi.mock('@/pages/Queries/Client', () => ({
  default: () => <div>Client Search</div>,
}));

// The client type-ahead, as a plain box; a fixed location is what every change reports.
vi.mock('@/components/core/ClientLocCombo', () => ({
  default: ({
    id,
    titleText,
    clientNumber,
    clientLocnCode,
    onChange,
    fixedLocnCode,
    invalid,
    invalidText,
  }: ClientLocComboMockProps) => (
    <div>
      <div>{titleText}</div>
      <input
        id={id}
        aria-label="Scaler Client"
        value={clientNumber}
        onChange={(e) => onChange(e.target.value, fixedLocnCode ?? clientLocnCode)}
        aria-invalid={invalid ? 'true' : 'false'}
      />
      <output aria-label="Scaler Location" data-fixed={fixedLocnCode}>
        {clientLocnCode}
      </output>
      {invalidText ? <div>{invalidText}</div> : null}
    </div>
  ),
}));

vi.mock('@/components/core/DateInput', () => ({
  default: ({ id, value = '', onChange, ariaLabel, invalid, invalidText }: DateInputMockProps) => (
    <div>
      <input
        id={id}
        aria-label={ariaLabel ?? id}
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        aria-invalid={invalid ? 'true' : 'false'}
      />
      {invalidText ? <div>{invalidText}</div> : null}
    </div>
  ),
}));

vi.mock('@/components/core/DistrictSelect', () => ({
  default: ({ id = 'district', value, onChange, labelText, invalid, invalidText }: DistrictSelectMockProps) => (
    <div>
      <label htmlFor={id}>{labelText}</label>
      <select
        id={id}
        aria-label="District"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={invalid ? 'true' : 'false'}
      >
        <option value="">Select</option>
        <option value="1">District 1</option>
      </select>
      {invalidText ? <div>{invalidText}</div> : null}
    </div>
  ),
}));

describe('ScalerCreatePage', () => {
  const mockUseAuth = vi.mocked(authModule.useAuth);
  const mockUseLovOptions = vi.mocked(lovOptionsModule.useLovOptions);
  const createAuthContextValue = (): AuthContextType => ({
    // An administrator, so permission-gated controls render: these tests are about the
    // component behaviour, not authorization (see permissions.unit.test.ts for that).
    user: { roles: [SYS_ADMIN_ROLE], privileges: { [SYS_ADMIN_ROLE]: null } },
    isLoggedIn: true,
    isLoading: false,
    login: vi.fn(),
    logout: vi.fn(),
    userToken: vi.fn().mockResolvedValue('token'),
  });

  beforeEach(() => {
    mockSearchScalers.mockReset();
    mockSearchScalers.mockResolvedValue({ content: [], totalElements: 0, totalPages: 0, pageNumber: 0, pageSize: 1 });
    mockNavigate.mockReset();
    mockCreateScaler.mockReset();
    mockCreateScaler.mockResolvedValue({ scalerLicenceNo: '1234' });

    mockUseAuth.mockReturnValue(createAuthContextValue());

    mockUseLovOptions.mockImplementation((_loader, opts) => {
      // The current districts (useCurrentDistricts), which the form validates Reg / Dist against.
      if (opts?.cacheKey === REGION_DISTRICT_LOV) {
        return { data: [{ code: '1', description: 'District 1' }], isLoading: false, error: null };
      }

      if (opts?.cacheKey === GRADING_CODE_APPOINTMENT_TYPE_LOV) {
        return {
          data: [
            {
              code: '1',
              description: 'Official appointment',
              scalerAppointmentType: 'O',
              scaleGradingSystemCode: 'SG',
            },
          ],
          isLoading: false,
          error: null,
        };
      }

      return {
        data: [
          {
            code: '10',
            description: 'Initial exam',
            scalerTrainingClassCode: 'A',
          },
        ],
        isLoading: false,
        error: null,
      };
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  const renderPage = () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <ScalerCreatePage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  };

  const fillCoreFields = () => {
    fireEvent.change(screen.getByLabelText('Scaler Client'), { target: { value: '12345678' } });
    fireEvent.change(screen.getByLabelText('District'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Effective Date'), { target: { value: '2025-01-15' } });
    fireEvent.change(document.getElementById('scaler-oath-taken') as HTMLSelectElement, { target: { value: 'Yes' } });
  };

  it('says at once that the chosen client already has a scaler, without waiting for Save', async () => {
    mockSearchScalers.mockResolvedValue({
      content: [{ scalerLicenceNo: '0001', clientNumber: '12345678' }],
      totalElements: 1,
      totalPages: 1,
      pageNumber: 0,
      pageSize: 1,
    });
    renderPage();

    fireEvent.change(screen.getByLabelText('Scaler Client'), { target: { value: '12345678' } });

    expect(
      await screen.findAllByText('A scaler already exists for this client (licence 0001).'),
    ).not.toHaveLength(0);
    expect(mockSearchScalers).toHaveBeenCalledWith(
      { clientNumber: '12345678' },
      { pageNumber: 0, pageSize: 1 },
      expect.anything(),
    );
    expect(mockCreateScaler).not.toHaveBeenCalled();
  });

  it('says nothing about a client that has no scaler yet', async () => {
    renderPage();

    fireEvent.change(screen.getByLabelText('Scaler Client'), { target: { value: '12345678' } });

    await waitFor(() => expect(mockSearchScalers).toHaveBeenCalled());
    expect(screen.queryByText(/A scaler already exists for this client/)).toBeNull();
  });

  it('keeps location fixed at 00', () => {
    renderPage();

    const location = screen.getByLabelText('Scaler Location');
    expect(location).toHaveTextContent('00');
    // Only location-00 clients are suggested, and the location stays 00 whatever is picked or typed.
    expect(location).toHaveAttribute('data-fixed', '00');

    fireEvent.change(screen.getByLabelText('Scaler Client'), { target: { value: '12345678' } });

    expect(screen.getByLabelText('Scaler Location')).toHaveTextContent('00');
  });

  it('highlights the missing appointment field and saves once the appointment path is complete', async () => {
    renderPage();
    fillCoreFields();

    fireEvent.change(document.getElementById('appointment') as HTMLSelectElement, { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Appointment Effective Date'), { target: { value: '2025-01-15' } });

    fireEvent.click(screen.getByRole('button', { name: /^Save$/ }));

    expect(mockCreateScaler).not.toHaveBeenCalled();
    expect(screen.getAllByText('Province Wide is required.').length).toBeGreaterThan(0);

    const provinceWideSelect = document.getElementById('province-wide') as HTMLSelectElement;

    fireEvent.change(provinceWideSelect, { target: { value: 'Yes' } });

    await waitFor(() => {
      expect(screen.queryByText('Please fix the errors below.')).toBeNull();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Save$/ }));

    await waitFor(() => {
      expect(mockCreateScaler).toHaveBeenCalledWith(
        {
          clientNumber: '12345678',
          orgUnitNo: 1,
          issuedDate: '2025-01-15',
          oathTakenInd: 'Y',
          licenceTypes: ['SCS'],
          appointment: {
            scalerAppointmentType: 'O',
            scaleGradingSystemCode: 'SG',
            provinceWideInd: 'Y',
            issuedDate: '2025-01-15',
            expiryDate: undefined,
          },
          exam: undefined,
        },
        'token',
      );
    });

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/scalers/view/1234');
    });
  });

  /**
   * nr-cbr's rule (useFieldErrors): a field's error shows once the user leaves it, then follows their
   * corrections live; untouched fields stay quiet until Save.
   */
  it('shows a field error as soon as the field is left, before any Save', async () => {
    renderPage();
    const oath = document.getElementById('scaler-oath-taken') as HTMLSelectElement;

    expect(screen.queryByText('Scaler Oath Taken is required.')).toBeNull();

    fireEvent.focusOut(oath);

    expect(await screen.findAllByText('Scaler Oath Taken is required.')).not.toHaveLength(0);
    // Only the field left: the other required fields stay quiet until Save.
    expect(screen.queryByText('Effective Date is required.')).toBeNull();
    expect(mockCreateScaler).not.toHaveBeenCalled();

    fireEvent.change(oath, { target: { value: 'Yes' } });
    await waitFor(() => expect(screen.queryByText('Scaler Oath Taken is required.')).toBeNull());
  });

  it("shows the appointment type's longest term on the Expiry Date once it is left", async () => {
    renderPage();
    fireEvent.change(document.getElementById('appointment') as HTMLSelectElement, { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Appointment Effective Date'), { target: { value: '2025-01-15' } });
    const expiry = document.getElementById('appointment-expiry-date') as HTMLInputElement;
    fireEvent.change(expiry, { target: { value: '2030-01-16' } });

    fireEvent.focusOut(expiry);

    expect(
      await screen.findAllByText('An Official appointment can only be in effect for up to 5 years.'),
    ).not.toHaveLength(0);
    expect(mockCreateScaler).not.toHaveBeenCalled();
  });

  it('shows the appointment-or-exam rule in its section, with no banner', async () => {
    renderPage();
    fillCoreFields();
    fireEvent.change(document.getElementById('appointment') as HTMLSelectElement, { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Completed By'), { target: { value: '2025-01-15' } });

    fireEvent.click(screen.getByRole('button', { name: /^Save$/ }));

    const sectionError = await screen.findByTestId('scaler-form-section-error');
    expect(sectionError).toHaveTextContent('not both');
    expect(screen.getByTestId('scaler-form-qualification')).toContainElement(sectionError);
    expect(document.querySelector('.cds--inline-notification--error')).toBeNull();
    expect(mockCreateScaler).not.toHaveBeenCalled();
  });

  it('shows a failed save that names no field in the banner', async () => {
    mockCreateScaler.mockRejectedValue({ response: { status: 500, data: { message: 'ORA-01234 boom' } } });
    renderPage();
    fillCoreFields();
    fireEvent.change(document.getElementById('appointment') as HTMLSelectElement, { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Appointment Effective Date'), { target: { value: '2025-01-15' } });
    fireEvent.change(document.getElementById('province-wide') as HTMLSelectElement, { target: { value: 'Yes' } });

    fireEvent.click(screen.getByRole('button', { name: /^Save$/ }));

    expect(await screen.findByText('Save failed')).toBeInTheDocument();
    expect(screen.getByText('ORA-01234 boom')).toBeInTheDocument();
    expect(screen.queryByText('Please fix the errors below.')).not.toBeInTheDocument();
  });

  it('highlights the client field when the server reports the client already has a scaler', async () => {
    mockCreateScaler.mockRejectedValue({
      response: {
        data: {
          code: 'VALIDATION_ERROR',
          message: 'Validation failed for one or more fields.',
          fieldErrors: [
            { field: 'clientNumber', message: 'A scaler already exists for this client.' },
          ],
        },
      },
    });
    renderPage();
    fillCoreFields();
    fireEvent.change(document.getElementById('appointment') as HTMLSelectElement, { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Appointment Effective Date'), { target: { value: '2025-01-15' } });
    fireEvent.change(document.getElementById('province-wide') as HTMLSelectElement, { target: { value: 'Yes' } });

    fireEvent.click(screen.getByRole('button', { name: /^Save$/ }));

    await waitFor(() => expect(mockCreateScaler).toHaveBeenCalledTimes(1));
    // Field-scoped message on the client input, and no banner: the error was placed.
    await waitFor(() =>
      expect(screen.getAllByText('A scaler already exists for this client.').length).toBeGreaterThan(0),
    );
    expect(screen.queryByText('Please fix the errors below.')).not.toBeInTheDocument();
    expect(document.querySelector('.cds--inline-notification--error')).toBeNull();
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});







