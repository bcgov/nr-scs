import { Column, Grid, TextInput } from '@carbon/react';

import ReadOnlyField from '@/components/core/ReadOnlyField';
import RegDistSelect from '@/components/core/RegDistSelect';
import type { FormErrors } from '@/hooks/useMaintenanceCrud';
import type { RegionDistrictRollupLov } from '@/services/lov.service';
import type { ScaleSignatoryBlock } from '@/services/signatureBlocks.service';
import { requiredLabel } from '@/utils/requiredLabel';

export type SignatureBlockFormState = {
  firstName: string;
  middleName: string;
  lastName: string;
  signatureTitle: string;
  /**
   * The org unit *number*, as a string ('' when none): the request's `orgUnitNo`, so a server field error
   * lands here. The Reg / Dist dropdown is keyed by org unit code; the form fields translate between them.
   */
  orgUnitNo: string;
};

type ViewProps = {
  selected: ScaleSignatoryBlock | null;
  resolveRegDist: (orgUnitNo?: number | null, orgUnitDescription?: string | null) => string;
  buildFullName: (block: ScaleSignatoryBlock) => string;
};

/** The fetched record's values, read-only, in the view dialog: label over value, "—" when empty. */
export const SignatureBlocksViewFields = ({ selected, resolveRegDist, buildFullName }: ViewProps) => {
  if (!selected) {
    return null;
  }
  return (
    <div className="scs-dialog__fields">
      <ReadOnlyField label="Block #" valueId="view-block-id" value={String(selected.scaleSignatoryBlockId ?? '')} />
      <ReadOnlyField label="Name" valueId="view-block-name" value={buildFullName(selected)} />
      <ReadOnlyField label="Position" valueId="view-block-position" value={selected.signatureTitle ?? ''} />
      <ReadOnlyField
        label="Reg / Dist"
        valueId="view-block-regdist"
        value={resolveRegDist(selected.orgUnitNo ?? null, selected.orgUnitDescription ?? null)}
      />
    </div>
  );
};

type FormFieldsProps = {
  selected: ScaleSignatoryBlock | null;
  /** The Reg / Dist list (the region / district roll-up), to translate org unit number <-> code. */
  regionDistricts: RegionDistrictRollupLov[];
  formState: SignatureBlockFormState;
  formErrors: FormErrors;
  onFieldChange: (patch: Partial<SignatureBlockFormState>) => void;
  isSubmitting: boolean;
  isEdit: boolean;
};

/** Editable field layout for create/edit. Rendered inside the shared modal's Form. */
export const SignatureBlocksFormFields = ({
  selected,
  regionDistricts,
  formState,
  formErrors,
  onFieldChange,
  isSubmitting,
  isEdit,
}: FormFieldsProps) => {
  // The dropdown's value is the org unit code. A number with no current code (an obsolete org unit) is
  // passed as is: the dropdown then shows it as "{name} (no longer available)".
  const orgUnitCode =
    regionDistricts.find((lov) => formState.orgUnitNo !== '' && String(lov.code ?? '') === formState.orgUnitNo)
      ?.orgUnitCode ?? formState.orgUnitNo;
  const orgUnitNoFor = (code: string) =>
    code ? String(regionDistricts.find((lov) => String(lov.orgUnitCode ?? '') === code)?.code ?? '') : '';
  const heldOrgUnit = selected && String(selected.orgUnitNo ?? '') === formState.orgUnitNo;

  return (
    <>
      <h4>Details</h4>
      <Grid className="scs__grid--tight scs__field-grid">
        {/* The number is assigned on save: shown once the record exists, never entered. */}
        {isEdit ? (
          <Column lg={8} md={8} sm={4}>
            <ReadOnlyField label="Block #" valueId="block-id" value={String(selected?.scaleSignatoryBlockId ?? '')} />
          </Column>
        ) : null}

        <Column data-field="firstName" lg={8} md={8} sm={4}>
          <TextInput
            id="block-first-name"
            labelText={requiredLabel('First Name', 'scs__required')}
            value={formState.firstName}
            onChange={(event) => onFieldChange({ firstName: event.target.value })}
            invalid={Boolean(formErrors.firstName)}
            invalidText={formErrors.firstName}
            disabled={isSubmitting}
          />
        </Column>

        <Column data-field="middleName" lg={8} md={8} sm={4}>
          <TextInput
            id="block-middle-name"
            labelText="Middle Name"
            value={formState.middleName}
            onChange={(event) => onFieldChange({ middleName: event.target.value })}
            invalid={Boolean(formErrors.middleName)}
            invalidText={formErrors.middleName}
            disabled={isSubmitting}
          />
        </Column>

        <Column data-field="lastName" lg={8} md={8} sm={4}>
          <TextInput
            id="block-last-name"
            labelText={requiredLabel('Last Name', 'scs__required')}
            value={formState.lastName}
            onChange={(event) => onFieldChange({ lastName: event.target.value })}
            invalid={Boolean(formErrors.lastName)}
            invalidText={formErrors.lastName}
            disabled={isSubmitting}
          />
        </Column>

        <Column data-field="signatureTitle" lg={8} md={8} sm={4}>
          <TextInput
            id="block-position"
            labelText={requiredLabel('Position', 'scs__required')}
            value={formState.signatureTitle}
            onChange={(event) => onFieldChange({ signatureTitle: event.target.value })}
            invalid={Boolean(formErrors.signatureTitle)}
            invalidText={formErrors.signatureTitle}
            disabled={isSubmitting}
          />
        </Column>

        <Column data-field="orgUnitNo" lg={8} md={8} sm={4}>
          <RegDistSelect
            id="block-regdist"
            labelText={requiredLabel('Reg / Dist', 'scs__required')}
            hideLabel={false}
            value={orgUnitCode}
            onChange={(code) => onFieldChange({ orgUnitNo: orgUnitNoFor(code) })}
            invalid={Boolean(formErrors.orgUnitNo)}
            invalidText={formErrors.orgUnitNo}
            disabled={isSubmitting}
            placeholder="Select…"
            retiredText={heldOrgUnit ? selected?.orgUnitDescription : null}
          />
        </Column>
      </Grid>
    </>
  );
};
