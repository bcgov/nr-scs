import { RadioButton, RadioButtonGroup, TextArea, TextInput } from '@carbon/react';
import type { ChangeEvent, FC } from 'react';

import DateInput from '@/components/core/DateInput';
import FormSelect from '@/components/core/FormSelect';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import SectionError from '@/components/core/SectionError';
import { toCheckScaleTypeOptions } from '@/components/Form/CheckScaleForm/checkScaleViewModel';
import type { StaticLov } from '@/services/lov.service';
import { requiredLabel, requiredLabelIf } from '@/utils/requiredLabel';
import {
  isPartialLoadRequired,
  partialLoadVisible as computePartialLoadVisible,
  type ReturnTypeLabel,
  type SummaryCheckScaleHeaderValues,
} from './summaryCheckScaleViewModel';

import './index.scss';

const REQUIRED_CLASS = 'summary-check-scale-form__required';

const YES_NO_OPTIONS = [
  { value: 'Yes', text: 'Yes' },
  { value: 'No', text: 'No' },
];

type FieldChangeEvent = ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>;

/** Editable header fields the form reports back through {@code onChange}. */
export type SummaryCheckScaleHeaderField = keyof SummaryCheckScaleHeaderValues;

export interface SummaryCheckScaleFormProps {
  values: SummaryCheckScaleHeaderValues;
  onChange: (field: SummaryCheckScaleHeaderField, value: string) => void;
  /**
   * The field errors to show — the page chooses them (nr-cbr's useFieldErrors: a field's own error once
   * it has been left, every one after Save, a server error until its field changes).
   */
  errors: Record<string, string>;
  /** Called when the user leaves a field, so the page can show its error from then on. */
  onFieldBlur?: (field: SummaryCheckScaleHeaderField) => void;
  checkScaleTypeOptions: StaticLov[];
  /**
   * When true the Return Type shows as a read-only value and the stored value is preserved (Update
   * page — the return type is locked once SPG rows exist).
   */
  returnTypeLocked?: boolean;
  /**
   * Called when the Return Type radio changes (Create). Lets the page reset the dependent SPG row.
   * Ignored when {@code returnTypeLocked}.
   */
  onReturnTypeChange?: (value: ReturnTypeLabel) => void;
  /**
   * The Load Arrival # / Weigh Slip # rule's message (`validateHeader`'s `formError`): shown under the
   * pair, as it belongs to neither field alone. Hidden while both are filled — each field says so then.
   * The page passes it only once it should show (after Save, or once either field has been left).
   */
  loadWeighError?: string | null;
}

/**
 * Controlled header form for a summary check scale, shared by the Create and Update pages (mirrors
 * the detail flow's shared {@code CheckScaleForm}). Renders only the header fields; the page composes
 * it with the SPG section and the action buttons.
 */
const SummaryCheckScaleForm: FC<SummaryCheckScaleFormProps> = ({
  values,
  onChange,
  errors,
  onFieldBlur,
  checkScaleTypeOptions,
  returnTypeLocked = false,
  onReturnTypeChange,
  loadWeighError,
}) => {
  const showError = (key: string) => Boolean(errors[key]);
  // Each input's wrapper reports the field left: React's onBlur bubbles from any control inside.
  const leave = (field: SummaryCheckScaleHeaderField) => () => onFieldBlur?.(field);
  const partialVisible = computePartialLoadVisible(values.returnType);
  const bothLoadAndWeigh =
    values.loadArrivalNumber.trim() !== '' && values.weighSlipNumber.trim() !== '';

  const handleReturnType = (value: ReturnTypeLabel) => {
    if (onReturnTypeChange) {
      onReturnTypeChange(value);
    } else {
      onChange('returnType', value);
    }
  };

  // Reports the raw input value for a field; the parent narrows it back to the field's type.
  const change = (field: SummaryCheckScaleHeaderField) => (e: FieldChangeEvent) =>
    onChange(field, e.target.value);

  return (
    <div className="criteria-grid">
      <div className="criteria-grid__wide" onBlur={leave('returnType')}>
        {/* Locked once the record has SPG rows: a value that can't change reads as a ReadOnlyField. */}
        {returnTypeLocked ? (
          <ReadOnlyField label="Return Type" valueId="return-type" value={values.returnType} />
        ) : (
          <RadioButtonGroup
            legendText={requiredLabel('Return Type', REQUIRED_CLASS)}
            aria-label="Return Type"
            name="returnType"
            valueSelected={values.returnType}
            onChange={(value: unknown) => handleReturnType(value as ReturnTypeLabel)}
          >
            <RadioButton labelText="Log Tally" value="Log Tally" id="return-type-log-tally" />
            <RadioButton labelText="Sample Log Tally" value="Sample Log Tally" id="return-type-sample-log-tally" />
            <RadioButton
              labelText="Special Forest Product"
              value="Special Forest Product"
              id="return-type-special-forest-product"
            />
          </RadioButtonGroup>
        )}
        {showError('returnType') ? (
          <div className="summary-check-scale-form__field-error" role="alert">
            {errors.returnType}
          </div>
        ) : null}
      </div>

      {/* Starts the next row: Return Type stands alone on the first. */}
      <div className="summary-check-scale-form__row-start" onBlur={leave('checkScaleType')}>
        <FormSelect
          id="check-scale-type"
          value={values.checkScaleType}
          options={toCheckScaleTypeOptions(checkScaleTypeOptions)}
          optionsReady={checkScaleTypeOptions.length > 0}
          onChange={(value) => onChange('checkScaleType', value)}
          labelText={requiredLabel('Check Scale Type', REQUIRED_CLASS)}
          invalid={showError('checkScaleType')}
          invalidText={errors.checkScaleType}
        />
      </div>

      <div onBlur={leave('checkScalerLicence')}>
        <TextInput
          id="check-scaler-licence"
          maxLength={4}
          value={values.checkScalerLicence}
          onChange={change('checkScalerLicence')}
          labelText={requiredLabel('Check Scaler Licence #', REQUIRED_CLASS)}
          invalid={showError('checkScalerLicence')}
          invalidText={errors.checkScalerLicence}
        />
      </div>

      <div onBlur={leave('originalScalerLicence')}>
        <TextInput
          id="original-scaler-licence"
          maxLength={4}
          value={values.originalScalerLicence}
          onChange={change('originalScalerLicence')}
          labelText={requiredLabel('Original Scaler Licence #', REQUIRED_CLASS)}
          invalid={showError('originalScalerLicence')}
          invalidText={errors.originalScalerLicence}
        />
      </div>

      {/* One of the two is required (not both): each says so in its helper text. */}
      <div onBlur={leave('loadArrivalNumber')}>
        <TextInput
          id="load-arrival-number"
          maxLength={10}
          value={values.loadArrivalNumber}
          onChange={change('loadArrivalNumber')}
          labelText="Load Arrival #"
          helperText="Required if no Weigh Slip #"
          invalid={bothLoadAndWeigh || showError('loadArrivalNumber')}
          invalidText={
            bothLoadAndWeigh ? 'Enter only one of Load Arrival # or Weigh Slip #.' : errors.loadArrivalNumber
          }
        />
      </div>

      <div onBlur={leave('weighSlipNumber')}>
        <TextInput
          id="weigh-slip-number"
          maxLength={10}
          value={values.weighSlipNumber}
          onChange={change('weighSlipNumber')}
          labelText="Weigh Slip #"
          helperText="Required if no Load Arrival #"
          invalid={bothLoadAndWeigh || showError('weighSlipNumber')}
          invalidText={
            bothLoadAndWeigh ? 'Enter only one of Load Arrival # or Weigh Slip #.' : errors.weighSlipNumber
          }
        />
      </div>

      {loadWeighError && !bothLoadAndWeigh ? (
        <div className="criteria-grid__wide">
          <SectionError message={loadWeighError} testId="summary-check-scale-load-weigh-error" />
        </div>
      ) : null}

      <div onBlur={leave('timberMark')}>
        <TextInput
          id="timber-mark"
          maxLength={6}
          value={values.timberMark}
          onChange={change('timberMark')}
          labelText={requiredLabel('Timber Mark', REQUIRED_CLASS)}
          invalid={showError('timberMark')}
          invalidText={errors.timberMark}
        />
      </div>

      <div onBlur={leave('scaleSiteNumber')}>
        <TextInput
          id="scale-site-number"
          maxLength={4}
          value={values.scaleSiteNumber}
          onChange={change('scaleSiteNumber')}
          labelText={requiredLabel('Scale Site #', REQUIRED_CLASS)}
          invalid={showError('scaleSiteNumber')}
          invalidText={errors.scaleSiteNumber}
        />
      </div>

      <div onBlur={leave('followedGoodPractices')}>
        <FormSelect
          id="followed-good-practices"
          value={values.followedGoodPractices}
          options={YES_NO_OPTIONS}
          onChange={(value) => onChange('followedGoodPractices', value)}
          labelText={requiredLabel('Followed Good Practices?', REQUIRED_CLASS)}
          invalid={showError('followedGoodPractices')}
          invalidText={errors.followedGoodPractices}
        />
      </div>

      <div onBlur={leave('originalWithinStandard')}>
        <FormSelect
          id="original-within-standard"
          value={values.originalWithinStandard}
          options={YES_NO_OPTIONS}
          onChange={(value) => onChange('originalWithinStandard', value)}
          labelText={requiredLabel('Original within Standard?', REQUIRED_CLASS)}
          invalid={showError('originalWithinStandard')}
          invalidText={errors.originalWithinStandard}
        />
      </div>

      <div onBlur={leave('checkReplacesOriginal')}>
        <FormSelect
          id="check-replaces-original"
          value={values.checkReplacesOriginal}
          options={YES_NO_OPTIONS}
          onChange={(value) => onChange('checkReplacesOriginal', value)}
          labelText={requiredLabel('Check Replaces Original?', REQUIRED_CLASS)}
          invalid={showError('checkReplacesOriginal')}
          invalidText={errors.checkReplacesOriginal}
        />
      </div>

      {partialVisible ? (
        <div onBlur={leave('partialLoad')}>
          <FormSelect
            id="partial-load"
            value={values.partialLoad}
            options={YES_NO_OPTIONS}
            onChange={(value) => onChange('partialLoad', value)}
            labelText={requiredLabelIf(isPartialLoadRequired(values.returnType), 'Partial Load?', REQUIRED_CLASS)}
            invalid={showError('partialLoad')}
            invalidText={errors.partialLoad}
          />
        </div>
      ) : null}

      {/* The original and check scale's date and return #, one row, as the species fields pair them. */}
      <div className="summary-check-scale-form__row-start" onBlur={leave('originalDateOfScale')}>
        <DateInput
          id="original-date-of-scale"
          value={values.originalDateOfScale}
          onChange={(value) => onChange('originalDateOfScale', value)}
          labelText={requiredLabel('Original Date of Scale', REQUIRED_CLASS)}
          hideLabel={false}
          ariaLabel="Original Date of Scale"
          invalid={showError('originalDateOfScale')}
          invalidText={errors.originalDateOfScale}
        />
      </div>

      <div onBlur={leave('originalScaleReturn')}>
        <TextInput
          id="original-scale-return"
          maxLength={4}
          value={values.originalScaleReturn}
          onChange={change('originalScaleReturn')}
          labelText={requiredLabel('Original Scale Return #', REQUIRED_CLASS)}
          aria-label="Original Scale Return"
          invalid={showError('originalScaleReturn')}
          invalidText={errors.originalScaleReturn}
        />
      </div>

      <div onBlur={leave('checkDateOfScale')}>
        <DateInput
          id="check-date-of-scale"
          value={values.checkDateOfScale}
          onChange={(value) => onChange('checkDateOfScale', value)}
          labelText={requiredLabel('Check Date of Scale', REQUIRED_CLASS)}
          hideLabel={false}
          ariaLabel="Check Date of Scale"
          invalid={showError('checkDateOfScale')}
          invalidText={errors.checkDateOfScale}
        />
      </div>

      <div onBlur={leave('checkScaleReturn')}>
        <TextInput
          id="check-scale-return"
          maxLength={4}
          value={values.checkScaleReturn}
          onChange={change('checkScaleReturn')}
          labelText={requiredLabel('Check Scale Return #', REQUIRED_CLASS)}
          aria-label="Check Scale Return"
          invalid={showError('checkScaleReturn')}
          invalidText={errors.checkScaleReturn}
        />
      </div>

      <div className="summary-check-scale-form__full" onBlur={leave('checkScalerComment')}>
        <TextArea
          id="check-scaler-comment"
          value={values.checkScalerComment}
          onChange={change('checkScalerComment')}
          labelText="Check Scaler Comment"
          rows={5}
          maxLength={4000}
          invalid={showError('checkScalerComment')}
          invalidText={errors.checkScalerComment}
        />
      </div>
    </div>
  );
};

export default SummaryCheckScaleForm;
