import { Column, Grid, InlineNotification, SkeletonText } from '@carbon/react';
import { useQuery } from '@tanstack/react-query';
import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import Button from '@/components/core/Button';
import PageTitle from '@/components/core/PageTitle';
import { useAuth } from '@/context/auth/useAuth';
import { PERMISSIONS } from '@/context/auth/permissions';
import { usePermissions } from '@/context/auth/usePermissions';
import { useTabRouting } from '@/hooks/useTabRouting';
import API from '@/services/APIs';
import { isForbiddenError } from '@/utils/extractApiError';
import type { StaticLov } from '@/services/lov.service';
import type { ScaleSiteSummary, ScaleSiteTombstone } from '@/services/scaleSites.service';

import ScaleSiteTabs from './components/ScaleSiteTabs';
import ScaleSiteTombstoneCard from './components/ScaleSiteTombstoneCard';
import { SCALE_SITE_TABS } from './components/scaleSiteTabDefinitions';
import { firstErrorMessage } from './utils';

import './index.scss';

interface SiteTypeLovData {
  priorityLovs: StaticLov[];
  scaleMethodTypeLovs: StaticLov[];
}

const ScaleSiteViewPage: React.FC = () => {
  const { scaleSiteIdNmbr } = useParams<{ scaleSiteIdNmbr: string }>();
  const navigate = useNavigate();
  const { userToken } = useAuth();
  const { can } = usePermissions();

  // Only the sections this user may see. Their slugs drive useTabRouting, so tab index and `?tab=`
  // stay aligned once a section is hidden — and a deep link to a hidden section resolves to the first
  // visible tab instead of a blank panel.
  const visibleTabs = React.useMemo(
    () => SCALE_SITE_TABS.filter((tab) => can(tab.permission)),
    [can],
  );
  const tabSlugs = React.useMemo(() => visibleTabs.map((tab) => tab.slug), [visibleTabs]);
  const { activeTabIndex, onTabChange } = useTabRouting(tabSlugs);
  const normalizedScaleSiteIdNmbr = scaleSiteIdNmbr?.trim() ?? '';
  const hasValidScaleSiteId = normalizedScaleSiteIdNmbr.length > 0;
  const canReadSummary = can(PERMISSIONS.SCALE_SITE_SUMMARY_READ);

  const summaryQuery = useQuery<ScaleSiteSummary, Error>({
    queryKey: ['scale-site-summary', normalizedScaleSiteIdNmbr],
    queryFn: async () => {
      const token = await userToken();
      return API.scaleSites.getScaleSiteSummary(normalizedScaleSiteIdNmbr, token);
    },
    enabled: hasValidScaleSiteId && canReadSummary,
  });
  const tombstoneQuery = useQuery<ScaleSiteTombstone, Error>({
    queryKey: ['scale-site-tombstone', normalizedScaleSiteIdNmbr],
    queryFn: async () => {
      const token = await userToken();
      return API.scaleSites.getScaleSiteTombstone(normalizedScaleSiteIdNmbr, token);
    },
    enabled: hasValidScaleSiteId,
  });
  const siteTypeLovsQuery = useQuery<SiteTypeLovData, Error>({
    queryKey: ['scale-site-summary-site-type-lovs'],
    queryFn: async () => {
      const token = await userToken();
      const [priorityLovs, scaleMethodTypeLovs] = await Promise.all([
        API.lov.getStaticLov({ tableKey: 'SCALE_SITE_PRIORITY_CODE' }, token),
        API.lov.getStaticLov({ tableKey: 'SCALE_METHOD_TYPE_CODE' }, token),
      ]);

      return {
        priorityLovs,
        scaleMethodTypeLovs,
      };
    },
    enabled: hasValidScaleSiteId && canReadSummary,
  });
  // As nr-cbr's Structure page: the section, then the search that leads here. A role without the
  // scale site search reaches the record from elsewhere, so it gets no trail to a page it cannot open.
  const breadCrumbs = can(PERMISSIONS.SCALE_SITE_QUERY)
    ? [
        { name: 'Queries', path: '/client' },
        { name: 'Scale Site Search', path: '/scale-sites' },
      ]
    : undefined;
  const title = normalizedScaleSiteIdNmbr ? `Scale Site ${normalizedScaleSiteIdNmbr}` : 'Scale Site';

  // Laid out as nr-cbr's Structure page: title over icon tabs, the tabs over a grey pane that runs to
  // the page's edges, each section a white card on it.
  if (!hasValidScaleSiteId) {
    return (
      <Grid fullWidth className="default-grid view-scale-site">
        <PageTitle title={title} breadCrumbs={breadCrumbs} />
        <Column sm={4} md={8} lg={16}>
          <InlineNotification
            kind="warning"
            lowContrast
            hideCloseButton
            title="Scale site not available"
            subtitle="A valid scale site number was not provided in the route."
            data-testid="scale-site-view-error"
          />
        </Column>
      </Grid>
    );
  }
  const recordPending = tombstoneQuery.isPending
    || (canReadSummary && (summaryQuery.isPending || siteTypeLovsQuery.isPending));
  const recordError = canReadSummary ? summaryQuery.error : tombstoneQuery.error;
  const recordFailed = canReadSummary
    ? summaryQuery.isError || !summaryQuery.data
    : tombstoneQuery.isError || !tombstoneQuery.data;

  if (recordPending) {
    return (
      <Grid fullWidth className="default-grid view-scale-site">
        <PageTitle title={title} breadCrumbs={breadCrumbs} />
        <Column sm={4} md={8} lg={16}>
          <div data-testid="scale-site-view-loading">
            <SkeletonText paragraph lineCount={10} />
          </div>
        </Column>
      </Grid>
    );
  }
  if (recordFailed) {
    const denied = isForbiddenError(recordError);
    return (
      <Grid fullWidth className="default-grid view-scale-site">
        <PageTitle title={title} breadCrumbs={breadCrumbs} />
        <Column sm={4} md={8} lg={16}>
          <InlineNotification
            kind={denied ? 'warning' : 'error'}
            lowContrast
            hideCloseButton
            title="Could not load scale site"
            subtitle={
              denied
                ? 'You do not have access to this record.'
                : firstErrorMessage(summaryQuery.error, tombstoneQuery.error)
            }
            data-testid="scale-site-view-error"
          />
          <Button
            kind="secondary"
            type="button"
            className="view-scale-site__error-back"
            onClick={() => navigate(-1)}
          >
            Back
          </Button>
        </Column>
      </Grid>
    );
  }
  return (
    <Grid fullWidth className="default-grid view-scale-site">
      <PageTitle title={title} breadCrumbs={breadCrumbs} />
      {/* The Summary tab carries the record's header fields; a role without it still sees them. */}
      {canReadSummary ? null : (
        <Column sm={4} md={8} lg={16} className="view-scale-site__tombstone">
          <ScaleSiteTombstoneCard tombstone={tombstoneQuery.data ?? null} />
        </Column>
      )}
      <Column sm={4} md={8} lg={16}>
        <ScaleSiteTabs
          activeTabIndex={activeTabIndex}
          onTabChange={onTabChange}
          scaleSiteIdNmbr={normalizedScaleSiteIdNmbr}
          summary={summaryQuery.data ?? null}
          tombstone={tombstoneQuery.data ?? null}
          priorityLovs={siteTypeLovsQuery.data?.priorityLovs ?? []}
          scaleMethodTypeLovs={siteTypeLovsQuery.data?.scaleMethodTypeLovs ?? []}
          tabs={visibleTabs}
        />
      </Column>
    </Grid>
  );
};
export default ScaleSiteViewPage;
