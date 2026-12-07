import { type SelectOption, selectFieldError } from '@/utils/selectOptions';

export type TemplateFormValues = {
  scaleAuthTemplateName: string;
  scaleConditionClassCode: string;
  orgUnitNo: string;
};

/** Errors shown under the template's fields, keyed like the save request (and its server field errors). */
export type TemplateFieldErrors = Partial<Record<keyof TemplateFormValues, string>>;

/**
 * Save-time check of the template form. Blank required fields also keep Save disabled (`isFormValid`);
 * what this adds is currency: a Reg / Dist no longer in the current districts list (an obsolete
 * district), or — on create, where the Type is chosen — a Type no longer offered. A list still loading
 * (undefined) skips its check; the server's ReferenceDataValidator checks again.
 */
export const validateTemplateForm = (
  values: TemplateFormValues,
  mode: 'create' | 'edit',
  currentTypes: readonly SelectOption[] | undefined,
  currentDistricts: readonly SelectOption[] | undefined,
): TemplateFieldErrors => {
  const errors: TemplateFieldErrors = {};
  if (!values.scaleAuthTemplateName.trim()) {
    errors.scaleAuthTemplateName = 'Template Name is required.';
  }
  const typeError = selectFieldError(
    values.scaleConditionClassCode,
    mode === 'create' ? currentTypes : undefined,
    {
      label: 'Type',
    },
  );
  if (typeError) {
    errors.scaleConditionClassCode = typeError;
  }
  const regDistError = selectFieldError(values.orgUnitNo, currentDistricts, {
    label: 'Reg / Dist',
    noun: 'district',
  });
  if (regDistError) {
    errors.orgUnitNo = regDistError;
  }
  return errors;
};
