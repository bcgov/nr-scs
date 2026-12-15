import { ListChecked } from "@carbon/icons-react";
import { TextArea } from "@carbon/react";
import type { ChangeEvent, ReactNode } from "react";

import DateInput from "@/components/core/DateInput";
import FormSelect from "@/components/core/FormSelect";
import RecordCard from "@/components/core/RecordCard";
import type {
  ScaleSiteInspectionAnswerOption,
  ScaleSiteInspectionQuestionResponse,
} from "@/services/scaleSiteInspections.service";
import {
  FOLLOW_UP_ACTION_MAX_LENGTH,
  QUESTION_COMMENTS_MAX_LENGTH,
} from "@/components/Form/ScaleSiteInspectionDetails/limits";
import { requiredLabel, requiredLabelIf } from "@/utils/requiredLabel";

import { toAnswerSelectOptions } from "./answers";
import "./index.scss";

const YES_NO_OPTIONS = [
  { value: "Y", text: "Yes" },
  { value: "N", text: "No" },
];

export type QuestionFieldKey =
  | "inspectionAnswerCode"
  | "commentsText"
  | "followUpRequiredInd"
  | "followUpActionText"
  | "followUpDueDate"
  | "followUpCompletedInd";

type ScaleSiteInspectionQuestionErrors = {
  inspectionAnswerCode?: string;
  commentsText?: string;
  followUpRequiredInd?: string;
  followUpActionText?: string;
  followUpDueDate?: string;
  followUpCompletedInd?: string;
};

type BaseProps = {
  emptyStateDescription: string;
};

/** One question as the create / edit forms hold it (blank strings for unset values). */
type EditableQuestion = {
  inspectionQuestionId: number;
  questionText?: string | null;
  answerOptions: ScaleSiteInspectionAnswerOption[];
  inspectionAnswerCode: string;
  /** The stored answer's name, shown as "(no longer available)" when the question no longer offers it. */
  inspectionAnswerDescription?: string | null;
  commentsText: string;
  followUpRequiredInd: "" | "Y" | "N";
  followUpActionText: string;
  followUpDueDate: string;
  followUpCompletedInd: "" | "Y" | "N";
};

type EditProps = BaseProps & {
  mode?: "edit";
  questions: EditableQuestion[];
  errors?: ScaleSiteInspectionQuestionErrors[];
  disabled?: boolean;
  requiredIndicatorClassName: string;
  onFieldChange: (
    index: number,
    field: QuestionFieldKey,
    value: string,
  ) => void;
  /** Reports a question's field the user has left (its error shows from then on: `useFieldErrors`). */
  onFieldBlur?: (index: number, field: QuestionFieldKey) => void;
  /** Under the questions, inside the card: the record's edit in place puts Cancel / Save changes here. */
  footer?: ReactNode;
};

type ViewProps = BaseProps & {
  mode: "view";
  questions: ScaleSiteInspectionQuestionResponse[];
};

type Props = EditProps | ViewProps;

const textValue = (value: string | number | null | undefined): string => {
  if (value == null) {
    return "";
  }

  return String(value).trim();
};

const displayValue = (value: string | number | null | undefined): string => {
  const normalized = textValue(value);
  return normalized || "\u00A0";
};

/**
 * The inspection's questions as one record card (nr-cbr's layout), each question its own table in it;
 * an inspection has no question groups to split into cards.
 */
const ScaleSiteInspectionQuestions = (props: Props) => {
  if (props.mode === "view") {
    return (
      <RecordCard title="Questions" icon={ListChecked} testId="inspection-questions">
        <section className="scale-site-inspection-questions__panel">
          {props.questions.length > 0 ? (
            <div className="scale-site-inspection-questions__question-list">
              {props.questions.map((question, index) => (
                <table
                  key={`${question.questionText ?? "question"}-${index}`}
                  className="scale-site-inspection-questions__question-table"
                  aria-label={`Inspection question ${index + 1}`}
                >
                  <colgroup>
                    <col className="scale-site-inspection-questions__col--index" />
                    <col className="scale-site-inspection-questions__col--question" />
                    <col className="scale-site-inspection-questions__col--a" />
                    <col className="scale-site-inspection-questions__col--b" />
                    <col className="scale-site-inspection-questions__col--c" />
                    <col className="scale-site-inspection-questions__col--d" />
                  </colgroup>
                  <thead>
                    <tr>
                      <th rowSpan={2}>#</th>
                      <th rowSpan={2}>Question</th>
                      <th colSpan={4}>Response</th>
                    </tr>
                    <tr>
                      <th>Answer</th>
                      <th colSpan={3}>Comments</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td
                        rowSpan={4}
                        className="scale-site-inspection-questions__question-index"
                      >
                        {index + 1}.
                      </td>
                      <td
                        rowSpan={4}
                        className="scale-site-inspection-questions__question-text"
                      >
                        {displayValue(question.questionText)}
                      </td>
                      <td>
                        {displayValue(
                          question.inspectionAnswerDescription ??
                            question.inspectionAnswerCode,
                        )}
                      </td>
                      <td colSpan={3}>{displayValue(question.commentsText)}</td>
                    </tr>
                    <tr>
                      <th colSpan={4}>Follow-Up</th>
                    </tr>
                    <tr>
                      <th>Required?</th>
                      <th>Action Required</th>
                      <th>Due Date</th>
                      <th>Complete?</th>
                    </tr>
                    <tr>
                      <td>
                        {displayValue(
                          question.followUpRequiredDescription ??
                            question.followUpRequiredInd,
                        )}
                      </td>
                      <td>{displayValue(question.followUpActionText)}</td>
                      <td>{displayValue(question.followUpDueDate)}</td>
                      <td>
                        {displayValue(
                          question.followUpCompletedDescription ??
                            question.followUpCompletedInd,
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              ))}
            </div>
          ) : (
            <p className="record-card__empty">{props.emptyStateDescription}</p>
          )}
        </section>
      </RecordCard>
    );
  }

  const {
    questions,
    errors,
    disabled = false,
    requiredIndicatorClassName,
    emptyStateDescription,
    onFieldChange,
    onFieldBlur,
    footer,
  } = props;

  // Leaving a field reports it (React's onBlur bubbles, so its cell hears any input inside).
  const leaving = (index: number, field: QuestionFieldKey) =>
    onFieldBlur ? () => onFieldBlur(index, field) : undefined;

  return (
    <RecordCard title="Questions" icon={ListChecked} testId="inspection-questions">
      <section className="scale-site-inspection-questions__panel">
        {questions.length > 0 ? (
          <div className="scale-site-inspection-questions__question-list">
            {questions.map((question, index) => {
              const questionErrors = errors?.[index] ?? {};
              const followUpEnabled = question.followUpRequiredInd === "Y";

              return (
                <table
                  key={question.inspectionQuestionId}
                  className="scale-site-inspection-questions__question-table"
                  aria-label={`Inspection question ${index + 1}`}
                >
                  <colgroup>
                    <col className="scale-site-inspection-questions__col--index" />
                    <col className="scale-site-inspection-questions__col--question" />
                    <col className="scale-site-inspection-questions__col--a" />
                    <col className="scale-site-inspection-questions__col--b" />
                    <col className="scale-site-inspection-questions__col--c" />
                    <col className="scale-site-inspection-questions__col--d" />
                  </colgroup>
                  <thead>
                    <tr>
                      <th rowSpan={2}>#</th>
                      <th rowSpan={2}>Question</th>
                      <th colSpan={4}>Response</th>
                    </tr>
                    <tr>
                      <th>Answer</th>
                      <th colSpan={3}>Comments</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td
                        rowSpan={4}
                        className="scale-site-inspection-questions__question-index"
                      >
                        {index + 1}.
                      </td>
                      <td
                        rowSpan={4}
                        className="scale-site-inspection-questions__question-text"
                      >
                        {question.questionText || "Question"}
                      </td>
                      <td>
                        <div
                          className="scale-site-inspection-questions__question-input-wrap"
                          onBlur={leaving(index, "inspectionAnswerCode")}
                        >
                          <FormSelect
                            id={`question-answer-${question.inspectionQuestionId}`}
                            labelText={requiredLabel(
                              "Answer",
                              requiredIndicatorClassName,
                            )}
                            hideLabel
                            value={question.inspectionAnswerCode}
                            options={toAnswerSelectOptions(question.answerOptions)}
                            retiredText={question.inspectionAnswerDescription}
                            onChange={(value) =>
                              onFieldChange(index, "inspectionAnswerCode", value)
                            }
                            invalid={Boolean(
                              questionErrors.inspectionAnswerCode,
                            )}
                            invalidText={questionErrors.inspectionAnswerCode}
                            disabled={disabled}
                          />
                        </div>
                      </td>
                      <td colSpan={3}>
                        <div
                          className="scale-site-inspection-questions__question-input-wrap scale-site-inspection-questions__question-input-wrap--full"
                          onBlur={leaving(index, "commentsText")}
                        >
                          <TextArea
                            id={`question-comments-${question.inspectionQuestionId}`}
                            labelText="Comments"
                            hideLabel
                            rows={3}
                            value={question.commentsText}
                            onChange={(
                              event: ChangeEvent<HTMLTextAreaElement>,
                            ) =>
                              onFieldChange(
                                index,
                                "commentsText",
                                event.target.value,
                              )
                            }
                            maxCount={QUESTION_COMMENTS_MAX_LENGTH}
                            enableCounter
                            invalid={Boolean(questionErrors.commentsText)}
                            invalidText={questionErrors.commentsText}
                            disabled={disabled}
                          />
                        </div>
                      </td>
                    </tr>
                    <tr>
                      <th colSpan={4}>Follow-Up</th>
                    </tr>
                    <tr>
                      <th>Required?</th>
                      <th>Action Required</th>
                      <th>Due Date</th>
                      <th>Complete?</th>
                    </tr>
                    <tr>
                      <td>
                        <div
                          className="scale-site-inspection-questions__question-input-wrap"
                          onBlur={leaving(index, "followUpRequiredInd")}
                        >
                          {/* A "Select…" blank, so an unset flag reads as unset rather than as "Yes". */}
                          <FormSelect
                            id={`question-follow-up-required-${question.inspectionQuestionId}`}
                            labelText={requiredLabel(
                              "Follow-Up Required",
                              requiredIndicatorClassName,
                            )}
                            hideLabel
                            value={question.followUpRequiredInd}
                            options={YES_NO_OPTIONS}
                            onChange={(value) =>
                              onFieldChange(index, "followUpRequiredInd", value)
                            }
                            invalid={Boolean(
                              questionErrors.followUpRequiredInd,
                            )}
                            invalidText={questionErrors.followUpRequiredInd}
                            disabled={disabled}
                          />
                        </div>
                      </td>
                      <td>
                        <div
                          className="scale-site-inspection-questions__question-input-wrap scale-site-inspection-questions__question-input-wrap--full"
                          onBlur={leaving(index, "followUpActionText")}
                        >
                          <TextArea
                            id={`question-follow-up-action-${question.inspectionQuestionId}`}
                            labelText={requiredLabelIf(
                              followUpEnabled,
                              "Action Required",
                              requiredIndicatorClassName,
                            )}
                            hideLabel
                            rows={3}
                            value={question.followUpActionText}
                            onChange={(
                              event: ChangeEvent<HTMLTextAreaElement>,
                            ) =>
                              onFieldChange(
                                index,
                                "followUpActionText",
                                event.target.value,
                              )
                            }
                            maxCount={FOLLOW_UP_ACTION_MAX_LENGTH}
                            enableCounter
                            invalid={Boolean(questionErrors.followUpActionText)}
                            invalidText={questionErrors.followUpActionText}
                            disabled={disabled || !followUpEnabled}
                          />
                        </div>
                      </td>
                      <td>
                        <div
                          className="scale-site-inspection-questions__question-input-wrap scale-site-inspection-questions__question-input-wrap--date"
                          onBlur={leaving(index, "followUpDueDate")}
                        >
                          <DateInput
                            id={`question-follow-up-due-date-${question.inspectionQuestionId}`}
                            value={question.followUpDueDate}
                            onChange={(value) =>
                              onFieldChange(index, "followUpDueDate", value)
                            }
                            labelText={requiredLabelIf(
                              followUpEnabled,
                              "Due Date",
                              requiredIndicatorClassName,
                            )}
                            hideLabel
                            invalid={Boolean(questionErrors.followUpDueDate)}
                            invalidText={questionErrors.followUpDueDate}
                            disabled={disabled || !followUpEnabled}
                          />
                        </div>
                      </td>
                      <td>
                        <div
                          className="scale-site-inspection-questions__question-input-wrap"
                          onBlur={leaving(index, "followUpCompletedInd")}
                        >
                          <FormSelect
                            id={`question-follow-up-completed-${question.inspectionQuestionId}`}
                            labelText={requiredLabelIf(
                              followUpEnabled,
                              "Complete?",
                              requiredIndicatorClassName,
                            )}
                            hideLabel
                            value={question.followUpCompletedInd}
                            options={YES_NO_OPTIONS}
                            onChange={(value) =>
                              onFieldChange(index, "followUpCompletedInd", value)
                            }
                            invalid={Boolean(
                              questionErrors.followUpCompletedInd,
                            )}
                            invalidText={questionErrors.followUpCompletedInd}
                            disabled={disabled || !followUpEnabled}
                          />
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              );
            })}
          </div>
        ) : (
          <p className="record-card__empty">{emptyStateDescription}</p>
        )}
      </section>
      {footer ? (
        <div className="scale-site-inspection-questions__footer">{footer}</div>
      ) : null}
    </RecordCard>
  );
};

export default ScaleSiteInspectionQuestions;
