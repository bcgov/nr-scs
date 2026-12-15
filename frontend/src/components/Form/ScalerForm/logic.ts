import type { ScalerCreateRequest, ScalerDetail } from '@/services/scalers.service';
import { appointmentTermError } from '@/utils/appointmentTerm';
import { dateOnlyFieldError, isValidDateOnly } from '@/utils/dateOnly';
import { selectFieldError, type SelectOption } from '@/utils/selectOptions';

export const FIXED_CLIENT_LOC = '00';

export type ScalerFormMode = 'create' | 'edit';

export interface ScalerAppointmentOption {
  value: string;
  text: string;
  scalerAppointmentType: string;
  scaleGradingSystemCode: string;
}

export interface ScalerTrainingOption {
  value: string;
  text: string;
}

export interface ScalerFormValues {
  client: string;
  loc: string;
  regDist: string;
  licenceScaling: boolean;
  licenceWaste: boolean;
  effectiveDate: string;
  expiryDate: string;
  oathTaken: '' | 'Yes' | 'No';
  appointment: string;
  provinceWide: '' | 'Yes' | 'No';
  appointmentEffectiveDate: string;
  appointmentExpiryDate: string;
  examUpgrade: string;
  completedBy: string;
}

export interface ScalerFormValidationResult {
  ok: boolean;
  nextErrors: Record<string, string>;
  formError: string | null;
}

export const createEmptyScalerFormValues = (): ScalerFormValues => ({
  client: '',
  loc: FIXED_CLIENT_LOC,
  regDist: '',
  licenceScaling: true, // create mode has no licence-type controls; SCS is implicit
  licenceWaste: false,
  effectiveDate: '',
  expiryDate: '',
  oathTaken: '',
  appointment: '',
  provinceWide: '',
  appointmentEffectiveDate: '',
  appointmentExpiryDate: '',
  examUpgrade: '',
  completedBy: '',
});

/**
 * Seeds edit-mode values from the persisted record. The appointment/exam sections stay empty on
 * purpose — on the legacy update screen they are "add new" sections, never prefilled
 * (ScalerAction.viewUpdate populates only the core fields and licence-type checkboxes).
 */
/** The record's Y / N oath indicator as the form's Yes / No; anything else is unanswered. */
const OATH_TAKEN_TEXT: Record<string, ScalerFormValues['oathTaken']> = { Y: 'Yes', N: 'No' };

export const toScalerFormValues = (detail: ScalerDetail): ScalerFormValues => ({
  ...createEmptyScalerFormValues(),
  client: detail.clientNumber ?? '',
  regDist: detail.orgUnitNo != null ? String(detail.orgUnitNo) : '',
  licenceScaling: (detail.licenceTypes ?? []).includes('SCS'),
  licenceWaste: (detail.licenceTypes ?? []).includes('WA'),
  effectiveDate: detail.issuedDate ?? '',
  expiryDate: detail.expiryDate ?? '',
  oathTaken: OATH_TAKEN_TEXT[detail.oathTakenInd ?? ''] ?? '',
});

const sectionPresence = (values: ScalerFormValues) => {
  const hasAppointment =
    values.appointment.trim() !== '' ||
    values.provinceWide.trim() !== '' ||
    values.appointmentEffectiveDate.trim() !== '' ||
    values.appointmentExpiryDate.trim() !== '';
  const hasExam = values.examUpgrade.trim() !== '' || values.completedBy.trim() !== '';
  return { hasAppointment, hasExam };
};

export const computeActiveBranchKeys = (values: ScalerFormValues): string[] => {
  const { hasAppointment, hasExam } = sectionPresence(values);
  if (hasAppointment && !hasExam) {
    return ['appointment', 'provinceWide', 'appointmentEffectiveDate', 'appointmentExpiryDate'];
  }
  if (hasExam && !hasAppointment) {
    return ['examUpgrade', 'completedBy'];
  }
  return [
    'appointment',
    'provinceWide',
    'appointmentEffectiveDate',
    'appointmentExpiryDate',
    'examUpgrade',
    'completedBy',
  ];
};

export interface ValidateScalerFormOptions {
  /**
   * Edit mode only: legacy enforces the appointment-XOR-exam rule only when the scaler has no
   * prior appointment or exam (ScalerBo.appointmentOrExamExists). When false, both sections are
   * optional (a filled one adds a new row; appointment wins server-side if both are filled).
   */
  enforceApptExamXor?: boolean;
  /**
   * The current districts (`useCurrentDistricts`), once loaded. A Reg / Dist not among them — a record
   * held against a retired org unit — fails "… is no longer available. Choose a current district."
   * Omit (undefined) while the list is loading or failed: only "required" is checked then, and the
   * server's ReferenceDataValidator still refuses a retired org unit.
   */
  currentDistricts?: readonly SelectOption[];
  /**
   * The Appointment choices, so the chosen appointment's type is known and its longest term (Acting 1
   * year, Licenced 2, Official 5) can be checked on the Expiry Date. Omitted, that check is skipped and
   * only the server's applies.
   */
  appointmentOptions?: readonly ScalerAppointmentOption[];
}

const APPOINTMENT_REQUIRED_KEYS = ['appointment', 'provinceWide', 'appointmentEffectiveDate'] as const;
// Completed By is optional, as in legacy (ScalerTrainingValidator: "completionDate is not required").
const EXAM_REQUIRED_KEYS = ['examUpgrade'] as const;

/**
 * Whether the appointment / exam section must be filled: always on create; on edit only when the
 * scaler has no prior appointment or exam (legacy ScalerBo.validateOptionalFields, gated by
 * appointmentOrExamExists) — and only for a Scaling licence. When false the section is optional.
 */
export const isApptExamSectionRequired = (
  values: ScalerFormValues,
  mode: ScalerFormMode,
  options: Pick<ValidateScalerFormOptions, 'enforceApptExamXor'> = {},
): boolean => {
  const enforceXor = mode === 'edit' ? options.enforceApptExamXor !== false : true;
  return enforceXor && values.licenceScaling;
};

/**
 * The fields required in the form's current state — the rule `validateScalerForm` applies — so the
 * form shows an asterisk only where a blank would fail. A section's fields are required once it has
 * data, or while the section is required and the other one is empty.
 */
export const computeRequiredKeys = (
  values: ScalerFormValues,
  mode: ScalerFormMode,
  options: Pick<ValidateScalerFormOptions, 'enforceApptExamXor'> = {},
): Set<string> => {
  const edit = mode === 'edit';
  const keys = new Set<string>(
    edit ? ['district', 'effectiveDate', 'oathTaken', 'licenceTypes'] : ['client', 'district', 'effectiveDate', 'oathTaken'],
  );
  if (edit && values.licenceWaste) {
    keys.add('expiryDate');
  }
  const sectionRequired = isApptExamSectionRequired(values, mode, options);
  const { hasAppointment, hasExam } = sectionPresence(values);
  if (hasAppointment || (sectionRequired && !hasExam)) {
    APPOINTMENT_REQUIRED_KEYS.forEach((key) => keys.add(key));
  }
  if (hasExam || (sectionRequired && !hasAppointment)) {
    EXAM_REQUIRED_KEYS.forEach((key) => keys.add(key));
  }
  return keys;
};

type FieldErrors = Record<string, string>;

const requireField = (errors: FieldErrors, key: string, ok: boolean, message: string) => {
  if (!ok) {
    errors[key] = message;
  }
};

// Every date field is format-checked client-side, keyed to its own form field and labelled with its
// own name. Without this the malformed value reached the server, which rejected it under the request
// DTO's field name (e.g. `issuedDate` -> "Issued Date"), so the message named the wrong field, the
// appointment/effective collision on `issuedDate` highlighted the wrong input, and fields with no
// server->form mapping (`appointmentExpiryDate`, `completedBy`) failed silently or banner-only.
// Blank is not a validity error here — `dateOnlyFieldError` returns null so the `required` rule owns
// the empty case and nothing gets overwritten.
const checkDateField = (errors: FieldErrors, key: string, value: string, label: string) => {
  const message = dateOnlyFieldError(value, label);
  if (message) {
    errors[key] = message;
  }
};

/** Edit mode's licence rules: a licence type, and an expiry date (not before effective) for Waste. */
const validateEditLicenceFields = (values: ScalerFormValues, errors: FieldErrors) => {
  requireField(
    errors,
    'licenceTypes',
    values.licenceScaling || values.licenceWaste,
    'You must select at least 1 Licence Type.',
  );
  requireField(
    errors,
    'expiryDate',
    !values.licenceWaste || values.expiryDate.trim() !== '',
    'Expiry Date is required if Licence Type Waste is selected.',
  );
  checkDateField(errors, 'expiryDate', values.expiryDate, 'Expiry Date');
  // Only compare once both sides are real dates — otherwise a malformed value produces a misleading
  // "on or before" complaint instead of the "not a valid date" one, and the string `<` is meaningless.
  if (
    isValidDateOnly(values.effectiveDate) &&
    isValidDateOnly(values.expiryDate) &&
    values.expiryDate < values.effectiveDate
  ) {
    errors.expiryDate = 'Scaler effective date must be on or before the licence expiry date.';
  }
};

/**
 * The form-level appointment / exam error, or null: "not both" always (the server persists only one
 * section per save, appointment winning, so letting both through silently drops the exam), and "one
 * of them" for a Scaling licence while the XOR rule is enforced.
 */
const apptExamSectionError = (
  values: ScalerFormValues,
  edit: boolean,
  enforceXor: boolean,
  { hasAppointment, hasExam }: { hasAppointment: boolean; hasExam: boolean },
): string | null => {
  if (hasAppointment && hasExam) {
    return edit
      ? 'Either the Appointment section or the Exam section is required but not both.'
      : 'Please complete either the Appointment section or the Exam / Upgrade section (not both).';
  }
  if (enforceXor && values.licenceScaling && !hasAppointment && !hasExam) {
    return edit
      ? 'You must select an Appointment or an Exam.'
      : 'Please complete either the Appointment section or the Exam / Upgrade section.';
  }
  return null;
};

const validateAppointmentSection = (
  values: ScalerFormValues,
  errors: FieldErrors,
  appointmentOptions: readonly ScalerAppointmentOption[] = [],
) => {
  requireField(errors, 'appointment', values.appointment.trim() !== '', 'Appointment is required.');
  requireField(
    errors,
    'provinceWide',
    values.provinceWide === 'Yes' || values.provinceWide === 'No',
    'Province Wide is required.',
  );
  requireField(
    errors,
    'appointmentEffectiveDate',
    values.appointmentEffectiveDate.trim() !== '',
    'Appointment Effective Date is required.',
  );
  checkDateField(errors, 'appointmentEffectiveDate', values.appointmentEffectiveDate, 'Appointment Effective Date');
  checkDateField(errors, 'appointmentExpiryDate', values.appointmentExpiryDate, 'Appointment Expiry Date');
  // The type's longest term (legacy validateLicencePeriod), on the Expiry Date. The server checks it too.
  if (!errors.appointmentExpiryDate && !errors.appointmentEffectiveDate) {
    const type = appointmentOptions.find((option) => option.value === values.appointment)?.scalerAppointmentType;
    const termError = appointmentTermError(type, values.appointmentEffectiveDate, values.appointmentExpiryDate);
    if (termError) {
      errors.appointmentExpiryDate = termError;
    }
  }
  delete errors.examUpgrade;
  delete errors.completedBy;
};

const validateExamSection = (values: ScalerFormValues, errors: FieldErrors) => {
  requireField(errors, 'examUpgrade', values.examUpgrade.trim() !== '', 'Exam / Upgrade is required.');
  checkDateField(errors, 'completedBy', values.completedBy, 'Completed By');
  delete errors.appointment;
  delete errors.provinceWide;
  delete errors.appointmentEffectiveDate;
};

/**
 * Mode-aware validation. Create mode preserves the shipped SCL-3 messages verbatim; edit mode
 * uses the legacy update-screen texts (UC-SCL-003 ERR-001..009 + ScalerAssignedLicTypeBo).
 */
export const validateScalerForm = (
  values: ScalerFormValues,
  mode: ScalerFormMode,
  options: ValidateScalerFormOptions = {},
): ScalerFormValidationResult => {
  const nextErrors: FieldErrors = {};
  const edit = mode === 'edit';
  const enforceXor = edit ? options.enforceApptExamXor !== false : true;

  if (!edit) {
    requireField(nextErrors, 'client', values.client.trim().length > 0, 'Client is required.');
    requireField(nextErrors, 'loc', values.loc.trim() === FIXED_CLIENT_LOC, 'Location must be 00.');
  }
  const districtError = selectFieldError(values.regDist, options.currentDistricts, {
    label: edit ? 'Reg / Dist' : 'District',
    noun: 'district',
  });
  if (districtError) {
    nextErrors.district = districtError;
  }
  requireField(nextErrors, 'effectiveDate', values.effectiveDate.trim().length > 0, 'Effective Date is required.');
  checkDateField(nextErrors, 'effectiveDate', values.effectiveDate, 'Effective Date');
  requireField(
    nextErrors,
    'oathTaken',
    values.oathTaken === 'Yes' || values.oathTaken === 'No',
    edit ? 'Scaler Oath Taken? is required.' : 'Scaler Oath Taken is required.',
  );

  if (edit) {
    validateEditLicenceFields(values, nextErrors);
  }

  const presence = sectionPresence(values);
  const formError = apptExamSectionError(values, edit, enforceXor, presence);
  if (formError) {
    return { ok: false, nextErrors, formError };
  }

  if (presence.hasAppointment) {
    validateAppointmentSection(values, nextErrors, options.appointmentOptions);
  }

  if (presence.hasExam) {
    validateExamSection(values, nextErrors);
  }

  return { ok: Object.keys(nextErrors).length === 0, nextErrors, formError: null };
};

const buildSections = (values: ScalerFormValues, appointmentOptions: ScalerAppointmentOption[]) => {
  const selected = appointmentOptions.find((option) => option.value === values.appointment);
  return {
    appointment: values.appointment
      ? {
          scalerAppointmentType: selected?.scalerAppointmentType ?? '',
          scaleGradingSystemCode: selected?.scaleGradingSystemCode ?? '',
          provinceWideInd: (values.provinceWide === 'Yes' ? 'Y' : 'N') as 'Y' | 'N',
          issuedDate: values.appointmentEffectiveDate,
          expiryDate: values.appointmentExpiryDate || undefined,
        }
      : undefined,
    exam: values.examUpgrade
      ? {
          // Class code is derived server-side from the training type — not sent.
          scalerTrainingTypeId: values.examUpgrade,
          // Optional (legacy): left out when blank, rather than sent as an empty date.
          completionDate: values.completedBy.trim() || undefined,
        }
      : undefined,
  };
};

export const buildCreateRequest = (
  values: ScalerFormValues,
  appointmentOptions: ScalerAppointmentOption[],
): ScalerCreateRequest => ({
  clientNumber: values.client.trim(),
  orgUnitNo: Number(values.regDist),
  issuedDate: values.effectiveDate,
  oathTakenInd: values.oathTaken === 'Yes' ? 'Y' : 'N',
  licenceTypes: ['SCS'],
  ...buildSections(values, appointmentOptions),
});

/** `licenceCancelledDate` is never sent — read-only via the general update. */
export const buildUpdateRequest = (
  values: ScalerFormValues,
  appointmentOptions: ScalerAppointmentOption[],
): ScalerCreateRequest => ({
  clientNumber: values.client.trim(),
  orgUnitNo: Number(values.regDist),
  issuedDate: values.effectiveDate,
  expiryDate: values.expiryDate || undefined,
  oathTakenInd: values.oathTaken === 'Yes' ? 'Y' : 'N',
  licenceTypes: [
    ...(values.licenceScaling ? (['SCS'] as const) : []),
    ...(values.licenceWaste ? (['WA'] as const) : []),
  ],
  ...buildSections(values, appointmentOptions),
});

/**
 * The appointment and exam fields: the appointment-or-exam rule belongs to their section rather than
 * one field, so a page shows it once any of them has been left (or after Save).
 */
export const SCALER_SECTION_FIELDS = [
  'appointment',
  'provinceWide',
  'appointmentEffectiveDate',
  'appointmentExpiryDate',
  'examUpgrade',
  'completedBy',
] as const;

/** A value's error key: the form's values and its errors name one field differently, Reg / Dist. */
export const scalerErrorKey = (field: keyof ScalerFormValues): string =>
  field === 'regDist' ? 'district' : field;
