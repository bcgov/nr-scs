import { Save as SaveIcon, Settings } from "@carbon/icons-react";
import {
  Checkbox,
  Column,
  Form,
  Grid,
  InlineNotification,
  SkeletonText,
} from "@carbon/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ComponentProps, type ReactNode, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";

import Button from "@/components/core/Button";
import FormSelect from "@/components/core/FormSelect";
import PageTitle from "@/components/core/PageTitle";
import RecordCard from "@/components/core/RecordCard";
import ScaleSiteInspectionDetails from "@/components/Form/ScaleSiteInspectionDetails";
import {
  mapInspectionServerFieldErrors,
  mergeQuestionAnswerErrors,
} from "@/components/Form/ScaleSiteInspectionDetails/fieldErrors";
import {
  FOLLOW_UP_ACTION_MAX_LENGTH,
  INSPECTION_COMMENTS_MAX_LENGTH,
  maxLengthError,
  QUESTION_COMMENTS_MAX_LENGTH,
} from "@/components/Form/ScaleSiteInspectionDetails/limits";
import ScaleSiteInspectionQuestions from "@/components/Form/ScaleSiteInspectionQuestions";
import {
  answerFieldError,
  normalizeAnswerOptions,
} from "@/components/Form/ScaleSiteInspectionQuestions/answers";
import { useAuth } from "@/context/auth/useAuth";
import API from "@/services/APIs";
import type { ScaleMethodTypeLov, StaticLov } from "@/services/lov.service";
import type {
  ScaleSiteInspectionAnswerOption,
  ScaleSiteInspectionCreateInitView,
  ScaleSiteInspectionCreateRequest,
  ScaleSiteInspectionEditQuestionResponse,
  ScaleSiteInspectionRecipientOption,
} from "@/services/scaleSiteInspections.service";
import { isFutureDateOnly } from "@/utils/dateOnly";
import { detached } from "@/utils/detached";
import { extractApiError } from "@/utils/extractApiError";
import { isInspectorGuid } from "@/utils/inspectorGuid";
import { requiredLabel } from "@/utils/requiredLabel";
import { scrollToError } from "@/utils/scrollToError";
import { selectFieldError } from "@/utils/selectOptions";

import "../../Edit/ScaleSiteInspection/index.scss";
import "./index.scss";

type YesNoValue = "" | "Y" | "N";

type DisplayFieldValue = string | number | null | undefined;

type InspectionTypeOption = {
  code: string;
  description: string;
};

type SiteTypeOption = {
  code: string;
  description: string;
};

type StageOneValues = {
  inspectionTypeCode: string;
  siteTypeCodes: string[];
};

type StageOneErrors = {
  inspectionTypeCode?: string;
  siteTypeCodes?: string;
};

type ScaleSiteInspectionFormQuestionResponse = {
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

type ScaleSiteInspectionFormValues = {
  previousInspectionId: string;
  recipient: string;
  siteOperatorPresentInd: YesNoValue;
  inspector: string;
  inspectionDate: string;
  comments: string;
  questionResponses: ScaleSiteInspectionFormQuestionResponse[];
};

type ScaleSiteInspectionQuestionErrors = {
  inspectionAnswerCode?: string;
  commentsText?: string;
  followUpRequiredInd?: string;
  followUpActionText?: string;
  followUpDueDate?: string;
  followUpCompletedInd?: string;
};

type ScaleSiteInspectionFormErrors = {
  previousInspectionId?: string;
  siteOperatorPresentInd?: string;
  inspector?: string;
  inspectionDate?: string;
  comments?: string;
  questionResponses?: ScaleSiteInspectionQuestionErrors[];
};

type QuestionFieldKey =
  | "inspectionAnswerCode"
  | "commentsText"
  | "followUpRequiredInd"
  | "followUpActionText"
  | "followUpDueDate"
  | "followUpCompletedInd";


const INSPECTION_TYPE_TABLE_KEY = "SCALE_SITE_INSPCTN_TYPE_CODE";
const AUTOMATED_INSPECTION_TYPE_CODE = "AUT";
const WEIGHT_SCALE_METHOD_CODE = "W";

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

const trimToNull = (value: string): string | null => {
  const normalized = value.trim();
  return normalized || null;
};

const toInspectionTypeOptions = (
  lovs: StaticLov[] | undefined,
): InspectionTypeOption[] => {
  return (lovs ?? [])
    .map((lov) => ({
      code: textValue(lov.code),
      description: textValue(lov.description) || textValue(lov.code),
    }))
    .filter((lov) => lov.code.length > 0);
};

const toSiteTypeOptions = (
  lovs: ScaleMethodTypeLov[] | undefined,
): SiteTypeOption[] => {
  return (lovs ?? [])
    .map((lov) => ({
      code: textValue(lov.code),
      description: textValue(lov.description) || textValue(lov.code),
    }))
    .filter((lov) => lov.code.length > 0);
};

const toRecipientOptions = (
  options: ScaleSiteInspectionRecipientOption[] | undefined,
): ScaleSiteInspectionRecipientOption[] => {
  return (options ?? [])
    .map((option) => ({
      value: textValue(option.value),
      label: textValue(option.label),
    }))
    .filter((option) => option.value.length > 0);
};

const cloneFormValues = (
  values: ScaleSiteInspectionFormValues,
): ScaleSiteInspectionFormValues => ({
  ...values,
  questionResponses: values.questionResponses.map((question) => ({
    ...question,
    answerOptions: question.answerOptions.map((option) => ({ ...option })),
  })),
});

const toFormQuestionResponse = (
  question: ScaleSiteInspectionEditQuestionResponse,
): ScaleSiteInspectionFormQuestionResponse => {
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
};

const toFormValues = (
  payload: ScaleSiteInspectionCreateInitView,
): ScaleSiteInspectionFormValues => ({
  previousInspectionId: textValue(payload.previousInspectionId),
  recipient: textValue(payload.recipient),
  siteOperatorPresentInd: toYesNoValue(payload.siteOperatorPresentInd),
  inspector: textValue(payload.inspector),
  inspectionDate: textValue(payload.inspectionDate),
  comments: textValue(payload.comments),
  questionResponses: (payload.questionResponses ?? []).map(
    toFormQuestionResponse,
  ),
});

const buildCreateRequest = (
  stageOneValues: StageOneValues,
  values: ScaleSiteInspectionFormValues,
): ScaleSiteInspectionCreateRequest => ({
  inspectionTypeCode: stageOneValues.inspectionTypeCode,
  siteTypeCodes: stageOneValues.siteTypeCodes,
  inspectionDate: values.inspectionDate,
  inspector: values.inspector.trim(),
  previousInspectionId: values.previousInspectionId.trim()
    ? Number(values.previousInspectionId.trim())
    : null,
  recipient: trimToNull(values.recipient),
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

const validateStageOneValues = (
  values: StageOneValues,
  inspectionTypeOptions: InspectionTypeOption[] | undefined,
): StageOneErrors => {
  const errors: StageOneErrors = {};

  const inspectionTypeError = selectFieldError(
    values.inspectionTypeCode,
    inspectionTypeOptions?.map((option) => ({ value: option.code })),
    { label: "Inspection Type" },
  );
  if (inspectionTypeError) {
    errors.inspectionTypeCode = inspectionTypeError;
  }

  if (values.siteTypeCodes.length === 0) {
    errors.siteTypeCodes = "Site Type is required.";
  }

  if (
    values.inspectionTypeCode === AUTOMATED_INSPECTION_TYPE_CODE &&
    (values.siteTypeCodes.length !== 1 ||
      values.siteTypeCodes[0] !== WEIGHT_SCALE_METHOD_CODE)
  ) {
    errors.siteTypeCodes =
      "Automated inspections must use Weight Scale as the site type.";
  }

  return errors;
};

const validateFormValues = (
  values: ScaleSiteInspectionFormValues,
): ScaleSiteInspectionFormErrors => {
  const errors: ScaleSiteInspectionFormErrors = {};

  if (values.previousInspectionId.trim()) {
    const parsedValue = Number(values.previousInspectionId.trim());
    if (!Number.isInteger(parsedValue) || parsedValue <= 0) {
      errors.previousInspectionId =
        "Follow-up to Inspection # must be a positive whole number.";
    }
  }

  if (!isYesNoValue(values.siteOperatorPresentInd)) {
    errors.siteOperatorPresentInd =
      "Site Operator present during Inspection is required.";
  }

  // The inspector is the euser GUID of who performed the inspection (defaulted to the current user).
  // The backend requires a valid GUID; validate the same here so a cleared/edited field is caught inline.
  if (!values.inspector.trim()) {
    errors.inspector = "Inspector # is required.";
  } else if (!isInspectorGuid(values.inspector)) {
    errors.inspector = "Inspector must be a valid user GUID.";
  }

  if (!values.inspectionDate.trim()) {
    errors.inspectionDate = "Inspection Date is required.";
  } else if (isFutureDateOnly(values.inspectionDate.trim())) {
    errors.inspectionDate = "Inspection Date cannot be in the future.";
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

const hasValidationErrors = (
  errors: ScaleSiteInspectionFormErrors,
): boolean => {
  return Boolean(
    errors.previousInspectionId ||
    errors.siteOperatorPresentInd ||
    errors.inspector ||
    errors.inspectionDate ||
    errors.comments ||
    errors.questionResponses?.some(
      (question) => Object.keys(question).length > 0,
    ),
  );
};

/** The form's own fields, in scroll order, with their input ids. */
const ROOT_FIELD_IDS: ReadonlyArray<
  [Exclude<keyof ScaleSiteInspectionFormErrors, "questionResponses">, string]
> = [
  ["previousInspectionId", "previous-inspection-id"],
  ["siteOperatorPresentInd", "site-operator-present"],
  ["inspector", "inspector"],
  ["inspectionDate", "inspection-date"],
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

const firstInvalidFieldId = (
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

const buildReturnToScaleSitePath = (scaleSiteIdNmbr: string): string => {
  return `/scale-sites/view/${encodeURIComponent(scaleSiteIdNmbr)}?tab=inspections`;
};

/** The create-init query's key: the site, then the submitted step-one choices (blank before step one). */
const createInitQueryKey = (
  scaleSiteIdNmbr: string,
  submitted: StageOneValues | null,
) => [
  "scale-site-inspection-create-init",
  scaleSiteIdNmbr,
  submitted?.inspectionTypeCode ?? "",
  submitted?.siteTypeCodes.join("|") ?? "",
];

/** The message for a failed options load: the first query's error, else a generic one. */
const optionsErrorMessage = (
  inspectionTypesError: Error | null,
  siteTypesError: Error | null,
): string =>
  inspectionTypesError?.message ??
  siteTypesError?.message ??
  "The inspection create options could not be retrieved.";

const createPageTitle = (inspectionTypeName: string): string =>
  inspectionTypeName
    ? `Site Inspection - Create - ${inspectionTypeName}`
    : "Site Inspection - Create";

type CreateTitleActionsProps = {
  isStageTwoLoaded: boolean;
  isInitializingStageTwo: boolean;
  isSubmitting: boolean;
  onCancel: () => void;
  onNext: () => void;
  onSave: () => void;
};

/** The step's actions beside the title: Cancel, then Next (step one) or Save (step two). */
const CreateTitleActions = ({
  isStageTwoLoaded,
  isInitializingStageTwo,
  isSubmitting,
  onCancel,
  onNext,
  onSave,
}: CreateTitleActionsProps) => (
  <div className="page-title-actions">
    <Button
      kind="secondary"
      type="button"
      onClick={onCancel}
      disabled={isInitializingStageTwo || isSubmitting}
      noIcon
    >
      Cancel
    </Button>
    {isStageTwoLoaded ? (
      <Button
        kind="primary"
        type="button"
        renderIcon={SaveIcon}
        onClick={onSave}
        disabled={isSubmitting}
      >
        {isSubmitting ? "Saving…" : "Save"}
      </Button>
    ) : (
      <Button
        kind="primary"
        type="button"
        onClick={onNext}
        disabled={isInitializingStageTwo}
      >
        Next
      </Button>
    )}
  </div>
);

type StageOneFormProps = {
  /** The create-init load's error, or null when it has not failed. */
  createInitError: Error | null;
  stageOneValues: StageOneValues;
  stageOneErrors: StageOneErrors;
  inspectionTypeOptions: InspectionTypeOption[];
  inspectionTypesReady: boolean;
  siteTypeOptions: SiteTypeOption[];
  isInitializingStageTwo: boolean;
  isAutomatedInspection: boolean;
  onInspectionTypeChange: (value: string) => void;
  onSiteTypesChange: (code: string, checked: boolean) => void;
};

/** Step one: the inspection type and site types the create form is built for. */
const StageOneForm = ({
  createInitError,
  stageOneValues,
  stageOneErrors,
  inspectionTypeOptions,
  inspectionTypesReady,
  siteTypeOptions,
  isInitializingStageTwo,
  isAutomatedInspection,
  onInspectionTypeChange,
  onSiteTypesChange,
}: StageOneFormProps) => (
  <Form
    className="scale-site-inspection-edit__content scs__form record-page__pane"
    onSubmit={(event) => event.preventDefault()}
  >
    {createInitError ? (
      <InlineNotification
        kind="error"
        lowContrast
        title="Could not load inspection create form"
        subtitle={extractApiError(
          createInitError,
          "The inspection create form could not be loaded.",
        )}
        className="scale-site-inspection-edit__notification"
      />
    ) : null}

    <RecordCard
      title="Choose your inspection parameters"
      icon={Settings}
      testId="inspection-parameters"
    >
      <div className="criteria-grid">
        <div>
          <FormSelect
            id="inspection-type-code"
            labelText={requiredLabel(
              "Inspection Type",
              "scale-site-inspection-edit__required",
            )}
            value={stageOneValues.inspectionTypeCode}
            options={inspectionTypeOptions.map((option) => ({
              value: option.code,
              text: option.description,
            }))}
            optionsReady={inspectionTypesReady}
            onChange={onInspectionTypeChange}
            invalid={Boolean(stageOneErrors.inspectionTypeCode)}
            invalidText={stageOneErrors.inspectionTypeCode}
            disabled={isInitializingStageTwo}
          />
        </div>

        <div className="criteria-grid__wide scale-site-inspection-create__stage-one-site-type">
          <SiteTypeFieldset
            siteTypeOptions={siteTypeOptions}
            selectedCodes={stageOneValues.siteTypeCodes}
            error={stageOneErrors.siteTypeCodes}
            disabled={isInitializingStageTwo || isAutomatedInspection}
            isAutomatedInspection={isAutomatedInspection}
            onSiteTypesChange={onSiteTypesChange}
          />
        </div>
      </div>

      {isInitializingStageTwo ? (
        <section className="scale-site-inspection-create__stage-one-skeleton">
          <SkeletonText paragraph lineCount={8} />
        </section>
      ) : null}
    </RecordCard>
  </Form>
);

type SiteTypeFieldsetProps = {
  siteTypeOptions: SiteTypeOption[];
  selectedCodes: string[];
  error?: string;
  disabled: boolean;
  isAutomatedInspection: boolean;
  onSiteTypesChange: (code: string, checked: boolean) => void;
};

/** Step one's Site Type checkboxes, with their error and the automated-inspection note. */
const SiteTypeFieldset = ({
  siteTypeOptions,
  selectedCodes,
  error,
  disabled,
  isAutomatedInspection,
  onSiteTypesChange,
}: SiteTypeFieldsetProps) => (
  <fieldset
    className="scale-site-inspection-create__stage-one-fieldset"
    aria-invalid={Boolean(error)}
    aria-describedby={error ? "site-type-codes-error" : undefined}
  >
    <legend className="scale-site-inspection-create__stage-one-legend">
      {requiredLabel("Site Type", "scale-site-inspection-edit__required")}
    </legend>

    <div className="scale-site-inspection-create__stage-one-checkbox-group">
      {siteTypeOptions.map((option) => (
        <Checkbox
          key={option.code}
          id={`site-type-code-${option.code}`}
          labelText={option.description}
          checked={selectedCodes.includes(option.code)}
          onChange={(_, data) => onSiteTypesChange(option.code, data.checked)}
          disabled={disabled}
        />
      ))}
    </div>

    {error ? (
      <p
        id="site-type-codes-error"
        className="scale-site-inspection-create__stage-one-error cds--form-requirement"
      >
        {error}
      </p>
    ) : null}

    {isAutomatedInspection ? (
      <p className="scale-site-inspection-create__stage-one-helper">
        Automated inspections require Weight Scale and this
        selection has been applied automatically.
      </p>
    ) : null}
  </fieldset>
);

type StageTwoFormProps = {
  createInit?: ScaleSiteInspectionCreateInitView;
  scaleSiteIdNmbr: string;
  formValues: ScaleSiteInspectionFormValues;
  formErrors: ScaleSiteInspectionFormErrors;
  bannerMessage: string | null;
  recipientOptions: ScaleSiteInspectionRecipientOption[];
  isSubmitting: boolean;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  onRootFieldChange: ComponentProps<typeof ScaleSiteInspectionDetails>["onFieldChange"];
  onQuestionFieldChange: (index: number, field: QuestionFieldKey, value: string) => void;
};

/** Step two: the inspection's details and question responses. */
const StageTwoForm = ({
  createInit,
  scaleSiteIdNmbr,
  formValues,
  formErrors,
  bannerMessage,
  recipientOptions,
  isSubmitting,
  onSubmit,
  onRootFieldChange,
  onQuestionFieldChange,
}: StageTwoFormProps) => (
  <Form
    className="scale-site-inspection-edit__content scs__form record-page__pane"
    onSubmit={onSubmit}
  >
    {bannerMessage ? (
      <InlineNotification
        kind="error"
        lowContrast
        title="Inspection create failed"
        subtitle={bannerMessage}
        className="scale-site-inspection-edit__notification"
      />
    ) : null}

    <ScaleSiteInspectionDetails
      mode="create"
      displayValues={{
        scaleSiteIdNmbr: createInit?.scaleSiteIdNmbr ?? scaleSiteIdNmbr,
        siteName: createInit?.siteName,
        siteLocation: createInit?.siteLocation,
        siteOwnerName: createInit?.siteOwnerName,
        inspectionTypeDescription: createInit?.inspectionTypeDescription,
        siteTypeDisplay: createInit?.siteTypeDisplay,
        inspectionId: "",
      }}
      formValues={{
        previousInspectionId: formValues.previousInspectionId,
        recipient: formValues.recipient,
        siteOperatorPresentInd: formValues.siteOperatorPresentInd,
        inspector: formValues.inspector,
        inspectionDate: formValues.inspectionDate,
        comments: formValues.comments,
      }}
      errors={{
        previousInspectionId: formErrors.previousInspectionId,
        siteOperatorPresentInd: formErrors.siteOperatorPresentInd,
        inspector: formErrors.inspector,
        inspectionDate: formErrors.inspectionDate,
        comments: formErrors.comments,
      }}
      recipientOptions={recipientOptions}
      disabled={isSubmitting}
      requiredIndicatorClassName="scale-site-inspection-edit__required"
      onFieldChange={onRootFieldChange}
    />

    <ScaleSiteInspectionQuestions
      mode="edit"
      questions={formValues.questionResponses}
      errors={formErrors.questionResponses}
      disabled={isSubmitting}
      requiredIndicatorClassName="scale-site-inspection-edit__required"
      emptyStateDescription="This inspection context does not require any question responses before save."
      onFieldChange={onQuestionFieldChange}
    />
  </Form>
);

const ScaleSiteInspectionCreatePage = () => {
  const { scaleSiteIdNmbr } = useParams<{ scaleSiteIdNmbr: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const backTo = (location.state as { backTo?: string } | null)?.backTo;
  const queryClient = useQueryClient();
  const { userToken } = useAuth();

  const normalizedScaleSiteIdNmbr = scaleSiteIdNmbr?.trim() ?? "";
  const hasValidScaleSiteId = normalizedScaleSiteIdNmbr.length > 0;
  const returnToScaleSitePath = buildReturnToScaleSitePath(
    normalizedScaleSiteIdNmbr,
  );

  const [stageOneValues, setStageOneValues] = useState<StageOneValues>({
    inspectionTypeCode: "",
    siteTypeCodes: [],
  });
  const [stageOneErrors, setStageOneErrors] = useState<StageOneErrors>({});
  const [submittedStageOneValues, setSubmittedStageOneValues] =
    useState<StageOneValues | null>(null);
  const [formValues, setFormValues] =
    useState<ScaleSiteInspectionFormValues | null>(null);
  const [formErrors, setFormErrors] = useState<ScaleSiteInspectionFormErrors>(
    {},
  );
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const clearCreateInitCache = () => {
    queryClient.removeQueries({
      queryKey: [
        "scale-site-inspection-create-init",
        normalizedScaleSiteIdNmbr,
      ],
    });
  };

  const inspectionTypesQuery = useQuery<StaticLov[], Error>({
    queryKey: ["inspection-create-inspection-types"],
    queryFn: async () => {
      const token = await userToken();
      return API.lov.getStaticLov(
        { tableKey: INSPECTION_TYPE_TABLE_KEY },
        token,
      );
    },
    enabled: hasValidScaleSiteId,
    refetchOnWindowFocus: false,
  });

  const siteTypesQuery = useQuery<ScaleMethodTypeLov[], Error>({
    queryKey: ["inspection-create-site-types"],
    queryFn: async () => {
      const token = await userToken();
      return API.lov.getScaleMethodTypeLov(undefined, token);
    },
    enabled: hasValidScaleSiteId,
    refetchOnWindowFocus: false,
  });

  const createInitQuery = useQuery<ScaleSiteInspectionCreateInitView, Error>({
    queryKey: createInitQueryKey(
      normalizedScaleSiteIdNmbr,
      submittedStageOneValues,
    ),
    queryFn: async () => {
      if (!submittedStageOneValues) {
        throw new Error("Inspection create options are not ready.");
      }

      const token = await userToken();
      return API.scaleSiteInspections.getScaleSiteInspectionCreateInit(
        normalizedScaleSiteIdNmbr,
        submittedStageOneValues.inspectionTypeCode,
        submittedStageOneValues.siteTypeCodes,
        token,
      );
    },
    enabled: hasValidScaleSiteId && submittedStageOneValues !== null,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const inspectionTypeOptions = useMemo(
    () => toInspectionTypeOptions(inspectionTypesQuery.data),
    [inspectionTypesQuery.data],
  );
  const siteTypeOptions = useMemo(
    () => toSiteTypeOptions(siteTypesQuery.data),
    [siteTypesQuery.data],
  );
  const recipientOptions = useMemo(
    () => toRecipientOptions(createInitQuery.data?.recipientOptions),
    [createInitQuery.data?.recipientOptions],
  );
  const isAutomatedInspection =
    stageOneValues.inspectionTypeCode === AUTOMATED_INSPECTION_TYPE_CODE;

  useEffect(() => {
    if (!createInitQuery.data) {
      return;
    }

    const nextFormValues = toFormValues(createInitQuery.data);
    setFormValues(cloneFormValues(nextFormValues));
    setFormErrors({});
    setBannerMessage(null);
  }, [createInitQuery.data]);

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!formValues || !submittedStageOneValues) {
        throw new Error("Inspection create form is not ready.");
      }

      const token = await userToken();
      return API.scaleSiteInspections.createScaleSiteInspection(
        normalizedScaleSiteIdNmbr,
        buildCreateRequest(submittedStageOneValues, formValues),
        token,
      );
    },
    onSuccess: async (detail) => {
      const inspectionId = detail.inspectionId;
      queryClient.setQueryData(
        ["scale-site-inspection-detail", inspectionId],
        detail,
      );
      queryClient.removeQueries({
        queryKey: ["scale-site-inspections", normalizedScaleSiteIdNmbr],
      });

      if (inspectionId == null) {
        setBannerMessage(
          "Inspection was created but no inspection id was returned.",
        );
        return;
      }

      detached(
        navigate(
          `/scale-sites/${encodeURIComponent(normalizedScaleSiteIdNmbr)}/inspections/view/${encodeURIComponent(String(inspectionId))}`,
        ),
      );
    },
    onError: (error: unknown) => {
      // Field-scoped validation errors (a non-existent "Follow-up to Inspection #", or a future
      // Inspection Date) come back as structured fieldErrors — surface them inline on the field
      // rather than as a generic banner the user gets scrolled away from.
      const mapped = mapInspectionServerFieldErrors(error);

      if (mapped.firstFieldId) {
        setFormErrors((previous) => ({ ...previous, ...mapped.errors }));
        // Placed under its field, so no banner: the banner is for what cannot be placed.
        setBannerMessage(null);
        scrollToError(mapped.firstFieldId);
        return;
      }

      // An answer the question no longer offers: inline under that question's Answer.
      const firstAnswerIndex = Object.keys(mapped.questionAnswerErrors).map(Number)[0];
      if (firstAnswerIndex !== undefined && formValues) {
        setFormErrors((previous) => ({
          ...previous,
          questionResponses: mergeQuestionAnswerErrors(
            previous.questionResponses,
            mapped.questionAnswerErrors,
            formValues.questionResponses.length,
          ),
        }));
        // Placed under its field, so no banner: the banner is for what cannot be placed.
        setBannerMessage(null);
        const question = formValues.questionResponses[firstAnswerIndex];
        scrollToError(question ? `question-answer-${question.inspectionQuestionId}` : undefined);
        return;
      }

      setBannerMessage(
        mapped.unmapped.length > 0
          ? mapped.unmapped.join(" ")
          : extractApiError(error, "Could not create inspection."),
      );
    },
  });

  const clearQuestionError = (
    index: number,
    field: keyof ScaleSiteInspectionQuestionErrors,
  ) => {
    setFormErrors((previous) => {
      if (!previous.questionResponses?.[index]?.[field]) {
        return previous;
      }

      const nextQuestionErrors = [...previous.questionResponses];
      nextQuestionErrors[index] = {
        ...nextQuestionErrors[index],
        [field]: undefined,
      };

      return {
        ...previous,
        questionResponses: nextQuestionErrors,
      };
    });
  };

  const resetStageTwoState = () => {
    setSubmittedStageOneValues(null);
    setFormValues(null);
    setFormErrors({});
    setBannerMessage(null);
  };

  const handleInspectionTypeChange = (value: string) => {
    setStageOneValues((previous) => ({
      ...previous,
      inspectionTypeCode: value,
      siteTypeCodes:
        value === AUTOMATED_INSPECTION_TYPE_CODE
          ? [WEIGHT_SCALE_METHOD_CODE]
          : previous.siteTypeCodes,
    }));
    setStageOneErrors((previous) => ({
      ...previous,
      inspectionTypeCode: undefined,
      siteTypeCodes:
        value === AUTOMATED_INSPECTION_TYPE_CODE
          ? undefined
          : previous.siteTypeCodes,
    }));
    resetStageTwoState();
    clearCreateInitCache();
  };

  const handleSiteTypesChange = (code: string, checked: boolean) => {
    setStageOneValues((previous) => ({
      ...previous,
      siteTypeCodes: isAutomatedInspection
        ? [WEIGHT_SCALE_METHOD_CODE]
        : siteTypeOptions
            .map((option) => option.code)
            .filter((optionCode) => {
              if (optionCode === code) {
                return checked;
              }

              return previous.siteTypeCodes.includes(optionCode);
            }),
    }));
    setStageOneErrors((previous) => ({
      ...previous,
      siteTypeCodes: undefined,
    }));
    resetStageTwoState();
    clearCreateInitCache();
  };

  const handleRootFieldChange = (
    field: keyof Omit<ScaleSiteInspectionFormValues, "questionResponses">,
    value: string,
  ) => {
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
    setFormErrors((previous) => ({
      ...previous,
      [field]: undefined,
    }));
  };

  const handleQuestionFieldChange = (
    index: number,
    field: QuestionFieldKey,
    value: string,
  ) => {
    setFormValues((previous) => {
      if (!previous) {
        return previous;
      }

      const nextQuestions = previous.questionResponses.map(
        (question, questionIndex) => {
          if (questionIndex !== index) {
            return question;
          }

          const nextQuestion: ScaleSiteInspectionFormQuestionResponse = {
            ...question,
            [field]: value,
          };

          if (field === "followUpRequiredInd" && value === "N") {
            nextQuestion.followUpActionText = "";
            nextQuestion.followUpDueDate = "";
            nextQuestion.followUpCompletedInd = "";
          }

          return nextQuestion;
        },
      );

      return {
        ...previous,
        questionResponses: nextQuestions,
      };
    });

    setBannerMessage(null);

    if (field === "inspectionAnswerCode") {
      clearQuestionError(index, "inspectionAnswerCode");
    }

    if (field === "followUpRequiredInd") {
      clearQuestionError(index, "followUpRequiredInd");
      if (value === "N") {
        clearQuestionError(index, "followUpActionText");
        clearQuestionError(index, "followUpDueDate");
        clearQuestionError(index, "followUpCompletedInd");
      }
    }

    if (field === "commentsText") {
      clearQuestionError(index, "commentsText");
    }

    if (field === "followUpActionText") {
      clearQuestionError(index, "followUpActionText");
    }

    if (field === "followUpDueDate") {
      clearQuestionError(index, "followUpDueDate");
    }

    if (field === "followUpCompletedInd") {
      clearQuestionError(index, "followUpCompletedInd");
    }
  };

  const handleStageOneNext = () => {
    const nextErrors = validateStageOneValues(
      stageOneValues,
      inspectionTypesQuery.isSuccess ? inspectionTypeOptions : undefined,
    );
    setStageOneErrors(nextErrors);

    if (nextErrors.inspectionTypeCode || nextErrors.siteTypeCodes) {
      return;
    }

    setSubmittedStageOneValues({
      inspectionTypeCode: stageOneValues.inspectionTypeCode,
      siteTypeCodes: [...stageOneValues.siteTypeCodes],
    });
    setBannerMessage(null);
  };

  // Cancel leaves the page from either step, the way the user came: the caller's `backTo`, else the
  // scale site's Inspections tab.
  const handleCancel = () => {
    detached(navigate(backTo ?? returnToScaleSitePath));
  };

  const submitForm = () => {
    if (!formValues) {
      return;
    }

    const nextErrors = validateFormValues(formValues);
    setFormErrors(nextErrors);

    if (hasValidationErrors(nextErrors)) {
      // Under the fields only: the banner is for a failed save.
      setBannerMessage(null);
      scrollToError(firstInvalidFieldId(nextErrors, formValues));
      return;
    }

    setBannerMessage(null);
    createMutation.mutate();
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    submitForm();
  };

  const inspectionTypeName = textValue(
    createInitQuery.data?.inspectionTypeDescription,
  );
  const isOptionsLoading =
    inspectionTypesQuery.isPending || siteTypesQuery.isPending;
  const isOptionsError = inspectionTypesQuery.isError || siteTypesQuery.isError;
  const isInitializingStageTwo =
    createInitQuery.fetchStatus === "fetching" && !formValues;
  const isStageTwoLoaded = Boolean(createInitQuery.data && formValues);
  const isSubmitting = createMutation.isPending;

  const breadCrumbs = [
    { name: "Scale Sites", path: "/scale-sites" },
    ...(hasValidScaleSiteId
      ? [{ name: `Scale Site ${normalizedScaleSiteIdNmbr}`, path: returnToScaleSitePath }]
      : []),
  ];

  /** The page before the form can show: the title over a skeleton or a load error. */
  const renderShell = (content: ReactNode) => (
    <Grid fullWidth className="default-grid scale-site-inspection-edit scale-site-inspection-create">
      <PageTitle title="Site Inspection - Create" breadCrumbs={breadCrumbs} />
      <Column lg={16} md={8} sm={4}>
        {content}
      </Column>
    </Grid>
  );

  if (!hasValidScaleSiteId) {
    return renderShell(
      <InlineNotification
        kind="error"
        lowContrast
        hideCloseButton
        title="Inspection create not available"
        subtitle="A valid scale site number was not provided in the route."
      />,
    );
  }

  if (isOptionsLoading) {
    return renderShell(<SkeletonText paragraph lineCount={10} />);
  }

  if (isOptionsError) {
    return renderShell(
      <InlineNotification
        kind="error"
        lowContrast
        hideCloseButton
        title="Could not load create options"
        subtitle={optionsErrorMessage(
          inspectionTypesQuery.error,
          siteTypesQuery.error,
        )}
      />,
    );
  }

  const stageTwoValues = createInitQuery.data ? formValues : null;

  return (
    // Laid out as nr-cbr's New Inspection: the title with the step's actions beside it, the form's
    // sections as cards on a grey pane, grey inputs on the white cards.
    <Grid fullWidth className="default-grid scale-site-inspection-edit scale-site-inspection-create">
      <PageTitle
        title={createPageTitle(inspectionTypeName)}
        breadCrumbs={breadCrumbs}
      >
        <CreateTitleActions
          isStageTwoLoaded={isStageTwoLoaded}
          isInitializingStageTwo={isInitializingStageTwo}
          isSubmitting={isSubmitting}
          onCancel={handleCancel}
          onNext={handleStageOneNext}
          onSave={submitForm}
        />
      </PageTitle>
      <Column lg={16} md={8} sm={4}>
        {stageTwoValues ? (
          <StageTwoForm
            createInit={createInitQuery.data}
            scaleSiteIdNmbr={normalizedScaleSiteIdNmbr}
            formValues={stageTwoValues}
            formErrors={formErrors}
            bannerMessage={bannerMessage}
            recipientOptions={recipientOptions}
            isSubmitting={isSubmitting}
            onSubmit={handleSubmit}
            onRootFieldChange={handleRootFieldChange}
            onQuestionFieldChange={handleQuestionFieldChange}
          />
        ) : (
          <StageOneForm
            createInitError={
              createInitQuery.isError ? createInitQuery.error : null
            }
            stageOneValues={stageOneValues}
            stageOneErrors={stageOneErrors}
            inspectionTypeOptions={inspectionTypeOptions}
            inspectionTypesReady={inspectionTypesQuery.isSuccess}
            siteTypeOptions={siteTypeOptions}
            isInitializingStageTwo={isInitializingStageTwo}
            isAutomatedInspection={isAutomatedInspection}
            onInspectionTypeChange={handleInspectionTypeChange}
            onSiteTypesChange={handleSiteTypesChange}
          />
        )}
      </Column>
    </Grid>
  );
};

export default ScaleSiteInspectionCreatePage;
