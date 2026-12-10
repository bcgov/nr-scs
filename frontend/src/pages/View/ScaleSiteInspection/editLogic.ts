import {
  FOLLOW_UP_ACTION_MAX_LENGTH,
  INSPECTION_COMMENTS_MAX_LENGTH,
  maxLengthError,
  QUESTION_COMMENTS_MAX_LENGTH,
} from "@/components/Form/ScaleSiteInspectionDetails/limits";
import {
  answerFieldError,
  normalizeAnswerOptions,
} from "@/components/Form/ScaleSiteInspectionQuestions/answers";
import type {
  ScaleSiteInspectionAnswerOption,
  ScaleSiteInspectionEditView,
  ScaleSiteInspectionUpdateRequest,
} from "@/services/scaleSiteInspections.service";
import { isFutureDateOnly } from "@/utils/dateOnly";
import { isInspectorGuid } from "@/utils/inspectorGuid";

// The Site Inspection edit form's values, validation and payload: moved unchanged from the old edit
// page (pages/Edit/ScaleSiteInspection) when the record turned to nr-cbr's edit in place.

export type YesNoValue = "" | "Y" | "N";

type DisplayFieldValue = string | number | null | undefined;

export type ScaleSiteInspectionFormQuestionResponse = {
  inspectionQuestionId: number;
  questionText: string;
  answerOptions: ScaleSiteInspectionAnswerOption[];
  inspectionAnswerCode: string;
  /** The stored answer's name, shown as "(no longer available)" when the question no longer offers it. */
  inspectionAnswerDescription?: string;
  commentsText: string;
  followUpRequiredInd: YesNoValue;
  followUpActionText: string;
  followUpDueDate: string;
  followUpCompletedInd: YesNoValue;
};

export type ScaleSiteInspectionFormValues = {
  inspectionDate: string;
  inspector: string;
  siteOperatorPresentInd: YesNoValue;
  comments: string;
  questionResponses: ScaleSiteInspectionFormQuestionResponse[];
};

export type ScaleSiteInspectionQuestionErrors = {
  inspectionAnswerCode?: string;
  commentsText?: string;
  followUpRequiredInd?: string;
  followUpActionText?: string;
  followUpDueDate?: string;
  followUpCompletedInd?: string;
};

export type ScaleSiteInspectionFormErrors = {
  inspectionDate?: string;
  inspector?: string;
  siteOperatorPresentInd?: string;
  comments?: string;
  questionResponses?: ScaleSiteInspectionQuestionErrors[];
};

export type QuestionFieldKey =
  | "inspectionAnswerCode"
  | "commentsText"
  | "followUpRequiredInd"
  | "followUpActionText"
  | "followUpDueDate"
  | "followUpCompletedInd";

const textValue = (value: DisplayFieldValue): string => {
  if (value == null) {
    return "";
  }

  return String(value).trim();
};

const isYesNoValue = (value: string): value is "Y" | "N" => {
  return value === "Y" || value === "N";
};

const toYesNoValue = (value: DisplayFieldValue): YesNoValue => {
  const normalized = textValue(value);
  return isYesNoValue(normalized) ? normalized : "";
};

export const cloneFormValues = (
  values: ScaleSiteInspectionFormValues,
): ScaleSiteInspectionFormValues => ({
  ...values,
  questionResponses: values.questionResponses.map((question) => ({
    ...question,
    answerOptions: question.answerOptions.map((option) => ({ ...option })),
  })),
});

export const toFormValues = (
  data: ScaleSiteInspectionEditView,
): ScaleSiteInspectionFormValues => ({
  inspectionDate: textValue(data.inspectionDate),
  inspector: textValue(data.inspector),
  siteOperatorPresentInd: toYesNoValue(data.siteOperatorPresentInd),
  comments: textValue(data.comments),
  questionResponses: (data.questionResponses ?? []).map((question) => {
    const selectedAnswerCode = textValue(question.inspectionAnswerCode);

    return {
      inspectionQuestionId: question.inspectionQuestionId,
      questionText: textValue(question.questionText),
      answerOptions: normalizeAnswerOptions(question.answerOptions),
      inspectionAnswerCode: selectedAnswerCode,
      inspectionAnswerDescription: textValue(question.inspectionAnswerDescription),
      commentsText: textValue(question.commentsText),
      followUpRequiredInd: toYesNoValue(question.followUpRequiredInd),
      followUpActionText: textValue(question.followUpActionText),
      followUpDueDate: textValue(question.followUpDueDate),
      followUpCompletedInd: toYesNoValue(question.followUpCompletedInd),
    };
  }),
});

const trimToNull = (value: string): string | null => {
  const normalized = value.trim();
  return normalized || null;
};

export const buildUpdateRequest = (
  values: ScaleSiteInspectionFormValues,
): ScaleSiteInspectionUpdateRequest => ({
  inspectionDate: values.inspectionDate,
  inspector: values.inspector.trim(),
  siteOperatorPresentInd: values.siteOperatorPresentInd as "Y" | "N",
  comments: trimToNull(values.comments),
  questionResponses: values.questionResponses.map((question) => ({
    inspectionQuestionId: question.inspectionQuestionId,
    inspectionAnswerCode: question.inspectionAnswerCode,
    commentsText: trimToNull(question.commentsText),
    followUpRequiredInd: question.followUpRequiredInd as "Y" | "N",
    followUpActionText:
      question.followUpRequiredInd === "Y"
        ? trimToNull(question.followUpActionText)
        : null,
    followUpDueDate:
      question.followUpRequiredInd === "Y"
        ? trimToNull(question.followUpDueDate)
        : null,
    followUpCompletedInd:
      question.followUpRequiredInd === "Y"
        ? (question.followUpCompletedInd as "Y" | "N")
        : null,
  })),
});

export const validateFormValues = (
  values: ScaleSiteInspectionFormValues,
): ScaleSiteInspectionFormErrors => {
  const errors: ScaleSiteInspectionFormErrors = {};

  if (!values.inspectionDate.trim()) {
    errors.inspectionDate = "Inspection Date is required.";
  } else if (isFutureDateOnly(values.inspectionDate.trim())) {
    errors.inspectionDate = "Inspection Date cannot be in the future.";
  }

  if (!values.inspector.trim()) {
    errors.inspector = "Inspector # is required.";
  } else if (!isInspectorGuid(values.inspector)) {
    // Backend requires a valid euser GUID; catch a bad value inline rather than as a 400.
    errors.inspector = "Inspector must be a valid user GUID.";
  }

  if (!isYesNoValue(values.siteOperatorPresentInd)) {
    errors.siteOperatorPresentInd =
      "Site Operator present during Inspection is required.";
  }

  const commentsError = maxLengthError(
    values.comments.trim(),
    INSPECTION_COMMENTS_MAX_LENGTH,
    "General Comments",
  );
  if (commentsError) {
    errors.comments = commentsError;
  }

  const questionErrors =
    values.questionResponses.map<ScaleSiteInspectionQuestionErrors>(
      (question) => {
        const rowErrors: ScaleSiteInspectionQuestionErrors = {};

        const answerError = answerFieldError(question);
        if (answerError) {
          rowErrors.inspectionAnswerCode = answerError;
        }

        const commentsTextError = maxLengthError(
          question.commentsText.trim(),
          QUESTION_COMMENTS_MAX_LENGTH,
          "Comments",
        );
        if (commentsTextError) {
          rowErrors.commentsText = commentsTextError;
        }

        if (!isYesNoValue(question.followUpRequiredInd)) {
          rowErrors.followUpRequiredInd = "Follow-Up Required is required.";
        }

        if (question.followUpRequiredInd === "Y") {
          if (!question.followUpActionText.trim()) {
            rowErrors.followUpActionText =
              "Action Required is required when follow-up is required.";
          } else {
            const followUpActionError = maxLengthError(
              question.followUpActionText.trim(),
              FOLLOW_UP_ACTION_MAX_LENGTH,
              "Action Required",
            );
            if (followUpActionError) {
              rowErrors.followUpActionText = followUpActionError;
            }
          }

          if (!question.followUpDueDate.trim()) {
            rowErrors.followUpDueDate =
              "Due Date is required when follow-up is required.";
          }

          if (!isYesNoValue(question.followUpCompletedInd)) {
            rowErrors.followUpCompletedInd =
              "Complete? is required when follow-up is required.";
          }
        }

        return rowErrors;
      },
    );

  if (questionErrors.some((question) => Object.keys(question).length > 0)) {
    errors.questionResponses = questionErrors;
  }

  return errors;
};

export const hasValidationErrors = (
  errors: ScaleSiteInspectionFormErrors,
): boolean => {
  return Boolean(
    errors.inspectionDate ||
    errors.inspector ||
    errors.siteOperatorPresentInd ||
    errors.comments ||
    errors.questionResponses?.some(
      (question) => Object.keys(question).length > 0,
    ),
  );
};

/** The form's own fields, in scroll order, with the id of the input each error shows under. */
const ROOT_FIELD_IDS: ReadonlyArray<
  [Exclude<keyof ScaleSiteInspectionFormErrors, "questionResponses">, string]
> = [
  ["inspectionDate", "inspection-date"],
  ["inspector", "inspector"],
  ["siteOperatorPresentInd", "site-operator-present"],
  ["comments", "inspection-comments"],
];

/** A question's fields, in scroll order, with the prefix of the input id (then the question's id). */
const QUESTION_FIELD_ID_PREFIXES: ReadonlyArray<
  [keyof ScaleSiteInspectionQuestionErrors, string]
> = [
  ["inspectionAnswerCode", "question-answer-"],
  ["commentsText", "question-comments-"],
  ["followUpRequiredInd", "question-follow-up-required-"],
  ["followUpActionText", "question-follow-up-action-"],
  ["followUpDueDate", "question-follow-up-due-date-"],
  ["followUpCompletedInd", "question-follow-up-completed-"],
];

const firstInvalidQuestionFieldId = (
  question: ScaleSiteInspectionFormQuestionResponse,
  questionErrors: ScaleSiteInspectionQuestionErrors,
): string | null => {
  const match = QUESTION_FIELD_ID_PREFIXES.find(([key]) => questionErrors[key]);
  return match ? `${match[1]}${question.inspectionQuestionId}` : null;
};

export const firstInvalidFieldId = (
  errors: ScaleSiteInspectionFormErrors,
  values: ScaleSiteInspectionFormValues,
): string | null => {
  const rootMatch = ROOT_FIELD_IDS.find(([key]) => errors[key]);
  if (rootMatch) {
    return rootMatch[1];
  }

  for (let index = 0; index < values.questionResponses.length; index += 1) {
    const question = values.questionResponses[index];
    const questionErrors = errors.questionResponses?.[index];

    if (question && questionErrors) {
      const fieldId = firstInvalidQuestionFieldId(question, questionErrors);
      if (fieldId) {
        return fieldId;
      }
    }
  }

  return null;
};

// Scroll-to-error uses the shared scrollToError(fieldId) util with an explicit id; this form resolves
// the first-error field via firstInvalidFieldId because its error fields include radio/checkbox groups,
// so an explicit id is more reliable than scrollToError()'s Carbon `--invalid` class auto-detect.
