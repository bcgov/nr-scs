import { TextInput } from '@carbon/react';
import { type ChangeEvent, type FC, type ReactNode, useMemo } from 'react';

import FormSelect from '@/components/core/FormSelect';
import type { SpeciesProductGradeXref, StaticLov } from '@/services/lov.service';
import { requiredLabel, requiredLabelIf } from '@/utils/requiredLabel';
import {
  buildSpeciesXrefIndex,
  filterGradeOptions,
  filterProductOptions,
  gradeEnabled as computeGradeEnabled,
  isProductRequired,
  productEnabled as computeProductEnabled,
  toSpgSelectOptions,
  type ReturnTypeLabel,
  type SummaryCheckScaleSpgRowValues,
} from './summaryCheckScaleViewModel';

const REQUIRED_CLASS = 'summary-check-scale-form__required';

type FieldChangeEvent = ChangeEvent<HTMLInputElement | HTMLSelectElement>;

export interface SpgRowFieldsProps {
  values: SummaryCheckScaleSpgRowValues;
  onChange: (field: keyof SummaryCheckScaleSpgRowValues, value: string) => void;
  /**
   * The field errors to show — the parent chooses them (nr-cbr's useFieldErrors: a field's own error
   * once it has been left, every one after Save / Add, a server error until its field changes).
   */
  errors: Record<string, string>;
  /** Called when the user leaves a field, so the parent can show its error from then on. */
  onFieldBlur?: (field: keyof SummaryCheckScaleSpgRowValues) => void;
  returnType: ReturnTypeLabel;
  speciesLov: StaticLov[];
  productLov: StaticLov[];
  gradeLov: StaticLov[];
  /** Valid species/product/grade combinations; narrows Product/Grade options. */
  xref: SpeciesProductGradeXref[];
  /** Optional action (e.g. the Update page's Add button) rendered inline after the last field. */
  action?: ReactNode;
}

/**
 * The species/product/grade roll-up input fields shared by the Create page (its single row) and the
 * Update page's add-row block. Owns the legacy species→product/grade gating; the parent owns the
 * value state, validation, and what to do on submit/add.
 */
const SpgRowFields: FC<SpgRowFieldsProps> = ({
  values,
  onChange,
  errors,
  onFieldBlur,
  returnType,
  speciesLov,
  productLov,
  gradeLov,
  xref,
  action,
}) => {
  const productRequired = isProductRequired(returnType);
  const productIsEnabled = computeProductEnabled(returnType, values.speciesCode);
  const gradeIsEnabled = computeGradeEnabled(returnType, values.speciesCode, values.productCode);
  const showError = (key: string) => Boolean(errors[key]);
  // Each input's wrapper reports the field left: React's onBlur bubbles from any control inside.
  const leave = (field: keyof SummaryCheckScaleSpgRowValues) => () => onFieldBlur?.(field);

  // Narrow Product/Grade options to the combinations valid for the selected species (legacy filterDropList).
  const xrefIndex = useMemo(() => buildSpeciesXrefIndex(xref), [xref]);
  const productOptions = useMemo(
    () => filterProductOptions(productLov, xrefIndex, values.speciesCode),
    [productLov, xrefIndex, values.speciesCode],
  );
  const gradeOptions = useMemo(
    () => filterGradeOptions(gradeLov, xrefIndex, returnType, values.speciesCode, values.productCode),
    [gradeLov, xrefIndex, returnType, values.speciesCode, values.productCode],
  );

  return (
    <div className="criteria-grid">
      <div onBlur={leave('speciesCode')}>
        <FormSelect
          id="species"
          value={values.speciesCode}
          options={toSpgSelectOptions(speciesLov)}
          optionsReady={speciesLov.length > 0}
          onChange={(value) => onChange('speciesCode', value)}
          labelText={requiredLabel('Species', REQUIRED_CLASS)}
          invalid={showError('speciesCode')}
          invalidText={errors.speciesCode}
        />
      </div>

      <div onBlur={leave('productCode')}>
        <FormSelect
          id="product"
          value={values.productCode}
          options={toSpgSelectOptions(productOptions)}
          optionsReady={productLov.length > 0}
          onChange={(value) => onChange('productCode', value)}
          labelText={requiredLabelIf(productRequired, 'Product', REQUIRED_CLASS)}
          disabled={!productIsEnabled}
          invalid={showError('productCode')}
          invalidText={errors.productCode}
        />
      </div>

      <div onBlur={leave('gradeCode')}>
        <FormSelect
          id="grade"
          value={values.gradeCode}
          options={toSpgSelectOptions(gradeOptions)}
          optionsReady={gradeLov.length > 0}
          onChange={(value) => onChange('gradeCode', value)}
          labelText={requiredLabelIf(gradeIsEnabled, 'Grade', REQUIRED_CLASS)}
          disabled={!gradeIsEnabled}
          invalid={showError('gradeCode')}
          invalidText={errors.gradeCode}
        />
      </div>

      <div className="summary-check-scale-form__row-start" onBlur={leave('originalPieces')}>
        <TextInput
          id="original-pieces"
          value={values.originalPieces}
          onChange={(e: FieldChangeEvent) => onChange('originalPieces', e.target.value)}
          labelText={requiredLabel('Original Pieces', REQUIRED_CLASS)}
          maxLength={4}
          invalid={showError('originalPieces')}
          invalidText={errors.originalPieces}
        />
      </div>
      <div onBlur={leave('checkPieces')}>
        <TextInput
          id="check-pieces"
          value={values.checkPieces}
          onChange={(e: FieldChangeEvent) => onChange('checkPieces', e.target.value)}
          labelText={requiredLabel('Check Scale Pieces', REQUIRED_CLASS)}
          maxLength={4}
          invalid={showError('checkPieces')}
          invalidText={errors.checkPieces}
        />
      </div>

      <div onBlur={leave('originalNetVolume')}>
        <TextInput
          id="original-net-volume"
          value={values.originalNetVolume}
          onChange={(e: FieldChangeEvent) => onChange('originalNetVolume', e.target.value)}
          labelText={requiredLabel('Original Net Volume', REQUIRED_CLASS)}
          maxLength={8}
          invalid={showError('originalNetVolume')}
          invalidText={errors.originalNetVolume}
        />
      </div>
      <div onBlur={leave('checkNetVolume')}>
        <TextInput
          id="check-net-volume"
          value={values.checkNetVolume}
          onChange={(e: FieldChangeEvent) => onChange('checkNetVolume', e.target.value)}
          labelText={requiredLabel('Check Scale Net Volume', REQUIRED_CLASS)}
          maxLength={8}
          invalid={showError('checkNetVolume')}
          invalidText={errors.checkNetVolume}
        />
      </div>

      <div onBlur={leave('originalNetValue')}>
        <TextInput
          id="original-net-value"
          value={values.originalNetValue}
          onChange={(e: FieldChangeEvent) => onChange('originalNetValue', e.target.value)}
          labelText={requiredLabel('Original Net Value', REQUIRED_CLASS)}
          maxLength={9}
          invalid={showError('originalNetValue')}
          invalidText={errors.originalNetValue}
        />
      </div>
      <div onBlur={leave('checkNetValue')}>
        <TextInput
          id="check-net-value"
          value={values.checkNetValue}
          onChange={(e: FieldChangeEvent) => onChange('checkNetValue', e.target.value)}
          labelText={requiredLabel('Check Scale Net Value', REQUIRED_CLASS)}
          maxLength={9}
          invalid={showError('checkNetValue')}
          invalidText={errors.checkNetValue}
        />
      </div>

      {action ? (
        <div>
          <div className="summary-check-scale-form__inline-action">{action}</div>
        </div>
      ) : null}
    </div>
  );
};

export default SpgRowFields;
