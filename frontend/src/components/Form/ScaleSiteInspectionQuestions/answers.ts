import type { ScaleSiteInspectionAnswerOption } from "@/services/scaleSiteInspections.service";
import { selectFieldError, type SelectOption } from "@/utils/selectOptions";

const textValue = (value: string | null | undefined): string => (value ?? "").trim();

/**
 * A question's answer options as the backend offers them now (its active valid responses), trimmed,
 * blanks dropped. The stored answer is NOT added when it is missing: the Answer select shows it as
 * "(no longer available)" instead, and saving refuses it until a current answer is chosen.
 */
export const normalizeAnswerOptions = (
  options: ScaleSiteInspectionAnswerOption[] | undefined,
): ScaleSiteInspectionAnswerOption[] =>
  (options ?? [])
    .filter((option) => textValue(option.code).length > 0)
    .map((option) => ({
      code: textValue(option.code),
      description: textValue(option.description) || textValue(option.code),
    }));

/** A question's answer options as FormSelect options. */
export const toAnswerSelectOptions = (
  options: readonly ScaleSiteInspectionAnswerOption[],
): SelectOption[] => options.map((option) => ({ value: option.code, text: option.description }));

/**
 * Save-time check of one question's Answer: blank fails "Answer is required."; an answer the
 * question no longer offers fails "Answer is no longer available. Choose a current answer.".
 */
export const answerFieldError = (question: {
  inspectionAnswerCode: string;
  answerOptions: readonly ScaleSiteInspectionAnswerOption[];
}): string | null =>
  selectFieldError(question.inspectionAnswerCode, toAnswerSelectOptions(question.answerOptions), {
    label: "Answer",
  });
