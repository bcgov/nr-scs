import { UserProfile } from '@carbon/icons-react';
import { Column, Grid } from '@carbon/react';
import React from 'react';
import { useSearchParams } from 'react-router-dom';

import PageTitle from '@/components/core/PageTitle';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import RecordCard from '@/components/core/RecordCard';

/**
 * A placeholder for the scaler summary record, laid out as nr-cbr's record pages: the title naming the
 * record, then its one section as a card on the grey pane.
 */
const ScalerSummaryViewPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const scalerLicenceNo = searchParams.get('scalerLicenceNo') ?? '';

  return (
    <Grid fullWidth className="default-grid view-scaler-summary">
      <PageTitle
        title="Scaler Record"
        breadCrumbs={[
          { name: 'Queries' },
          { name: 'Scalers', path: '/scalers' },
        ]}
        experimental
      />

      <Column lg={16} md={8} sm={4}>
        <div className="record-page__pane">
          <RecordCard title="Scaler" icon={UserProfile} testId="scaler-summary-record">
            <div className="record-card__fields">
              <ReadOnlyField label="Licence #" value={scalerLicenceNo} emptyText="Not provided" />
            </div>
          </RecordCard>
        </div>
      </Column>
    </Grid>
  );
};

export default ScalerSummaryViewPage;
