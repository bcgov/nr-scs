import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/core/DateInput', () => import('@/config/tests/dateInputMock'));

import ScaleSiteInspectionDetails from '@/components/Form/ScaleSiteInspectionDetails';

import { answerFieldError, normalizeAnswerOptions } from './answers';
import ScaleSiteInspectionQuestions from './index';

const question = (overrides = {}) => ({
  inspectionQuestionId: 7,
  questionText: 'Is the scale calibrated?',
  answerOptions: [
    { code: 'Y', description: 'Yes' },
    { code: 'N', description: 'No' },
  ],
  inspectionAnswerCode: '',
  inspectionAnswerDescription: '',
  commentsText: '',
  followUpRequiredInd: '' as const,
  followUpActionText: '',
  followUpDueDate: '',
  followUpCompletedInd: '' as const,
  ...overrides,
});

const renderQuestions = (q = question()) =>
  render(
    <ScaleSiteInspectionQuestions
      questions={[q]}
      requiredIndicatorClassName="req"
      emptyStateDescription="none"
      onFieldChange={vi.fn()}
    />,
  );

const optionTexts = (container: HTMLElement, id: string) =>
  Array.from((container.querySelector(`#${id}`) as HTMLSelectElement).options).map((o) => o.textContent?.trim());

const labelFor = (container: HTMLElement, id: string) =>
  container.querySelector(`label[for="${id}"]`)?.textContent?.trim();

describe('ScaleSiteInspectionQuestions — selects', () => {
  it('gives Answer, Follow-Up Required and Complete? a "Select…" placeholder', () => {
    const { container } = renderQuestions();
    expect(optionTexts(container, 'question-answer-7')).toEqual(['Select…', 'Yes', 'No']);
    // Previously Yes / No only: an unset flag rendered as "Yes" while its value was blank.
    expect(optionTexts(container, 'question-follow-up-required-7')).toEqual(['Select…', 'Yes', 'No']);
    expect((container.querySelector('#question-follow-up-required-7') as HTMLSelectElement).value).toBe('');
    expect(optionTexts(container, 'question-follow-up-completed-7')).toEqual(['Select…', 'Yes', 'No']);
  });

  it('shows a stored answer no longer offered as "(no longer available)", by its name', () => {
    const { container } = renderQuestions(
      question({ inspectionAnswerCode: 'NA', inspectionAnswerDescription: 'Not applicable' }),
    );
    expect(optionTexts(container, 'question-answer-7')).toContain('Not applicable (no longer available)');
  });

  it('asterisks the follow-up details only when follow-up is required', () => {
    const { container, unmount } = renderQuestions();
    expect(labelFor(container, 'question-follow-up-completed-7')).toBe('Complete?');
    unmount();

    const { container: required } = renderQuestions(question({ followUpRequiredInd: 'Y' }));
    expect(labelFor(required, 'question-follow-up-completed-7')).toBe('Complete?*');
  });
});

describe('inspection answers', () => {
  it('no longer adds the stored answer to the options', () => {
    expect(normalizeAnswerOptions([{ code: ' Y ', description: '' }, { code: '', description: 'blank' }])).toEqual([
      { code: 'Y', description: 'Y' },
    ]);
  });

  it('requires an answer and refuses one the question no longer offers', () => {
    expect(answerFieldError(question())).toBe('Answer is required.');
    expect(answerFieldError(question({ inspectionAnswerCode: 'NA' }))).toBe(
      'Answer is no longer available. Choose a current answer.',
    );
    expect(answerFieldError(question({ inspectionAnswerCode: 'Y' }))).toBeNull();
  });
});

describe('ScaleSiteInspectionDetails — Inspector #', () => {
  it('carries an asterisk on create, where it is validated as required', () => {
    const { container } = render(
      <ScaleSiteInspectionDetails
        mode="create"
        displayValues={{}}
        formValues={{
          previousInspectionId: '',
          recipient: '',
          siteOperatorPresentInd: '',
          inspector: '',
          inspectionDate: '',
          comments: '',
        }}
        requiredIndicatorClassName="req"
        onFieldChange={vi.fn()}
      />,
    );
    expect(labelFor(container, 'inspector')).toBe('Inspector #*');
    expect(optionTexts(container, 'site-operator-present')).toEqual(['Select…', 'Yes', 'No']);
    expect(optionTexts(container, 'recipient')).toEqual(['Select…']);
  });
});
