import { extractFieldErrors } from '@/utils/extractApiError';

/**
 * The inspection detail fields the backend returns as field-scoped validation errors
 * (`FieldValidationException`). Ordered top-to-bottom as they appear on the form so the banner and
 * scroll target the topmost error. Each maps a backend/form field name to the DOM id of its input.
 */
const INSPECTION_FIELD_MAP = [
  { field: 'previousInspectionId', elementId: 'previous-inspection-id' },
  { field: 'inspectionDate', elementId: 'inspection-date' },
  { field: 'comments', elementId: 'inspection-comments' },
] as const;

export type InspectionFieldKey = (typeof INSPECTION_FIELD_MAP)[number]['field'];

export interface MappedInspectionFieldErrors {
  /** Inline errors keyed by field name, to merge into the page's form-error state. */
  errors: Partial<Record<InspectionFieldKey, string>>;
  /** DOM id of the topmost mapped field, for scroll-to-error. Null when nothing mapped. */
  firstFieldId: string | null;
  /** Message of the topmost mapped field, for the validation banner. Null when nothing mapped. */
  firstMessage: string | null;
  /**
   * Messages of field errors that are NOT one of the known inline fields (or form-level errors with
   * no field). Callers show these in the banner instead of a contentless generic message.
   */
  unmapped: string[];
  /**
   * Answer errors by question row (`questionResponses[i].inspectionAnswerCode`: an answer the
   * question no longer offers, or a blank one), to show under that question's Answer.
   */
  questionAnswerErrors: Record<number, string>;
}

/** The backend's field name for one question row's answer: its index in the submitted list. */
const QUESTION_ANSWER_FIELD = /^questionResponses\[(\d+)\]\.inspectionAnswerCode$/;

/**
 * Splits an API error's structured `fieldErrors` into inline messages for the known inspection
 * detail fields and a list of leftover messages, so create/edit share one mapping (and a
 * non-inline field error still reaches the user via the banner rather than being swallowed).
 */
export function mapInspectionServerFieldErrors(error: unknown): MappedInspectionFieldErrors {
  const errors: Partial<Record<InspectionFieldKey, string>> = {};
  const unmapped: string[] = [];
  const questionAnswerErrors: Record<number, string> = {};
  const known = new Set<string>(INSPECTION_FIELD_MAP.map((entry) => entry.field));

  for (const fieldError of extractFieldErrors(error)) {
    const answerMatch = QUESTION_ANSWER_FIELD.exec(fieldError.field);
    if (answerMatch) {
      questionAnswerErrors[Number(answerMatch[1])] ??= fieldError.message;
    } else if (known.has(fieldError.field)) {
      const key = fieldError.field as InspectionFieldKey;
      // Keep the first message per field if the backend ever repeats one.
      errors[key] ??= fieldError.message;
    } else if (fieldError.message) {
      unmapped.push(fieldError.message);
    }
  }

  const first = INSPECTION_FIELD_MAP.find((entry) => errors[entry.field] !== undefined);
  return {
    errors,
    firstFieldId: first ? first.elementId : null,
    firstMessage: first ? (errors[first.field] ?? null) : null,
    unmapped,
    questionAnswerErrors,
  };
}

/**
 * Merges server answer errors (by question row) into the form's per-question errors, keeping the
 * other fields' errors, for a form of `questionCount` questions.
 */
export function mergeQuestionAnswerErrors<T extends { inspectionAnswerCode?: string }>(
  previous: T[] | undefined,
  answerErrors: Record<number, string>,
  questionCount: number,
): T[] {
  return Array.from({ length: questionCount }, (_, index) => {
    const row = (previous?.[index] ?? {}) as T;
    const message = answerErrors[index];
    return message ? { ...row, inspectionAnswerCode: message } : row;
  });
}

/** The inspection forms' errors: the details' own fields, then one row of errors per question. */
type InspectionErrorsShape = {
  questionResponses?: ReadonlyArray<Partial<Record<string, string>>>;
};

/** The flat key `useFieldErrors` tracks one question's field under (its row, then the field). */
export const questionErrorKey = (index: number, field: string): string =>
  `questionResponses.${index}.${field}`;

const QUESTION_ERROR_KEY = /^questionResponses\.(\d+)\.(\w+)$/;

/**
 * An inspection form's errors as one flat map, for `useFieldErrors`: a detail field under its own name,
 * a question's field under {@link questionErrorKey}.
 */
export function flattenInspectionErrors(errors: InspectionErrorsShape): Record<string, string> {
  const flat: Record<string, string> = {};
  Object.entries(errors).forEach(([key, message]) => {
    if (key !== 'questionResponses' && typeof message === 'string' && message) {
      flat[key] = message;
    }
  });
  errors.questionResponses?.forEach((row, index) =>
    Object.entries(row).forEach(([field, message]) => {
      if (message) {
        flat[questionErrorKey(index, field)] = message;
      }
    }),
  );
  return flat;
}

/** The flat map back in the forms' shape (the inverse of {@link flattenInspectionErrors}). */
export function nestInspectionErrors<E extends InspectionErrorsShape>(
  flat: Partial<Record<string, string>>,
  questionCount: number,
): E {
  const nested: Record<string, unknown> = {};
  const rows: Record<string, string>[] = Array.from({ length: questionCount }, () => ({}));
  let anyQuestionError = false;
  Object.entries(flat).forEach(([key, message]) => {
    if (!message) {
      return;
    }
    const match = QUESTION_ERROR_KEY.exec(key);
    if (!match) {
      nested[key] = message;
      return;
    }
    const row = rows[Number(match[1])];
    if (row) {
      row[match[2]] = message;
      anyQuestionError = true;
    }
  });
  if (anyQuestionError) {
    nested.questionResponses = rows;
  }
  return nested as E;
}

/** What a failed save refused, per field, as the flat map `useFieldErrors` takes for the server's errors. */
export function inspectionServerFieldErrors(mapped: MappedInspectionFieldErrors): Record<string, string> {
  const flat: Record<string, string> = { ...(mapped.errors as Record<string, string>) };
  Object.entries(mapped.questionAnswerErrors).forEach(([index, message]) => {
    flat[questionErrorKey(Number(index), 'inspectionAnswerCode')] = message;
  });
  return flat;
}
