import { InlineNotification, RadioButton, RadioButtonGroup, TextInput } from '@carbon/react';
import type { ChangeEvent, FC } from 'react';

import type { CheckScaleFormValues } from '@/components/Form/CheckScaleForm';
import { requiredLabel } from '@/utils/requiredLabel';

import type { CheckScaleCreateFlow } from './useCheckScaleCreate';

type FlowProps = { flow: CheckScaleCreateFlow };

/**
 * The create flow's notice, above its fields: a failed request only. Client-side validation shows
 * under each field.
 */
export const CheckScaleCreateNotices: FC<FlowProps> = ({ flow }) =>
  flow.serverError ? (
    <InlineNotification kind="error" lowContrast title="Request failed" subtitle={flow.serverError} />
  ) : null;

/** Step 1's fields: the Return Type on its own row, then the check and original DDN/DDV pairs. */
export const CheckScaleReturnFields: FC<FlowProps & { inDialog?: boolean }> = ({ flow, inDialog = false }) => {
  const { values, setValue, fieldErrors, leaveReturnField } = flow;

  const tallyField = (
    id: string,
    label: string,
    field: 'checkDdn' | 'checkDdv' | 'originalDdn' | 'originalDdv',
    errorKey: string,
    maxLength: number,
    className?: string,
  ) => (
    // React's onBlur bubbles: leaving the input shows its error from then on (useFieldErrors).
    <div className={className} onBlur={() => leaveReturnField(errorKey)}>
      <TextInput
        id={id}
        labelText={requiredLabel(label, 'scs__required')}
        maxLength={maxLength}
        value={values[field]}
        required
        aria-required
        onChange={(e: ChangeEvent<HTMLInputElement>) => setValue(field, e.target.value)}
        invalid={Boolean(fieldErrors[errorKey])}
        invalidText={fieldErrors[errorKey]}
      />
    </div>
  );

  return (
    <div className={inDialog ? 'scs-dialog__fields' : 'criteria-grid'}>
      <div className={inDialog ? 'scs-dialog__wide' : 'criteria-grid__wide'} onBlur={() => leaveReturnField('returnType')}>
        <RadioButtonGroup
          legendText={requiredLabel('Return Type', 'scs__required')}
          name="returnType"
          valueSelected={values.returnType}
          onChange={(value) => setValue('returnType', value as CheckScaleFormValues['returnType'])}
          invalid={Boolean(fieldErrors.returnType)}
          invalidText={fieldErrors.returnType}
        >
          <RadioButton id="rt-log" labelText="Log Tally" value="Log Tally" />
          <RadioButton id="rt-sample" labelText="Sample Log Tally" value="Sample Log Tally" />
        </RadioButtonGroup>
      </div>

      {/* Starts the next row: Return Type stands alone on the first. */}
      {tallyField('ddn-check', 'Check Scale DDN', 'checkDdn', 'checkScaleDdn', 13, 'check-scale-form__row-start')}
      {tallyField('ddv-check', 'Check Scale DDV', 'checkDdv', 'checkScaleDdv', 9)}
      {tallyField('ddn-orig', 'Original Scale DDN', 'originalDdn', 'originalScaleDdn', 13)}
      {tallyField('ddv-orig', 'Original Scale DDV', 'originalDdv', 'originalScaleDdv', 9)}
    </div>
  );
};
