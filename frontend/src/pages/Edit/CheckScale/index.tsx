import type { FC } from 'react';

import CheckScaleViewPage from '@/pages/View/CheckScale';

/**
 * `/check-scales/edit/:checkScaleId`: the check scale is edited in place on its view (nr-cbr's edit in
 * place), so this route renders the view with that edit already open. Kept so existing links and
 * bookmarks still land in the editor; the route keeps its CHECK_SCALE_UPDATE gate.
 */
const CheckScaleEditPage: FC = () => <CheckScaleViewPage initialEditing />;

export default CheckScaleEditPage;
