import { Calendar, Edit as EditIcon, TrashCan } from '@carbon/icons-react';
import {
  Button as CarbonButton,
  InlineNotification,
  SkeletonText,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@carbon/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FC, type ReactNode, useMemo, useState } from 'react';

import PermissionGate from '@/components/PermissionGate';
import { PERMISSIONS } from '@/context/auth/permissions';
import Button from '@/components/core/Button';
import Dialog, { DialogActions } from '@/components/core/Dialog';
import RecordCard from '@/components/core/RecordCard';
import SortableTableHeader from '@/components/core/SortableTableHeader';
import { useAuth } from '@/context/auth/useAuth';
import { useCurrentDistricts } from '@/hooks/useCurrentDistricts';
import { holdFocus, useFieldErrors } from '@/hooks/useFieldErrors';
import { useSortableTable, type UseSortableTableResult } from '@/hooks/useSortableTable';
import { asText, ynToDisplay } from '@/pages/View/Scaler/utils';
import API from '@/services/APIs';
import type { StaticLov } from '@/services/lov.service';
import type { ScalerAppointmentDetail } from '@/services/scalerAppointments.types';
import { extractApiError, extractFieldErrors } from '@/utils/extractApiError';
import { scrollToError } from '@/utils/scrollToError';

import ScalerAppointmentForm from '../appointments/ScalerAppointmentForm';
import { APPOINTMENT_TYPE_LOV, GRADING_CODE_APPOINTMENT_TYPE_LOV, lovQueryKey } from '@/utils/lovCache';
import {
  buildAppointmentOptions,
  buildCreateRequest,
  buildUpdateRequest,
  createEmptyAppointmentFormValues,
  resolveAppointmentSelection,
  toAppointmentFormValues,
  validateAppointmentForm,
  type AppointmentFormErrors,
  type AppointmentFormMode,
  type AppointmentOption,
  type ScalerAppointmentFormValues,
} from '../appointments/appointmentFormUtils';

/** The server's fieldErrors[].field → the form input that shows it. */
const SERVER_FIELD_TO_FORM: Record<string, keyof ScalerAppointmentFormValues> = {
  orgUnitNo: 'orgUnitNo',
  scalerAppointmentType: 'appointmentCode',
  scaleGradingSystemCode: 'appointmentCode',
  provinceWideInd: 'provinceWideInd',
  issuedDate: 'issuedDate',
  expiryDate: 'expiryDate',
};

/** Server field errors split into those a form input shows and the rest (for the dialog's banner). */
const splitServerFieldErrors = (error: unknown) => {
  const fieldErrors: AppointmentFormErrors = {};
  const unmapped: string[] = [];
  extractFieldErrors(error).forEach(({ field, message }) => {
    const key = SERVER_FIELD_TO_FORM[field];
    if (key) {
      fieldErrors[key] = message;
    } else {
      unmapped.push(message);
    }
  });
  return { fieldErrors, unmapped };
};

/** The first non-empty load error among the tab's queries, else null. */
const firstErrorMessage = (queries: ReadonlyArray<{ error: Error | null }>): string | null =>
  queries.map((query) => query.error?.message).find(Boolean) ?? null;

const APPOINTMENT_COLUMNS: ReadonlyArray<{ label: string; key: keyof ScalerAppointmentDetail }> = [
  { label: 'Appointment Type', key: 'scalerAppointmentType' },
  { label: 'Grading System', key: 'scaleGradingSystemCode' },
  { label: 'Reg / Dist', key: 'orgUnitNo' },
  { label: 'Province Wide?', key: 'provinceWideInd' },
  { label: 'Effective Date', key: 'issuedDate' },
  { label: 'Expiry Date', key: 'expiryDate' },
  { label: 'Cancellation Date', key: 'cancellationDate' },
  { label: 'Cancellation Reason', key: 'cancellationReasonTxt' },
];

type AppointmentLabel = (appointment: ScalerAppointmentDetail) => string;

interface AppointmentsCardBodyProps {
  loading: boolean;
  rows: ScalerAppointmentDetail[];
  sort: Pick<UseSortableTableResult<ScalerAppointmentDetail>, 'sortKey' | 'sortDirection' | 'onSortChange'>;
  labels: { appointmentType: AppointmentLabel; gradingSystem: AppointmentLabel; district: AppointmentLabel };
  editDisabled: boolean;
  onEdit: (appointment: ScalerAppointmentDetail) => void;
  onDelete: (appointment: ScalerAppointmentDetail) => void;
}

/** The card's list: a skeleton while it loads, a sentence when empty, else the sortable table. */
const AppointmentsCardBody: FC<AppointmentsCardBodyProps> = ({
  loading,
  rows,
  sort,
  labels,
  editDisabled,
  onEdit,
  onDelete,
}) => {
  if (loading) {
    return <SkeletonText paragraph lineCount={6} />;
  }
  if (rows.length === 0) {
    return <p className="record-card__empty">No appointments found for this scaler.</p>;
  }
  return (
    <div className="record-card__table-scroll">
      <Table size="md" useZebraStyles aria-label="Appointments">
        <TableHead>
          <TableRow>
            {APPOINTMENT_COLUMNS.map(({ label, key }) => (
              <SortableTableHeader
                key={key}
                label={label}
                sortKeyName={key}
                activeSortKey={sort.sortKey}
                sortDirection={sort.sortDirection}
                onSort={sort.onSortChange}
              />
            ))}
            <TableHeader>Actions</TableHeader>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((appointment: ScalerAppointmentDetail) => {
            const appointmentId =
              appointment.scalerLicenceAttributeId ?? `${appointment.scalerLicenceNo}-${appointment.issuedDate}`;
            return (
              <TableRow key={String(appointmentId)}>
                <TableCell>{labels.appointmentType(appointment)}</TableCell>
                <TableCell>{labels.gradingSystem(appointment)}</TableCell>
                <TableCell>{labels.district(appointment)}</TableCell>
                <TableCell>{ynToDisplay(appointment.provinceWideInd)}</TableCell>
                <TableCell className="record-card__nowrap">{asText(appointment.issuedDate)}</TableCell>
                <TableCell className="record-card__nowrap">{asText(appointment.expiryDate)}</TableCell>
                <TableCell className="record-card__nowrap">{asText(appointment.cancellationDate)}</TableCell>
                <TableCell>{asText(appointment.cancellationReasonTxt)}</TableCell>
                <TableCell className="record-card__nowrap">
                  <div className="record-card__row-actions">
                    <PermissionGate permission={PERMISSIONS.SCALER_APPOINTMENT_UPDATE}>
                      <Button
                        kind="ghost"
                        size="sm"
                        type="button"
                        renderIcon={EditIcon}
                        onClick={() => onEdit(appointment)}
                        disabled={editDisabled}
                      >
                        Edit
                      </Button>
                    </PermissionGate>
                    <PermissionGate permission={PERMISSIONS.SCALER_APPOINTMENT_DELETE}>
                      <Button
                        kind="danger--ghost"
                        size="sm"
                        type="button"
                        renderIcon={TrashCan}
                        onClick={() => onDelete(appointment)}
                      >
                        Delete
                      </Button>
                    </PermissionGate>
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
};

interface AppointmentEditorDialogProps {
  mode: AppointmentFormMode;
  editorError: string | null;
  isSubmitting: boolean;
  saveDisabled: boolean;
  onClose: () => void;
  onSave: () => void;
  /** The appointment form. */
  children: ReactNode;
}

const saveButtonLabel = (mode: AppointmentFormMode, isSubmitting: boolean): string => {
  if (isSubmitting) {
    return 'Saving…';
  }
  return mode === 'create' ? 'Add' : 'Save';
};

/** The Add / Edit Appointment dialog around the form, with its save error and actions. */
const AppointmentEditorDialog: FC<AppointmentEditorDialogProps> = ({
  mode,
  editorError,
  isSubmitting,
  saveDisabled,
  onClose,
  onSave,
  children,
}) => (
  <Dialog
    open
    onRequestClose={onClose}
    heading={mode === 'create' ? 'Add Appointment' : 'Edit Appointment'}
    variant="form"
    data-testid="scaler-appointment-dialog"
  >
    {editorError ? (
      <InlineNotification
        kind="error"
        lowContrast
        title="Could not save appointment."
        subtitle={editorError}
        className="view-scaler__notification"
      />
    ) : null}

    {children}

    <DialogActions>
      <CarbonButton
        kind="tertiary"
        size="md"
        type="button"
        onMouseDown={holdFocus}
        onClick={onClose}
        disabled={isSubmitting}
      >
        Cancel
      </CarbonButton>
      <CarbonButton
        kind="primary"
        size="md"
        type="button"
        onMouseDown={holdFocus}
        onClick={onSave}
        disabled={saveDisabled}
      >
        {saveButtonLabel(mode, isSubmitting)}
      </CarbonButton>
    </DialogActions>
  </Dialog>
);

interface Props {
  isActive: boolean;
  scalerLicenceNo: string;
}

const AppointmentsTab: FC<Props> = ({ isActive, scalerLicenceNo }) => {
  const { userToken } = useAuth();
  const queryClient = useQueryClient();

  const [editorMode, setEditorMode] = useState<AppointmentFormMode>('create');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingAppointment, setEditingAppointment] = useState<ScalerAppointmentDetail | null>(null);
  const [formValues, setFormValues] = useState<ScalerAppointmentFormValues>(createEmptyAppointmentFormValues());
  // What the last save was refused for, per field; the form's own rules are worked out from the values
  // on every render and shown as nr-cbr shows them (useFieldErrors).
  const [serverErrors, setServerErrors] = useState<AppointmentFormErrors>({});
  const [editorError, setEditorError] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<ScalerAppointmentDetail | null>(null);

  const appointmentsQuery = useQuery({
    queryKey: ['scaler-appointments', scalerLicenceNo],
    queryFn: async () => {
      const token = await userToken();
      return API.scalerAppointments.getScalerAppointments(scalerLicenceNo, token);
    },
    enabled: isActive && Boolean(scalerLicenceNo),
  });

  const appointmentLovQuery = useQuery({
    queryKey: lovQueryKey(GRADING_CODE_APPOINTMENT_TYPE_LOV),
    queryFn: async () => {
      const token = await userToken();
      return API.lov.getGradingCodeAppointmentTypeLov(token);
    },
    enabled: isActive,
    staleTime: 5 * 60 * 1000,
  });

  const appointmentTypeLovQuery = useQuery({
    queryKey: lovQueryKey(APPOINTMENT_TYPE_LOV),
    queryFn: async () => {
      const token = await userToken();
      return API.lov.getAppointmentTypeLov(undefined, token);
    },
    enabled: isActive,
    staleTime: 5 * 60 * 1000,
  });

  const gradingSystemLovQuery = useQuery({
    queryKey: ['lov', 'static-lov', 'SCALE_GRADING_SYSTEM_CODE'],
    queryFn: async () => {
      const token = await userToken();
      return API.lov.getStaticLov({ tableKey: 'SCALE_GRADING_SYSTEM_CODE' }, token);
    },
    enabled: isActive,
    staleTime: 5 * 60 * 1000,
  });

  const districtLovQuery = useQuery({
    queryKey: ['lov', 'region-district-lov'],
    queryFn: async () => {
      const token = await userToken();
      return API.lov.getRegionDistrictLov(undefined, token);
    },
    enabled: isActive,
    staleTime: 5 * 60 * 1000,
  });

  const currentDistricts = useCurrentDistricts({ enabled: isActive });

  const appointmentOptions = useMemo<AppointmentOption[]>(
    () => buildAppointmentOptions(appointmentLovQuery.data ?? []),
    [appointmentLovQuery.data],
  );

  const appointmentTypeDescriptions = useMemo(() => {
    return new Map(
      (appointmentTypeLovQuery.data ?? [])
        .filter((item) => item.code)
        .map((item) => [String(item.code), String(item.description ?? item.code)]),
    );
  }, [appointmentTypeLovQuery.data]);

  const gradingSystemDescriptions = useMemo(() => {
    return new Map(
      (gradingSystemLovQuery.data ?? [])
        .filter((item: StaticLov) => item.code)
        .map((item: StaticLov) => [String(item.code), String(item.description ?? item.code)]),
    );
  }, [gradingSystemLovQuery.data]);

  const districtDescriptions = useMemo(() => {
    return new Map(
      (districtLovQuery.data ?? [])
        .filter((item) => item.code)
        .map((item) => [String(item.code).trim().toUpperCase(), String(item.description ?? item.code)]),
    );
  }, [districtLovQuery.data]);

  const createMutation = useMutation({
    mutationFn: async () => {
      const token = await userToken();
      return API.scalerAppointments.createScalerAppointment(
        scalerLicenceNo,
        buildCreateRequest(formValues, appointmentOptions),
        token,
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['scaler-appointments', scalerLicenceNo] });
      closeEditor();
    },
    onError: (error: unknown) => handleSaveError(error, 'Could not create appointment.'),
  });

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!editingAppointment?.scalerLicenceAttributeId) {
        throw new Error('No appointment selected for update.');
      }
      const token = await userToken();
      return API.scalerAppointments.updateScalerAppointment(
        scalerLicenceNo,
        editingAppointment.scalerLicenceAttributeId,
        buildUpdateRequest(formValues, appointmentOptions),
        token,
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['scaler-appointments', scalerLicenceNo] });
      closeEditor();
    },
    onError: (error: unknown) => handleSaveError(error, 'Could not update appointment.'),
  });

  function handleSaveError(error: unknown, fallback: string) {
    const { fieldErrors, unmapped } = splitServerFieldErrors(error);
    const mapped = Object.keys(fieldErrors).length > 0;
    if (mapped) {
      // Placed under their fields: no banner for these.
      scrollToError();
    }
    setServerErrors(fieldErrors);
    if (unmapped.length > 0) {
      setEditorError(unmapped.join(' '));
    } else {
      setEditorError(mapped ? null : extractApiError(error, fallback));
    }
  }

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!deleteCandidate?.scalerLicenceAttributeId) {
        throw new Error('No appointment selected for delete.');
      }
      const token = await userToken();
      await API.scalerAppointments.deleteScalerAppointment(
        scalerLicenceNo,
        deleteCandidate.scalerLicenceAttributeId,
        token,
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['scaler-appointments', scalerLicenceNo] });
      setDeleteCandidate(null);
      setBannerError(null);
    },
    onError: (error: unknown) => {
      setBannerError(extractApiError(error, 'Could not delete appointment.'));
      setDeleteCandidate(null);
    },
  });

  // The form's own rules, applied to the values as they are now.
  const districtOptions = currentDistricts.ready ? currentDistricts.options : undefined;
  const validationErrors = useMemo(
    () =>
      validateAppointmentForm(formValues, appointmentOptions, editorMode, { currentDistricts: districtOptions }),
    [formValues, appointmentOptions, editorMode, districtOptions],
  );
  const {
    shown: formErrors,
    leave,
    change,
    submit,
    reset: resetFieldErrors,
  } = useFieldErrors<keyof ScalerAppointmentFormValues>(validationErrors, serverErrors);

  const appointments: ScalerAppointmentDetail[] = appointmentsQuery.data ?? [];
  const { sortedRows, sortKey, sortDirection, onSortChange } = useSortableTable(appointments);
  const isLovLoading =
    appointmentLovQuery.isLoading ||
    appointmentTypeLovQuery.isLoading ||
    gradingSystemLovQuery.isLoading ||
    districtLovQuery.isLoading;
  const isEditorSubmitting = createMutation.isPending || updateMutation.isPending;

  const loading = appointmentsQuery.isLoading && !appointmentsQuery.data;
  const loadError = firstErrorMessage([
    appointmentsQuery,
    appointmentLovQuery,
    appointmentTypeLovQuery,
    gradingSystemLovQuery,
    districtLovQuery,
  ]);

  const handleFieldChange = <K extends keyof ScalerAppointmentFormValues>(
    field: K,
    value: ScalerAppointmentFormValues[K],
  ) => {
    setFormValues((previous) => {
      const next = { ...previous, [field]: value };
      if (field === 'provinceWideInd' && value === 'Y') {
        next.orgUnitNo = '';
      }
      return next;
    });

    change(field);
    if (field === 'provinceWideInd' && value === 'Y') {
      change('orgUnitNo');
    }
    setEditorError(null);
  };

  const openCreateEditor = () => {
    setEditorMode('create');
    setEditingAppointment(null);
    setFormValues(createEmptyAppointmentFormValues());
    setServerErrors({});
    resetFieldErrors();
    setEditorError(null);
    setEditorOpen(true);
  };

  const openEditEditor = (appointment: ScalerAppointmentDetail) => {
    setEditorMode('edit');
    setEditingAppointment(appointment);
    setFormValues(toAppointmentFormValues(appointment, appointmentOptions));
    setServerErrors({});
    resetFieldErrors();
    setEditorError(null);
    setEditorOpen(true);
  };

  const closeEditor = () => {
    setEditorOpen(false);
    setEditingAppointment(null);
    setFormValues(createEmptyAppointmentFormValues());
    setServerErrors({});
    resetFieldErrors();
    setEditorError(null);
  };

  const handleSave = () => {
    if (!submit()) {
      // Client-side validation: each error shows under its field, no banner.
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

  // The stored appointment, when no longer offered, is named from its type and grading system.
  const appointmentRetiredText =
    editingAppointment && !resolveAppointmentSelection(formValues, appointmentOptions)
      ? `${appointmentTypeLabel(editingAppointment)} - ${gradingSystemLabel(editingAppointment)}`
      : null;

  function appointmentTypeLabel(appointment: ScalerAppointmentDetail) {
    const code = appointment.scalerAppointmentType ?? '';
    return appointmentTypeDescriptions.get(code) ?? asText(code);
  }

  function gradingSystemLabel(appointment: ScalerAppointmentDetail) {
    const code = appointment.scaleGradingSystemCode ?? '';
    return gradingSystemDescriptions.get(code) ?? asText(code);
  }

  const districtLabel = (appointment: ScalerAppointmentDetail) => {
    if (appointment.orgUnitNo == null) {
      return '—';
    }

    const key = String(appointment.orgUnitNo).trim().toUpperCase();
    return districtDescriptions.get(key) ?? String(appointment.orgUnitNo);
  };

  // In the card's header, as nr-cbr's "Add …" buttons.
  const addAction = (
    <PermissionGate permission={PERMISSIONS.SCALER_APPOINTMENT_CREATE}>
      <Button
        kind="tertiary"
        size="sm"
        type="button"
        onClick={openCreateEditor}
        disabled={Boolean(loadError) || isLovLoading}
      >
        Add Appointment
      </Button>
    </PermissionGate>
  );

  return (
    <div className="scs__tab-view__panel">
      <RecordCard title="Appointments" icon={Calendar} testId="scaler-section-appointments" action={addAction}>
        {loadError ? (
          <InlineNotification
            kind="error"
            lowContrast
            title="Appointments unavailable."
            subtitle={loadError}
            className="view-scaler__notification"
          />
        ) : null}

        {bannerError ? (
          <InlineNotification
            kind="error"
            lowContrast
            title="Appointments action failed."
            subtitle={bannerError}
            className="view-scaler__notification"
          />
        ) : null}

        <AppointmentsCardBody
          loading={loading}
          rows={sortedRows}
          sort={{ sortKey, sortDirection, onSortChange }}
          labels={{ appointmentType: appointmentTypeLabel, gradingSystem: gradingSystemLabel, district: districtLabel }}
          editDisabled={isLovLoading}
          onEdit={openEditEditor}
          onDelete={setDeleteCandidate}
        />
      </RecordCard>

      {editorOpen ? (
        <AppointmentEditorDialog
          mode={editorMode}
          editorError={editorError}
          isSubmitting={isEditorSubmitting}
          saveDisabled={isEditorSubmitting || isLovLoading}
          onClose={closeEditor}
          onSave={handleSave}
        >
          <ScalerAppointmentForm
            appointmentOptions={appointmentOptions}
            errors={formErrors}
            isSubmitting={isEditorSubmitting}
            mode={editorMode}
            values={formValues}
            appointmentRetiredText={appointmentRetiredText}
            appointmentOptionsReady={!appointmentLovQuery.isLoading}
            onChange={handleFieldChange}
            onFieldBlur={leave}
          />
        </AppointmentEditorDialog>
      ) : null}

      {deleteCandidate ? (
        <Dialog
          open
          onRequestClose={() => setDeleteCandidate(null)}
          heading="Delete Appointment"
          variant="confirm"
          data-testid="scaler-appointment-delete-dialog"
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

export default AppointmentsTab;
