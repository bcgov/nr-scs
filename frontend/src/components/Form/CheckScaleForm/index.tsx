import { type CarbonIconType, Compare, Scales } from '@carbon/icons-react';
import { Form, Select, SelectItem, TextArea, TextInput } from '@carbon/react';
import type { FC, ReactNode } from 'react';

import PermissionLink from '@/components/core/PermissionLink';
import { PERMISSIONS } from '@/context/auth/permissions';
import { usePermissions } from '@/context/auth/usePermissions';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import RecordCard from '@/components/core/RecordCard';
import type { StaticLov } from '@/services/lov.service';
import { NET_VALUE_MAX_LENGTH } from '@/utils/netValue';
import { requiredLabel } from '@/utils/requiredLabel';

import './index.scss';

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
   * View-only affordance — when set and {@code mode === 'view'}, the three scaler-licence fields
   * render as clickable links instead of read-only text inputs. Returns the link URL for a given
   * licence number.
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

const labeledLink = (id: string, label: string, value: string, href?: string): ReactNode => {
  if (!value || !href) {
    return <TextInput id={id} labelText={label} value={value} readOnly />;
  }
  return (
    <div className="cds--form-item">
      <div className="cds--label">{label}</div>
      <div
        style={{
          width: '100%',
          minHeight: '2.5rem',
          padding: '0 1rem',
          display: 'flex',
          alignItems: 'center',
          borderBottom: '1px solid var(--cds-border-subtle)',
        }}
      >
        {/* A router link rather than an href, so the scaler opens in the app with the breadcrumb trail
            back to this check scale (context/breadcrumbTrail) instead of reloading the page. */}
        <PermissionLink id={id} to={href} permission={PERMISSIONS.SCALER_READ} className="cds--link">
          {value}
        </PermissionLink>
      </div>
    </div>
  );
};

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

  const licenceField = (id: string, label: string, value: string) => {
    if (readOnly && licenceLinkHref) {
      // No SCALER_READ → the value stays, as a read-only field rather than a link that would deny.
      return labeledLink(
        id,
        label,
        value,
        value && canReadScaler ? licenceLinkHref(value) : undefined,
      );
    }
    return <TextInput id={id} labelText={label} value={value} readOnly />;
  };

  /** An original value and its check value, read-only, side by side ("Original X", "Check X"). */
  const readOnlyPair = (key: string, label: string, original: string, check: string) => (
    <>
      <div>
        <TextInput id={`orig-${key}`} labelText={`Original ${label}`} value={original} readOnly />
      </div>
      <div>
        <TextInput id={`check-${key}`} labelText={`Check ${label}`} value={check} readOnly />
      </div>
    </>
  );

  /** The one pair the user enters: the original and check scale's Net Value. */
  const netValueField = (
    id: string,
    label: string,
    field: 'originalNetValue' | 'checkNetValue',
    value: string,
  ) => (
    <div>
      <TextInput
        id={id}
        labelText={readOnly ? label : requiredLabel(label, 'scs__required')}
        type="text"
        inputMode={readOnly ? undefined : 'decimal'}
        maxLength={NET_VALUE_MAX_LENGTH}
        value={value}
        onChange={readOnly ? undefined : change(field)}
        readOnly={readOnly}
        required={!readOnly}
        invalid={Boolean(errors[field])}
        invalidText={errors[field]}
      />
    </div>
  );

  const cards = (
    <>
      <Section
        layout={layout}
        title="Check Scale Details"
        icon={Scales}
        testId="check-scale-details"
        action={cardAction}
      >
        <div className={`${inDialog ? 'scs-dialog__fields' : 'record-card__fields'} check-scale-form__header`}>
          {checkScaleNumber !== undefined ? <ReadOnlyField label="Check Scale #" value={checkScaleNumber} /> : null}
          <ReadOnlyField label="Return Type" value={values.returnType} />
        </div>
        <div className={`${inDialog ? 'scs-dialog__fields' : 'criteria-grid'} check-scale-form__fields`}>
          {/* The check and original tallies the record was created from: fixed once it exists. */}
          <div>
            <TextInput id="ddn-check" labelText="Check Scale DDN" value={values.checkDdn} readOnly />
          </div>
          <div>
            <TextInput id="ddv-check" labelText="Check Scale DDV" value={values.checkDdv} readOnly />
          </div>
          <div>
            <TextInput id="ddn-orig" labelText="Original Scale DDN" value={values.originalDdn} readOnly />
          </div>
          <div>
            <TextInput id="ddv-orig" labelText="Original Scale DDV" value={values.originalDdv} readOnly />
          </div>

          <div>
            {readOnly ? (
              <TextInput
                id="check-scale-type"
                labelText="Check Scale Type"
                value={lookupDescription(checkScaleTypeOptions, values.checkScaleType)}
                readOnly
              />
            ) : (
              <Select
                id="check-scale-type"
                labelText={requiredLabel('Check Scale Type:', 'scs__required')}
                value={values.checkScaleType}
                onChange={change('checkScaleType')}
                required
                invalid={Boolean(errors.checkScaleType)}
                invalidText={errors.checkScaleType}
              >
                <SelectItem value="" text="" />
                {checkScaleTypeOptions.map((opt) => (
                  <SelectItem
                    key={opt.code ?? ''}
                    value={opt.code ?? ''}
                    text={opt.description ?? opt.code ?? ''}
                  />
                ))}
              </Select>
            )}
          </div>

          <div>
            {licenceField('check-scaler-licence', 'Check Scaler Licence #', values.checkScalerLicence)}
          </div>
          <div>
            {licenceField('original-scaler-licence', 'Original Scaler Licence #', values.originalScalerLicence)}
          </div>
          <div>
            {licenceField('second-scaler-licence', 'Second Scaler Licence #', values.secondScalerLicence)}
          </div>

          <div>
            <TextInput id="load-arrival" labelText="Load Arrival #" value={values.loadArrival} readOnly />
          </div>
          <div>
            <TextInput id="weigh-slip" labelText="Weigh Slip #" value={values.weighSlip} readOnly />
          </div>

          <div>
            <TextInput id="timber-mark" labelText="Timber Mark" value={values.timberMark} readOnly />
          </div>
          <div>
            <TextInput id="scale-site" labelText="Scale Site #" value={values.scaleSite} readOnly />
          </div>

          <div>
            {readOnly ? (
              <TextInput
                id="followed-good-practices"
                labelText="Followed Good Practices?"
                value={values.followedGoodPractices}
                readOnly
              />
            ) : (
              <Select
                id="followed-good-practices"
                labelText={requiredLabel('Followed Good Practices?', 'scs__required')}
                value={values.followedGoodPractices}
                onChange={change('followedGoodPractices')}
                required
                invalid={Boolean(errors.followedGoodPractices)}
                invalidText={errors.followedGoodPractices}
              >
                <SelectItem value="" text="" />
                <SelectItem value="Yes" text="Yes" />
                <SelectItem value="No" text="No" />
              </Select>
            )}
          </div>

          <div>
            {readOnly ? (
              <TextInput
                id="original-within-standard"
                labelText="Original within Standard?"
                value={values.originalWithinStandard}
                readOnly
              />
            ) : (
              <Select
                id="original-within-standard"
                labelText={requiredLabel('Original within Standard?', 'scs__required')}
                value={values.originalWithinStandard}
                onChange={change('originalWithinStandard')}
                required
                invalid={Boolean(errors.originalWithinStandard)}
                invalidText={errors.originalWithinStandard}
              >
                <SelectItem value="" text="" />
                <SelectItem value="Yes" text="Yes" />
                <SelectItem value="No" text="No" />
              </Select>
            )}
          </div>

          <div>
            <TextInput
              id="check-replaces-original"
              labelText="Check Replaces Original?"
              value={values.checkReplacesOriginal}
              readOnly
            />
          </div>

          <div>
            <TextInput id="population" labelText="Population" value={values.population} readOnly />
          </div>
          <div>
            <TextInput id="stratum" labelText="Stratum" value={values.stratum} readOnly />
          </div>
          <div>
            <TextInput id="year" labelText="Year" value={values.year} readOnly />
          </div>

          {cardFields}
          <div className={inDialog ? 'scs-dialog__wide' : 'record-card__field--wide'}>
            <TextArea
              id="check-scaler-comment"
              labelText="Check Scaler Comment"
              value={values.comment}
              onChange={readOnly ? undefined : change('comment')}
              readOnly={readOnly}
              maxLength={4000}
              rows={5}
            />
          </div>
        </div>
      </Section>

      <Section layout={layout} title="Original and Check Scale" icon={Compare} testId="check-scale-comparison">
        {/* Each original value beside its check value, as labelled fields in the card's grid. */}
        <div className={inDialog ? 'scs-dialog__fields' : 'criteria-grid'}>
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
