import { Column, Grid, InlineNotification, TextArea, TextInput } from '@carbon/react';

import ActiveMultiSelect from '@/components/Form/ActiveMultiSelect';
import DateInput from '@/components/core/DateInput';
import FormSelect from '@/components/core/FormSelect';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import type { FormErrors } from '@/hooks/useMaintenanceCrud';
import type { InspectionQuestionDetail } from '@/services/inspectionQuestions.service';
import type { ScaleMethodTypeLov, StaticLov } from '@/services/lov.service';
import { requiredLabel } from '@/utils/requiredLabel';
import type { SelectOption } from '@/utils/selectOptions';

export type QuestionFormState = {
  questionText: string;
  commentRequiredInd: string;
  sortOrderNo: string;
  effectiveDate: string;
  expiryDate: string;
  inspectionTypeCodes: string[];
  scalingMethodTypeCodes: string[];
  validResponseCodes: string[];
};

const yesNoOptions: SelectOption[] = [
  { value: 'Y', text: 'Yes' },
  { value: 'N', text: 'No' },
];

const labelFor = (lov: { code?: string | null; description?: string | null }[], code: string) =>
  lov.find((l) => l.code === code)?.description ?? code;

type ViewProps = {
  selected: InspectionQuestionDetail | null;
  inspectionTypes: StaticLov[];
  scalingMethods: ScaleMethodTypeLov[];
  validResponses: StaticLov[];
};

const labelsFor = (lov: { code?: string | null; description?: string | null }[], codes?: string[] | null) =>
  (codes ?? []).map((c) => labelFor(lov, c)).join(', ');

const yesNoLabel = (value?: string | null) => {
  if (value === 'Y') {
    return 'Yes';
  }
  return value === 'N' ? 'No' : '';
};

/** The fetched record's values, read-only, in the view dialog: label over value, "—" when empty. */
export const QuestionsViewFields = ({ selected, inspectionTypes, scalingMethods, validResponses }: ViewProps) => {
  if (!selected) {
    return null;
  }
  return (
    <div className="scs-dialog__fields">
      <ReadOnlyField
        label="Question Id"
        valueId="view-question-id"
        value={selected.inspectionQuestionId ? String(selected.inspectionQuestionId) : ''}
      />
      <ReadOnlyField
        label="Sort Order"
        valueId="view-sort-order"
        value={selected.sortOrderNo != null ? String(selected.sortOrderNo) : ''}
      />
      <ReadOnlyField
        label="Inspection Type"
        valueId="view-inspection-types"
        value={labelsFor(inspectionTypes, selected.inspectionTypeCodes)}
      />
      <ReadOnlyField label="Comment Required" valueId="view-comment-required" value={yesNoLabel(selected.commentRequiredInd)} />
      <ReadOnlyField
        label="Scaling Methods"
        valueId="view-scaling-methods"
        value={labelsFor(scalingMethods, selected.scalingMethodTypeCodes)}
      />
      <ReadOnlyField
        label="Valid Responses"
        valueId="view-valid-responses"
        value={labelsFor(validResponses, selected.validResponseCodes)}
      />
      <ReadOnlyField label="Effective Date" valueId="view-effective-date" value={selected.effectiveDate ?? ''} />
      <ReadOnlyField label="Expiry Date" valueId="view-expiry-date" value={selected.expiryDate ?? ''} />
      <div className="scs-dialog__wide record-card__comment">
        <ReadOnlyField label="Question" valueId="view-question-text" value={selected.questionText ?? ''} />
      </div>
    </div>
  );
};

type FormFieldsProps = {
  selected: InspectionQuestionDetail | null;
  inspectionTypes: StaticLov[];
  scalingMethods: ScaleMethodTypeLov[];
  validResponses: StaticLov[];
  formState: QuestionFormState;
  formErrors: FormErrors;
  onFieldChange: (patch: Partial<QuestionFormState>) => void;
  isSubmitting: boolean;
  isEdit: boolean;
};

/** Editable field layout for create/edit. Rendered inside the shared modal's Form. */
export const QuestionsFormFields = ({
  selected,
  inspectionTypes,
  scalingMethods,
  validResponses,
  formState,
  formErrors,
  onFieldChange,
  isSubmitting,
  isEdit,
}: FormFieldsProps) => {
  // A question already used in an inspection is locked down to Sort Order + Expiry Date.
  const isReadOnly = isEdit && Boolean(selected?.questionUsed);

  const selectedItems = <T extends { code?: string | null }>(items: T[], codes: string[]) =>
    items.filter((item) => codes.includes(item.code ?? ''));
  const toCodes = (items: Array<{ code?: string | null }>) =>
    items.map((item) => item?.code ?? '').filter((code) => code.length > 0);

  return (
    <>
      {isReadOnly ? (
        <div style={{ marginBottom: '1rem' }}>
          <InlineNotification
            kind="info"
            lowContrast
            hideCloseButton
            title="Question Update"
            subtitle="This question has been used in an inspection. Only Sort Order and Expiry Date can be updated."
          />
        </div>
      ) : null}
      <Grid className="scs__form__grid">
        {/* The id is assigned on save: shown once the record exists, never entered. */}
        {isEdit ? (
          <Column lg={8} md={8} sm={4}>
            <ReadOnlyField
              label="Question Id"
              valueId="question-id"
              value={selected?.inspectionQuestionId ? String(selected.inspectionQuestionId) : ''}
            />
          </Column>
        ) : null}

        <Column data-field="sortOrderNo" lg={8} md={8} sm={4}>
          <TextInput
            id="question-sort-order"
            labelText={requiredLabel('Sort Order', 'scs__required')}
            value={formState.sortOrderNo}
            onChange={(e) => onFieldChange({ sortOrderNo: e.target.value })}
            invalid={Boolean(formErrors.sortOrderNo)}
            invalidText={formErrors.sortOrderNo}
            disabled={isSubmitting}
          />
        </Column>

        <Column data-field="inspectionTypeCodes" lg={8} md={8} sm={4}>
          {isReadOnly ? (
            <ReadOnlyField label="Inspection Type" valueId="inspection-type-readonly" value={labelsFor(inspectionTypes, formState.inspectionTypeCodes)} />
          ) : (
            <ActiveMultiSelect<StaticLov>
              id="inspection-type"
              items={inspectionTypes}
              itemToString={(item) => (item?.description ? String(item.description) : '')}
              titleText={requiredLabel('Inspection Type', 'scs__required')}
              selectedItems={selectedItems(inspectionTypes, formState.inspectionTypeCodes ?? [])}
              onChange={(event) => onFieldChange({ inspectionTypeCodes: toCodes(event.selectedItems ?? []) })}
              invalid={Boolean(formErrors.inspectionTypeCodes)}
              invalidText={formErrors.inspectionTypeCodes}
              disabled={isSubmitting}
            />
          )}
        </Column>

        <Column data-field="scalingMethodTypeCodes" lg={8} md={8} sm={4}>
          {isReadOnly ? (
            <ReadOnlyField label="Scaling Methods" valueId="scaling-methods-readonly" value={labelsFor(scalingMethods, formState.scalingMethodTypeCodes)} />
          ) : (
            <ActiveMultiSelect<ScaleMethodTypeLov>
              id="scaling-methods"
              items={scalingMethods}
              itemToString={(item) => (item?.description ? String(item.description) : '')}
              titleText={requiredLabel('Scaling Methods', 'scs__required')}
              selectedItems={selectedItems(scalingMethods, formState.scalingMethodTypeCodes ?? [])}
              onChange={(event) => onFieldChange({ scalingMethodTypeCodes: toCodes(event.selectedItems ?? []) })}
              invalid={Boolean(formErrors.scalingMethodTypeCodes)}
              invalidText={formErrors.scalingMethodTypeCodes}
              disabled={isSubmitting}
            />
          )}
        </Column>

        <Column data-field="validResponseCodes" lg={8} md={8} sm={4}>
          {isReadOnly ? (
            <ReadOnlyField label="Valid Responses" valueId="valid-responses-readonly" value={labelsFor(validResponses, formState.validResponseCodes)} />
          ) : (
            <ActiveMultiSelect<StaticLov>
              id="valid-responses"
              items={validResponses}
              itemToString={(item) => (item?.description ? String(item.description) : '')}
              titleText={requiredLabel('Valid Responses', 'scs__required')}
              selectedItems={selectedItems(validResponses, formState.validResponseCodes ?? [])}
              onChange={(event) => onFieldChange({ validResponseCodes: toCodes(event.selectedItems ?? []) })}
              invalid={Boolean(formErrors.validResponseCodes)}
              invalidText={formErrors.validResponseCodes}
              disabled={isSubmitting}
            />
          )}
        </Column>

        <Column data-field="commentRequiredInd" lg={8} md={8} sm={4}>
          {isReadOnly ? (
            <ReadOnlyField
              label="Comment Required"
              valueId="comment-required"
              value={yesNoLabel(formState.commentRequiredInd)}
            />
          ) : (
            <FormSelect
              id="comment-required"
              labelText={requiredLabel('Comment Required', 'scs__required')}
              value={formState.commentRequiredInd}
              onChange={(value) => onFieldChange({ commentRequiredInd: value })}
              options={yesNoOptions}
              invalid={Boolean(formErrors.commentRequiredInd)}
              invalidText={formErrors.commentRequiredInd}
              disabled={isSubmitting}
            />
          )}
        </Column>

        <Column data-field="effectiveDate" lg={8} md={8} sm={4}>
          {isReadOnly ? (
            <ReadOnlyField label="Effective Date" valueId="effective-date" value={formState.effectiveDate} />
          ) : (
            <DateInput
              id="effective-date"
              value={formState.effectiveDate}
              onChange={(value: string) => onFieldChange({ effectiveDate: value })}
              placeholder="YYYY-MM-DD"
              ariaLabel="Effective Date"
              labelText={requiredLabel('Effective Date', 'scs__required')}
              hideLabel={false}
              invalid={Boolean(formErrors.effectiveDate)}
              invalidText={formErrors.effectiveDate}
              disabled={isSubmitting}
            />
          )}
        </Column>

        <Column data-field="expiryDate" lg={8} md={8} sm={4}>
          <DateInput
            id="expiry-date"
            value={formState.expiryDate}
            onChange={(value: string) => onFieldChange({ expiryDate: value })}
            placeholder="YYYY-MM-DD"
            ariaLabel="Expiry Date"
            labelText={requiredLabel('Expiry Date', 'scs__required')}
            hideLabel={false}
            invalid={Boolean(formErrors.expiryDate)}
            invalidText={formErrors.expiryDate}
            disabled={isSubmitting}
          />
        </Column>

        <Column data-field="questionText" lg={16} md={8} sm={4}>
          {isReadOnly ? (
            <div className="record-card__comment">
              <ReadOnlyField label="Question" valueId="question-text-readonly" value={formState.questionText} />
            </div>
          ) : (
            <TextArea
              id="question-text"
              labelText={requiredLabel('Question', 'scs__required')}
              value={formState.questionText}
              onChange={(e) => onFieldChange({ questionText: e.target.value })}
              invalid={Boolean(formErrors.questionText)}
              invalidText={formErrors.questionText}
              disabled={isSubmitting}
              rows={4}
            />
          )}
        </Column>
      </Grid>
    </>
  );
};
