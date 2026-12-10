import {
  Checkbox,
  Form,
  Grid,
  Column,
  InlineLoading,
  InlineNotification,
} from '@carbon/react';
import {
  Education,
  Reset as ResetIcon,
  Save as SaveIcon,
  UserProfile,
} from '@carbon/icons-react';
import { type CSSProperties, type FC, type ReactNode, useMemo } from 'react';
import Button from '@/components/core/Button';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import RecordCard from '@/components/core/RecordCard';
import SectionError from '@/components/core/SectionError';
import ClientLocCombo from '@/components/core/ClientLocCombo';
import DateInput from '@/components/core/DateInput';
import DistrictSelect from '@/components/core/DistrictSelect';
import FormSelect from '@/components/core/FormSelect';
import { requiredLabelIf } from '@/utils/requiredLabel';
import type { SelectOption } from '@/utils/selectOptions';
import './index.scss';
import {
  computeActiveBranchKeys,
  computeRequiredKeys,
  FIXED_CLIENT_LOC,
  isApptExamSectionRequired,
} from './logic';
import type {
  ScalerFormMode,
  ScalerAppointmentOption,
  ScalerTrainingOption,
  ScalerFormValues,
} from './logic';

export type {
  ScalerFormMode,
  ScalerAppointmentOption,
  ScalerTrainingOption,
  ScalerFormValues,
  ScalerFormValidationResult,
  ValidateScalerFormOptions,
} from './logic';

interface ScalerFormProps {
  mode: ScalerFormMode;
  values: ScalerFormValues;
  onChange: <K extends keyof ScalerFormValues>(field: K, value: ScalerFormValues[K]) => void;
  fieldErrors: Record<string, string>;
  /** A failed save (API): shown in the banner. Client-side validation never sets it. */
  formError: string | null;
  /**
   * The appointment-or-exam rule's message (client-side, no single field): shown in that section,
   * under its subtitle, not in the banner.
   */
  sectionError?: string | null;
  submitAttempted: boolean;
  isSubmitting: boolean;
  appointmentOptions: ScalerAppointmentOption[];
  trainingOptions: ScalerTrainingOption[];
  appointmentTypesError?: string | null;
  trainingTypesError?: string | null;
  onSave: () => void;
  /** The modal's Reset. The create page has no Reset: its Cancel / Save sit beside its title. */
  onReset?: () => void;
  /** Edit mode: Reset refetches the persisted record; shows progress while the reload is in flight. */
  isResetting?: boolean;
  /** Edit mode: the immutable identity rows (legacy updateScaler.jsp:18-46). */
  scalerLicenceNo?: string;
  /**
   * Edit mode's layout. 'modal' (default): the two-column form with Reset / Save Record. 'inline':
   * nr-cbr's edit in place — the record card's own four-column grid, its inputs grey, and Cancel /
   * Save changes small at the right under the fields. Neither carries Delete: that is the Scaler
   * record's title-bar action (pages/View/Scaler/useScalerDelete).
   */
  layout?: 'modal' | 'inline';
  /** Inline edit: leave the form, discarding what was typed (nr-cbr's Cancel). */
  onCancel?: () => void;
  /**
   * Edit mode: the appointment-XOR-exam gate (true when the scaler has no prior appointment or exam).
   * When false the section is optional: its asterisks hide and its title says "(optional)".
   */
  enforceApptExamXor?: boolean;
  /** Edit mode: the record's org unit name, shown if its Reg / Dist is no longer a current district. */
  regDistRetiredText?: string | null;
}

const YES_NO_OPTIONS: SelectOption[] = [
  { value: 'Yes', text: 'Yes' },
  { value: 'No', text: 'No' },
];
const NO_YES_OPTIONS: SelectOption[] = [
  { value: 'No', text: 'No' },
  { value: 'Yes', text: 'Yes' },
];

/** One field's cell: a criteria-grid cell on the create page and inline, a half-width column in the modal. */
const renderCell = (grid: boolean, children: ReactNode, wide = false) =>
  grid ? (
    <div className={wide ? 'criteria-grid__wide' : undefined}>{children}</div>
  ) : (
    <Column lg={8} md={8} sm={4}>
      {children}
    </Column>
  );

/** A group of fields: the four-column criteria grid on the create page and inline, a Carbon grid in the modal. */
const renderFieldGrid = (grid: boolean, children: ReactNode) =>
  grid ? (
    <div className="criteria-grid">{children}</div>
  ) : (
    <Grid className="scs__form__grid">{children}</Grid>
  );

/** The field errors to show: those always on the form, plus those of the branch now in use. */
const pickVisibleFieldErrors = (edit: boolean, fieldErrors: Record<string, string>, values: ScalerFormValues) => {
  const alwaysVisible = edit
    ? ['district', 'effectiveDate', 'expiryDate', 'oathTaken', 'licenceTypes']
    : ['client', 'loc', 'district', 'effectiveDate', 'oathTaken'];
  const allowed = new Set([...alwaysVisible, ...computeActiveBranchKeys(values)]);
  return Object.fromEntries(Object.entries(fieldErrors).filter(([key]) => allowed.has(key)));
};

const optionalSuffix = (optional: boolean) => (optional ? ' (optional)' : '');

/** The modal's appointment-or-exam heading: the choice, or (no longer required) that it is optional. */
const modalSectionTitle = (optional: boolean) =>
  optional ? 'Add an appointment or an exam / upgrade (optional)' : 'Please select one of the following';

const clientLocText = (client: string) => (client ? `${client} / ${FIXED_CLIENT_LOC}` : '');

const FormNotifications: FC<{
  formError: string | null;
  appointmentTypesError?: string | null;
  trainingTypesError?: string | null;
  noticeStyle: CSSProperties | undefined;
}> = ({ formError, appointmentTypesError, trainingTypesError, noticeStyle }) => (
  <>
    {formError ? (
      <InlineNotification
        kind="error"
        lowContrast
        title="Save failed"
        subtitle={formError}
        style={noticeStyle}
      />
    ) : null}
    {appointmentTypesError ? (
      <InlineNotification kind="error" lowContrast title="Appointment types unavailable." subtitle={appointmentTypesError} style={noticeStyle} />
    ) : null}
    {trainingTypesError ? (
      <InlineNotification kind="error" lowContrast title="Exam / upgrade types unavailable." subtitle={trainingTypesError} style={noticeStyle} />
    ) : null}
  </>
);

type IdentityFieldsArgs = {
  inline: boolean;
  edit: boolean;
  cell: (children: ReactNode, wide?: boolean) => ReactNode;
  scalerLicenceNo?: string;
  client: string;
  /** Create mode's client type-ahead. */
  clientCombo: ReactNode;
};

/** The scaler's identity: read-only once it exists (inline or modal), the client type-ahead on create. */
const renderIdentityFields = ({ inline, edit, cell, scalerLicenceNo, client, clientCombo }: IdentityFieldsArgs) => {
  if (inline) {
    return (
      <>
        {cell(
          <ReadOnlyField
            label="Licence #"
            value={<span data-testid="scaler-edit-licence-no">{scalerLicenceNo ?? ''}</span>}
          />,
        )}
        {cell(
          <ReadOnlyField
            label="Scaler (Client / Loc)"
            value={<span data-testid="scaler-edit-client-loc">{clientLocText(client)}</span>}
          />,
        )}
      </>
    );
  }
  if (edit) {
    return (
      <>
        {cell(
          <div className="scs__form__readonly">
            <div className="cds--label">Licence #:</div>
            <div data-testid="scaler-edit-licence-no">{scalerLicenceNo ?? ''}</div>
          </div>
        )}
        {cell(
          <div className="scs__form__readonly">
            <div className="cds--label">Scaler (Client / Loc):</div>
            <div data-testid="scaler-edit-client-loc">{clientLocText(client)}</div>
          </div>
        )}
      </>
    );
  }
  return cell(clientCombo, true);
};

const LicenceTypeFields: FC<{
  title: ReactNode;
  licenceScaling: boolean;
  licenceWaste: boolean;
  onChange: ScalerFormProps['onChange'];
  error: string | null;
}> = ({ title, licenceScaling, licenceWaste, onChange, error }) => (
  <fieldset className="scs__form__licence-types">
    <legend className="cds--label">
      {title}
    </legend>
    <Checkbox
      id="licence-type-scaling"
      labelText="Scaling"
      checked={licenceScaling}
      onChange={(_e: unknown, { checked }: { checked: boolean }) =>
        onChange('licenceScaling', checked)
      }
    />
    <Checkbox
      id="licence-type-waste"
      labelText="Waste"
      checked={licenceWaste}
      onChange={(_e: unknown, { checked }: { checked: boolean }) =>
        onChange('licenceWaste', checked)
      }
    />
    {error ? (
      <div className="scs__form__field-error">{error}</div>
    ) : null}
  </fieldset>
);

/** The modal's Reset / Save Record. */
const ModalActionRow: FC<{
  isResetting: boolean;
  isSubmitting: boolean;
  onReset?: () => void;
  onSave: () => void;
}> = ({ isResetting, isSubmitting, onReset, onSave }) => (
  <div className="scaler-search__actions form-actions">
    {isResetting ? (
      <InlineLoading className="scaler-form__reset-loading" description="Resetting…" status="active" />
    ) : (
      <Button kind="secondary" onClick={onReset} renderIcon={ResetIcon} disabled={isSubmitting}>
        Reset
      </Button>
    )}
    <Button kind="primary" onClick={onSave} renderIcon={SaveIcon} disabled={isSubmitting || isResetting}>
      {isSubmitting ? 'Saving...' : 'Save Record'}
    </Button>
  </div>
);

/** The scaler create/edit form (legacy createScaler.jsp / updateScaler.jsp), shared by the Create page and the edit modal. */
const ScalerForm: FC<ScalerFormProps> = ({
  mode,
  values,
  onChange,
  fieldErrors,
  formError,
  sectionError,
  submitAttempted,
  isSubmitting,
  appointmentOptions,
  trainingOptions,
  appointmentTypesError,
  trainingTypesError,
  onSave,
  onReset,
  isResetting = false,
  scalerLicenceNo,
  layout = 'modal',
  onCancel,
  enforceApptExamXor = true,
  regDistRetiredText,
}) => {
  const edit = mode === 'edit';

  // Asterisks follow the rule validateScalerForm applies, in the form's current state.
  const requiredKeys = useMemo(
    () => computeRequiredKeys(values, mode, { enforceApptExamXor }),
    [values, mode, enforceApptExamXor],
  );
  const label = (key: string, text: string) =>
    requiredLabelIf(requiredKeys.has(key), text, 'scaler-create__required');
  const sectionOptional = !isApptExamSectionRequired(values, mode, { enforceApptExamXor });

  const visibleFieldErrors = useMemo(
    () => pickVisibleFieldErrors(edit, fieldErrors, values),
    [edit, fieldErrors, values],
  );

  const showError = (key: string) => submitAttempted && Boolean(visibleFieldErrors[key]);

  // Create (its own page) lays the sections out as nr-cbr's Add Site: cards on the page's grey pane,
  // the inputs in four columns. Edit in place (the Scaler record's Summary card) uses the same four
  // columns inside the card; only the older modal keeps the two-column form.
  const inline = edit && layout === 'inline';
  const cards = !edit;
  const grid = cards || inline;

  const cell = (children: ReactNode, wide = false) => renderCell(grid, children, wide);
  const fieldGrid = (children: ReactNode) => renderFieldGrid(grid, children);

  // On the create page the pane's gap spaces the notices; in the modal they carry their own margin.
  const noticeStyle = grid ? undefined : { marginBottom: '24px' };
  const notifications = (
    <FormNotifications
      formError={formError}
      appointmentTypesError={appointmentTypesError}
      trainingTypesError={trainingTypesError}
      noticeStyle={noticeStyle}
    />
  );

  const clientInvalid = showError('client') || showError('loc');
  // One type-ahead for the scaler's client (nr-cbr's client picker). A scaler is always location
  // 00, so only location-00 clients are suggested and the location stays 00.
  const clientCombo = (
    <ClientLocCombo
      id="clientNumber"
      titleText={label('client', 'Scaler (Client / Loc)')}
      clientNumber={values.client}
      clientLocnCode={values.loc}
      fixedLocnCode={FIXED_CLIENT_LOC}
      onChange={(clientNumber, clientLocnCode) => {
        onChange('client', clientNumber);
        onChange('loc', clientLocnCode);
      }}
      invalid={clientInvalid}
      invalidText={clientInvalid ? (visibleFieldErrors.client ?? visibleFieldErrors.loc) : undefined}
    />
  );

  const coreFields = fieldGrid(
    <>
      {renderIdentityFields({
        inline,
        edit,
        cell,
        scalerLicenceNo,
        client: values.client,
        clientCombo,
      })}

      {cell(
        <DistrictSelect
          value={values.regDist}
          onChange={(v: string) => onChange('regDist', v)}
          hideLabel={false}
          labelText={label('district', edit ? 'Reg / Dist' : 'District')}
          retiredText={regDistRetiredText}
          invalid={showError('district')}
          invalidText={visibleFieldErrors.district}
        />
      )}

      {edit ? (
        cell(
          <LicenceTypeFields
            title={label('licenceTypes', 'Licence Type')}
            licenceScaling={values.licenceScaling}
            licenceWaste={values.licenceWaste}
            onChange={onChange}
            error={showError('licenceTypes') ? visibleFieldErrors.licenceTypes : null}
          />
        )
      ) : null}

      {cell(
        <DateInput
          id="effective-date"
          value={values.effectiveDate}
          onChange={(v: string) => onChange('effectiveDate', v)}
          placeholder="YYYY-MM-DD"
          ariaLabel="Effective Date"
          labelText={label('effectiveDate', 'Effective Date')}
          hideLabel={false}
          invalid={showError('effectiveDate')}
          invalidText={visibleFieldErrors.effectiveDate}
        />
      )}

      {edit ? (
        cell(
          <DateInput
            id="expiry-date"
            value={values.expiryDate}
            onChange={(v: string) => onChange('expiryDate', v)}
            placeholder="YYYY-MM-DD"
            ariaLabel="Expiry Date"
            labelText={label('expiryDate', 'Expiry Date')}
            hideLabel={false}
            invalid={showError('expiryDate')}
            invalidText={visibleFieldErrors.expiryDate}
          />
        )
      ) : null}

      {cell(
        <FormSelect
          id="scaler-oath-taken"
          value={values.oathTaken}
          options={NO_YES_OPTIONS}
          onChange={(v) => onChange('oathTaken', v as ScalerFormValues['oathTaken'])}
          labelText={label('oathTaken', 'Scaler Oath Taken?')}
          invalid={showError('oathTaken')}
          invalidText={visibleFieldErrors.oathTaken}
        />
      )}
    </>,
  );

  const appointmentFields = fieldGrid(
    <>
      {cell(
        <FormSelect
          id="appointment"
          value={values.appointment}
          options={appointmentOptions}
          onChange={(v) => onChange('appointment', v)}
          labelText={label('appointment', 'Appointment')}
          invalid={showError('appointment')}
          invalidText={visibleFieldErrors.appointment}
        />
      )}

      {cell(
        <FormSelect
          id="province-wide"
          value={values.provinceWide}
          options={YES_NO_OPTIONS}
          onChange={(v) => onChange('provinceWide', v as ScalerFormValues['provinceWide'])}
          labelText={label('provinceWide', 'Province Wide?')}
          invalid={showError('provinceWide')}
          invalidText={visibleFieldErrors.provinceWide}
        />
      )}

      {cell(
        <DateInput
          id="appointment-effective-date"
          value={values.appointmentEffectiveDate}
          onChange={(v: string) => onChange('appointmentEffectiveDate', v)}
          placeholder="YYYY-MM-DD"
          ariaLabel="Appointment Effective Date"
          labelText={label('appointmentEffectiveDate', 'Effective Date')}
          hideLabel={false}
          invalid={showError('appointmentEffectiveDate')}
          invalidText={visibleFieldErrors.appointmentEffectiveDate}
        />
      )}

      {cell(
        <DateInput
          id="appointment-expiry-date"
          value={values.appointmentExpiryDate}
          onChange={(v: string) => onChange('appointmentExpiryDate', v)}
          placeholder="YYYY-MM-DD"
          ariaLabel="Appointment Expiry Date"
          labelText="Expiry Date"
          hideLabel={false}
          invalid={showError('appointmentExpiryDate')}
          invalidText={visibleFieldErrors.appointmentExpiryDate}
        />
      )}
    </>,
  );

  const examFields = fieldGrid(
    <>
      {cell(
        <FormSelect
          id="exam-upgrade"
          value={values.examUpgrade}
          options={trainingOptions}
          onChange={(v) => onChange('examUpgrade', v)}
          labelText={label('examUpgrade', 'Exam / Upgrade')}
          invalid={showError('examUpgrade')}
          invalidText={visibleFieldErrors.examUpgrade}
        />
      )}

      {cell(
        <DateInput
          id="completed-by"
          value={values.completedBy}
          onChange={(v: string) => onChange('completedBy', v)}
          placeholder="YYYY-MM-DD"
          ariaLabel="Completed By"
          labelText={label('completedBy', 'Completed By')}
          hideLabel={false}
          invalid={showError('completedBy')}
          invalidText={visibleFieldErrors.completedBy}
        />
      )}
    </>,
  );

  const apptExamError = submitAttempted ? (
    <SectionError message={sectionError} testId="scaler-form-section-error" />
  ) : null;

  const actionRow = (
    <ModalActionRow isResetting={isResetting} isSubmitting={isSubmitting} onReset={onReset} onSave={onSave} />
  );

  if (inline) {
    // nr-cbr's edit in place: the fields where the values stood, then the actions small at the right.
    return (
      <Form onSubmit={(e) => e.preventDefault()} className="record-edit" data-testid="scaler-edit-form">
        {notifications}
        {coreFields}

        <h3 className="record-card__subtitle" data-testid="scaler-edit-appt-exam-title">
          Add an appointment or an exam / upgrade{optionalSuffix(sectionOptional)}
        </h3>
        {apptExamError}
        {appointmentFields}
        <h3 className="record-card__subtitle">or</h3>
        {examFields}

        <div className="record-edit__actions">
          <Button kind="tertiary" size="sm" noIcon onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button kind="primary" size="sm" noIcon onClick={onSave} disabled={isSubmitting}>
            {isSubmitting ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </Form>
    );
  }

  if (cards) {
    return (
      <Form onSubmit={(e) => e.preventDefault()} className="scs__form">
        <div className="record-page__pane">
          {notifications}
          <RecordCard title="Scaler Information" icon={UserProfile} testId="scaler-form-information">
            {coreFields}
          </RecordCard>

          <RecordCard title="Appointment or Exam / Upgrade" icon={Education} testId="scaler-form-qualification">
            <p className="record-card__note scaler-form__choice-note">Please select one of the following</p>
            {apptExamError}
            {appointmentFields}
            <h3 className="record-card__subtitle">or</h3>
            {examFields}
          </RecordCard>
        </div>
      </Form>
    );
  }

  return (
    <Form onSubmit={(e) => e.preventDefault()} className="scs__form">
      {notifications}
      {coreFields}

      <div className="scs__form__divider" />

      <h4 className="scs__form__section-title">
        {modalSectionTitle(sectionOptional)}
      </h4>
      {apptExamError}
      {appointmentFields}

      <div className="scs__form__divider" />

      <h4 className="scs__form__section-title">or</h4>
      {examFields}

      <div className="scs__form__divider scs__form__divider--actions" />

      {actionRow}
    </Form>
  );
};

export default ScalerForm;
