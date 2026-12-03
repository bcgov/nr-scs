import { ChartColumn } from '@carbon/icons-react';
import { InlineNotification, SkeletonText } from '@carbon/react';
import { useQuery } from '@tanstack/react-query';
import { type FC } from 'react';
import { useLocation } from 'react-router-dom';

import PermissionGate from '@/components/PermissionGate';
import { PERMISSIONS } from '@/context/auth/permissions';
import Button from '@/components/core/Button';
import RecordCard from '@/components/core/RecordCard';
import SummaryCheckScaleListTable from '@/components/core/SummaryCheckScaleListTable';
import { useAuth } from '@/context/auth/useAuth';
import { useCheckScaleTypeLov } from '@/hooks/useCheckScaleTypeLov';
import API from '@/services/APIs';
import { useTrailNavigate } from '@/context/breadcrumbTrail';

interface Props {
  isActive: boolean;
  scalerLicenceNo: string;
}

/**
 * Scaler view "Summary Check Scales" tab (legacy P132, summaryCheckScaleList.jsp). The summary
 * sibling of {@link CheckScalesTab}: a list of the scaler's summary check scales with an Add entry
 * point — but no statistics block and no filter (legacy summary list has neither). The Add button
 * and the Check Scale # drilldown carry { backTo, scalerName } route state so the existing
 * create/update pages' context-sensitive Back button returns to this tab.
 */
const SummaryCheckScalesTab: FC<Props> = ({ isActive, scalerLicenceNo }) => {
  const { userToken } = useAuth();
  // Leaving for another page: carry the breadcrumb trail (context/breadcrumbTrail).
  const navigate = useTrailNavigate();
  const location = useLocation();

  const normalizedScalerLicenceNo = scalerLicenceNo.trim();

  const tabQuery = useQuery({
    queryKey: ['scaler-summary-check-scales', normalizedScalerLicenceNo],
    queryFn: async () => {
      const token = await userToken();
      return API.summaryCheckScale.getScalerSummaryCheckScales(normalizedScalerLicenceNo, token);
    },
    enabled: isActive && normalizedScalerLicenceNo.length > 0,
  });

  const { descriptions: typeDescriptions } = useCheckScaleTypeLov(isActive);

  // Seeds the create/update pages: Back target + Back-button gate, and the create licence pre-fill.
  const navState = {
    backTo: `${location.pathname}${location.search}`,
    scalerName: normalizedScalerLicenceNo,
    originalScalerLicenceNo: normalizedScalerLicenceNo,
  };

  // In the card's header, as nr-cbr's "Add …" buttons.
  const addAction = (
    <PermissionGate permission={PERMISSIONS.SUMMARY_CHECK_SCALE_CREATE}>
      <Button
        kind="tertiary"
        type="button"
        size="sm"
        onClick={() => navigate('/summary-check-scales/create', { state: navState })}
      >
        Add Summary Check Scale
      </Button>
    </PermissionGate>
  );

  const summaryCheckScales = tabQuery.data?.summaryCheckScales ?? [];
  const hasLicence = normalizedScalerLicenceNo.length > 0;
  const loaded = hasLicence && !tabQuery.isPending && !tabQuery.isError;

  return (
    <div className="scs__tab-view__panel">
      <RecordCard
        title="Summary Check Scales"
        icon={ChartColumn}
        testId="scaler-section-summary-check-scales"
        action={hasLicence ? addAction : undefined}
      >
        {!hasLicence ? (
          <p className="record-card__empty">No scaler licence number is available for this record.</p>
        ) : null}

        {hasLicence && tabQuery.isPending ? <SkeletonText paragraph lineCount={6} /> : null}

        {hasLicence && tabQuery.isError ? (
          <InlineNotification
            kind="error"
            lowContrast
            hideCloseButton
            title="Could not load summary check scales"
            subtitle={
              tabQuery.error?.message ??
              'The summary check scales for this scaler could not be retrieved.'
            }
          />
        ) : null}

        {loaded && summaryCheckScales.length === 0 ? (
          <p className="record-card__empty">This scaler has no summary check scales.</p>
        ) : null}

        {loaded && summaryCheckScales.length > 0 ? (
          <div className="record-card__table-scroll">
            <SummaryCheckScaleListTable
              rows={summaryCheckScales}
              checkScaleTypeDescriptions={typeDescriptions}
              drilldownState={navState}
            />
          </div>
        ) : null}
      </RecordCard>
    </div>
  );
};

export default SummaryCheckScalesTab;
