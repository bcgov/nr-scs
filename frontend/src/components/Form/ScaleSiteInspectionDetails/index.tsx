import { DocumentTasks } from '@carbon/icons-react';
import { TextArea, TextInput } from '@carbon/react';
import type { ChangeEvent, ReactNode } from 'react';

import DateInput from '@/components/core/DateInput';
import FormSelect from '@/components/core/FormSelect';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import RecordCard from '@/components/core/RecordCard';
import type { ScaleSiteInspectionRecipientOption } from '@/services/scaleSiteInspections.service';
import { requiredLabel } from '@/utils/requiredLabel';

import { INSPECTION_COMMENTS_MAX_LENGTH } from './limits';

export type EditableFieldName =
  | 'previousInspectionId'
  | 'recipient'
  | 'siteOperatorPresentInd'
  | 'inspector'
  | 'inspectionDate'
  | 'comments';

type InspectionDetailsMode = 'create' | 'edit' | 'view';

type InspectionDetailsDisplayValues = {
  scaleSiteIdNmbr?: string | number | null;
  siteName?: string | null;
  siteLocation?: string | null;
  siteOwnerName?: string | null;
  inspectionTypeDescription?: string | null;
  siteTypeDisplay?: string | null;
  previousInspectionId?: string | number | null;
  recipient?: string | null;
  siteOperatorPresentDescription?: string | null;
  inspector?: string | null;
  inspectionDate?: string | null;
  comments?: string | null;
  inspectionId?: string | number | null;
};

type InspectionDetailsFormValues = {
  previousInspectionId?: string;
  recipient: string;
  siteOperatorPresentInd: string;
  inspector: string;
  inspectionDate: string;
  comments: string;
};

type InspectionDetailsErrors = {
  previousInspectionId?: string;
  siteOperatorPresentInd?: string;
  inspector?: string;
  inspectionDate?: string;
  comments?: string;
};

type Props = {
  mode: InspectionDetailsMode;
  displayValues: InspectionDetailsDisplayValues;
  formValues: InspectionDetailsFormValues;
  errors?: InspectionDetailsErrors;
  recipientOptions?: ScaleSiteInspectionRecipientOption[];
  disabled?: boolean;
  requiredIndicatorClassName: string;
  onFieldChange: (field: EditableFieldName, value: string) => void;
  /** Reports a field the user has left (its error shows from then on: `useFieldErrors`). */
  onFieldBlur?: (field: EditableFieldName) => void;
  /** The card's header action, e.g. the record's "Edit Inspection Report Details". Optional. */
  action?: ReactNode;
};

const YES_NO_OPTIONS = [
  { value: 'Y', text: 'Yes' },
  { value: 'N', text: 'No' },
];

const textValue = (value: string | number | null | undefined): string => {
  if (value == null) {
    return '';
  }

  return String(value).trim();
};

const ScaleSiteInspectionDetails = ({
  mode,
  displayValues,
  formValues,
  errors,
  recipientOptions = [],
  disabled = false,
  requiredIndicatorClassName,
  onFieldChange,
  onFieldBlur,
  action,
}: Props) => {
  const isCreate = mode === 'create';
  const isView = mode === 'view';
  // Leaving a field reports it (React's onBlur bubbles, so its cell hears any input inside).
  const leaving = (field: EditableFieldName) => (onFieldBlur ? () => onFieldBlur(field) : undefined);

  // The read-only view: label-over-value fields in nr-cbr's four-column grid. Each value keeps the id
  // its read-only input carried, which the E2E suite reads it by.
  if (isView) {
    return (
      <RecordCard
        title="Inspection Report Details"
        icon={DocumentTasks}
        testId="inspection-report-details"
        action={action}
      >
        <div className="record-card__fields">
          <ReadOnlyField label="Inspection #" valueId="inspection-id" value={textValue(displayValues.inspectionId)} />
          <ReadOnlyField
            label="Scale Site #"
            valueId="inspection-scale-site-number"
            value={textValue(displayValues.scaleSiteIdNmbr)}
          />
          <ReadOnlyField
            label="Scale Site Name"
            valueId="inspection-scale-site-name"
            value={textValue(displayValues.siteName)}
          />
          <ReadOnlyField
            label="Scale Site Location"
            valueId="inspection-scale-site-location"
            value={textValue(displayValues.siteLocation)}
          />
          <ReadOnlyField
            label="Scale Site Owner"
            valueId="inspection-scale-site-owner"
            value={textValue(displayValues.siteOwnerName)}
          />
          <ReadOnlyField
            label="Inspection Type"
            valueId="inspection-type-description"
            value={textValue(displayValues.inspectionTypeDescription)}
          />
          <ReadOnlyField
            label="Site Type"
            valueId="inspection-site-type-display"
            value={textValue(displayValues.siteTypeDisplay)}
          />
          <ReadOnlyField
            label="Follow-up to Inspection #"
            valueId="previous-inspection-id"
            value={textValue(displayValues.previousInspectionId)}
          />
          <ReadOnlyField
            label="Site Operator (if different from owner)"
            valueId="recipient"
            value={textValue(displayValues.recipient)}
          />
          <ReadOnlyField
            label="Site Operator present during Inspection"
            valueId="site-operator-present"
            value={textValue(displayValues.siteOperatorPresentDescription)}
          />
          <ReadOnlyField label="Inspector #" valueId="inspector" value={textValue(displayValues.inspector)} />
          <ReadOnlyField
            label="Inspection Date"
            valueId="inspection-date"
            value={textValue(displayValues.inspectionDate)}
          />
          <div className="record-card__field--wide record-card__comment">
            <ReadOnlyField
              label="General Comments"
              valueId="inspection-comments"
              value={textValue(displayValues.comments)}
            />
          </div>
        </div>
      </RecordCard>
    );
  }

  // Create and edit: only what can change is an input. The site and inspection type (taken from the
  // site), and on edit the follow-up and operator fixed at create, read as ReadOnlyFields in the card's
  // grid, keeping the ids the E2E suite reads them by.
  return (
    <RecordCard
      title="Inspection Report Details"
      icon={DocumentTasks}
      testId="inspection-report-details"
      action={action}
    >
      <div className="record-card__fields">
        {/* A new inspection has no Inspection # until it is saved: the field shows once there is one. */}
        {textValue(displayValues.inspectionId) ? (
          <ReadOnlyField
            label="Inspection #"
            valueId="inspection-id"
            value={textValue(displayValues.inspectionId)}
          />
        ) : null}
        <ReadOnlyField
          label="Scale Site #"
          valueId="inspection-scale-site-number"
          value={textValue(displayValues.scaleSiteIdNmbr)}
        />
        <ReadOnlyField
          label="Scale Site Name"
          valueId="inspection-scale-site-name"
          value={textValue(displayValues.siteName)}
        />
        <ReadOnlyField
          label="Scale Site Location"
          valueId="inspection-scale-site-location"
          value={textValue(displayValues.siteLocation)}
        />
        <ReadOnlyField
          label="Scale Site Owner"
          valueId="inspection-scale-site-owner"
          value={textValue(displayValues.siteOwnerName)}
        />
        <ReadOnlyField
          label="Inspection Type"
          valueId="inspection-type-description"
          value={textValue(displayValues.inspectionTypeDescription)}
        />
        <ReadOnlyField
          label="Site Type"
          valueId="inspection-site-type-display"
          value={textValue(displayValues.siteTypeDisplay)}
        />

        {isCreate ? (
          <div onBlur={leaving('previousInspectionId')}>
            <TextInput
              id="previous-inspection-id"
              labelText="Follow-up to Inspection #"
              type="number"
              min={1}
              value={formValues.previousInspectionId ?? ''}
              onChange={(event: ChangeEvent<HTMLInputElement>) =>
                onFieldChange('previousInspectionId', event.target.value)
              }
              invalid={Boolean(errors?.previousInspectionId)}
              invalidText={errors?.previousInspectionId}
              disabled={disabled}
            />
          </div>
        ) : (
          <ReadOnlyField
            label="Follow-up to Inspection #"
            valueId="previous-inspection-id"
            value={textValue(displayValues.previousInspectionId)}
          />
        )}

        {isCreate ? (
          <div>
            <FormSelect
              id="recipient"
              labelText="Site Operator (if different from owner)"
              value={formValues.recipient}
              options={recipientOptions.map((option) => ({ value: option.value, text: option.label }))}
              onChange={(value) => onFieldChange('recipient', value)}
              disabled={disabled}
            />
          </div>
        ) : (
          <ReadOnlyField
            label="Site Operator (if different from owner)"
            valueId="recipient"
            value={textValue(displayValues.recipient)}
          />
        )}

        <div onBlur={leaving('siteOperatorPresentInd')}>
          <FormSelect
            id="site-operator-present"
            labelText={requiredLabel('Site Operator present during Inspection', requiredIndicatorClassName)}
            value={formValues.siteOperatorPresentInd}
            options={YES_NO_OPTIONS}
            onChange={(value) => onFieldChange('siteOperatorPresentInd', value)}
            invalid={Boolean(errors?.siteOperatorPresentInd)}
            invalidText={errors?.siteOperatorPresentInd}
            disabled={disabled}
          />
        </div>

        <div onBlur={leaving('inspector')}>
          <TextInput
            id="inspector"
            // Required on create as on edit: both forms refuse a blank (or non-GUID) Inspector #.
            labelText={requiredLabel('Inspector #', requiredIndicatorClassName)}
            value={formValues.inspector}
            onChange={(event: ChangeEvent<HTMLInputElement>) =>
              onFieldChange('inspector', event.target.value)
            }
            invalid={Boolean(errors?.inspector)}
            invalidText={errors?.inspector}
            disabled={disabled}
          />
        </div>

        <div onBlur={leaving('inspectionDate')}>
          <DateInput
            id="inspection-date"
            value={formValues.inspectionDate}
            onChange={(value) => onFieldChange('inspectionDate', value)}
            labelText={requiredLabel('Inspection Date', requiredIndicatorClassName)}
            hideLabel={false}
            invalid={Boolean(errors?.inspectionDate)}
            invalidText={errors?.inspectionDate}
            disabled={disabled}
          />
        </div>

        <div className="record-card__field--wide" onBlur={leaving('comments')}>
          <TextArea
            id="inspection-comments"
            labelText="General Comments"
            rows={5}
            value={formValues.comments}
            onChange={(event: ChangeEvent<HTMLTextAreaElement>) =>
              onFieldChange('comments', event.target.value)
            }
            maxCount={INSPECTION_COMMENTS_MAX_LENGTH}
            enableCounter
            invalid={Boolean(errors?.comments)}
            invalidText={errors?.comments}
            disabled={disabled}
          />
        </div>
      </div>
    </RecordCard>
  );
};

export default ScaleSiteInspectionDetails;

