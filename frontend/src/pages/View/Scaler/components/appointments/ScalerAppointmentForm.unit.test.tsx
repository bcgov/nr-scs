import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));
vi.mock('@/components/core/DateInput', () => import('@/config/tests/dateInputMock'));

import { apiMock, resetApiMock } from '@/config/tests/apiMock';
import { renderWithProviders } from '@/config/tests/renderWithProviders';

import { createEmptyAppointmentFormValues, retiredAppointmentKey, type AppointmentOption } from './appointmentFormUtils';
import ScalerAppointmentForm from './ScalerAppointmentForm';

const OPTIONS: AppointmentOption[] = [
  { value: '1', text: 'Ordinary - BC Metric', scalerAppointmentType: 'O', scaleGradingSystemCode: 'BC' },
];

const optionTexts = (container: HTMLElement, id: string) =>
  Array.from((container.querySelector(`#${id}`) as HTMLSelectElement).options).map((o) => o.textContent?.trim());

/** The label's text with its asterisk, as it renders ("Reg / Dist*"). */
const labelFor = (container: HTMLElement, id: string) =>
  container.querySelector(`label[for="${id}"]`)?.textContent?.trim();

beforeEach(() => {
  resetApiMock();
  apiMock.lov.getRegionDistrictLov.mockResolvedValue([{ code: '43', description: 'DCK - Chilliwack' }]);
});

describe('ScalerAppointmentForm', () => {
  it('opens with "Select…" placeholders on the Appointment and Province Wide selects', () => {
    const { container } = renderWithProviders(
      <ScalerAppointmentForm
        appointmentOptions={OPTIONS}
        errors={{}}
        mode="create"
        values={createEmptyAppointmentFormValues()}
        onChange={vi.fn()}
      />,
    );

    expect(optionTexts(container, 'appointment-code')).toEqual(['Select…', 'Ordinary - BC Metric']);
    expect(optionTexts(container, 'appointment-province-wide')).toEqual(['Select…', 'Yes', 'No']);
  });

  it('marks Reg / Dist required only when the appointment is not province-wide', () => {
    const values = createEmptyAppointmentFormValues();
    const { container, rerender } = renderWithProviders(
      <ScalerAppointmentForm appointmentOptions={OPTIONS} errors={{}} mode="create" values={values} onChange={vi.fn()} />,
    );
    expect(labelFor(container, 'appointment-org-unit-no')).toBe('Reg / Dist');

    rerender(
      <ScalerAppointmentForm
        appointmentOptions={OPTIONS}
        errors={{}}
        mode="create"
        values={{ ...values, provinceWideInd: 'N' }}
        onChange={vi.fn()}
      />,
    );
    expect(labelFor(container, 'appointment-org-unit-no')).toBe('Reg / Dist*');
  });

  it('shows a stored appointment no longer offered as "(no longer available)", named from the record', () => {
    const { container } = renderWithProviders(
      <ScalerAppointmentForm
        appointmentOptions={OPTIONS}
        errors={{}}
        mode="edit"
        values={{ ...createEmptyAppointmentFormValues(), appointmentCode: retiredAppointmentKey('X', 'BC') }}
        appointmentRetiredText="Retired type - BC Metric"
        onChange={vi.fn()}
      />,
    );

    expect(optionTexts(container, 'appointment-code')).toContain('Retired type - BC Metric (no longer available)');
    expect(screen.getByText('No longer available. Choose a current value.')).toBeTruthy();
  });
});
