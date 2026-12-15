import { Column, Grid, TextArea } from '@carbon/react';
import type React from 'react';

import DateInput from '@/components/core/DateInput';
import FormSelect from '@/components/core/FormSelect';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import type { FormErrors } from '@/hooks/useMaintenanceCrud';
import type { ScaleMethodAuthClauseDetail } from '@/services/authorizationClauses.service';
import type { ScaleMethodTypeLov } from '@/services/lov.service';
import { requiredLabel } from '@/utils/requiredLabel';

import { lovOptions } from '../lovOptions';

export type AuthorizationClauseFormState = {
  scaleMethodTypeCode: string;
  scalerAuthorizationClause: string;
  effectiveDate: string;
  expiryDate: string;
};

const methodTypeLabel = (methodTypes: ScaleMethodTypeLov[], code?: string | null) =>
  methodTypes.find((m) => m.code === code)?.description ?? code ?? '';

type ViewProps = {
  selected: ScaleMethodAuthClauseDetail | null;
  methodTypes: ScaleMethodTypeLov[];
};

/** The fetched record's values, read-only, in the view dialog: label over value, "—" when empty. */
export const AuthorizationClausesViewFields = ({ selected, methodTypes }: ViewProps) => {
  if (!selected) {
    return null;
  }
  return (
    <div className="scs-dialog__fields">
      <ReadOnlyField label="Clause #" valueId="view-clause-id" value={String(selected.scaleMethodAuthClauseId ?? '')} />
      <ReadOnlyField
        label="Scale Method"
        valueId="view-clause-type"
        value={methodTypeLabel(methodTypes, selected.scaleMethodTypeCode)}
      />
      <ReadOnlyField label="Effective Date" valueId="view-clause-effective" value={selected.effectiveDate ?? ''} />
      <ReadOnlyField label="Expiry Date" valueId="view-clause-expiry" value={selected.expiryDate ?? ''} />
      <div className="scs-dialog__wide record-card__comment">
        <ReadOnlyField label="Clause" valueId="view-clause-text" value={selected.scalerAuthorizationClause ?? ''} />
      </div>
    </div>
  );
};

type FormFieldsProps = {
  selected: ScaleMethodAuthClauseDetail | null;
  methodTypes: ScaleMethodTypeLov[];
  /** False while the method types load: a Scale Method not yet among them is not called retired. */
  methodTypesReady?: boolean;
  formState: AuthorizationClauseFormState;
  formErrors: FormErrors;
  onFieldChange: (patch: Partial<AuthorizationClauseFormState>) => void;
  isSubmitting: boolean;
  isEdit: boolean;
};

/** Editable field layout for create/edit. Rendered inside the shared modal's Form. */
export const AuthorizationClausesFormFields = ({
  selected,
  methodTypes,
  methodTypesReady = true,
  formState,
  formErrors,
  onFieldChange,
  isSubmitting,
  isEdit,
}: FormFieldsProps) => (
  <>
    <h4>Details</h4>
    <Grid className="authz-clauses__grid scs__grid--tight">
      {/* The number is assigned on save: shown once the record exists, never entered. */}
      {isEdit ? (
        <Column lg={8} md={8} sm={4}>
          <ReadOnlyField label="Clause #" valueId="clause-id" value={String(selected?.scaleMethodAuthClauseId ?? '')} />
        </Column>
      ) : null}

      <Column data-field="scaleMethodTypeCode" lg={8} md={8} sm={4}>
        <FormSelect
          id="clause-type"
          labelText={requiredLabel('Scale Method', 'scs__required')}
          value={formState.scaleMethodTypeCode}
          onChange={(value) => onFieldChange({ scaleMethodTypeCode: value })}
          options={lovOptions(methodTypes)}
          optionsReady={methodTypesReady}
          invalid={Boolean(formErrors.scaleMethodTypeCode)}
          invalidText={formErrors.scaleMethodTypeCode}
          disabled={isSubmitting}
        />
      </Column>

      <Column data-field="effectiveDate" lg={8} md={8} sm={4}>
        <DateInput
          id="clause-effective-date"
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
      </Column>

      <Column data-field="expiryDate" lg={8} md={8} sm={4}>
        <DateInput
          id="clause-expiry-date"
          value={formState.expiryDate}
          onChange={(value: string) => onFieldChange({ expiryDate: value })}
          placeholder="YYYY-MM-DD"
          ariaLabel="Expiry Date"
          labelText="Expiry Date"
          hideLabel={false}
          invalid={Boolean(formErrors.expiryDate)}
          invalidText={formErrors.expiryDate}
          disabled={isSubmitting}
        />
      </Column>

      <Column data-field="scalerAuthorizationClause" lg={16} md={8} sm={4}>
        <TextArea
          id="clause-text"
          labelText={requiredLabel('Clause', 'scs__required')}
          value={formState.scalerAuthorizationClause}
          onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) =>
            onFieldChange({ scalerAuthorizationClause: event.target.value })
          }
          invalid={Boolean(formErrors.scalerAuthorizationClause)}
          invalidText={formErrors.scalerAuthorizationClause}
          disabled={isSubmitting}
          rows={4}
        />
      </Column>
    </Grid>
  </>
);
