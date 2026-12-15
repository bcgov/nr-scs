import { DocumentTasks } from '@carbon/icons-react';
import { Form, InlineNotification, SkeletonText } from '@carbon/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FC, type FormEvent, useEffect, useMemo, useState } from 'react';

import { type PageEditBinding, usePageEditForm } from '@/components/core/PageEditActions/usePageEdit';
import RecordCard from '@/components/core/RecordCard';
import ScaleSiteInspectionDetails, { type EditableFieldName } from '@/components/Form/ScaleSiteInspectionDetails';
import {
  flattenInspectionErrors,
  inspectionServerFieldErrors,
  mapInspectionServerFieldErrors,
  nestInspectionErrors,
  questionErrorKey,
} from '@/components/Form/ScaleSiteInspectionDetails/fieldErrors';
import ScaleSiteInspectionQuestions from '@/components/Form/ScaleSiteInspectionQuestions';
import { useAuth } from '@/context/auth/useAuth';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import API from '@/services/APIs';
import type { ScaleSiteInspectionEditView } from '@/services/scaleSiteInspections.service';
import { extractApiError } from '@/utils/extractApiError';
import { scrollToError } from '@/utils/scrollToError';

import {
  buildUpdateRequest,
  firstInvalidFieldId,
  type QuestionFieldKey,
  type ScaleSiteInspectionFormErrors,
  type ScaleSiteInspectionFormQuestionResponse,
  type ScaleSiteInspectionFormValues,
  toFormValues,
  validateFormValues,
} from './editLogic';

import '../../Edit/ScaleSiteInspection/index.scss';

type Props = {
  inspectionId: number;
  /** The page's title-bar Cancel / Save changes: Save changes runs this form's save. */
  pageEdit: PageEditBinding;
  /** Back to the record's values after a save. */
  onDone: () => void;
};

const REQUIRED_CLASS = 'scale-site-inspection-edit__required';

/**
 * The Site Inspection's edit in place (nr-cbr's pattern): one PUT saves the whole record, so "Edit
 * Inspection Report Details" turns both cards — the report details and the questions — into their
 * inputs together. Its Cancel / Save changes are the page's, in the title bar (`pageEdit`). The state,
 * validation and payload are the old edit page's, unchanged; it reads the same edit payload the page read.
 */
const ScaleSiteInspectionEditForm: FC<Props> = ({ inspectionId, pageEdit, onDone }) => {
  const queryClient = useQueryClient();
  const { userToken } = useAuth();

  const [formValues, setFormValues] = useState<ScaleSiteInspectionFormValues | null>(null);
  // What a failed save refused, per field, kept apart from the form's own rules, which are worked out
  // from the values on every render and shown as nr-cbr shows them (useFieldErrors). Questions' fields
  // are tracked under flat keys (questionErrorKey).
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const validation = useMemo<ScaleSiteInspectionFormErrors>(
    () => (formValues ? validateFormValues(formValues) : {}),
    [formValues],
  );
  const flatErrors = useMemo(() => flattenInspectionErrors(validation), [validation]);
  const {
    shown,
    leave,
    change,
    submit,
    reset: resetFieldErrors,
  } = useFieldErrors<string>(flatErrors, serverErrors);
  const formErrors = nestInspectionErrors<ScaleSiteInspectionFormErrors>(
    shown,
    formValues?.questionResponses.length ?? 0,
  );

  const inspectionQuery = useQuery<ScaleSiteInspectionEditView, Error>({
    queryKey: ['scale-site-inspection-edit', inspectionId],
    queryFn: async () => {
      const token = await userToken();
      return API.scaleSiteInspections.getScaleSiteInspectionEdit(inspectionId, token);
    },
    refetchOnWindowFocus: false,
  });

  // Seeded from the record each time the form opens: Cancel drops what was typed, and Edit starts over.
  useEffect(() => {
    if (!inspectionQuery.data) {
      return;
    }

    setFormValues(toFormValues(inspectionQuery.data));
    setServerErrors({});
    resetFieldErrors();
    setBannerMessage(null);
  }, [inspectionQuery.data, resetFieldErrors]);

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!formValues) {
        throw new Error('Inspection form is not ready.');
      }

      const token = await userToken();
      return API.scaleSiteInspections.updateScaleSiteInspection(
        inspectionId,
        buildUpdateRequest(formValues),
        token,
      );
    },
    onSuccess: (detail) => {
      queryClient.setQueryData(['scale-site-inspection-detail', inspectionId], detail);
      queryClient.removeQueries({
        queryKey: ['scale-site-inspection-edit', inspectionId],
      });
      if (detail.scaleSiteIdNmbr) {
        queryClient.removeQueries({
          queryKey: ['scale-site-inspections', detail.scaleSiteIdNmbr],
        });
      }
      onDone();
    },
    onError: (error: unknown) => {
      // A future Inspection Date comes back as a field-scoped error — surface it inline on the field
      // rather than as a banner the user gets scrolled away from. (previousInspectionId is create-only,
      // so it never appears here, but the shared mapper is harmless.)
      const mapped = mapInspectionServerFieldErrors(error);
      setServerErrors(inspectionServerFieldErrors(mapped));

      if (mapped.firstFieldId) {
        // Placed under its field, so no banner: the banner is for what cannot be placed.
        setBannerMessage(null);
        scrollToError(mapped.firstFieldId);
        return;
      }

      // A retired answer kept from an earlier save: inline under that question's Answer.
      const firstAnswerIndex = Object.keys(mapped.questionAnswerErrors).map(Number)[0];
      if (firstAnswerIndex !== undefined && formValues) {
        // Placed under its field, so no banner: the banner is for what cannot be placed.
        setBannerMessage(null);
        const question = formValues.questionResponses[firstAnswerIndex];
        scrollToError(question ? `question-answer-${question.inspectionQuestionId}` : undefined);
        return;
      }

      setBannerMessage(
        mapped.unmapped.length > 0
          ? mapped.unmapped.join(' ')
          : extractApiError(error, 'Could not update inspection.'),
      );
    },
  });

  const isSubmitting = updateMutation.isPending;

  // The edit form's details inputs are these four; the others read as values on an edit.
  const handleRootFieldChange = (field: EditableFieldName, value: string) => {
    if (field === 'previousInspectionId' || field === 'recipient') {
      return;
    }
    setFormValues((previous) => {
      if (!previous) {
        return previous;
      }

      return {
        ...previous,
        [field]: value,
      };
    });

    setBannerMessage(null);
    change(field);
  };

  const handleQuestionFieldChange = (index: number, field: QuestionFieldKey, value: string) => {
    setFormValues((previous) => {
      if (!previous) {
        return previous;
      }

      const nextQuestions = previous.questionResponses.map((question, questionIndex) => {
        if (questionIndex !== index) {
          return question;
        }

        const nextQuestion: ScaleSiteInspectionFormQuestionResponse = {
          ...question,
          [field]: value,
        };

        if (field === 'followUpRequiredInd' && value === 'N') {
          nextQuestion.followUpActionText = '';
          nextQuestion.followUpDueDate = '';
          nextQuestion.followUpCompletedInd = '';
        }

        return nextQuestion;
      });

      return {
        ...previous,
        questionResponses: nextQuestions,
      };
    });

    setBannerMessage(null);
    change(questionErrorKey(index, field));
  };

  const submitForm = () => {
    if (!formValues) {
      return;
    }

    if (!submit()) {
      // Under the fields only: the banner is for a failed save.
      setBannerMessage(null);
      scrollToError(firstInvalidFieldId(validation, formValues));
      return;
    }

    setBannerMessage(null);
    updateMutation.mutate();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    submitForm();
  };

  // Save changes waits for the edit payload, and has nothing to save on an inspection without questions.
  usePageEditForm(
    pageEdit,
    submitForm,
    isSubmitting,
    Boolean(inspectionQuery.data && formValues && formValues.questionResponses.length > 0),
  );

  if (inspectionQuery.isError) {
    return (
      <div className="record-edit" data-testid="inspection-edit-form">
        <InlineNotification
          kind="error"
          lowContrast
          hideCloseButton
          title="Could not load inspection"
          subtitle={inspectionQuery.error?.message ?? 'The inspection edit payload could not be retrieved.'}
        />
      </div>
    );
  }

  const data = inspectionQuery.data;

  // The edit payload carries the answer options the view's detail lacks, so it is read on opening.
  if (!data || !formValues) {
    return (
      <RecordCard title="Inspection Report Details" icon={DocumentTasks} testId="inspection-report-details">
        <SkeletonText paragraph lineCount={8} />
      </RecordCard>
    );
  }

  return (
    <Form className="record-edit" data-testid="inspection-edit-form" onSubmit={handleSubmit}>
      {bannerMessage ? (
        <InlineNotification
          kind="error"
          lowContrast
          title="Inspection update failed"
          subtitle={bannerMessage}
          className="scale-site-inspection-edit__notification"
        />
      ) : null}

      <ScaleSiteInspectionDetails
        mode="edit"
        displayValues={{
          scaleSiteIdNmbr: data.scaleSiteIdNmbr,
          siteName: data.siteName,
          siteLocation: data.siteLocation,
          siteOwnerName: data.siteOwnerName,
          inspectionTypeDescription: data.inspectionTypeDescription,
          siteTypeDisplay: data.siteTypeDisplay,
          previousInspectionId: data.previousInspectionId,
          recipient: data.recipient,
          inspectionId: data.inspectionId,
        }}
        formValues={{
          recipient: '',
          siteOperatorPresentInd: formValues.siteOperatorPresentInd,
          inspector: formValues.inspector,
          inspectionDate: formValues.inspectionDate,
          comments: formValues.comments,
        }}
        errors={{
          siteOperatorPresentInd: formErrors.siteOperatorPresentInd,
          inspector: formErrors.inspector,
          inspectionDate: formErrors.inspectionDate,
          comments: formErrors.comments,
        }}
        disabled={isSubmitting}
        requiredIndicatorClassName={REQUIRED_CLASS}
        onFieldChange={handleRootFieldChange}
        onFieldBlur={leave}
      />

      <ScaleSiteInspectionQuestions
        mode="edit"
        questions={formValues.questionResponses}
        errors={formErrors.questionResponses}
        disabled={isSubmitting}
        requiredIndicatorClassName={REQUIRED_CLASS}
        emptyStateDescription="This inspection does not have any editable question responses."
        onFieldChange={handleQuestionFieldChange}
        onFieldBlur={(index, field) => leave(questionErrorKey(index, field))}
      />
    </Form>
  );
};

export default ScaleSiteInspectionEditForm;
