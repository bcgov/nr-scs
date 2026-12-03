import { Chat, Edit as EditIcon } from '@carbon/icons-react';
import type { FC } from 'react';
import { useMemo } from 'react';

import PermissionGate from '@/components/PermissionGate';
import Button from '@/components/core/Button';
import RecordCard from '@/components/core/RecordCard';
import AuditFields from '@/components/core/AuditFields';
import { PERMISSIONS } from '@/context/auth/permissions';

import type { ScalerPerformanceRemarkDetail } from '@/services/scalerPerformanceRemarks.types';
import PerformanceRemarksAction from './PerformanceRemarksAction';
import PerformanceRemarksForm from './PerformanceRemarksForm';
import { issueTypeLabel } from './performanceRemarkDisplay';
import { mapDetailToFormValues } from './performanceRemarkFormUtils';

interface Props {
  scalerLicenceNo: string;
  remark: ScalerPerformanceRemarkDetail;
  /** The card is in edit (its values turned into the form). */
  editing: boolean;
  onEditingChange: (editing: boolean) => void;
  onBack: () => void;
}

/**
 * Detail for a single performance remark — the modern equivalent of the legacy
 * `scalerPerformanceRemark.jsp` view screen reached by clicking an "Issue #" on the summary tab.
 * Reuses the create/edit field grid (`PerformanceRemarksForm`) in read-only mode so the screens stay
 * in lock-step, showing the data the tab already loaded (no extra fetch). Back returns to the list.
 *
 * Edited in place, as nr-cbr edits a card: "Edit Performance Remark" in the card's header turns the
 * values into the form (`PerformanceRemarksAction`) in the same card, and its Cancel / Save changes
 * turn it back. A list row's Edit opens this card already in edit. The button is shown only to a
 * caller holding `SCALER_PERFORMANCE_REMARK_UPDATE` — this screen is reachable by clicking an Issue #,
 * so gating the Edit button on the list alone would still leave the form one click away for a
 * read-only role.
 */
const PerformanceRemarkDetailView: FC<Props> = ({ scalerLicenceNo, remark, editing, onEditingChange, onBack }) => {
  const values = useMemo(() => mapDetailToFormValues(remark), [remark]);
  const issueNumber = remark.scalerPerformanceRemarkId != null ? String(remark.scalerPerformanceRemarkId) : '';

  return (
    <div className="scs__tab-view__panel">
      <RecordCard
        title="Scaler Performance Remark"
        icon={Chat}
        testId="scaler-section-performance-remark"
        action={
          <>
            {/* Gone while the card is being edited: its own Cancel / Save changes end the edit. */}
            {!editing ? (
              <PermissionGate permission={PERMISSIONS.SCALER_PERFORMANCE_REMARK_UPDATE}>
                <Button
                  kind="tertiary"
                  size="sm"
                  type="button"
                  renderIcon={EditIcon}
                  onClick={() => onEditingChange(true)}
                >
                  Edit Performance Remark
                </Button>
              </PermissionGate>
            ) : null}
          </>
        }
      >
        {editing ? (
          <PerformanceRemarksAction
            scalerLicenceNo={scalerLicenceNo}
            remark={remark}
            onCancel={() => onEditingChange(false)}
            onSaved={() => onEditingChange(false)}
          />
        ) : (
          <>
            <PerformanceRemarksForm
              readOnly
              values={values}
              issueNumber={issueNumber}
              issueTypeDisplay={issueTypeLabel(remark)}
            />

            {/* The remark form lays its values out in a Carbon grid, not a card field grid. */}
            <AuditFields audit={remark} layout="standalone" />

            <div className="scs__form__divider scs__form__divider--actions" />

            <div className="form-actions">
              <Button kind="secondary" type="button" className="action-btn" onClick={onBack}>
                Back
              </Button>
            </div>
          </>
        )}
      </RecordCard>
    </div>
  );
};

export default PerformanceRemarkDetailView;
