import { Location, Phone } from '@carbon/icons-react';
import { InlineNotification, SkeletonText } from '@carbon/react';
import { useQuery } from '@tanstack/react-query';
import type { FC } from 'react';

import { useAuth } from '@/context/auth/useAuth';
import ReadOnlyField from '@/components/core/ReadOnlyField';
import { formatPhone } from '@/pages/View/Scaler/utils';
import API from '@/services/APIs';
import { extractApiError } from '@/utils/extractApiError';

import RecordCard from '@/components/core/RecordCard';

interface Props {
  isActive: boolean;
  scalerLicenceNo: string;
}

const AddressTab: FC<Props> = ({ isActive, scalerLicenceNo }) => {
  const { userToken } = useAuth();

  const addressQuery = useQuery({
    queryKey: ['scaler-address', scalerLicenceNo],
    queryFn: async () => {
      const token = await userToken();
      return API.scalers.getScalerAddress(scalerLicenceNo, token);
    },
    enabled: isActive && Boolean(scalerLicenceNo),
  });

  const loading = addressQuery.isLoading && !addressQuery.data;
  const loadError = addressQuery.error
    ? extractApiError(addressQuery.error, 'Address unavailable.')
    : null;
  const address = addressQuery.data;

  return (
    <div className="record-card-stack">
      {loadError ? (
        <InlineNotification
          kind="error"
          lowContrast
          title="Address unavailable."
          subtitle={loadError}
          className="view-scaler__notification"
        />
      ) : null}

      {loading ? <SkeletonText paragraph lineCount={8} /> : null}

      {!loading && !loadError && !address ? (
        <RecordCard title="Address" icon={Location} testId="scaler-section-address">
          <p className="record-card__empty">No address found for this scaler.</p>
        </RecordCard>
      ) : null}

      {!loading && !loadError && address ? (
        <>
          <RecordCard title="Contact Info" icon={Phone} testId="scaler-section-contact">
            <div className="record-card__fields">
              <ReadOnlyField label="Company Name" value={address.company} />
              <ReadOnlyField label="Last Name" value={address.lastName} />
              <ReadOnlyField label="First Name" value={address.firstName} />
              <ReadOnlyField label="Email" value={address.emailAddress} />
              <ReadOnlyField label="Bus. Phone #" value={formatPhone(address.businessPhone)} />
              <ReadOnlyField label="Res. Phone #" value={formatPhone(address.homePhone)} />
              <ReadOnlyField label="Cell Phone #" value={formatPhone(address.cellPhone)} />
              <ReadOnlyField label="Fax #" value={formatPhone(address.faxNumber)} />
            </div>
          </RecordCard>

          <RecordCard title="Address" icon={Location} testId="scaler-section-address">
            <div className="record-card__fields">
              <ReadOnlyField label="Address Line 1" value={address.address1} />
              <ReadOnlyField label="Address Line 2" value={address.address2} />
              <ReadOnlyField label="Address Line 3" value={address.address3} />
              <ReadOnlyField label="City" value={address.city} />
              <ReadOnlyField label="Province" value={address.province} />
              <ReadOnlyField label="Country" value={address.country} />
              <ReadOnlyField label="Postal Code" value={address.postalCode} />
            </div>
          </RecordCard>
        </>
      ) : null}
    </div>
  );
};

export default AddressTab;
