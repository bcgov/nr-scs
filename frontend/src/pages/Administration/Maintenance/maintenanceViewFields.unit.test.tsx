import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/core/DateInput', () => import('@/config/tests/dateInputMock'));
// The Reg / Dist dropdown reads the signed-in user's org units; its contents are not under test here.
vi.mock('@/components/core/RegDistSelect', () => ({ default: () => null }));

import { AppointmentTypesFormFields, AppointmentTypesViewFields } from './AppointmentTypes/AppointmentTypesModal';
import {
  AuthorizationClausesFormFields,
  AuthorizationClausesViewFields,
} from './AuthorizationClauses/AuthorizationClausesModal';
import { ConditionsFormFields, ConditionsViewFields } from './Conditions/ConditionsModal';
import { ExamUpgradesFormFields, ExamUpgradesViewFields } from './ExamUpgrades/ExamUpgradesModal';
import { SignatureBlocksFormFields, SignatureBlocksViewFields } from './SignatureBlocks/SignatureBlocksModal';
import {
  ValidLicenceAttributesFormFields,
  ValidLicenceAttributesViewFields,
} from './ValidLicenceAttributes/ValidLicenceAttributesModal';

/**
 * The maintenance dialogs' read-only values: in the view, and the values fixed once a record exists in
 * the edit form. Each is a ReadOnlyField (label over value, "—" when empty) found by its old input id,
 * never a read-only or disabled input.
 */

const text = (container: HTMLElement, id: string) => container.querySelector(`#${id}`)?.textContent;

const expectReadOnly = (container: HTMLElement, id: string, value: string) => {
  const el = container.querySelector(`#${id}`);
  expect(el, `#${id}`).toHaveClass('read-only-field__value');
  expect(el?.textContent, `#${id}`).toBe(value);
};

const expectNoInputs = (container: HTMLElement) =>
  expect(container.querySelector('input, textarea, select')).toBeNull();

const common = { formErrors: {}, onFieldChange: vi.fn(), isSubmitting: false };

describe('Appointment Types', () => {
  const formState = {
    code: 'CS',
    description: 'Check Scaler',
    effectiveDate: '2024-01-01',
    expiryDate: '',
    acting: 'yes' as const,
  };

  it('views every value as a ReadOnlyField, with an em dash for an empty one', () => {
    const { container } = render(<AppointmentTypesViewFields formState={formState} />);

    expectNoInputs(container);
    expectReadOnly(container, 'view-appointment-code', 'CS');
    expectReadOnly(container, 'view-appointment-acting', 'Yes');
    expectReadOnly(container, 'view-appointment-effective-date', '2024-01-01');
    expectReadOnly(container, 'view-appointment-expiry-date', '—');
    expectReadOnly(container, 'view-appointment-description', 'Check Scaler');
  });

  it('shows the code read-only in the edit form and as an input on create', () => {
    const edit = render(<AppointmentTypesFormFields formState={formState} {...common} isEdit />);
    expectReadOnly(edit.container, 'appointment-code', 'CS');
    edit.unmount();

    const create = render(<AppointmentTypesFormFields formState={formState} {...common} isEdit={false} />);
    expect(create.container.querySelector('input#appointment-code')).not.toBeNull();
  });
});

describe('Authorization Clauses', () => {
  const methodTypes = [{ code: 'WS', description: 'Weight Scale' }] as never;
  const selected = {
    scaleMethodAuthClauseId: 5,
    scaleMethodTypeCode: 'WS',
    scalerAuthorizationClause: 'The clause.',
    effectiveDate: '2024-01-01',
  } as never;

  it('views every value as a ReadOnlyField, with an em dash for an empty one', () => {
    const { container } = render(<AuthorizationClausesViewFields selected={selected} methodTypes={methodTypes} />);

    expectNoInputs(container);
    expectReadOnly(container, 'view-clause-id', '5');
    expectReadOnly(container, 'view-clause-type', 'Weight Scale');
    expectReadOnly(container, 'view-clause-effective', '2024-01-01');
    expectReadOnly(container, 'view-clause-expiry', '—');
    expectReadOnly(container, 'view-clause-text', 'The clause.');
  });

  it('shows the Clause # read-only while editing, and none while creating', () => {
    const formState = { scaleMethodTypeCode: 'WS', scalerAuthorizationClause: '', effectiveDate: '', expiryDate: '' };
    const edit = render(
      <AuthorizationClausesFormFields
        selected={selected}
        methodTypes={methodTypes}
        formState={formState}
        {...common}
        isEdit
      />,
    );
    expectReadOnly(edit.container, 'clause-id', '5');
    edit.unmount();

    const create = render(
      <AuthorizationClausesFormFields
        selected={null}
        methodTypes={methodTypes}
        formState={formState}
        {...common}
        isEdit={false}
      />,
    );
    expect(create.container.querySelector('#clause-id')).toBeNull();
  });
});

describe('Conditions', () => {
  const conditionTypes = [{ code: 'SIA', description: 'Scale Site Authorization' }] as never;
  const selected = {
    scaleAuthConditionId: 9,
    scaleConditionClassCode: 'SIA',
    scaleAuthConditionTitle: 'Title',
    scaleAuthConditionDesc: 'Condition text.',
    ministryStandardInd: 'Y',
    sortOrderNo: 2,
    effectiveDate: '2024-01-01',
    siteMethodTypeCodes: [],
  } as never;

  it('views every value as a ReadOnlyField, with an em dash for an empty one', () => {
    const { container } = render(<ConditionsViewFields selected={selected} conditionTypes={conditionTypes} />);

    expectNoInputs(container);
    expectReadOnly(container, 'view-condition-id', '9');
    expectReadOnly(container, 'view-condition-type', 'Scale Site Authorization');
    expectReadOnly(container, 'view-condition-title', 'Title');
    expectReadOnly(container, 'view-condition-mandatory', 'Yes');
    expectReadOnly(container, 'view-condition-effective', '2024-01-01');
    expectReadOnly(container, 'view-condition-expiry', '—');
    expectReadOnly(container, 'view-condition-sort', '2');
    expectReadOnly(container, 'view-condition-site-types', '—');
    expectReadOnly(container, 'view-condition-text', 'Condition text.');
  });

  it('shows the Condition # and the Type read-only while editing', () => {
    const { container } = render(
      <ConditionsFormFields
        selected={selected}
        conditionTypes={conditionTypes}
        methodTypes={[]}
        formState={{
          scaleConditionClassCode: 'SIA',
          scaleAuthConditionTitle: 'Title',
          scaleAuthConditionDesc: '',
          ministryStandardInd: 'Y',
          sortOrderNo: '2',
          effectiveDate: '',
          expiryDate: '',
          siteMethodTypeCodes: [],
        }}
        {...common}
        isEdit
      />,
    );

    expectReadOnly(container, 'condition-id', '9');
    expectReadOnly(container, 'condition-type', 'Scale Site Authorization');
    expect(container.querySelector('input#condition-title')).not.toBeNull();
  });
});

describe('Exam / Upgrades', () => {
  const classCodeTypes = [{ code: 'EXAM', description: 'Exam' }] as never;
  const selected = {
    scalerTrainingTypeId: 'E1',
    scalerTrainingClassCode: 'EXAM',
    licenceAccreditInd: 'N',
    description: 'Basic',
    effectiveDate: '2024-01-01',
  } as never;

  it('views every value as a ReadOnlyField, with an em dash for an empty one', () => {
    const { container } = render(<ExamUpgradesViewFields selected={selected} classCodeTypes={classCodeTypes} />);

    expectNoInputs(container);
    expectReadOnly(container, 'view-exam-upgrade-id', 'E1');
    expectReadOnly(container, 'view-exam-upgrade-type', 'Exam');
    expectReadOnly(container, 'view-exam-upgrade-effective-date', '2024-01-01');
    expectReadOnly(container, 'view-exam-upgrade-expiry-date', '—');
    expectReadOnly(container, 'view-exam-upgrade-licence-accredit', 'No');
    expectReadOnly(container, 'view-exam-upgrade-description', 'Basic');
  });

  it('shows the number and the Type read-only while editing, and a Type select on create', () => {
    const formState = {
      scalerTrainingClassCode: 'EXAM',
      scalerTrainingTypeId: 'E1',
      licenceAccreditInd: 'N',
      description: 'Basic',
      effectiveDate: '',
      expiryDate: '',
    };
    const edit = render(
      <ExamUpgradesFormFields
        selected={selected}
        classCodeTypes={classCodeTypes}
        formState={formState}
        {...common}
        isEdit
      />,
    );
    expectReadOnly(edit.container, 'exam-upgrade-id', 'E1');
    expectReadOnly(edit.container, 'exam-upgrade-type', 'Exam');
    edit.unmount();

    const create = render(
      <ExamUpgradesFormFields
        selected={null}
        classCodeTypes={classCodeTypes}
        formState={formState}
        {...common}
        isEdit={false}
      />,
    );
    expect(create.container.querySelector('#exam-upgrade-id')).toBeNull();
    expect(create.container.querySelector('select#exam-upgrade-type')).not.toBeNull();
  });
});

describe('Signature Blocks', () => {
  const selected = { scaleSignatoryBlockId: 3, firstName: 'Ann', lastName: 'Able', orgUnitNo: 43 } as never;

  it('views every value as a ReadOnlyField, with an em dash for an empty one', () => {
    const { container } = render(
      <SignatureBlocksViewFields
        selected={selected}
        resolveRegDist={() => 'DCK'}
        buildFullName={() => 'Able, Ann'}
      />,
    );

    expectNoInputs(container);
    expectReadOnly(container, 'view-block-id', '3');
    expectReadOnly(container, 'view-block-name', 'Able, Ann');
    expectReadOnly(container, 'view-block-position', '—');
    expectReadOnly(container, 'view-block-regdist', 'DCK');
  });

  it('shows the Block # read-only while editing', () => {
    const { container } = render(
      <SignatureBlocksFormFields
        selected={selected}
        regionDistricts={[]}
        formState={{ firstName: 'Ann', middleName: '', lastName: 'Able', signatureTitle: '', orgUnitNo: '43' }}
        {...common}
        isEdit
      />,
    );

    expectReadOnly(container, 'block-id', '3');
  });
});

describe('Valid Licence Attributes', () => {
  const selected = {
    scaleGradingSystemCode: 'C',
    scalerAppointmentType: 'CS',
    scalerAppointmentTypeDescription: 'Check Scaler - CS',
    scalerAppointmentTypeActing: 'Y',
    effectiveDate: '2024-01-01',
  } as never;
  const gradingSystemOptions = [{ code: 'C', name: 'Coast' }];

  it('views every value as a ReadOnlyField, with an em dash for an empty one', () => {
    const { container } = render(
      <ValidLicenceAttributesViewFields
        selected={selected}
        gradingCodeLov={[]}
        gradingSystemOptions={gradingSystemOptions}
      />,
    );

    expectNoInputs(container);
    expectReadOnly(container, 'view-vla-grading-system', 'Coast');
    expectReadOnly(container, 'view-vla-appointment-type', 'CS');
    expectReadOnly(container, 'view-vla-description', 'Check Scaler');
    expectReadOnly(container, 'view-vla-acting', 'Yes');
    expectReadOnly(container, 'view-vla-effective', '2024-01-01');
    expectReadOnly(container, 'view-vla-expiry', '—');
  });

  it('shows the key and its description read-only while editing', () => {
    const { container } = render(
      <ValidLicenceAttributesFormFields
        selected={selected}
        gradingCodeLov={[]}
        appointmentTypeLov={[]}
        gradingSystemOptions={gradingSystemOptions}
        formState={{ scaleGradingSystemCode: 'C', scalerAppointmentType: 'CS', effectiveDate: '', expiryDate: '' }}
        {...common}
        isCreate={false}
        isEdit
      />,
    );

    expectReadOnly(container, 'vla-grading-system', 'Coast');
    expectReadOnly(container, 'vla-appointment-type', 'CS');
    expectReadOnly(container, 'vla-description', 'Check Scaler');
    expectReadOnly(container, 'vla-acting', 'Yes');
    expect(text(container, 'vla-appointment-type')).toBe('CS');
  });
});
