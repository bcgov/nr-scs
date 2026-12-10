import ScaleSiteInspectionViewPage from '@/pages/View/ScaleSiteInspection';

/**
 * The old edit route, `/scale-sites/:scaleSiteIdNmbr/inspections/edit/:inspectionId`, kept working
 * (and kept gated on update in routes/routePaths.tsx): the inspection is now edited in place on its
 * view (nr-cbr's pattern), so the route renders the view with the edit open. The form, its validation
 * and its payload live in pages/View/ScaleSiteInspection (`ScaleSiteInspectionEditForm`, `editLogic`).
 */
const ScaleSiteInspectionEditPage = () => <ScaleSiteInspectionViewPage initialEditing />;

export default ScaleSiteInspectionEditPage;
