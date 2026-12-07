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
import { type FC, useMemo, useState } from 'react';

import PermissionGate from '@/components/PermissionGate';
import { PERMISSIONS } from '@/context/auth/permissions';
import Button from '@/components/core/Button';
import Dialog, { DialogActions } from '@/components/core/Dialog';
import RecordCard from '@/components/core/RecordCard';
import SortableTableHeader from '@/components/core/SortableTableHeader';
import { useAuth } from '@/context/auth/useAuth';
import { useCurrentDistricts } from '@/hooks/useCurrentDistricts';
import { useSortableTable } from '@/hooks/useSortableTable';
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
  const [formErrors, setFormErrors] = useState<AppointmentFormErrors>({});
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
    const mapped = Object.keys(fieldErrors).length > 0;
    if (mapped) {
      // Placed under their fields: no banner for these.
      setFormErrors((previous) => ({ ...previous, ...fieldErrors }));
      scrollToError();
    }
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

  const appointments: ScalerAppointmentDetail[] = appointmentsQuery.data ?? [];
  const { sortedRows, sortKey, sortDirection, onSortChange } = useSortableTable(appointments);
  const isLovLoading =
    appointmentLovQuery.isLoading ||
    appointmentTypeLovQuery.isLoading ||
    gradingSystemLovQuery.isLoading ||
    districtLovQuery.isLoading;
  const isEditorSubmitting = createMutation.isPending || updateMutation.isPending;
  let saveLabel = editorMode === 'create' ? 'Add' : 'Save';
  if (isEditorSubmitting) {
    saveLabel = 'Saving…';
  }

  const loading = appointmentsQuery.isLoading && !appointmentsQuery.data;
  const loadError =
    appointmentsQuery.error?.message ||
    appointmentLovQuery.error?.message ||
    appointmentTypeLovQuery.error?.message ||
    gradingSystemLovQuery.error?.message ||
    districtLovQuery.error?.message ||
    null;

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

    setFormErrors((previous) => ({ ...previous, [field]: undefined }));
    setEditorError(null);
  };

  const openCreateEditor = () => {
    setEditorMode('create');
    setEditingAppointment(null);
    setFormValues(createEmptyAppointmentFormValues());
    setFormErrors({});
    setEditorError(null);
    setEditorOpen(true);
  };

  const openEditEditor = (appointment: ScalerAppointmentDetail) => {
    setEditorMode('edit');
    setEditingAppointment(appointment);
    setFormValues(toAppointmentFormValues(appointment, appointmentOptions));
    setFormErrors({});
    setEditorError(null);
    setEditorOpen(true);
  };

  const closeEditor = () => {
    setEditorOpen(false);
    setEditingAppointment(null);
    setFormValues(createEmptyAppointmentFormValues());
    setFormErrors({});
    setEditorError(null);
  };

  const handleSave = () => {
    const nextErrors = validateAppointmentForm(formValues, appointmentOptions, editorMode, {
      currentDistricts: currentDistricts.ready ? currentDistricts.options : undefined,
    });
    setFormErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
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

        {loading ? <SkeletonText paragraph lineCount={6} /> : null}

        {!loading && appointments.length === 0 ? (
          <p className="record-card__empty">No appointments found for this scaler.</p>
        ) : null}

        {!loading && appointments.length > 0 ? (
          <div className="record-card__table-scroll">
            <Table size="md" useZebraStyles aria-label="Appointments">
              <TableHead>
                <TableRow>
                  <SortableTableHeader
                    label="Appointment Type"
                    sortKeyName="scalerAppointmentType"
                    activeSortKey={sortKey}
                    sortDirection={sortDirection}
                    onSort={onSortChange}
                  />
                  <SortableTableHeader
                    label="Grading System"
                    sortKeyName="scaleGradingSystemCode"
                    activeSortKey={sortKey}
                    sortDirection={sortDirection}
                    onSort={onSortChange}
                  />
                  <SortableTableHeader
                    label="Reg / Dist"
                    sortKeyName="orgUnitNo"
                    activeSortKey={sortKey}
                    sortDirection={sortDirection}
                    onSort={onSortChange}
                  />
                  <SortableTableHeader
                    label="Province Wide?"
                    sortKeyName="provinceWideInd"
                    activeSortKey={sortKey}
                    sortDirection={sortDirection}
                    onSort={onSortChange}
                  />
                  <SortableTableHeader
                    label="Effective Date"
                    sortKeyName="issuedDate"
                    activeSortKey={sortKey}
                    sortDirection={sortDirection}
                    onSort={onSortChange}
                  />
                  <SortableTableHeader
                    label="Expiry Date"
                    sortKeyName="expiryDate"
                    activeSortKey={sortKey}
                    sortDirection={sortDirection}
                    onSort={onSortChange}
                  />
                  <SortableTableHeader
                    label="Cancellation Date"
                    sortKeyName="cancellationDate"
                    activeSortKey={sortKey}
                    sortDirection={sortDirection}
                    onSort={onSortChange}
                  />
                  <SortableTableHeader
                    label="Cancellation Reason"
                    sortKeyName="cancellationReasonTxt"
                    activeSortKey={sortKey}
                    sortDirection={sortDirection}
                    onSort={onSortChange}
                  />
                  <TableHeader>Actions</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {sortedRows.map((appointment: ScalerAppointmentDetail) => {
                  const appointmentId =
                    appointment.scalerLicenceAttributeId ?? `${appointment.scalerLicenceNo}-${appointment.issuedDate}`;
                  return (
                    <TableRow key={String(appointmentId)}>
                      <TableCell>{appointmentTypeLabel(appointment)}</TableCell>
                      <TableCell>{gradingSystemLabel(appointment)}</TableCell>
                      <TableCell>{districtLabel(appointment)}</TableCell>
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
                              onClick={() => openEditEditor(appointment)}
                              disabled={isLovLoading}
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
                              onClick={() => setDeleteCandidate(appointment)}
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
        ) : null}
      </RecordCard>

      {editorOpen ? (
        <Dialog
          open
          onRequestClose={closeEditor}
          heading={editorMode === 'create' ? 'Add Appointment' : 'Edit Appointment'}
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

          <ScalerAppointmentForm
            appointmentOptions={appointmentOptions}
            errors={formErrors}
            isSubmitting={isEditorSubmitting}
            mode={editorMode}
            values={formValues}
            appointmentRetiredText={appointmentRetiredText}
            appointmentOptionsReady={!appointmentLovQuery.isLoading}
            onChange={handleFieldChange}
          />

          <DialogActions>
            <CarbonButton kind="tertiary" size="md" type="button" onClick={closeEditor} disabled={isEditorSubmitting}>
              Cancel
            </CarbonButton>
            <CarbonButton
              kind="primary"
              size="md"
              type="button"
              onClick={handleSave}
              disabled={isEditorSubmitting || isLovLoading}
            >
              {saveLabel}
            </CarbonButton>
          </DialogActions>
        </Dialog>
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
