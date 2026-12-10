import AuthorizationConditionsSection from '@/components/Form/AuthorizationConditionsSection';
import StatusTag from '@/components/core/StatusTag';
import PageTitle from '@/components/core/PageTitle';
import { useReportDownload } from '@/components/core/ReportPage/useReportDownload';
import PermissionGate from '@/components/PermissionGate';
import { PERMISSIONS } from '@/context/auth/permissions';
import { useAuth } from '@/context/auth/useAuth';
import ScaleSiteAuthorizationEditForm from '@/pages/Edit/ScaleSiteAuthorization/ScaleSiteAuthorizationEditForm';
import API from '@/services/APIs';
import type { ScaleSiteAuthCondition, ScaleSiteAuthorizationDetail } from '@/services/scaleSiteAuthorizations.service';
import type { ScaleSiteSearchResult } from '@/services/scaleSites.service';
import { extractApiError } from '@/utils/extractApiError';
import { Certificate, Document, Edit, Location, TrashCan } from '@carbon/icons-react';
import { Button as CarbonButton, Column, Grid, InlineNotification, SkeletonText } from '@carbon/react';
import Dialog, { DialogActions } from '@/components/core/Dialog';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import RecordCard from '@/components/core/RecordCard';
import AuditFields from '@/components/core/AuditFields';
import PageEditActions from '@/components/core/PageEditActions';
import { usePageEdit } from '@/components/core/PageEditActions/usePageEdit';
import { useQueryClient } from '@tanstack/react-query';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import './index.scss';
import { useTrailNavigate } from '@/context/breadcrumbTrail';
import { closePendingTab, openPendingTab, showPdfInTab } from '@/utils/openPdfInTab';

/** Why Delete is refused on an authorization with a letter (it was the legacy browser alert). */
const DELETE_BLOCKED_MESSAGE =
  'The current record has a Scale Site Authorization Designation Letter associated to it and cannot be deleted. ' +
  'You can cancel this Authorization by setting a cancellation date and reason for this Scale Site Authorization.';

type Props = {
  /**
   * Open with the edit in place already showing: the old `/scale-site-authorizations/edit/:id` route
   * (pages/Edit/ScaleSiteAuthorization). Cancel and Save changes then go to the view's own route.
   */
  initialEditing?: boolean;
};

const ScaleSiteAuthorizationViewPage: React.FC<Props> = ({ initialEditing = false }) => {
  const { scaleSiteAuthorizationId } = useParams<{ scaleSiteAuthorizationId: string }>();
  const { userToken } = useAuth();
  const navigate = useNavigate();
  // Leaving for another page: carry the breadcrumb trail (context/breadcrumbTrail).
  const trailNavigate = useTrailNavigate();
  const queryClient = useQueryClient();
  const [record, setRecord] = useState<ScaleSiteAuthorizationDetail | null>(null);
  const [scaleSite, setScaleSite] = useState<ScaleSiteSearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // nr-cbr's edit in place: "Edit Scale Site Authorization" turns every card into its inputs (one PUT
  // saves the whole record). It edits the whole page, so Edit — and, while editing, Cancel / Save changes
  // in place of the record actions — sit in the title bar.
  const [editing, setEditing] = useState(initialEditing);
  const pageEdit = usePageEdit();
  const isGeneratingReport = statusMessage !== null;
  const resolvedNumericId = useMemo(() => Number(scaleSiteAuthorizationId ?? 0), [scaleSiteAuthorizationId]);
  const downloadLetter = useReportDownload('PDF', `scale-site-authorization-letter-${resolvedNumericId}`);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      setRecord(null);
      try {
        const token = await userToken();
        if (!Number.isFinite(resolvedNumericId) || resolvedNumericId <= 0) {
          setError('Invalid ID');
          return;
        }

        const detail = await API.scaleSiteAuthorizations.getScaleSiteAuthorization(resolvedNumericId, token);
        if (!mounted) {
          return;
        }
        setRecord(detail ?? null);
      } catch (e: unknown) {
        if (mounted) {
          setError(e instanceof Error ? e.message : 'Could not load record.');
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    load();
    return () => { mounted = false; };
  }, [resolvedNumericId, userToken]);

  useEffect(() => {
    let mounted = true;
    const loadScaleSite = async () => {
      if (!record?.scaleSiteIdNmbr) {
        setScaleSite(null);
        return;
      }

      try {
        const token = await userToken();
        const matches = await API.scaleSites.searchScaleSites({ scaleSiteIdNmbr: record.scaleSiteIdNmbr }, token);
        if (!mounted) {
          return;
        }
        setScaleSite(matches?.[0] ?? null);
      } catch {
        if (!mounted) {
          return;
        }
        setScaleSite(null);
      }
    };

    loadScaleSite();
    return () => { mounted = false; };
  }, [record?.scaleSiteIdNmbr, userToken]);

  /** The record again, quietly (no skeleton), after a save: the cards show what was stored. */
  const reloadRecord = useCallback(async () => {
    try {
      const token = await userToken();
      const detail = await API.scaleSiteAuthorizations.getScaleSiteAuthorization(resolvedNumericId, token);
      setRecord(detail ?? null);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Could not load record.');
    }
  }, [resolvedNumericId, userToken]);

  const viewPath = `/scale-site-authorizations/view/${resolvedNumericId}`;

  const cancelEdit = useCallback(() => {
    if (initialEditing) {
      navigate(viewPath);
      return;
    }
    setEditing(false);
  }, [initialEditing, navigate, viewPath]);

  const onSaved = useCallback(async () => {
    if (initialEditing) {
      // The old edit route: the view's own route loads the saved record.
      navigate(viewPath);
      return;
    }
    await reloadRecord();
    setEditing(false);
  }, [initialEditing, navigate, reloadRecord, viewPath]);

  const textValue = useCallback((value?: string | number | null) => {
    if (value === null || value === undefined) {
      return '';
    }
    return String(value);
  }, []);

  const expectedVolume = useMemo(() => {
    if (record?.expectedScaleVolume === null || record?.expectedScaleVolume === undefined) {
      return '';
    }
    return String(record.expectedScaleVolume);
  }, [record?.expectedScaleVolume]);

  const conditionSetNoop = useCallback<React.Dispatch<React.SetStateAction<ScaleSiteAuthCondition[]>>>(
    () => undefined,
    [],
  );

  const letterLabel = record?.letterExists ? 'View Letter' : 'Create Letter';

  /**
   * Where leaving this page lands: the owning site's Site Authorizations tab, or the previous history
   * entry when the record carries no site number. Used by the post-delete redirect.
   */
  const goBack = useCallback(() => {
    if (record?.scaleSiteIdNmbr) {
      navigate(`/scale-sites/view/${record.scaleSiteIdNmbr}?tab=authorizations`);
    } else {
      navigate(-1);
    }
  }, [navigate, record?.scaleSiteIdNmbr]);

  // Delete asks first, in a dialog; a record with a letter cannot be deleted, which the page says in a
  // notice instead (it was a browser alert).
  const requestDelete = useCallback(() => {
    if (!record?.scaleSiteAuthorizationId) {
      return;
    }
    if (record.letterExists) {
      setNotice({ title: 'This authorization cannot be deleted.', message: DELETE_BLOCKED_MESSAGE });
      return;
    }
    setNotice(null);
    setConfirmDeleteOpen(true);
  }, [record?.letterExists, record?.scaleSiteAuthorizationId]);

  const handleDelete = useCallback(async () => {
    if (!record?.scaleSiteAuthorizationId) {
      return;
    }
    setIsDeleting(true);
    try {
      const token = await userToken();
      await API.scaleSiteAuthorizations.deleteScaleSiteAuthorization(record.scaleSiteAuthorizationId, token);
      // `goBack()` lands on the site's Authorizations tab, whose list is cached under
      // refetchOnMount:false + a 3h staleTime — without this the deleted row lingers as a phantom
      // entry until a manual refresh. Same reasoning as the create/edit forms.
      queryClient.removeQueries({ queryKey: ['scale-site-authorizations'] });
      queryClient.removeQueries({ queryKey: ['workbench', 'scale-site-authorizations'] });
      goBack();
    } catch (e) {
      setConfirmDeleteOpen(false);
      setError(extractApiError(e, 'Could not delete record.'));
    } finally {
      setIsDeleting(false);
    }
  }, [goBack, queryClient, record?.scaleSiteAuthorizationId, userToken]);

  const handleLetterClick = useCallback(async () => {
    if (!record?.scaleSiteAuthorizationId) {
      return;
    }
    if (!record.letterExists) {
      if (record.status === 'Cancelled') {
        setNotice({
          title: 'No letter for a cancelled authorization.',
          message: 'This authorization is cancelled and cannot have a letter created.',
        });
        return;
      }
      trailNavigate(`/scale-site-authorizations/${record.scaleSiteAuthorizationId}/letter`);
      return;
    }

    setError(null);
    setStatusMessage('Please wait while the letter opens.');
    // Opened now, inside the click, so a popup blocker allows it (see utils/openPdfInTab).
    const tab = openPendingTab();

    try {
      const token = await userToken();
      const { blob, filename } = await API.scaleSiteAuthorizations.getScaleSiteAuthorizationLetter(
        record.scaleSiteAuthorizationId,
        token,
      );
      showPdfInTab(tab, blob, () => downloadLetter(blob, filename));
    } catch (e) {
      closePendingTab(tab);
      setError(extractApiError(e, 'Could not open the letter.'));
    } finally {
      setStatusMessage(null);
    }
  }, [downloadLetter, navigate, record?.letterExists, record?.scaleSiteAuthorizationId, record?.status, userToken]);

  const title = scaleSiteAuthorizationId
    ? `Scale Site Authorization ${scaleSiteAuthorizationId}`
    : 'Scale Site Authorization';

  // The search, then the site the authorization belongs to (its Site Authorizations tab, where a delete lands).
  const breadCrumbs = [
    { name: 'Scale Sites', path: '/scale-sites' },
    ...(record?.scaleSiteIdNmbr
      ? [{ name: `Scale Site ${record.scaleSiteIdNmbr}`, path: `/scale-sites/view/${record.scaleSiteIdNmbr}?tab=authorizations` }]
      : []),
  ];

  return (
    // Laid out as nr-cbr's Structure page without tabs: the title with the record's actions beside it,
    // then each section a card on a grey pane.
    <Grid fullWidth className="default-grid scale-site-authorization-view">
      <PageTitle title={title} breadCrumbs={breadCrumbs}>
        {record && !loading ? (
          <div className="page-title-actions">
            {editing ? (
              <PageEditActions
                onCancel={cancelEdit}
                onSave={pageEdit.save}
                saving={pageEdit.saving}
                canSave={pageEdit.canSave}
              />
            ) : (
              <>
                {/* nr-cbr's title actions: Edit (it edits the whole page), the tertiary record actions,
                    then Delete last as danger--tertiary. No Back button — the breadcrumb is the way back. */}
                {/* Gated as the old "Edit Record" page action was. */}
                <PermissionGate permission={PERMISSIONS.SCALE_SITE_AUTHORIZATION_UPDATE}>
                  <CarbonButton
                    kind="tertiary"
                    size="md"
                    renderIcon={Edit}
                    onClick={() => setEditing(true)}
                    disabled={isGeneratingReport}
                  >
                    Edit Scale Site Authorization
                  </CarbonButton>
                </PermissionGate>
                {/* Gated on whichever verb the click would use — see View/ScalerAuthorization. */}
                <PermissionGate
                  permission={
                    record?.letterExists
                      ? PERMISSIONS.SCALE_SITE_AUTHORIZATION_LETTER_VIEW
                      : PERMISSIONS.SCALE_SITE_AUTHORIZATION_LETTER_CREATE
                  }
                >
                  <CarbonButton
                    kind="tertiary"
                    size="md"
                    renderIcon={Document}
                    onClick={handleLetterClick}
                    disabled={isGeneratingReport}
                  >
                    {letterLabel}
                  </CarbonButton>
                </PermissionGate>
                <PermissionGate permission={PERMISSIONS.SCALE_SITE_AUTHORIZATION_DELETE}>
                  <CarbonButton
                    kind="danger--tertiary"
                    size="md"
                    renderIcon={TrashCan}
                    onClick={requestDelete}
                    disabled={isGeneratingReport}
                  >
                    Delete
                  </CarbonButton>
                </PermissionGate>
              </>
            )}
          </div>
        ) : null}
      </PageTitle>
      <Column lg={16} md={8} sm={4}>
        {error ? (
          <InlineNotification
            kind="error"
            title="Error"
            subtitle={error}
            className="scale-site-authorization-view__notification"
          />
        ) : null}
        {notice ? (
          <InlineNotification
            kind="warning"
            lowContrast
            title={notice.title}
            subtitle={notice.message}
            onCloseButtonClick={() => setNotice(null)}
            className="scale-site-authorization-view__notification"
          />
        ) : null}
        {statusMessage ? (
          <InlineNotification
            kind="info"
            title="Downloading letter"
            subtitle={statusMessage}
            className="scale-site-authorization-view__notification"
          />
        ) : null}
        {loading ? (
          <SkeletonText paragraph lineCount={6} />
        ) : null}
        {record && !loading && editing ? (
          <ScaleSiteAuthorizationEditForm
            scaleSiteAuthorizationId={resolvedNumericId}
            record={record}
            scaleSite={scaleSite}
            pageEdit={pageEdit.binding}
            onSaved={onSaved}
          />
        ) : null}
        {record && !loading && !editing ? (
          <div className="record-page__pane">
            {/* The ids on the values are the ones the read-only inputs carried; the E2E suite reads them. */}
            <RecordCard title="Scale Site" icon={Location} testId="scale-site-authorization-site">
              <div className="record-card__fields">
                <ReadOnlyField
                  label="Scale Site #"
                  valueId="scale-site-number"
                  value={textValue(record.scaleSiteIdNmbr)}
                />
                <ReadOnlyField label="Scale Site Name" valueId="scale-site-name" value={textValue(scaleSite?.siteName)} />
                <ReadOnlyField label="Region" valueId="scale-site-region" value={textValue(scaleSite?.region)} />
                <ReadOnlyField label="District" valueId="scale-site-district" value={textValue(scaleSite?.district)} />
                <ReadOnlyField
                  label="Site Type"
                  valueId="scale-site-type"
                  value={textValue(scaleSite?.methodTypeCodeName)}
                />
              </div>
            </RecordCard>

            <RecordCard
              title="Scale Site Authorization"
              icon={Certificate}
              testId="scale-site-authorization-details"
            >
              <div className="record-card__fields">
                <ReadOnlyField
                  label="Authorization #"
                  valueId="authorization-number"
                  value={textValue(record.scaleSiteAuthorizationId)}
                />
                <ReadOnlyField
                  label="Status"
                  valueId="status"
                  value={record.status ? <StatusTag status={record.status} /> : null}
                />
                <ReadOnlyField
                  label="Effective Date"
                  valueId="effective-date"
                  value={textValue(record.authorizationEffectiveDate)}
                />
                <ReadOnlyField
                  label="Expiry Date"
                  valueId="expiry-date"
                  value={textValue(record.authorizationExpiryDate)}
                />
                <ReadOnlyField label="Expected Annual Scale Volume" valueId="expected-volume" value={expectedVolume} />
                <ReadOnlyField
                  label="Cancellation Date"
                  valueId="cancellation-date"
                  value={textValue(record.cancellationDate)}
                />
                <AuditFields audit={record} />
                <div className="record-card__field--wide record-card__comment">
                  <ReadOnlyField
                    label="Cancellation Reason"
                    valueId="cancellation-reason"
                    value={textValue(record.cancellationReasonTxt)}
                  />
                </div>
              </div>
            </RecordCard>

            <AuthorizationConditionsSection
              asCard
              conditionClassCode="SIA"
              templateFilterField="SIA"
              conditions={record.conditions ?? []}
              setConditions={conditionSetNoop}
              disabled
              readOnly
              showControls={false}
              loadDefaults={false}
              conditionLinkPath="/maintenance/conditions"
              searchConditions={API.scaleSiteAuthorizations.searchActiveScaleSiteAuthConditions}
              getTemplateConditions={API.scaleSiteAuthorizations.getScaleSiteAuthTemplateConditions}
            />
          </div>
        ) : null}
      </Column>

      {confirmDeleteOpen ? (
        <Dialog
          open
          onRequestClose={() => setConfirmDeleteOpen(false)}
          heading="Delete Scale Site Authorization"
          variant="confirm"
          data-testid="scale-site-authorization-delete-dialog"
        >
          <p className="scs-dialog__message">Are you sure you want to delete this record?</p>
          <DialogActions>
            <CarbonButton
              kind="tertiary"
              size="md"
              type="button"
              onClick={() => setConfirmDeleteOpen(false)}
              disabled={isDeleting}
            >
              Cancel
            </CarbonButton>
            <CarbonButton kind="danger" size="md" type="button" onClick={handleDelete} disabled={isDeleting}>
              Delete
            </CarbonButton>
          </DialogActions>
        </Dialog>
      ) : null}
    </Grid>
  );
};

export default ScaleSiteAuthorizationViewPage;
