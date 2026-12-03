import type { FC } from 'react';
import { useParams } from 'react-router-dom';

import MarkSiteDesignationViewPage from '@/pages/View/MarkSiteDesignation';

/**
 * The old edit address, `/mark-site-designations/edit/:authorizationId`: the record's own page with its
 * editor already open (the record is edited in place, as nr-cbr does). The route keeps its MSD_UPDATE
 * gate in `routes/routePaths.tsx`. Cancel and a successful save leave for the record's view address.
 */
const MarkSiteDesignationEditPage: FC = () => {
  const { authorizationId } = useParams<{ authorizationId: string }>();
  return <MarkSiteDesignationViewPage authorizationId={authorizationId ?? ''} initialEditing />;
};

export default MarkSiteDesignationEditPage;
