import { Edit, Report, TrashCan } from "@carbon/icons-react";
import { Button as CarbonButton, Column, Grid, InlineNotification, SkeletonText } from "@carbon/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import ScaleSiteInspectionDetails from "@/components/Form/ScaleSiteInspectionDetails";
import ScaleSiteInspectionQuestions from "@/components/Form/ScaleSiteInspectionQuestions";
import Dialog, { DialogActions } from "@/components/core/Dialog";
import PageEditActions from "@/components/core/PageEditActions";
import { usePageEdit } from "@/components/core/PageEditActions/usePageEdit";
import PageTitle from "@/components/core/PageTitle";
import PermissionGate from "@/components/PermissionGate";
import { PERMISSIONS } from "@/context/auth/permissions";
import { useAuth } from "@/context/auth/useAuth";
import API from "@/services/APIs";
import type { ScaleSiteInspectionDetail } from "@/services/scaleSiteInspections.service";
import { detached } from "@/utils/detached";
import { extractApiError } from "@/utils/extractApiError";

import ScaleSiteInspectionEditForm from "./ScaleSiteInspectionEditForm";

import "./index.scss";

type DisplayFieldValue = string | number | null;

const textValue = (value?: DisplayFieldValue): string => {
  if (value === null || value === undefined) {
    return "";
  }

  return String(value).trim();
};

type Props = {
  /**
   * Open with the record in edit: the old edit route (`/inspections/edit/:inspectionId`) renders the
   * view this way. Leaving the edit (Save changes or Cancel) then moves to the view's own route.
   */
  initialEditing?: boolean;
};

const ScaleSiteInspectionViewPage: React.FC<Props> = ({ initialEditing = false }) => {
  const { scaleSiteIdNmbr, inspectionId } = useParams<{
    scaleSiteIdNmbr: string;
    inspectionId: string;
  }>();
  const navigate = useNavigate();
  const { userToken } = useAuth();
  const queryClient = useQueryClient();
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  // nr-cbr's edit in place: one PUT saves the whole inspection, so both cards turn into inputs together.
  // It edits the whole page, so Edit — and, while editing, Cancel / Save changes in place of the record
  // actions — sit in the title bar.
  const [editing, setEditing] = useState(initialEditing);
  const pageEdit = usePageEdit();
  const returnToScaleSitePath = scaleSiteIdNmbr
    ? `/scale-sites/view/${encodeURIComponent(scaleSiteIdNmbr)}?tab=inspections`
    : '/scale-sites';

  const numericInspectionId = inspectionId ? Number(inspectionId) : Number.NaN;
  const isValidInspectionId =
    Number.isInteger(numericInspectionId) && numericInspectionId > 0;

  const inspectionQuery = useQuery<ScaleSiteInspectionDetail, Error>({
    queryKey: ["scale-site-inspection-detail", numericInspectionId],
    queryFn: async () => {
      const token = await userToken();
      return API.scaleSiteInspections.getScaleSiteInspectionDetail(
        numericInspectionId,
        token,
      );
    },
    enabled: isValidInspectionId,
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const token = await userToken();
      await API.scaleSiteInspections.deleteScaleSiteInspection(
        numericInspectionId,
        token,
      );
    },
    onSuccess: async () => {
      if (scaleSiteIdNmbr) {
        queryClient.removeQueries({
          queryKey: ['scale-site-inspections', scaleSiteIdNmbr],
        });
      }
      setDeleteConfirmOpen(false);
      setBannerError(null);
      navigate(returnToScaleSitePath);
    },
    onError: (error: unknown) => {
      setBannerError(extractApiError(error, 'Could not delete inspection.'));
      setDeleteConfirmOpen(false);
    },
  });

  const questionResponses = inspectionQuery.data?.questionResponses ?? [];

  const inspectionViewPath = `/scale-sites/${encodeURIComponent(scaleSiteIdNmbr ?? '')}/inspections/view/${encodeURIComponent(String(numericInspectionId))}`;

  /** Back to the values: on the old edit route that means the view's own route. */
  const finishEditing = () => {
    setEditing(false);
    if (initialEditing) {
      detached(navigate(inspectionViewPath, { replace: true }));
    }
  };

  const inspectionTypeName =
      inspectionQuery.data?.inspectionTypeDescription ?? "";

  const breadCrumbs = [
    { name: "Scale Sites", path: "/scale-sites" },
    ...(scaleSiteIdNmbr
      ? [{ name: `Scale Site ${scaleSiteIdNmbr}`, path: returnToScaleSitePath }]
      : []),
  ];

  /** The page before the record has loaded: the title over a skeleton or a load error. */
  const renderShell = (content: React.ReactNode) => (
    <Grid fullWidth className="default-grid scale-site-inspection-view">
      <PageTitle title="Site Inspection" breadCrumbs={breadCrumbs} />
      <Column lg={16} md={8} sm={4}>
        {content}
      </Column>
    </Grid>
  );

  if (!inspectionId || !isValidInspectionId) {
    return renderShell(
      <InlineNotification
        kind="error"
        lowContrast
        hideCloseButton
        title="Inspection not available"
        subtitle="A valid inspection id was not provided in the route."
      />,
    );
  }

  if (inspectionQuery.isPending) {
    return renderShell(<SkeletonText paragraph lineCount={8} />);
  }

  if (inspectionQuery.isError) {
    return renderShell(
      <InlineNotification
        kind="error"
        lowContrast
        hideCloseButton
        title="Could not load inspection"
        subtitle={
          inspectionQuery.error?.message ??
          "The inspection detail could not be retrieved."
        }
      />,
    );
  }

  if (!inspectionQuery.data) {
    return renderShell(
      <InlineNotification
        kind="error"
        lowContrast
        hideCloseButton
        title="Could not load inspection"
        subtitle="The inspection detail could not be retrieved."
      />,
    );
  }

  return (
    // Laid out as nr-cbr's inspection record without tabs: the title with the record's actions beside
    // it, then the report details and the questions as cards on a grey pane.
    <Grid fullWidth className="default-grid scale-site-inspection-view">
      <PageTitle
        title={`Site Inspection${inspectionTypeName ? ` - ${inspectionTypeName}` : ''}`}
        breadCrumbs={[
          ...breadCrumbs,
          { name: `Inspection ${inspectionId}` },
        ]}
      >
        <div className="page-title-actions">
          {editing ? (
            <PageEditActions
              onCancel={finishEditing}
              onSave={pageEdit.save}
              saving={pageEdit.saving}
              canSave={pageEdit.canSave}
            />
          ) : (
            <>
              {/* nr-cbr's title actions: Edit (it edits the whole page), the tertiary record actions,
                  then Delete last as danger--tertiary. No Back button — the breadcrumb is the way back. */}
              <PermissionGate permission={PERMISSIONS.SCALE_SITE_INSPECTION_UPDATE}>
                <CarbonButton
                  kind="tertiary"
                  size="md"
                  type="button"
                  renderIcon={Edit}
                  onClick={() => setEditing(true)}
                >
                  Edit Site Inspection
                </CarbonButton>
              </PermissionGate>
              <PermissionGate permission={PERMISSIONS.REPORT_READ}>
                <CarbonButton
                  kind="tertiary"
                  size="md"
                  renderIcon={Report}
                  onClick={() =>
                    navigate(
                      `/reports/scale-site-compliance/${encodeURIComponent(String(numericInspectionId))}`,
                    )
                  }
                >
                  Send / View Report
                </CarbonButton>
              </PermissionGate>
              <PermissionGate permission={PERMISSIONS.SCALE_SITE_INSPECTION_DELETE}>
                <CarbonButton
                  kind="danger--tertiary"
                  size="md"
                  renderIcon={TrashCan}
                  onClick={() => setDeleteConfirmOpen(true)}
                >
                  Delete
                </CarbonButton>
              </PermissionGate>
            </>
          )}
        </div>
      </PageTitle>
      <Column lg={16} md={8} sm={4}>
        <div className="scale-site-inspection-view__content record-page__pane">
          {bannerError && (
            <InlineNotification
              kind="error"
              title="Delete failed"
              subtitle={bannerError}
              onCloseButtonClick={() => setBannerError(null)}
            />
          )}
          {editing ? (
            <ScaleSiteInspectionEditForm
              inspectionId={numericInspectionId}
              pageEdit={pageEdit.binding}
              onDone={finishEditing}
            />
          ) : (
            <>
              <ScaleSiteInspectionDetails
                mode="view"
                displayValues={{
                  scaleSiteIdNmbr: inspectionQuery.data.scaleSiteIdNmbr,
                  siteName: inspectionQuery.data.siteName,
                  siteLocation: inspectionQuery.data.siteLocation,
                  siteOwnerName: inspectionQuery.data.siteOwnerName,
                  inspectionTypeDescription:
                    inspectionQuery.data.inspectionTypeDescription,
                  siteTypeDisplay: inspectionQuery.data.siteTypeDisplay,
                  previousInspectionId: inspectionQuery.data.previousInspectionId,
                  recipient: inspectionQuery.data.recipient,
                  siteOperatorPresentDescription:
                    inspectionQuery.data.siteOperatorPresentDescription,
                  inspector: inspectionQuery.data.inspector,
                  inspectionDate: inspectionQuery.data.inspectionDate,
                  comments: inspectionQuery.data.comments,
                  inspectionId: inspectionQuery.data.inspectionId,
                }}
                formValues={{
                  previousInspectionId: textValue(
                    inspectionQuery.data.previousInspectionId,
                  ),
                  recipient: textValue(inspectionQuery.data.recipient),
                  siteOperatorPresentInd: textValue(
                    inspectionQuery.data.siteOperatorPresentInd,
                  ),
                  inspector: textValue(inspectionQuery.data.inspector),
                  inspectionDate: textValue(inspectionQuery.data.inspectionDate),
                  comments: textValue(inspectionQuery.data.comments),
                }}
                requiredIndicatorClassName="scale-site-inspection-edit__required"
                onFieldChange={() => undefined}
              />

              <ScaleSiteInspectionQuestions
                mode="view"
                questions={questionResponses}
                emptyStateDescription="This inspection does not have any recorded question responses."
              />
            </>
          )}
        </div>
      </Column>
      {deleteConfirmOpen ? (
        <Dialog
          open
          onRequestClose={() => setDeleteConfirmOpen(false)}
          heading="Delete Inspection"
          variant="confirm"
          data-testid="scale-site-inspection-delete-dialog"
        >
          <p className="scs-dialog__message">Are you sure you want to delete this record?</p>
          <DialogActions>
            <CarbonButton kind="tertiary" size="md" type="button" onClick={() => setDeleteConfirmOpen(false)}>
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
    </Grid>
  );
};

export default ScaleSiteInspectionViewPage;
