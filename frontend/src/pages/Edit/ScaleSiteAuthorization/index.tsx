import { type FC } from 'react';

import ScaleSiteAuthorizationViewPage from '@/pages/View/ScaleSiteAuthorization';

/**
 * `/scale-site-authorizations/edit/:id`, kept working since editing moved into the record (nr-cbr's edit
 * in place): the view, with its edit already open. Cancel and Save changes then go to the view's own
 * route. The route keeps its SCALE_SITE_AUTHORIZATION_UPDATE gate in routes/routePaths.tsx.
 */
const ScaleSiteAuthorizationEditPage: FC = () => <ScaleSiteAuthorizationViewPage initialEditing />;

export default ScaleSiteAuthorizationEditPage;
