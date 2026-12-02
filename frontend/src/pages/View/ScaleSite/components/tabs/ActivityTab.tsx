import { Activity } from '@carbon/icons-react';
import { InlineNotification, SkeletonText } from '@carbon/react';
import { useQuery } from '@tanstack/react-query';
import { type FC } from 'react';

import ReadOnlyField from '@/components/core/ReadOnlyField';
import RecordCard from '@/components/core/RecordCard';
import { useAuth } from '@/context/auth/useAuth';
import API from '@/services/APIs';
import type { ScaleSiteActivitySummary } from '@/services/scaleSiteActivity.service';

import { asText } from '../../utils';

interface Props {
  isActive: boolean;
  scaleSiteIdNmbr: string;
}

const ActivityTab: FC<Props> = ({ isActive, scaleSiteIdNmbr }) => {
  const { userToken } = useAuth();

  const activityQuery = useQuery<ScaleSiteActivitySummary>({
    queryKey: ['scale-site-activity', scaleSiteIdNmbr],
    queryFn: async () => {
      const token = await userToken();
      return API.scaleSiteActivity.getScaleSiteActivitySummary(scaleSiteIdNmbr, token);
    },
    enabled: isActive && Boolean(scaleSiteIdNmbr),
    staleTime: 5 * 60 * 1000,
  });

  const activity = activityQuery.data;
  const loadError = activityQuery.error?.message ?? null;

  return (
    <div className="scs__tab-view__panel">
      <RecordCard title="Summary" icon={Activity} testId="scale-site-section-activity">
        {loadError ? (
          <InlineNotification
            kind="error"
            lowContrast
            title="Activity summary unavailable."
            subtitle={loadError}
            className="scs__notification"
          />
        ) : activityQuery.isLoading ? (
          <SkeletonText paragraph lineCount={4} />
        ) : (
          <div
            className="record-card__fields"
            role="group"
            aria-label="Scale site activity summary"
            data-testid="scale-site-activity-fields"
          >
            <ReadOnlyField label="Date of Last Return" value={asText(activity?.lastScaleDate)} />
            <ReadOnlyField
              label="Number of Samples (last 12 months)"
              value={asText(activity?.numberOfSamples)}
            />
            <ReadOnlyField
              label="Sample Volume (last 12 months)"
              value={asText(activity?.sampleVolume)}
            />
            <ReadOnlyField
              label="Scaled Volume (last 12 months)"
              value={asText(activity?.scaledVolume)}
            />
          </div>
        )}
      </RecordCard>
    </div>
  );
};

export default ActivityTab;
