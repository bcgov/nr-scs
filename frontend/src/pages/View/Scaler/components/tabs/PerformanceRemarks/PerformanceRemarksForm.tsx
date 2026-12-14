import { Column, Grid, TextArea, TextInput } from '@carbon/react';
import type { ChangeEvent, FC, ReactNode } from 'react';

import DateInput from '@/components/core/DateInput';
import FormSelect from '@/components/core/FormSelect';
import PermissionLink from '@/components/core/PermissionLink';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import { PERMISSIONS } from '@/context/auth/permissions';
import { requiredLabel } from '@/utils/requiredLabel';

import { checkScaleViewPath } from './performanceRemarkDisplay';
import type {
  IssueTypeOption,
  PerformanceRemarkFormErrors,
  PerformanceRemarkFormValues,
  PerformanceRemarkIssueType,
} from './performanceRemarkFormUtils';

const ISSUE_TYPE_OPTIONS = [
  { value: 'ACTION', text: 'Action' },
  { value: 'OUTCOME', text: 'Outcome' },
];

type ChangeHandler = <K extends keyof PerformanceRemarkFormValues>(
  field: K,
  value: PerformanceRemarkFormValues[K],
) => void;

interface CommonProps {
  values: PerformanceRemarkFormValues;
  // Read-only "Issue #" — populated on edit/view, blank on create (the id is DB-generated).
  issueNumber?: string;
}

/**
 * Read-only variant: the detail screen reached from the summary tab, its values as `ReadOnlyField`s
 * in the card's four-column grid. "Issue Type" collapses to a single field showing the resolved
 * description (`issueTypeDisplay`) so the detail matches the value in the summary table, and the
 * check-scale number is a link. The editable-only props are forbidden here so a caller can't
 * accidentally pass a no-op handler.
 */
interface ReadOnlyProps extends CommonProps {
  readOnly: true;
  /** Resolved Issue Type text (from `issueTypeLabel`); falls back to the raw code when omitted. */
  issueTypeDisplay?: string;
  /** More fields at the end of the grid (the detail's audit fields). */
  extraFields?: ReactNode;
  actionOptions?: never;
  outcomeOptions?: never;
  actionRetiredText?: never;
  outcomeRetiredText?: never;
  actionOptionsReady?: never;
  outcomeOptionsReady?: never;
  errors?: never;
  isSubmitting?: never;
  onChange?: never;
  onFieldBlur?: never;
}

/** Editable variant (create / edit): the change handler and option lists are required. */
interface EditableProps extends CommonProps {
  readOnly?: false;
  issueTypeDisplay?: never;
  extraFields?: never;
  actionOptions: IssueTypeOption[];
  outcomeOptions: IssueTypeOption[];
  /** The remark's Action / Outcome description, shown when its code is no longer offered. */
  actionRetiredText?: string | null;
  outcomeRetiredText?: string | null;
  /** False while that list is loading (no "(no longer available)" flash). Default true. */
  actionOptionsReady?: boolean;
  outcomeOptionsReady?: boolean;
  errors: PerformanceRemarkFormErrors;
  isSubmitting?: boolean;
  onChange: ChangeHandler;
  /** A field was left: its error, if any, shows from now on (useFieldErrors' `leave`). */
  onFieldBlur?: (field: keyof PerformanceRemarkFormValues) => void;
}

type Props = ReadOnlyProps | EditableProps;

const PerformanceRemarksForm: FC<Props> = ({
  values,
  issueNumber = '',
  readOnly = false,
  issueTypeDisplay,
  extraFields,
  actionOptions = [],
  outcomeOptions = [],
  actionRetiredText,
  outcomeRetiredText,
  actionOptionsReady = true,
  outcomeOptionsReady = true,
  errors = {},
  isSubmitting = false,
  onChange,
  onFieldBlur,
}) => {
  // React's onBlur bubbles, so a wrapper reports leaving any input inside it (selects, date pickers).
  const blurOf = (field: keyof PerformanceRemarkFormValues) => () => onFieldBlur?.(field);

  // Required markers on the editable form (the read-only view has its own labels below).
  const label = (text: string) => requiredLabel(text, 'view-scaler__required');

  // The single "Issue Type" shown read-only: the resolved description (so it matches the summary
  // table), falling back to the raw Action/Outcome code if a description wasn't supplied.
  const issueTypeCode =
    values.issueType === 'OUTCOME' ? values.scalerPerformanceOutcmCode : values.scalerPerformanceActnCode;
  const issueTypeText = issueTypeDisplay ?? issueTypeCode;

  // The detail view: every value a label over its text, "—" when empty, in the card's field grid.
  if (readOnly) {
    const checkScaleId = values.checkScaleId.trim();
    return (
      <div className="record-card__fields">
        {issueNumber ? (
          <ReadOnlyField label="Issue #" valueId="performance-remark-issue-number" value={issueNumber} />
        ) : null}
        <ReadOnlyField
          label="Date of Incident"
          valueId="performance-remark-logged-timestamp"
          value={values.loggedTimestamp}
        />
        <ReadOnlyField label="Issue Type" valueId="performance-remark-issue-type" value={issueTypeText} />
        <ReadOnlyField
          label="Associated Check Scale #"
          valueId="performance-remark-check-scale-id"
          value={
            checkScaleId ? (
              <PermissionLink
                permission={PERMISSIONS.CHECK_SCALE_QUERY}
                className="cds--link"
                to={checkScaleViewPath(Number(checkScaleId))}
              >
                {checkScaleId}
              </PermissionLink>
            ) : (
              ''
            )
          }
        />
        <ReadOnlyField
          label="Suspension Start Date"
          valueId="performance-remark-suspend-start-date"
          value={values.suspendStartDate}
        />
        <ReadOnlyField
          label="Suspension End Date"
          valueId="performance-remark-suspend-end-date"
          value={values.suspendEndDate}
        />
        {extraFields}
        <div className="record-card__field--wide record-card__comment">
          <ReadOnlyField
            label="Description"
            valueId="performance-remark-description"
            value={values.performanceRemarkDesc}
          />
        </div>
        <div className="record-card__field--wide record-card__comment">
          <ReadOnlyField
            label="Outcome Description"
            valueId="performance-remark-outcome-description"
            value={values.outcomeDesc}
          />
        </div>
      </div>
    );
  }

  return (
    <Grid className="scs__modal-grid">
      {/* A new remark has no Issue # until it is saved, so the field shows only once there is one. */}
      {issueNumber ? (
        <Column lg={8} md={4} sm={4}>
          <ReadOnlyField label="Issue #" valueId="performance-remark-issue-number" value={issueNumber} />
        </Column>
      ) : null}

      <Column lg={8} md={4} sm={4}>
        <div onBlur={blurOf('loggedTimestamp')}>
          <DateInput
            id="performance-remark-logged-timestamp"
            value={values.loggedTimestamp}
            onChange={(value) => onChange?.('loggedTimestamp', value)}
            labelText={label('Date of Incident')}
            hideLabel={false}
            invalid={Boolean(errors.loggedTimestamp)}
            invalidText={errors.loggedTimestamp}
            disabled={isSubmitting}
          />
        </div>
      </Column>

      <Column lg={8} md={4} sm={4}>
        {/* Always Action or Outcome (no blank): it picks which code below is required. */}
        <FormSelect
          id="performance-remark-issue-type"
          value={values.issueType}
          options={ISSUE_TYPE_OPTIONS}
          placeholder={null}
          onChange={(value) => onChange?.('issueType', value as PerformanceRemarkIssueType)}
          labelText={label('Issue Type')}
          disabled={isSubmitting}
        />
      </Column>

      <Column lg={8} md={4} sm={4}>
        <div
          onBlur={blurOf(
            values.issueType === 'ACTION' ? 'scalerPerformanceActnCode' : 'scalerPerformanceOutcmCode',
          )}
        >
          {values.issueType === 'ACTION' ? (
            <FormSelect
              id="performance-remark-action-code"
              value={values.scalerPerformanceActnCode}
              options={actionOptions}
              retiredText={actionRetiredText}
              optionsReady={actionOptionsReady}
              onChange={(value) => onChange?.('scalerPerformanceActnCode', value)}
              labelText={label('Action')}
              invalid={Boolean(errors.scalerPerformanceActnCode)}
              invalidText={errors.scalerPerformanceActnCode}
              disabled={isSubmitting}
            />
          ) : (
            <FormSelect
              id="performance-remark-outcome-code"
              value={values.scalerPerformanceOutcmCode}
              options={outcomeOptions}
              retiredText={outcomeRetiredText}
              optionsReady={outcomeOptionsReady}
              onChange={(value) => onChange?.('scalerPerformanceOutcmCode', value)}
              labelText={label('Outcome')}
              invalid={Boolean(errors.scalerPerformanceOutcmCode)}
              invalidText={errors.scalerPerformanceOutcmCode}
              disabled={isSubmitting}
            />
          )}
        </div>
      </Column>

      <Column lg={16} md={8} sm={4}>
        <div onBlur={blurOf('performanceRemarkDesc')}>
          <TextArea
            id="performance-remark-description"
            labelText={label('Description')}
            value={values.performanceRemarkDesc}
            onChange={(event: ChangeEvent<HTMLTextAreaElement>) =>
              onChange?.('performanceRemarkDesc', event.target.value)
            }
            invalid={Boolean(errors.performanceRemarkDesc)}
            invalidText={errors.performanceRemarkDesc}
            disabled={isSubmitting}
            rows={4}
            maxLength={4000}
          />
        </div>
      </Column>

      <Column lg={16} md={8} sm={4}>
        <div onBlur={blurOf('outcomeDesc')}>
          <TextArea
            id="performance-remark-outcome-description"
            labelText="Outcome Description"
            value={values.outcomeDesc}
            onChange={(event: ChangeEvent<HTMLTextAreaElement>) =>
              onChange?.('outcomeDesc', event.target.value)
            }
            invalid={Boolean(errors.outcomeDesc)}
            invalidText={errors.outcomeDesc}
            disabled={isSubmitting}
            rows={4}
            maxLength={4000}
          />
        </div>
      </Column>

      <Column lg={8} md={4} sm={4}>
        <div onBlur={blurOf('suspendStartDate')}>
          <DateInput
            id="performance-remark-suspend-start-date"
            value={values.suspendStartDate}
            onChange={(value) => onChange?.('suspendStartDate', value)}
            labelText="Suspension Start Date"
            hideLabel={false}
            invalid={Boolean(errors.suspendStartDate)}
            invalidText={errors.suspendStartDate}
            disabled={isSubmitting}
          />
        </div>
      </Column>

      <Column lg={8} md={4} sm={4}>
        <div onBlur={blurOf('suspendEndDate')}>
          <DateInput
            id="performance-remark-suspend-end-date"
            value={values.suspendEndDate}
            onChange={(value) => onChange?.('suspendEndDate', value)}
            labelText="Suspension End Date"
            hideLabel={false}
            invalid={Boolean(errors.suspendEndDate)}
            invalidText={errors.suspendEndDate}
            disabled={isSubmitting}
          />
        </div>
      </Column>

      <Column lg={8} md={4} sm={4}>
        <div onBlur={blurOf('checkScaleId')}>
          <TextInput
            id="performance-remark-check-scale-id"
            labelText="Associated Check Scale #"
            value={values.checkScaleId}
            onChange={(event: ChangeEvent<HTMLInputElement>) =>
              onChange?.('checkScaleId', event.target.value)
            }
            invalid={Boolean(errors.checkScaleId)}
            invalidText={errors.checkScaleId}
            disabled={isSubmitting}
            maxLength={15}
          />
        </div>
      </Column>
    </Grid>
  );
};

export default PerformanceRemarksForm;
