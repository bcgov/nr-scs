import { DocumentTasks } from '@carbon/icons-react';
import {
  Select,
  SelectItem,
  TextArea,
  TextInput,
} from '@carbon/react';
import type { ChangeEvent, ReactNode } from 'react';

import DateInput from '@/components/core/DateInput';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import RecordCard from '@/components/core/RecordCard';
import type { ScaleSiteInspectionRecipientOption } from '@/services/scaleSiteInspections.service';
import { requiredLabel } from '@/utils/requiredLabel';

import { INSPECTION_COMMENTS_MAX_LENGTH } from './limits';

type EditableFieldName =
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
  /** The card's header action, e.g. the record's "Edit Inspection Report Details". Optional. */
  action?: ReactNode;
};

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
  action,
}: Props) => {
  const isCreate = mode === 'create';
  const isView = mode === 'view';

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

  // Create and edit: the inputs in the four-column criteria grid on a card.
  return (
    <RecordCard
      title="Inspection Report Details"
      icon={DocumentTasks}
      testId="inspection-report-details"
      action={action}
    >
      <div className="criteria-grid">
        <div>
          <TextInput
            id="inspection-scale-site-number"
            labelText="Scale Site #"
            value={textValue(displayValues.scaleSiteIdNmbr)}
            readOnly
          />
        </div>

        <div>
          <TextInput
            id="inspection-scale-site-name"
            labelText="Scale Site Name"
            value={textValue(displayValues.siteName)}
            readOnly
          />
        </div>

        <div>
          <TextInput
            id="inspection-scale-site-location"
            labelText="Scale Site Location"
            value={textValue(displayValues.siteLocation)}
            readOnly
          />
        </div>

        <div>
          <TextInput
            id="inspection-scale-site-owner"
            labelText="Scale Site Owner"
            value={textValue(displayValues.siteOwnerName)}
            readOnly
          />
        </div>

        <div>
          <TextInput
            id="inspection-type-description"
            labelText="Inspection Type"
            value={textValue(displayValues.inspectionTypeDescription)}
            readOnly
          />
        </div>

        <div>
          <TextInput
            id="inspection-site-type-display"
            labelText="Site Type"
            value={textValue(displayValues.siteTypeDisplay)}
            readOnly
          />
        </div>

        <div>
          {isCreate ? (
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
          ) : (
            <TextInput
              id="previous-inspection-id"
              labelText="Follow-up to Inspection #"
              value={textValue(displayValues.previousInspectionId)}
              readOnly
            />
          )}
        </div>

        <div>
          {isCreate ? (
            <Select
              id="recipient"
              labelText="Site Operator (if different from owner)"
              value={formValues.recipient}
              onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                onFieldChange('recipient', event.target.value)
              }
              disabled={disabled}
            >
              <SelectItem value="" text="Select" />
              {recipientOptions.map((option) => (
                <SelectItem
                  key={option.value}
                  value={option.value}
                  text={option.label}
                />
              ))}
            </Select>
          ) : (
            <TextInput
              id="recipient"
              labelText="Site Operator (if different from owner)"
              value={textValue(displayValues.recipient)}
              readOnly
            />
          )}
        </div>

        <div>
          {isView ? (
            <TextInput
              id="site-operator-present"
              labelText="Site Operator present during Inspection"
              value={textValue(displayValues.siteOperatorPresentDescription)}
              readOnly
            />
          ) : (
            <Select
              id="site-operator-present"
              labelText={requiredLabel(
                'Site Operator present during Inspection',
                requiredIndicatorClassName,
              )}
              value={formValues.siteOperatorPresentInd}
              onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                onFieldChange('siteOperatorPresentInd', event.target.value)
              }
              invalid={Boolean(errors?.siteOperatorPresentInd)}
              invalidText={errors?.siteOperatorPresentInd}
              disabled={disabled}
            >
              <SelectItem value="" text="Select" />
              <SelectItem value="Y" text="Yes" />
              <SelectItem value="N" text="No" />
            </Select>
          )}
        </div>

        <div>
          <TextInput
            id="inspector"
            labelText={isCreate || isView
              ? 'Inspector #'
              : requiredLabel('Inspector #', requiredIndicatorClassName)}
            value={isView ? textValue(displayValues.inspector) : formValues.inspector}
            onChange={isView
              ? undefined
              : (event: ChangeEvent<HTMLInputElement>) =>
                  onFieldChange('inspector', event.target.value)}
            invalid={isView ? false : Boolean(errors?.inspector)}
            invalidText={isView ? undefined : errors?.inspector}
            disabled={isView ? undefined : disabled}
            readOnly={isView}
          />
        </div>

        <div>
          <TextInput
            id="inspection-id"
            labelText="Inspection #"
            value={textValue(displayValues.inspectionId)}
            readOnly
          />
        </div>

        <div>
          {isView ? (
            <TextInput
              id="inspection-date"
              labelText="Inspection Date"
              value={textValue(displayValues.inspectionDate)}
              readOnly
            />
          ) : (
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
          )}
        </div>

        <div className="criteria-grid__wide">
          <TextArea
            id="inspection-comments"
            labelText="General Comments"
            rows={5}
            value={isView ? textValue(displayValues.comments) : formValues.comments}
            onChange={isView
              ? undefined
              : (event: ChangeEvent<HTMLTextAreaElement>) =>
                  onFieldChange('comments', event.target.value)}
            maxCount={isView ? undefined : INSPECTION_COMMENTS_MAX_LENGTH}
            enableCounter={!isView}
            invalid={!isView && Boolean(errors?.comments)}
            invalidText={errors?.comments}
            disabled={isView ? undefined : disabled}
            readOnly={isView}
          />
        </div>
      </div>
    </RecordCard>
  );
};

export default ScaleSiteInspectionDetails;

