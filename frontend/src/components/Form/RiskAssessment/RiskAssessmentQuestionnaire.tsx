import { Analytics, Calculator, Chat, ListChecked, WarningAlt } from '@carbon/icons-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TextArea,
} from '@carbon/react';
import DOMPurify from 'dompurify';
import { useMemo, type ChangeEvent, type FC } from 'react';

import FormSelect from '@/components/core/FormSelect';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import RecordCard from '@/components/core/RecordCard';
import SectionError from '@/components/core/SectionError';

import type {
  RiskAssessmentRiskRating,
  RiskAssessmentSection,
} from '@/services/riskAssessment.types';

import {
  ANSWER_REQUIRED_MESSAGE,
  MAX_COMMENTS_LENGTH,
  computeGrandTotal,
  computeMaxTotal,
  sectionTotal,
  selectedWeight,
  type Selections,
} from './riskAssessmentQuestionnaireUtils';

import './index.scss';

// Legacy question/answer text is stored with embedded HTML (e.g. <font size="1">, <br/>) and
// entities (e.g. &sup3;). The old JSP rendered it as raw HTML; we mirror that safely.

/** Sanitized HTML for rich display (preserves the small-font guidance and line breaks). */
const sanitizeHtml = (value?: string | null): string => DOMPurify.sanitize(value ?? '');

/** Plain text with tags stripped and entities decoded, for option labels and aria labels. */
const toPlainText = (value?: string | null): string => {
  const withoutTags = (value ?? '').replace(/<[^>]*>/g, ' ');
  const el = document.createElement('textarea');
  el.innerHTML = withoutTags;
  return el.value.replace(/\s+/g, ' ').trim();
};

interface Props {
  sections: RiskAssessmentSection[];
  riskRatings: RiskAssessmentRiskRating[];
  selections: Selections;
  comments: string;
  /**
   * The read-only view: each answer and the comments read as text, not disabled controls. The
   * Risk Assessment ID and the totals are text in every mode (nothing the user enters).
   */
  readOnly?: boolean;
  /** Editable controls (edit / create) are disabled while loading or saving. */
  disabled: boolean;
  onSelect: (questionId: number, value: string) => void;
  onCommentsChange: (value: string) => void;
  /** Value for the read-only "Risk Assessment ID" field; omit/empty on create (no id yet). */
  assessmentId?: string;
  /**
   * The "every question answered" rule's message: shown over the questions. Client-side, so no banner.
   * Without `answerErrors`, each unanswered question's Response is marked while it shows.
   */
  unansweredError?: string | null;
  /**
   * The Responses to mark, keyed by question id (as a string) — those the user has left unanswered, or
   * every unanswered one after Save (useFieldErrors' `shown`).
   */
  answerErrors?: Partial<Record<string, string>>;
  /** A question's Response was left: its error, if any, shows from now on (useFieldErrors' `leave`). */
  onQuestionBlur?: (questionId: number) => void;
}

/**
 * The data-driven questionnaire body shared by the scaler/scale-site risk assessment edit and
 * create flows: the sections/questions/answers tables with per-section totals, the product-rule
 * grand/maximum totals, the comments box, and the Risk Levels reference table. The domain header,
 * page chrome, and action buttons live in each caller.
 */
const RiskAssessmentQuestionnaire: FC<Props> = ({
  sections,
  riskRatings,
  selections,
  comments,
  readOnly = false,
  disabled,
  onSelect,
  onCommentsChange,
  assessmentId,
  unansweredError,
  answerErrors,
  onQuestionBlur,
}) => {
  const answerError = (questionId: number, selected: number | null | undefined): string | undefined => {
    if (answerErrors) {
      return answerErrors[String(questionId)];
    }
    return unansweredError && selected == null ? ANSWER_REQUIRED_MESSAGE : undefined;
  };

  const grandTotal = useMemo(
    () => computeGrandTotal(sections, selections),
    [sections, selections],
  );
  const maxTotal = useMemo(() => computeMaxTotal(sections), [sections]);

  // One card per question group (nr-cbr's layout); the questions themselves are unchanged.
  return (
    <>
      <RecordCard title="Risk Assessment" icon={Analytics} testId="risk-assessment-id">
        <div className="record-card__fields">
          <ReadOnlyField
            label="Risk Assessment ID"
            valueId="risk-questionnaire-id"
            value={assessmentId ?? ''}
          />
        </div>
      </RecordCard>

      {unansweredError ? <SectionError message={unansweredError} testId="risk-assessment-unanswered-error" /> : null}

      {sections.map((section) => (
        <RecordCard
          key={section.sectionId ?? section.sectionDescription}
          title={section.sectionDescription ?? ''}
          icon={ListChecked}
        >
          <div className="record-card__table-scroll">
            <Table
              className="risk-assessment__table"
              size="md"
              useZebraStyles
              aria-label={toPlainText(section.sectionDescription)}
            >
              <TableHead>
                <TableRow>
                  <TableHeader className="risk-assessment__col-question">Question</TableHeader>
                  <TableHeader className="risk-assessment__col-response">Response</TableHeader>
                  <TableHeader className="risk-assessment__col-weight">Answer Weighting</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {(section.questions ?? []).map((question) => {
                  const questionId = question.questionId;
                  if (questionId == null) {
                    return null;
                  }
                  const selected = selections[questionId];
                  const weight = selectedWeight(section, questionId, selections);
                  const answers = (question.answers ?? []).filter((answer) => answer.answerId != null);
                  const selectedAnswer = answers.find((answer) => answer.answerId === selected);
                  const error = answerError(questionId, selected);
                  return (
                    <TableRow key={questionId}>
                      <TableCell>
                        <span
                          dangerouslySetInnerHTML={{ __html: sanitizeHtml(question.questionText) }}
                        />
                      </TableCell>
                      <TableCell>
                        {readOnly ? (
                          // The view: the chosen answer as text (an em dash when none), under the id its
                          // select carries while editing.
                          <span id={`question-${questionId}`} className="risk-assessment__answer">
                            {selectedAnswer ? toPlainText(selectedAnswer.answerText) || '—' : '—'}
                          </span>
                        ) : (
                          // React's onBlur bubbles: the wrapper reports leaving the select.
                          <div onBlur={() => onQuestionBlur?.(questionId)}>
                            <FormSelect
                              id={`question-${questionId}`}
                              labelText={toPlainText(question.questionText)}
                              hideLabel
                              disabled={disabled}
                              value={selected != null ? String(selected) : ''}
                              options={answers.map((answer) => ({
                                value: String(answer.answerId),
                                text: toPlainText(answer.answerText),
                              }))}
                              onChange={(value) => onSelect(questionId, value)}
                              invalid={Boolean(error)}
                              invalidText={error}
                            />
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="risk-assessment__weight-cell">
                        {weight != null ? weight : ''}
                      </TableCell>
                    </TableRow>
                  );
                })}
                <TableRow className="risk-assessment__total-row">
                  <TableCell colSpan={2}>
                    <strong>Total:</strong>
                  </TableCell>
                  <TableCell className="risk-assessment__weight-cell">
                    <strong>{sectionTotal(section, selections)}</strong>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </RecordCard>
      ))}

      <RecordCard title="Risk Assessment Total" icon={Calculator} testId="risk-assessment-total">
        <div className="record-card__fields">
          <ReadOnlyField
            label="Total"
            valueId="risk-rating"
            value={grandTotal != null ? String(grandTotal) : ''}
          />
          <ReadOnlyField
            label="Maximum Total"
            valueId="max-risk-rating"
            value={maxTotal != null ? String(maxTotal) : ''}
          />
        </div>
      </RecordCard>

      <RecordCard title="Comments" icon={Chat} testId="risk-assessment-comments">
        {readOnly ? (
          <div className="record-card__fields">
            <div className="record-card__field--wide record-card__comment">
              <ReadOnlyField label="Comments" valueId="comments" value={comments} />
            </div>
          </div>
        ) : (
          <TextArea
            id="comments"
            labelText="Comments"
            hideLabel
            disabled={disabled}
            maxLength={MAX_COMMENTS_LENGTH}
            value={comments}
            onChange={(e: ChangeEvent<HTMLTextAreaElement>) => onCommentsChange(e.target.value)}
          />
        )}
      </RecordCard>

      <RecordCard title="Risk Levels" icon={WarningAlt} testId="risk-assessment-risk-levels">
        <div className="record-card__table-scroll">
          <Table
            className="risk-assessment__table risk-assessment__risk-levels-table"
            size="md"
            useZebraStyles
            aria-label="Risk levels"
          >
            <TableHead>
              <TableRow>
                <TableHeader>Risk Range</TableHeader>
                <TableHeader>Risk Level</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {riskRatings.map((rating, index) => (
                <TableRow key={rating.riskTypeCode ?? index}>
                  <TableCell>
                    {index === 0
                      ? `>= ${rating.rangeLowValue ?? ''}`
                      : `${rating.rangeLowValue ?? ''} - ${rating.rangeHighValue ?? ''}`}
                  </TableCell>
                  <TableCell>
                    {`${rating.codeDescription ?? ''} Risk${
                      rating.ratingDescription ? ` - ${rating.ratingDescription}` : ''
                    }`}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </RecordCard>
    </>
  );
};

export default RiskAssessmentQuestionnaire;
