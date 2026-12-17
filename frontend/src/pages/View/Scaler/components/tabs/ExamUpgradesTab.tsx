import { Edit as EditIcon, Education, TrashCan } from '@carbon/icons-react';
import {
  Button as CarbonButton,
  InlineNotification,
  Select,
  SelectItem,
  SkeletonText,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@carbon/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ChangeEvent, type Dispatch, type FC, type SetStateAction, useMemo, useState } from 'react';

import PermissionGate from '@/components/PermissionGate';
import { PERMISSIONS } from '@/context/auth/permissions';
import Button from '@/components/core/Button';
import DateInput from '@/components/core/DateInput';
import FormSelect from '@/components/core/FormSelect';
import Dialog, { DialogActions } from '@/components/core/Dialog';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import RecordCard from '@/components/core/RecordCard';
import SortableTableHeader from '@/components/core/SortableTableHeader';
import type { SortDirectionType } from '@/components/Form/TableResource/types';
import { useAuth } from '@/context/auth/useAuth';
import { holdFocus, useFieldErrors } from '@/hooks/useFieldErrors';
import { useSortableTable } from '@/hooks/useSortableTable';
import { asText } from '@/pages/View/Scaler/utils';
import API from '@/services/APIs';
import { extractApiError, extractFieldErrors } from '@/utils/extractApiError';
import { requiredLabel } from '@/utils/requiredLabel';
import { scrollToError } from '@/utils/scrollToError';
import { selectFieldError } from '@/utils/selectOptions';

import type { ScalerExamDetail } from '@/services/scalerExams.types';

interface Props {
  isActive: boolean;
  scalerLicenceNo: string;
}

type EditorMode = 'create' | 'edit';

interface ExamFormValues {
  scalerTrainingTypeId: string;
  completionDate: string;
}

const CLASS_CODE_FILTER_ALL = '';
/** Legacy `errors.db.uk.custom` for an exam the scaler already has; the server refuses it with the same text. */
const EXAM_ALREADY_EXISTS = 'Exam / Upgrade already exists.';

type ExamFormErrors = Partial<Record<keyof ExamFormValues, string>>;

const createEmptyFormValues = (): ExamFormValues => ({
  scalerTrainingTypeId: '',
  completionDate: '',
});

type ExamsListBodyProps = {
  loading: boolean;
  loadError: string | null;
  classCodeFilter: string;
  onClassCodeFilterChange: (value: string) => void;
  classCodeDescriptions: Map<string, string>;
  isLovLoading: boolean;
  /** The filter leaves at least one exam to show. */
  hasExams: boolean;
  sortedRows: ScalerExamDetail[];
  sortKey: string | null;
  sortDirection: SortDirectionType;
  onSortChange: (key: string) => void;
  typeLabel: (exam: ScalerExamDetail) => string;
  classCodeLabel: (exam: ScalerExamDetail) => string;
  onEdit: (exam: ScalerExamDetail) => void;
  onDelete: (exam: ScalerExamDetail) => void;
};

/** The card's list: the class filter, then a skeleton while loading, the empty sentence or the table. */
const ExamsListBody: FC<ExamsListBodyProps> = ({
  loading,
  loadError,
  classCodeFilter,
  onClassCodeFilterChange,
  classCodeDescriptions,
  isLovLoading,
  hasExams,
  sortedRows,
  sortKey,
  sortDirection,
  onSortChange,
  typeLabel,
  classCodeLabel,
  onEdit,
  onDelete,
}) => {
  if (loading) {
    return <SkeletonText paragraph lineCount={6} />;
  }
  return (
    <>
      {loadError ? null : (
        <div className="record-card__toolbar">
          <Select
            id="exam-class-code-filter"
            labelText="Filter"
            size="sm"
            value={classCodeFilter}
            onChange={(event: ChangeEvent<HTMLSelectElement>) =>
              onClassCodeFilterChange(event.target.value)
            }
            disabled={isLovLoading}
          >
            <SelectItem value={CLASS_CODE_FILTER_ALL} text="All" />
            {[...classCodeDescriptions.entries()].map(
              ([code, description]) => (
                <SelectItem key={code} value={code} text={description} />
              ),
            )}
          </Select>
        </div>
      )}

      {hasExams ? (
        <div className="record-card__table-scroll">
          <Table size="md" useZebraStyles aria-label="Exams / upgrades">
            <TableHead>
              <TableRow>
                <SortableTableHeader
                  label="Type"
                  sortKeyName="scalerTrainingTypeId"
                  activeSortKey={sortKey}
                  sortDirection={sortDirection}
                  onSort={onSortChange}
                />
                <SortableTableHeader
                  label="Description"
                  sortKeyName="scalerTrainingClassCode"
                  activeSortKey={sortKey}
                  sortDirection={sortDirection}
                  onSort={onSortChange}
                />
                <SortableTableHeader
                  label="Completion Date"
                  sortKeyName="completionDate"
                  activeSortKey={sortKey}
                  sortDirection={sortDirection}
                  onSort={onSortChange}
                />
                <TableHeader>Actions</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {sortedRows.map((exam) => (
                <TableRow
                  key={String(
                    exam.scalerTrainingTypeId ??
                      `${exam.scalerTrainingClassCode}`,
                  )}
                >
                  <TableCell>{typeLabel(exam)}</TableCell>
                  <TableCell>{classCodeLabel(exam)}</TableCell>
                  <TableCell className="record-card__nowrap">
                    {asText(exam.completionDate)}
                  </TableCell>
                  <TableCell className="record-card__nowrap">
                    <div className="record-card__row-actions">
                      <PermissionGate
                        permission={PERMISSIONS.SCALER_EXAM_UPDATE}
                      >
                        <Button
                          kind="ghost"
                          size="sm"
                          type="button"
                          renderIcon={EditIcon}
                          onClick={() => onEdit(exam)}
                          disabled={isLovLoading}
                        >
                          Edit
                        </Button>
                      </PermissionGate>
                      <PermissionGate
                        permission={PERMISSIONS.SCALER_EXAM_DELETE}
                      >
                        <Button
                          kind="danger--ghost"
                          size="sm"
                          type="button"
                          renderIcon={TrashCan}
                          onClick={() => onDelete(exam)}
                        >
                          Delete
                        </Button>
                      </PermissionGate>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <p className="record-card__empty">
          No exams / upgrades found for this scaler.
        </p>
      )}
    </>
  );
};

type ExamEditorDialogProps = {
  editorMode: EditorMode;
  editorError: string | null;
  formValues: ExamFormValues;
  setFormValues: Dispatch<SetStateAction<ExamFormValues>>;
  typeDescriptions: Map<string, string>;
  trainingTypeOptions: { value: string; text: string }[];
  trainingTypesReady: boolean;
  typeError: string | null;
  /** The type was changed: a server refusal of the old one no longer applies. */
  onTypeChange: () => void;
  /** The type was left: its error, if any, shows from now on. */
  onTypeBlur: () => void;
  isLovLoading: boolean;
  isMutating: boolean;
  saveLabel: string;
  onClose: () => void;
  onSave: () => void;
};

/** Add / Edit Exam / Upgrade: the type (a value once the record exists) and its completion date. */
const ExamEditorDialog: FC<ExamEditorDialogProps> = ({
  editorMode,
  editorError,
  formValues,
  setFormValues,
  typeDescriptions,
  trainingTypeOptions,
  trainingTypesReady,
  typeError,
  onTypeChange,
  onTypeBlur,
  isLovLoading,
  isMutating,
  saveLabel,
  onClose,
  onSave,
}) => (
  <Dialog
    open
    onRequestClose={onClose}
    heading={editorMode === 'create' ? 'Add Exam / Upgrade' : 'Edit Exam / Upgrade'}
    variant="form"
    data-testid="scaler-exam-dialog"
  >
    {editorError ? (
      <InlineNotification
        kind="error"
        lowContrast
        title="Could not save exam / upgrade."
        subtitle={editorError}
        className="view-scaler__notification"
      />
    ) : null}

    <div className="scs-dialog__fields">
      {/* The type is the record's key: fixed once it exists, so the edit shows it as a value. */}
      {editorMode === 'edit' ? (
        <ReadOnlyField
          label="Exam / Upgrade"
          valueId="exam-training-type"
          value={typeDescriptions.get(formValues.scalerTrainingTypeId) ?? formValues.scalerTrainingTypeId}
        />
      ) : (
        // React's onBlur bubbles: the wrapper reports leaving the select.
        <div onBlur={onTypeBlur}>
          <FormSelect
            id="exam-training-type"
            labelText={requiredLabel('Exam / Upgrade', 'scs__required')}
            value={formValues.scalerTrainingTypeId}
            options={trainingTypeOptions}
            optionsReady={trainingTypesReady}
            onChange={(value) => {
              onTypeChange();
              setFormValues((previous) => ({
                ...previous,
                scalerTrainingTypeId: value,
              }));
            }}
            invalid={Boolean(typeError)}
            invalidText={typeError ?? undefined}
            disabled={isLovLoading}
          />
        </div>
      )}
      <DateInput
        id="exam-completion-date"
        labelText="Completed By"
        hideLabel={false}
        value={formValues.completionDate}
        onChange={(value) =>
          setFormValues((previous) => ({
            ...previous,
            completionDate: value,
          }))
        }
      />
    </div>

    <DialogActions>
      <CarbonButton
        kind="tertiary"
        size="md"
        type="button"
        onMouseDown={holdFocus}
        onClick={onClose}
        disabled={isMutating}
      >
        Cancel
      </CarbonButton>
      <CarbonButton
        kind="primary"
        size="md"
        type="button"
        onMouseDown={holdFocus}
        onClick={onSave}
        disabled={isMutating || isLovLoading}
      >
        {saveLabel}
      </CarbonButton>
    </DialogActions>
  </Dialog>
);

const ExamUpgradesTab: FC<Props> = ({ isActive, scalerLicenceNo }) => {
  const { userToken } = useAuth();
  const queryClient = useQueryClient();

  const [editorMode, setEditorMode] = useState<EditorMode>('create');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<ScalerExamDetail | null>(null);
  const [formValues, setFormValues] = useState<ExamFormValues>(
    createEmptyFormValues(),
  );
  const [editorError, setEditorError] = useState<string | null>(null);
  // What the last save was refused for; the type's own rule is worked out from the values on every
  // render and shown as nr-cbr shows it (useFieldErrors).
  const [serverErrors, setServerErrors] = useState<ExamFormErrors>({});
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [deleteCandidate, setDeleteCandidate] =
    useState<ScalerExamDetail | null>(null);
  const [classCodeFilter, setClassCodeFilter] = useState<string>(
    CLASS_CODE_FILTER_ALL,
  );

  const examsQuery = useQuery({
    queryKey: ['scaler-exams', scalerLicenceNo],
    queryFn: async () => {
      const token = await userToken();
      return API.scalerExams.getScalerExams(scalerLicenceNo, token);
    },
    enabled: isActive && Boolean(scalerLicenceNo),
  });

  const trainingTypeLovQuery = useQuery({
    queryKey: ['lov', 'scaler-training-type-lov'],
    queryFn: async () => {
      const token = await userToken();
      return API.lov.getScalerTrainingTypeLov(token);
    },
    enabled: isActive,
    staleTime: 5 * 60 * 1000,
  });

  const classCodeLovQuery = useQuery({
    queryKey: ['lov', 'static-lov', 'SCALER_TRAINING_CLASS_CODE'],
    queryFn: async () => {
      const token = await userToken();
      return API.lov.getStaticLov(
        { tableKey: 'SCALER_TRAINING_CLASS_CODE' },
        token,
      );
    },
    enabled: isActive,
    staleTime: 5 * 60 * 1000,
  });

  const trainingTypes = useMemo(
    () => (trainingTypeLovQuery.data ?? []).filter((item) => item.code),
    [trainingTypeLovQuery.data],
  );

  const trainingTypeOptions = useMemo(
    () =>
      trainingTypes.map((item) => ({
        value: String(item.code),
        text: String(item.description ?? item.code),
      })),
    [trainingTypes],
  );

  const typeDescriptions = useMemo(
    () =>
      new Map(
        trainingTypes.map((item) => [
          String(item.code),
          String(item.description ?? item.code),
        ]),
      ),
    [trainingTypes],
  );

  const classCodeDescriptions = useMemo(
    () =>
      new Map(
        (classCodeLovQuery.data ?? [])
          .filter((item) => item.code)
          .map((item) => [
            String(item.code),
            String(item.description ?? item.code),
          ]),
      ),
    [classCodeLovQuery.data],
  );

  const exams: ScalerExamDetail[] = useMemo(
    () => examsQuery.data ?? [],
    [examsQuery.data],
  );
  const filteredExams = useMemo(
    () =>
      classCodeFilter === CLASS_CODE_FILTER_ALL
        ? exams
        : exams.filter(
            (exam) => (exam.scalerTrainingClassCode ?? '') === classCodeFilter,
          ),
    [exams, classCodeFilter],
  );

  const { sortedRows, sortKey, sortDirection, onSortChange } =
    useSortableTable(filteredExams);

  const isLovLoading =
    trainingTypeLovQuery.isLoading || classCodeLovQuery.isLoading;

  // The type is the row's key and cannot change on edit, so only a new exam must pick a current one.
  const typeOptionsToCheck =
    editorMode === 'create' && trainingTypeLovQuery.isSuccess ? trainingTypeOptions : undefined;
  // Legacy refused an exam the scaler already has ("Exam / Upgrade already exists."); so does the server.
  const alreadyHeld =
    editorMode === 'create' &&
    exams.some((exam) => exam.scalerTrainingTypeId === formValues.scalerTrainingTypeId);
  const validationErrors = useMemo<ExamFormErrors>(
    () => ({
      scalerTrainingTypeId:
        selectFieldError(formValues.scalerTrainingTypeId, typeOptionsToCheck, {
          label: 'Exam / Upgrade',
          noun: 'exam / upgrade',
        }) ?? (alreadyHeld ? EXAM_ALREADY_EXISTS : undefined),
    }),
    [formValues.scalerTrainingTypeId, typeOptionsToCheck, alreadyHeld],
  );
  const { shown, leave, change, submit, reset: resetFieldErrors } = useFieldErrors<keyof ExamFormValues>(
    validationErrors,
    serverErrors,
  );
  const typeError = shown.scalerTrainingTypeId ?? null;

  const loading = examsQuery.isLoading && !examsQuery.data;
  const loadError =
    examsQuery.error?.message ||
    trainingTypeLovQuery.error?.message ||
    classCodeLovQuery.error?.message ||
    null;

  const createMutation = useMutation({
    mutationFn: async () => {
      const token = await userToken();
      return API.scalerExams.createScalerExam(
        scalerLicenceNo,
        buildPayload(),
        token,
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['scaler-exams', scalerLicenceNo],
      });
      closeEditor();
    },
    onError: (error: unknown) => {
      const fieldError = extractFieldErrors(error).find(
        (fe) => fe.field === 'scalerTrainingTypeId',
      )?.message;
      // A type error from the API goes under its field, without a banner.
      setServerErrors(fieldError ? { scalerTrainingTypeId: fieldError } : {});
      setEditorError(
        fieldError ? null : extractApiError(error, 'Could not create exam / upgrade.'),
      );
      if (fieldError) {
        scrollToError();
      }
    },
  });

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!editingExam?.scalerTrainingTypeId) {
        throw new Error('No exam / upgrade selected for update.');
      }
      const token = await userToken();
      return API.scalerExams.updateScalerExam(
        scalerLicenceNo,
        editingExam.scalerTrainingTypeId,
        buildPayload(),
        token,
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['scaler-exams', scalerLicenceNo],
      });
      closeEditor();
    },
    onError: (error: unknown) => {
      const fieldError = extractFieldErrors(error).find(
        (fe) => fe.field === 'scalerTrainingTypeId',
      )?.message;
      // The type is a value, not an input, while editing, so a type error from the API is the banner.
      setEditorError(fieldError ?? extractApiError(error, 'Could not update exam / upgrade.'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!deleteCandidate?.scalerTrainingTypeId) {
        throw new Error('No exam / upgrade selected for delete.');
      }
      const token = await userToken();
      await API.scalerExams.deleteScalerExam(
        scalerLicenceNo,
        deleteCandidate.scalerTrainingTypeId,
        token,
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['scaler-exams', scalerLicenceNo],
      });
      setDeleteCandidate(null);
      setBannerError(null);
    },
    onError: (error: unknown) => {
      setBannerError(
        extractApiError(error, 'Could not delete exam / upgrade.'),
      );
      setDeleteCandidate(null);
    },
  });

  const isMutating = createMutation.isPending || updateMutation.isPending;
  let saveLabel = editorMode === 'create' ? 'Add' : 'Save';
  if (isMutating) {
    saveLabel = 'Saving…';
  }

  function buildPayload() {
    return {
      scalerTrainingTypeId: formValues.scalerTrainingTypeId,
      completionDate:
        formValues.completionDate.trim() === ''
          ? null
          : formValues.completionDate,
    };
  }

  const openCreateEditor = () => {
    setEditorMode('create');
    setEditingExam(null);
    setFormValues(createEmptyFormValues());
    setEditorError(null);
    setServerErrors({});
    resetFieldErrors();
    setEditorOpen(true);
  };

  const openEditEditor = (exam: ScalerExamDetail) => {
    setEditorMode('edit');
    setEditingExam(exam);
    setFormValues({
      scalerTrainingTypeId: exam.scalerTrainingTypeId ?? '',
      completionDate: exam.completionDate ?? '',
    });
    setEditorError(null);
    setServerErrors({});
    resetFieldErrors();
    setEditorOpen(true);
  };

  const closeEditor = () => {
    setEditorOpen(false);
    setEditingExam(null);
    setFormValues(createEmptyFormValues());
    setEditorError(null);
  };

  const handleSave = () => {
    if (!submit()) {
      // Client-side validation: the error shows under its field, no banner.
      setEditorError(null);
      scrollToError();
      return;
    }
    setEditorError(null);
    if (editorMode === 'create') {
      createMutation.mutate();
      return;
    }
    updateMutation.mutate();
  };

  const typeLabel = (exam: ScalerExamDetail) => {
    const code = exam.scalerTrainingTypeId ?? '';
    return typeDescriptions.get(code) ?? asText(code);
  };

  const classCodeLabel = (exam: ScalerExamDetail) => {
    const code = exam.scalerTrainingClassCode ?? '';
    return classCodeDescriptions.get(code) ?? asText(code);
  };

  // In the card's header, as nr-cbr's "Add …" buttons.
  const addAction = (
    <PermissionGate permission={PERMISSIONS.SCALER_EXAM_CREATE}>
      <Button
        kind="tertiary"
        size="sm"
        type="button"
        onClick={openCreateEditor}
        disabled={Boolean(loadError) || isLovLoading}
      >
        Add Exam / Upgrade
      </Button>
    </PermissionGate>
  );

  return (
    <div className="scs__tab-view__panel">
      <RecordCard
        title="Exams / Upgrades"
        icon={Education}
        testId="scaler-section-exams"
        action={addAction}
      >
        {loadError ? (
          <InlineNotification
            kind="error"
            lowContrast
            title="Exams / upgrades unavailable."
            subtitle={loadError}
            className="view-scaler__notification"
          />
        ) : null}

        {bannerError ? (
          <InlineNotification
            kind="error"
            lowContrast
            title="Exams / upgrades action failed."
            subtitle={bannerError}
            className="view-scaler__notification"
          />
        ) : null}

        <ExamsListBody
          loading={loading}
          loadError={loadError}
          classCodeFilter={classCodeFilter}
          onClassCodeFilterChange={setClassCodeFilter}
          classCodeDescriptions={classCodeDescriptions}
          isLovLoading={isLovLoading}
          hasExams={filteredExams.length > 0}
          sortedRows={sortedRows}
          sortKey={sortKey}
          sortDirection={sortDirection}
          onSortChange={onSortChange}
          typeLabel={typeLabel}
          classCodeLabel={classCodeLabel}
          onEdit={openEditEditor}
          onDelete={setDeleteCandidate}
        />
      </RecordCard>

      {editorOpen ? (
        <ExamEditorDialog
          editorMode={editorMode}
          editorError={editorError}
          formValues={formValues}
          setFormValues={setFormValues}
          typeDescriptions={typeDescriptions}
          trainingTypeOptions={trainingTypeOptions}
          trainingTypesReady={trainingTypeLovQuery.isSuccess}
          typeError={typeError}
          onTypeChange={() => change('scalerTrainingTypeId')}
          onTypeBlur={() => leave('scalerTrainingTypeId')}
          isLovLoading={isLovLoading}
          isMutating={isMutating}
          saveLabel={saveLabel}
          onClose={closeEditor}
          onSave={handleSave}
        />
      ) : null}

      {deleteCandidate ? (
        <Dialog
          open
          onRequestClose={() => setDeleteCandidate(null)}
          heading="Delete Exam / Upgrade"
          variant="confirm"
          data-testid="scaler-exam-delete-dialog"
        >
          <p className="scs-dialog__message">Are you sure you want to delete this record?</p>
          <DialogActions>
            <CarbonButton kind="tertiary" size="md" type="button" onClick={() => setDeleteCandidate(null)}>
              Cancel
            </CarbonButton>
            <CarbonButton
              kind="danger"
              size="md"
              type="button"
              onClick={() => deleteMutation.mutate()}
              disabled={deleteMutation.isPending}
            >
              Delete
            </CarbonButton>
          </DialogActions>
        </Dialog>
      ) : null}
    </div>
  );
};

export default ExamUpgradesTab;
