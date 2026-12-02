import { Scales } from '@carbon/icons-react';
import { InlineNotification, Select, SelectItem, SkeletonText } from '@carbon/react';
import { useQuery } from '@tanstack/react-query';
import { type FC, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import PermissionGate from '@/components/PermissionGate';
import { PERMISSIONS } from '@/context/auth/permissions';
import Button from '@/components/core/Button';
import CheckScaleSummaryTable from '@/components/core/CheckScaleSummaryTable';
import RecordCard from '@/components/core/RecordCard';
import { useAuth } from '@/context/auth/useAuth';
import { useCheckScaleTypeLov } from '@/hooks/useCheckScaleTypeLov';
import API from '@/services/APIs';

interface Props {
  isActive: boolean;
  scaleSiteIdNmbr: string;
}

/** Sentinel for the legacy "All" filter option (no type-code restriction). */
const ALL_TYPES = '';

const CheckScalesTab: FC<Props> = ({ isActive, scaleSiteIdNmbr }) => {
  const { userToken } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [typeCodeFilter, setTypeCodeFilter] = useState<string>(ALL_TYPES);

  const normalizedScaleSiteIdNmbr = scaleSiteIdNmbr.trim();

  const tabQuery = useQuery({
    queryKey: ['scale-site-check-scales', normalizedScaleSiteIdNmbr, typeCodeFilter],
    queryFn: async () => {
      const token = await userToken();
      return API.checkScale.getScaleSiteCheckScales(
        normalizedScaleSiteIdNmbr,
        typeCodeFilter === ALL_TYPES ? undefined : typeCodeFilter,
        token,
      );
    },
    enabled: isActive && normalizedScaleSiteIdNmbr.length > 0,
  });

  const { options: typeOptions, descriptions: typeDescriptions } = useCheckScaleTypeLov(isActive);

  // In the card's header, as nr-cbr's "Add …" buttons.
  const addCheckScale = (
    <PermissionGate permission={PERMISSIONS.CHECK_SCALE_CREATE}>
      <Button kind="tertiary" type="button" size="sm" onClick={() => navigate('/check-scales/create')}>
        Add Check Scale
      </Button>
    </PermissionGate>
  );

  if (normalizedScaleSiteIdNmbr.length === 0) {
    return (
      <div className="scs__tab-view__panel">
        <RecordCard title="Check Scales" icon={Scales}>
          <p className="record-card__empty">No scale site number is available for this record.</p>
        </RecordCard>
      </div>
    );
  }

  const checkScales = tabQuery.data?.checkScales ?? [];
  const loaded = !tabQuery.isPending && !tabQuery.isError;

  return (
    <div className="scs__tab-view__panel">
      <RecordCard
        title="Check Scales"
        icon={Scales}
        testId="scale-site-section-check-scales"
        action={addCheckScale}
      >
        {tabQuery.isPending ? <SkeletonText paragraph lineCount={6} /> : null}

        {!tabQuery.isPending && tabQuery.isError ? (
          <InlineNotification
            kind="error"
            lowContrast
            hideCloseButton
            title="Could not load check scales"
            subtitle={
              tabQuery.error?.message ?? 'The check scales for this scale site could not be retrieved.'
            }
          />
        ) : null}

        {loaded ? (
          <>
            <div className="record-card__toolbar">
              <Select
                id="scale-site-check-scales-filter"
                labelText="Filter"
                size="sm"
                value={typeCodeFilter}
                onChange={(event) => setTypeCodeFilter(event.target.value)}
              >
                <SelectItem value={ALL_TYPES} text="All" />
                {typeOptions.map((item) => (
                  <SelectItem
                    key={String(item.code)}
                    value={String(item.code)}
                    text={String(item.description ?? item.code)}
                  />
                ))}
              </Select>
            </div>

            {checkScales.length === 0 ? (
              <p className="record-card__empty">
                This scale site does not have any check scales for the selected filter.
              </p>
            ) : (
              <div className="record-card__table-scroll">
                <CheckScaleSummaryTable
                  rows={checkScales}
                  checkScaleTypeDescriptions={typeDescriptions}
                  backTo={`${location.pathname}${location.search}`}
                />
              </div>
            )}
          </>
        ) : null}
      </RecordCard>
    </div>
  );
};

export default CheckScalesTab;
