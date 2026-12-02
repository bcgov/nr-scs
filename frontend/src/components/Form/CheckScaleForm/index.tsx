import { Compare, Scales } from '@carbon/icons-react';
import {
  Form,
  Link,
  Select,
  SelectItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TextArea,
  TextInput,
} from '@carbon/react';
import type { FC, ReactNode } from 'react';

import { PERMISSIONS } from '@/context/auth/permissions';
import { usePermissions } from '@/context/auth/usePermissions';
import DdnDdvTable from '@/components/core/DdnDdvTable';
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
  /** Actions in the details card's header (e.g. the "Who Did It" audit link on the view). */
  cardAction?: ReactNode;
  /**
   * Edit in place ({@code mode === 'edit'}): the form's Cancel / Save changes, small and right-aligned
   * under the comparison table, the last card the edit turns into inputs.
   */
  editActions?: ReactNode;
}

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
        <Link id={id} href={href}>
          {value}
        </Link>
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
 * for its edit in place): two cards, the record's details in the four-column grid and the
 * original-versus-check comparison table. The page adds its own cards (summary, species) around them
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
  editActions,
}) => {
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

  const cards = (
    <>
      <RecordCard title="Check Scale Details" icon={Scales} testId="check-scale-details" action={cardAction}>
        <div className="record-card__fields check-scale-form__header">
          {checkScaleNumber !== undefined ? <ReadOnlyField label="Check Scale #" value={checkScaleNumber} /> : null}
          <ReadOnlyField label="Return Type" value={values.returnType} />
        </div>
        <div className="record-card__table-scroll check-scale-form__ddn">
          <DdnDdvTable
            checkDdn={values.checkDdn}
            checkDdv={values.checkDdv}
            originalDdn={values.originalDdn}
            originalDdv={values.originalDdv}
            readOnly
          />
        </div>

        <div className="criteria-grid check-scale-form__fields">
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

          <div className="record-card__field--wide">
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
      </RecordCard>

      <RecordCard title="Original and Check Scale" icon={Compare} testId="check-scale-comparison">
        <div className="record-card__table-scroll check-scale-form__comparison">
          <Table size="md" useZebraStyles aria-label="Original and check scale comparison">
            <TableHead>
              <TableRow>
                <TableHeader scope="col" />
                <TableHeader scope="col">Original Scale</TableHeader>
                <TableHeader scope="col">Check Scale</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              <TableRow>
                <TableHeader scope="row">Date of Scale</TableHeader>
                <TableCell>
                  <TextInput id="orig-date" labelText="" value={values.originalScaleDate} readOnly />
                </TableCell>
                <TableCell>
                  <TextInput id="check-date" labelText="" value={values.checkScaleDate} readOnly />
                </TableCell>
              </TableRow>
              <TableRow>
                <TableHeader scope="row">Scale Return #</TableHeader>
                <TableCell>
                  <TextInput id="orig-return" labelText="" value={values.originalScaleReturn} readOnly />
                </TableCell>
                <TableCell>
                  <TextInput id="check-return" labelText="" value={values.checkScaleReturn} readOnly />
                </TableCell>
              </TableRow>
              <TableRow>
                <TableHeader scope="row">Tops (total)</TableHeader>
                <TableCell>
                  <TextInput id="orig-tops" labelText="" value={values.originalTops} readOnly />
                </TableCell>
                <TableCell>
                  <TextInput id="check-tops" labelText="" value={values.checkTops} readOnly />
                </TableCell>
              </TableRow>
              <TableRow>
                <TableHeader scope="row">Butts (total)</TableHeader>
                <TableCell>
                  <TextInput id="orig-butts" labelText="" value={values.originalButts} readOnly />
                </TableCell>
                <TableCell>
                  <TextInput id="check-butts" labelText="" value={values.checkButts} readOnly />
                </TableCell>
              </TableRow>
              <TableRow>
                <TableHeader scope="row">Length (total)</TableHeader>
                <TableCell>
                  <TextInput id="orig-length" labelText="" value={values.originalLength} readOnly />
                </TableCell>
                <TableCell>
                  <TextInput id="check-length" labelText="" value={values.checkLength} readOnly />
                </TableCell>
              </TableRow>
              <TableRow>
                <TableHeader scope="row">
                  {readOnly ? 'Net Value' : requiredLabel('Net Value', 'scs__required')}
                </TableHeader>
                <TableCell>
                  <TextInput
                    id="orig-net"
                    labelText=""
                    type="text"
                    inputMode={readOnly ? undefined : 'decimal'}
                    maxLength={NET_VALUE_MAX_LENGTH}
                    value={values.originalNetValue}
                    onChange={readOnly ? undefined : change('originalNetValue')}
                    readOnly={readOnly}
                    required={!readOnly}
                    invalid={Boolean(errors.originalNetValue)}
                    invalidText={errors.originalNetValue}
                  />
                </TableCell>
                <TableCell>
                  <TextInput
                    id="check-net"
                    labelText=""
                    type="text"
                    inputMode={readOnly ? undefined : 'decimal'}
                    maxLength={NET_VALUE_MAX_LENGTH}
                    value={values.checkNetValue}
                    onChange={readOnly ? undefined : change('checkNetValue')}
                    readOnly={readOnly}
                    required={!readOnly}
                    invalid={Boolean(errors.checkNetValue)}
                    invalidText={errors.checkNetValue}
                  />
                </TableCell>
              </TableRow>
              {showNetVolume && (
                <TableRow>
                  <TableHeader scope="row">Net Volume</TableHeader>
                  <TableCell>
                    <TextInput id="orig-net-volume" labelText="" value={values.originalNetVolume} readOnly />
                  </TableCell>
                  <TableCell>
                    <TextInput id="check-net-volume" labelText="" value={values.checkNetVolume} readOnly />
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        {editActions ? <div className="record-edit__actions check-scale-form__edit-actions">{editActions}</div> : null}
      </RecordCard>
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
