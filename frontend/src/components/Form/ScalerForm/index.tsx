import {
  Checkbox,
  Form,
  Grid,
  Column,
  InlineLoading,
  InlineNotification,
  Select,
  SelectItem,
} from '@carbon/react';
import {
  Education,
  Reset as ResetIcon,
  Save as SaveIcon,
  TrashCan as DeleteIcon,
  UserProfile,
} from '@carbon/icons-react';
import { type ChangeEvent, type FC, type ReactNode, useMemo } from 'react';
import Button from '@/components/core/Button';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import RecordCard from '@/components/core/RecordCard';
import ClientLocCombo from '@/components/core/ClientLocCombo';
import DateInput from '@/components/core/DateInput';
import DistrictSelect from '@/components/core/DistrictSelect';
import PermissionGate from '@/components/PermissionGate';
import { PERMISSIONS } from '@/context/auth/permissions';
import { requiredLabel } from '@/utils/requiredLabel';
import './index.scss';
import { computeActiveBranchKeys, FIXED_CLIENT_LOC } from './logic';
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
  formError: string | null;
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
  /** Edit mode: opens the delete confirmation (legacy updateScaler.jsp:237-246 Delete Record). */
  onDelete?: () => void;
  /**
   * Edit mode's layout. 'modal' (default): the two-column form with Reset / Save Record / Delete
   * Record. 'inline': nr-cbr's edit in place — the record card's own four-column grid, its inputs grey,
   * and Cancel / Save changes small at the right under the fields (Delete Record beside them).
   */
  layout?: 'modal' | 'inline';
  /** Inline edit: leave the form, discarding what was typed (nr-cbr's Cancel). */
  onCancel?: () => void;
}

/** The scaler create/edit form (legacy createScaler.jsp / updateScaler.jsp), shared by the Create page and the edit modal. */
const ScalerForm: FC<ScalerFormProps> = ({
  mode,
  values,
  onChange,
  fieldErrors,
  formError,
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
  onDelete,
  layout = 'modal',
  onCancel,
}) => {
  const edit = mode === 'edit';

  const visibleFieldErrors = useMemo(() => {
    const alwaysVisible = edit
      ? ['district', 'effectiveDate', 'expiryDate', 'oathTaken', 'licenceTypes']
      : ['client', 'loc', 'district', 'effectiveDate', 'oathTaken'];
    const allowed = new Set([...alwaysVisible, ...computeActiveBranchKeys(values)]);
    return Object.fromEntries(Object.entries(fieldErrors).filter(([key]) => allowed.has(key)));
  }, [edit, fieldErrors, values]);

  const notificationSubtitle =
    formError ?? Object.values(visibleFieldErrors)[0] ?? 'Some required fields are missing.';

  const showError = (key: string) => submitAttempted && Boolean(visibleFieldErrors[key]);

  // Create (its own page) lays the sections out as nr-cbr's Add Site: cards on the page's grey pane,
  // the inputs in four columns. Edit in place (the Scaler record's Summary card) uses the same four
  // columns inside the card; only the older modal keeps the two-column form.
  const inline = edit && layout === 'inline';
  const cards = !edit;
  const grid = cards || inline;

  /** One field's cell: a half-width column in the modal, a criteria-grid cell on the create page. */
  const cell = (children: ReactNode, wide = false) =>
    grid ? (
      <div className={wide ? 'criteria-grid__wide' : undefined}>{children}</div>
    ) : (
      <Column lg={8} md={8} sm={4}>
        {children}
      </Column>
    );

  /** A group of fields: a Carbon grid in the modal, the four-column criteria grid on the create page. */
  const fieldGrid = (children: ReactNode) =>
    grid ? (
      <div className="criteria-grid">{children}</div>
    ) : (
      <Grid className="scs__form__grid">{children}</Grid>
    );

  // On the create page the pane's gap spaces the notices; in the modal they carry their own margin.
  const noticeStyle = grid ? undefined : { marginBottom: '24px' };
  const notifications = (
    <>
      {submitAttempted && (formError || Object.keys(visibleFieldErrors).length > 0) ? (
        <InlineNotification
          kind="error"
          lowContrast
          title="Please fix the errors below."
          subtitle={notificationSubtitle}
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

  const coreFields = fieldGrid(
    <>
      {inline ? (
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
              value={
                <span data-testid="scaler-edit-client-loc">
                  {values.client ? `${values.client} / ${FIXED_CLIENT_LOC}` : ''}
                </span>
              }
            />,
          )}
        </>
      ) : edit ? (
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
              <div data-testid="scaler-edit-client-loc">
                {values.client ? `${values.client} / ${FIXED_CLIENT_LOC}` : ''}
              </div>
            </div>
          )}
        </>
      ) : (
        cell(
          // One type-ahead for the scaler's client (nr-cbr's client picker). A scaler is always location
          // 00, so only location-00 clients are suggested and the location stays 00.
          <ClientLocCombo
            id="clientNumber"
            titleText={requiredLabel('Scaler (Client / Loc)', 'scaler-create__required')}
            clientNumber={values.client}
            clientLocnCode={values.loc}
            fixedLocnCode={FIXED_CLIENT_LOC}
            onChange={(clientNumber, clientLocnCode) => {
              onChange('client', clientNumber);
              onChange('loc', clientLocnCode);
            }}
            invalid={showError('client') || showError('loc')}
            invalidText={
              showError('client') || showError('loc')
                ? visibleFieldErrors.client ?? visibleFieldErrors.loc
                : undefined
            }
          />,
          true,
        )
      )}

      {cell(
        <DistrictSelect
          value={values.regDist}
          onChange={(v: string) => onChange('regDist', v)}
          hideLabel={false}
          labelText={requiredLabel(edit ? 'Reg / Dist' : 'District', 'scaler-create__required')}
          invalid={showError('district')}
          invalidText={visibleFieldErrors.district}
        />
      )}

      {edit ? (
        cell(
          <fieldset className="scs__form__licence-types">
            <legend className="cds--label">
              {requiredLabel('Licence Type', 'scaler-create__required')}
            </legend>
            <Checkbox
              id="licence-type-scaling"
              labelText="Scaling"
              checked={values.licenceScaling}
              onChange={(_e: unknown, { checked }: { checked: boolean }) =>
                onChange('licenceScaling', checked)
              }
            />
            <Checkbox
              id="licence-type-waste"
              labelText="Waste"
              checked={values.licenceWaste}
              onChange={(_e: unknown, { checked }: { checked: boolean }) =>
                onChange('licenceWaste', checked)
              }
            />
            {showError('licenceTypes') ? (
              <div className="scs__form__field-error">{visibleFieldErrors.licenceTypes}</div>
            ) : null}
          </fieldset>
        )
      ) : null}

      {cell(
        <DateInput
          id="effective-date"
          value={values.effectiveDate}
          onChange={(v: string) => onChange('effectiveDate', v)}
          placeholder="YYYY-MM-DD"
          ariaLabel="Effective Date"
          labelText={requiredLabel('Effective Date', 'scaler-create__required')}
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
            labelText="Expiry Date"
            hideLabel={false}
            invalid={showError('expiryDate')}
            invalidText={visibleFieldErrors.expiryDate}
          />
        )
      ) : null}

      {cell(
        <Select
          id="scaler-oath-taken"
          value={values.oathTaken}
          onChange={(e: ChangeEvent<HTMLSelectElement>) =>
            onChange('oathTaken', e.target.value as ScalerFormValues['oathTaken'])
          }
          labelText={requiredLabel('Scaler Oath Taken?', 'scaler-create__required')}
          invalid={showError('oathTaken')}
          invalidText={visibleFieldErrors.oathTaken}
        >
          <SelectItem value="" text="" />
          <SelectItem value="No" text="No" />
          <SelectItem value="Yes" text="Yes" />
        </Select>
      )}
    </>,
  );

  const appointmentFields = fieldGrid(
    <>
      {cell(
        <Select
          id="appointment"
          value={values.appointment}
          onChange={(e: ChangeEvent<HTMLSelectElement>) => onChange('appointment', e.target.value)}
          labelText={requiredLabel('Appointment', 'scaler-create__required')}
          invalid={showError('appointment')}
          invalidText={visibleFieldErrors.appointment}
        >
          <SelectItem value="" text="" />
          {appointmentOptions.map((option) => (
            <SelectItem key={option.value} value={option.value} text={option.text} />
          ))}
        </Select>
      )}

      {cell(
        <Select
          id="province-wide"
          value={values.provinceWide}
          onChange={(e: ChangeEvent<HTMLSelectElement>) =>
            onChange('provinceWide', e.target.value as ScalerFormValues['provinceWide'])
          }
          labelText={requiredLabel('Province Wide?', 'scaler-create__required')}
          invalid={showError('provinceWide')}
          invalidText={visibleFieldErrors.provinceWide}
        >
          <SelectItem value="" text="" />
          <SelectItem value="Yes" text="Yes" />
          <SelectItem value="No" text="No" />
        </Select>
      )}

      {cell(
        <DateInput
          id="appointment-effective-date"
          value={values.appointmentEffectiveDate}
          onChange={(v: string) => onChange('appointmentEffectiveDate', v)}
          placeholder="YYYY-MM-DD"
          ariaLabel="Appointment Effective Date"
          labelText={requiredLabel('Effective Date', 'scaler-create__required')}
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
        <Select
          id="exam-upgrade"
          value={values.examUpgrade}
          onChange={(e: ChangeEvent<HTMLSelectElement>) => onChange('examUpgrade', e.target.value)}
          labelText={requiredLabel('Exam / Upgrade', 'scaler-create__required')}
          invalid={showError('examUpgrade')}
          invalidText={visibleFieldErrors.examUpgrade}
        >
          <SelectItem value="" text="" />
          {trainingOptions.map((option) => (
            <SelectItem key={option.value} value={option.value} text={option.text} />
          ))}
        </Select>
      )}

      {cell(
        <DateInput
          id="completed-by"
          value={values.completedBy}
          onChange={(v: string) => onChange('completedBy', v)}
          placeholder="YYYY-MM-DD"
          ariaLabel="Completed By"
          labelText={requiredLabel('Completed By', 'scaler-create__required')}
          hideLabel={false}
          invalid={showError('completedBy')}
          invalidText={visibleFieldErrors.completedBy}
        />
      )}
    </>,
  );

  const actionRow = (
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
      {edit ? (
        // Legacy updateScaler.jsp:237-246 Delete Record (confirm handled by the parent modal).
        // Gated separately from Save: §C's "Summary – Edit" is RU for the scaling managers and RUD
        // only for the administrator, so a role that edits a scaler cannot necessarily delete one.
        <PermissionGate permission={PERMISSIONS.SCALER_DELETE}>
          <Button
            kind="danger"
            renderIcon={DeleteIcon}
            onClick={onDelete}
            disabled={isSubmitting || isResetting}
          >
            Delete Record
          </Button>
        </PermissionGate>
      ) : null}
    </div>
  );

  if (inline) {
    // nr-cbr's edit in place: the fields where the values stood, then the actions small at the right.
    return (
      <Form onSubmit={(e) => e.preventDefault()} className="record-edit" data-testid="scaler-edit-form">
        {notifications}
        {coreFields}

        <h3 className="record-card__subtitle">Add an appointment or an exam / upgrade</h3>
        {appointmentFields}
        <h3 className="record-card__subtitle">or</h3>
        {examFields}

        <div className="record-edit__actions">
          {onDelete ? (
            // Gated separately from Save: §C's "Summary – Edit" is RU for the scaling managers and RUD
            // only for the administrator. Set apart at the left, as the one destructive action.
            <PermissionGate permission={PERMISSIONS.SCALER_DELETE}>
              <Button
                kind="danger--ghost"
                size="sm"
                renderIcon={DeleteIcon}
                onClick={onDelete}
                disabled={isSubmitting}
                className="record-edit__delete"
              >
                Delete Record
              </Button>
            </PermissionGate>
          ) : null}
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

      <h4 className="scs__form__section-title">Please select one of the following</h4>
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
