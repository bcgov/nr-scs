import { type FC } from 'react';

import ScalerAuthorizationViewPage from '@/pages/View/ScalerAuthorization';

/**
 * `/scaler-authorizations/edit/:id`, kept working since editing moved into the record (nr-cbr's edit in
 * place): the view, with its edit already open. Cancel and Save changes then go to the view's own route.
 * The route keeps its SCALER_AUTHORIZATION_UPDATE gate in routes/routePaths.tsx.
 */
const ScalerAuthorizationEditPage: FC = () => <ScalerAuthorizationViewPage initialEditing />;

export default ScalerAuthorizationEditPage;
