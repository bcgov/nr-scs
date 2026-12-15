import { type CarbonIconType, Compare, Scales } from '@carbon/icons-react';
import { Form, TextArea, TextInput } from '@carbon/react';
import type { FC, ReactNode } from 'react';

import FormSelect from '@/components/core/FormSelect';
import PermissionLink from '@/components/core/PermissionLink';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import RecordCard from '@/components/core/RecordCard';
import { PERMISSIONS } from '@/context/auth/permissions';
import { usePermissions } from '@/context/auth/usePermissions';
import type { StaticLov } from '@/services/lov.service';
import { NET_VALUE_MAX_LENGTH } from '@/utils/netValue';
import { requiredLabel } from '@/utils/requiredLabel';

import { toCheckScaleTypeOptions } from './checkScaleViewModel';
import './index.scss';

const YES_NO_OPTIONS = [
  { value: 'Yes', text: 'Yes' },
  { value: 'No', text: 'No' },
];

export type CheckScaleFormMode = 'create' | 'edit' | 'view';

export type CheckScaleFormYesNo = 'Yes' | 'No' | '';

export interface CheckScaleFormValues {
  // header
  returnType: 'Log Tally' | 'Sample Log Tally';
  checkDdn: string;
  checkDdv: string;
  originalDdn: string;
  originalDdv: string;

  // editable in create + edit, read-only in view
  checkScaleType: string;
  followedGoodPractices: CheckScaleFormYesNo;
  originalWithinStandard: CheckScaleFormYesNo;
  comment: string;
  originalNetValue: string;
  checkNetValue: string;

  // HBS-derived, read-only in all modes
  checkScalerLicence: string;
  originalScalerLicence: string;
  secondScalerLicence: string;
  loadArrival: string;
  weighSlip: string;
  timberMark: string;
  scaleSite: string;
  checkReplacesOriginal: string;
  population: string;
  stratum: string;
  year: string;

  // scale-side comparison (read-only on both sides for date/return#/tops/butts/length)
  originalScaleDate: string;
  checkScaleDate: string;
  originalScaleReturn: string;
  checkScaleReturn: string;
  originalTops: string;
  checkTops: string;
  originalButts: string;
  checkButts: string;
  originalLength: string;
  checkLength: string;

  // Net Volume — view-only display
  originalNetVolume: string;
  checkNetVolume: string;
}

export type CheckScaleFormEditableField =
  | 'checkScaleType'
  | 'followedGoodPractices'
  | 'originalWithinStandard'
  | 'comment'
  | 'originalNetValue'
  | 'checkNetValue';

export type CheckScaleFormErrors = Partial<Record<CheckScaleFormEditableField, string>>;

export interface CheckScaleFormProps {
  mode: CheckScaleFormMode;
  values: CheckScaleFormValues;
  checkScaleTypeOptions: StaticLov[];
  errors?: CheckScaleFormErrors;
  onChange?: (field: CheckScaleFormEditableField, value: string) => void;
  /**
   * Called when the user leaves an input (its wrapper's bubbling `onBlur`), so the page can show that
   * field's error from then on (nr-cbr's useFieldErrors). The form shows whatever `errors` it is given.
   */
  onFieldBlur?: (field: CheckScaleFormEditableField) => void;
  /**
   * View-only affordance — when set and {@code mode === 'view'}, the three scaler-licence values
   * render as links inside their read-only fields. Returns the link URL for a given licence number.
   */
  licenceLinkHref?: (licenceNo: string) => string;
  /** The record's number, shown first in the details card; omitted before the record exists. */
  checkScaleNumber?: ReactNode;
  /** Actions in the details card's header (e.g. the view's "Edit Check Scale Details"). */
  cardAction?: ReactNode;
  /** More fields at the end of the details card's grid, before the comment (the view's audit fields). */
  cardFields?: ReactNode;
  /**
   * Edit in place ({@code mode === 'edit'}): the form's Cancel / Save changes, small and right-aligned
   * under the original and check scale fields, the last card the edit turns into inputs.
   */
  editActions?: ReactNode;
  /**
   * 'cards' (default): each section a white card on the page's grey pane. 'dialog': the same sections
   * laid out for the "Add Check Scale" dialog — a sub-heading over each, the fields in the dialog's grid.
   */
  layout?: 'cards' | 'dialog';
}

/** One of the form's sections: a card on a page, a headed section in a dialog. Same test id either way. */
const Section: FC<{
  layout: 'cards' | 'dialog';
  title: string;
  icon: CarbonIconType;
  testId: string;
  action?: ReactNode;
  children: ReactNode;
}> = ({ layout, title, icon, testId, action, children }) =>
  layout === 'dialog' ? (
    <section className="scs-dialog__section" data-testid={testId}>
      <h3 className="scs-dialog__subtitle">{title}</h3>
      {children}
    </section>
  ) : (
    <RecordCard title={title} icon={icon} testId={testId} action={action}>
      {children}
    </RecordCard>
  );

const lookupDescription = (options: StaticLov[], code: string): string => {
  if (!code) {
    return '';
  }
  const match = options.find((o) => o.code === code);
  return match?.description ?? code;
};

/**
 * A detail check scale's fields, shared by the Create page (step 2) and the View page (`view`, and `edit`
 * for its edit in place): two cards, the record's details in the four-column grid and the original
 * and check scale's values, each original field beside its check field. The page adds its own cards (summary, species) around them
 * on the grey pane.
 */
const CheckScaleForm: FC<CheckScaleFormProps> = ({
  mode,
  values,
  checkScaleTypeOptions,
  errors = {},
  onChange,
  onFieldBlur,
  licenceLinkHref,
  checkScaleNumber,
  cardAction,
  cardFields,
  editActions,
  layout = 'cards',
}) => {
  const inDialog = layout === 'dialog';
  const { can } = usePermissions();
  const canReadScaler = can(PERMISSIONS.SCALER_READ);
  const readOnly = mode === 'view';
  // Net Volume is a view-only display row; legacy create/edit forms omit it (createCheckScale2.jsp /
  // updateCheckScale.jsp end at Net Value, viewCheckScale.jsp adds Net Volume after it).
  const showNetVolume = mode === 'view';
  const change = (field: CheckScaleFormEditableField) => (e: { target: { value: string } }) =>
    onChange?.(field, e.target.value);
  /** An input's wrapper: React's onBlur bubbles, so leaving any control inside reports the field. */
  const leave = (field: CheckScaleFormEditableField) => () => onFieldBlur?.(field);

  /**
   * A scaler licence: in the view, a link to the scaler (a router link, so the scaler opens with the
   * breadcrumb trail back to this check scale) inside the read-only value; without SCALER_READ, or while
   * editing, the number as text.
   */
  const licenceField = (id: string, label: string, value: string) => {
    const href = readOnly && licenceLinkHref && value && canReadScaler ? licenceLinkHref(value) : undefined;
    return (
      <ReadOnlyField
        label={label}
        valueId={id}
        value={
          href ? (
            <PermissionLink to={href} permission={PERMISSIONS.SCALER_READ} className="cds--link">
              {value}
            </PermissionLink>
          ) : (
            value
          )
        }
      />
    );
  };

  /** An original value and its check value, read-only, side by side ("Original X", "Check X"). */
  const readOnlyPair = (key: string, label: string, original: string, check: string) => (
    <>
      <ReadOnlyField label={`Original ${label}`} valueId={`orig-${key}`} value={original} />
      <ReadOnlyField label={`Check ${label}`} valueId={`check-${key}`} value={check} />
    </>
  );

  /** The one pair the user enters: the original and check scale's Net Value. */
  const netValueField = (
    id: string,
    label: string,
    field: 'originalNetValue' | 'checkNetValue',
    value: string,
  ) =>
    readOnly ? (
      <ReadOnlyField label={label} valueId={id} value={value} />
    ) : (
      <div onBlur={leave(field)}>
        <TextInput
          id={id}
          labelText={requiredLabel(label, 'scs__required')}
          type="text"
          inputMode="decimal"
          maxLength={NET_VALUE_MAX_LENGTH}
          value={value}
          onChange={change(field)}
          required
          invalid={Boolean(errors[field])}
          invalidText={errors[field]}
        />
      </div>
    );

  /** A Yes / No outcome: its value in the view, a select while creating or editing. */
  const yesNoField = (
    id: string,
    label: string,
    field: 'followedGoodPractices' | 'originalWithinStandard',
  ) =>
    readOnly ? (
      <ReadOnlyField label={label} valueId={id} value={values[field]} />
    ) : (
      <div onBlur={leave(field)}>
        <FormSelect
          id={id}
          labelText={requiredLabel(label, 'scs__required')}
          value={values[field]}
          options={YES_NO_OPTIONS}
          onChange={(value) => onChange?.(field, value)}
          required
          invalid={Boolean(errors[field])}
          invalidText={errors[field]}
        />
      </div>
    );

  // One grid per card: the card's four columns on a page, the dialog's own grid in the dialog.
  const grid = inDialog ? 'scs-dialog__fields' : 'record-card__fields';

  const cards = (
    <>
      <Section
        layout={layout}
        title="Check Scale Details"
        icon={Scales}
        testId="check-scale-details"
        action={cardAction}
      >
        {/* Only what can change is an input; every other value — fixed once the record exists, or
            taken from HBS — reads as a ReadOnlyField in every mode. */}
        <div className={`${grid} check-scale-form__fields`}>
          {checkScaleNumber !== undefined ? <ReadOnlyField label="Check Scale #" value={checkScaleNumber} /> : null}
          <ReadOnlyField label="Return Type" value={values.returnType} />

          {/* The check and original tallies the record was created from: fixed once it exists. */}
          <ReadOnlyField label="Check Scale DDN" valueId="ddn-check" value={values.checkDdn} />
          <ReadOnlyField label="Check Scale DDV" valueId="ddv-check" value={values.checkDdv} />
          <ReadOnlyField label="Original Scale DDN" valueId="ddn-orig" value={values.originalDdn} />
          <ReadOnlyField label="Original Scale DDV" valueId="ddv-orig" value={values.originalDdv} />

          {readOnly ? (
            <ReadOnlyField
              label="Check Scale Type"
              valueId="check-scale-type"
              value={lookupDescription(checkScaleTypeOptions, values.checkScaleType)}
            />
          ) : (
            <div onBlur={leave('checkScaleType')}>
              <FormSelect
                id="check-scale-type"
                labelText={requiredLabel('Check Scale Type:', 'scs__required')}
                value={values.checkScaleType}
                options={toCheckScaleTypeOptions(checkScaleTypeOptions)}
                optionsReady={checkScaleTypeOptions.length > 0}
                onChange={(value) => onChange?.('checkScaleType', value)}
                required
                invalid={Boolean(errors.checkScaleType)}
                invalidText={errors.checkScaleType}
              />
            </div>
          )}

          {licenceField('check-scaler-licence', 'Check Scaler Licence #', values.checkScalerLicence)}
          {licenceField('original-scaler-licence', 'Original Scaler Licence #', values.originalScalerLicence)}
          {licenceField('second-scaler-licence', 'Second Scaler Licence #', values.secondScalerLicence)}

          <ReadOnlyField label="Load Arrival #" valueId="load-arrival" value={values.loadArrival} />
          <ReadOnlyField label="Weigh Slip #" valueId="weigh-slip" value={values.weighSlip} />
          <ReadOnlyField label="Timber Mark" valueId="timber-mark" value={values.timberMark} />
          <ReadOnlyField label="Scale Site #" valueId="scale-site" value={values.scaleSite} />

          {yesNoField('followed-good-practices', 'Followed Good Practices?', 'followedGoodPractices')}
          {yesNoField('original-within-standard', 'Original within Standard?', 'originalWithinStandard')}

          <ReadOnlyField
            label="Check Replaces Original?"
            valueId="check-replaces-original"
            value={values.checkReplacesOriginal}
          />
          <ReadOnlyField label="Population" valueId="population" value={values.population} />
          <ReadOnlyField label="Stratum" valueId="stratum" value={values.stratum} />
          <ReadOnlyField label="Year" valueId="year" value={values.year} />

          {cardFields}
          {readOnly ? (
            <div className={`${inDialog ? 'scs-dialog__wide' : 'record-card__field--wide'} record-card__comment`}>
              <ReadOnlyField label="Check Scaler Comment" valueId="check-scaler-comment" value={values.comment} />
            </div>
          ) : (
            <div className={inDialog ? 'scs-dialog__wide' : 'record-card__field--wide'} onBlur={leave('comment')}>
              <TextArea
                id="check-scaler-comment"
                labelText="Check Scaler Comment"
                value={values.comment}
                onChange={change('comment')}
                maxLength={4000}
                rows={5}
              />
            </div>
          )}
        </div>
      </Section>

      <Section layout={layout} title="Original and Check Scale" icon={Compare} testId="check-scale-comparison">
        {/* Each original value beside its check value, as labelled fields in the card's grid. */}
        <div className={grid}>
          {readOnlyPair('date', 'Date of Scale', values.originalScaleDate, values.checkScaleDate)}
          {readOnlyPair('return', 'Scale Return #', values.originalScaleReturn, values.checkScaleReturn)}
          {readOnlyPair('tops', 'Tops (total)', values.originalTops, values.checkTops)}
          {readOnlyPair('butts', 'Butts (total)', values.originalButts, values.checkButts)}
          {readOnlyPair('length', 'Length (total)', values.originalLength, values.checkLength)}
          {netValueField('orig-net', 'Original Net Value', 'originalNetValue', values.originalNetValue)}
          {netValueField('check-net', 'Check Net Value', 'checkNetValue', values.checkNetValue)}
          {showNetVolume
            ? readOnlyPair('net-volume', 'Net Volume', values.originalNetVolume, values.checkNetVolume)
            : null}
        </div>
        {editActions ? <div className="record-edit__actions check-scale-form__edit-actions">{editActions}</div> : null}
      </Section>
    </>
  );

  if (mode !== 'edit') {
    return cards;
  }

  // Edited in place on the record page (nr-cbr's edit in place): both cards turn into their inputs
  // together, as one form, since one PUT saves them. `record-edit` greys the inputs on the white cards.
  return (
    <Form onSubmit={(e) => e.preventDefault()} className="record-edit" data-testid="check-scale-edit-form">
      {cards}
    </Form>
  );
};

export default CheckScaleForm;
