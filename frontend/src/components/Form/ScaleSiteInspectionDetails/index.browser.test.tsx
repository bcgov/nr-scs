// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import ScaleSiteInspectionDetails from './index';

vi.mock('@/components/core/DateInput', () => ({
  default: ({
    id,
    value = '',
    onChange,
    labelText,
    hideLabel = true,
    invalid = false,
    invalidText,
  }: {
    id: string;
    value?: string;
    onChange?: (value: string) => void;
    labelText?: React.ReactNode;
    hideLabel?: boolean;
    invalid?: boolean;
    invalidText?: string;
  }) => (
    <>
      {hideLabel ? null : <label htmlFor={id}>{labelText}</label>}
      <input
        id={id}
        value={value}
        aria-invalid={invalid}
        onChange={(event) => onChange?.(event.target.value)}
      />
      {invalid && invalidText ? <div>{invalidText}</div> : null}
    </>
  ),
}));

afterEach(() => {
  cleanup();
});

describe('ScaleSiteInspectionDetails', () => {
  const baseProps = {
    displayValues: {
      scaleSiteIdNmbr: 'SITE001',
      siteName: 'MAIN YARD',
      siteLocation: 'Nanaimo',
      siteOwnerName: 'ACME FOREST PRODUCTS LTD.',
      inspectionTypeDescription: 'Compliance',
      siteTypeDisplay: 'Weight Scale',
      previousInspectionId: 12001,
      recipient: 'Jordan Smith',
      inspectionId: 12345,
    },
    formValues: {
      previousInspectionId: '12001',
      recipient: '77',
      siteOperatorPresentInd: 'Y',
      inspector: 'guid-123',
      inspectionDate: '2026-03-10',
      comments: 'General comments',
    },
    errors: {},
    recipientOptions: [{ value: '77', label: 'Jordan Smith' }],
    disabled: false,
    requiredIndicatorClassName: 'required-marker',
    onFieldChange: vi.fn(),
  } as const;

  it('reports a field the user leaves', () => {
    const onFieldBlur = vi.fn();
    render(<ScaleSiteInspectionDetails {...baseProps} mode="create" onFieldBlur={onFieldBlur} />);

    fireEvent.focusOut(document.getElementById('inspector')!);

    expect(onFieldBlur).toHaveBeenCalledWith('inspector');
  });

  it('renders a visible Inspection Date label in create mode', () => {
    render(
      <ScaleSiteInspectionDetails
        {...baseProps}
        mode="create"
      />,
    );

    expect(screen.getAllByLabelText(/Inspection Date/i).length).toBeGreaterThan(0);
  });

  it('renders a visible Inspection Date label in edit mode', () => {
    render(
      <ScaleSiteInspectionDetails
        {...baseProps}
        mode="edit"
      />,
    );

    expect(screen.getAllByLabelText(/Inspection Date/i).length).toBeGreaterThan(0);
  });

  it('shows the values edit cannot change as ReadOnlyFields, with an em dash when empty', () => {
    render(
      <ScaleSiteInspectionDetails
        {...baseProps}
        mode="edit"
        displayValues={{ ...baseProps.displayValues, previousInspectionId: null, siteLocation: '' }}
      />,
    );

    const fixed = [
      'inspection-id',
      'inspection-scale-site-number',
      'inspection-scale-site-name',
      'inspection-scale-site-location',
      'inspection-scale-site-owner',
      'inspection-type-description',
      'inspection-site-type-display',
      'previous-inspection-id',
      'recipient',
    ];
    for (const id of fixed) {
      expect(document.getElementById(id)?.className).toBe('read-only-field__value');
    }
    expect(document.getElementById('recipient')?.textContent).toBe('Jordan Smith');
    expect(document.getElementById('previous-inspection-id')?.textContent).toBe('—');
    expect(document.getElementById('inspection-scale-site-location')?.textContent).toBe('—');
    // Only what the edit can change is a control.
    expect(document.getElementById('inspector')?.tagName).toBe('INPUT');
    expect(document.getElementById('site-operator-present')?.tagName).toBe('SELECT');
    expect(document.getElementById('inspection-comments')?.tagName).toBe('TEXTAREA');
  });

  it('keeps the follow-up and operator as inputs in create mode, the site values as ReadOnlyFields', () => {
    render(
      <ScaleSiteInspectionDetails
        {...baseProps}
        mode="create"
        displayValues={{ ...baseProps.displayValues, inspectionId: '' }}
      />,
    );

    expect(document.getElementById('previous-inspection-id')?.tagName).toBe('INPUT');
    expect(document.getElementById('recipient')?.tagName).toBe('SELECT');
    expect(document.getElementById('inspection-scale-site-name')?.textContent).toBe('MAIN YARD');
    // No Inspection # before the record is saved.
    expect(document.getElementById('inspection-id')).toBeNull();
  });

  it('renders read-only detail fields in view mode', () => {
    render(
      <ScaleSiteInspectionDetails
        {...baseProps}
        mode="view"
        displayValues={{
          ...baseProps.displayValues,
          siteOperatorPresentDescription: 'Yes',
          inspector: 'Jordan Smith',
          inspectionDate: '2026-03-10',
          comments: 'General comments',
        }}
      />,
    );

    // View mode shows label-over-value text (ReadOnlyField), each value under the id its input carried.
    expect(document.getElementById('site-operator-present')?.textContent).toBe('Yes');
    expect(document.getElementById('inspection-date')?.textContent).toBe('2026-03-10');
    expect(document.getElementById('inspection-comments')?.textContent).toBe('General comments');
    expect(screen.queryByRole('combobox', { name: /Site Operator present during Inspection/i })).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});


