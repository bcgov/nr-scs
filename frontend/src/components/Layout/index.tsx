import { Content, HeaderContainer, Loading } from '@carbon/react';
import { useQuery } from '@tanstack/react-query';
import { Outlet } from 'react-router-dom';

import { isSystemAdministrator } from '@/context/auth/authUtils';
import { useAuth } from '@/context/auth/useAuth';
import { LayoutProvider } from '@/context/layout/LayoutProvider';
import { useLayout } from '@/context/layout/useLayout';
import SystemDisabled from '@/pages/SystemDisabled';
import API from '@/services/APIs';

import { LayoutHeader } from './LayoutHeader';

import type { FC, ReactNode } from 'react';

import './index.scss';

/** The page area. Its left margin tracks the side nav (rail or expanded), as in nr-cbr. */
const LayoutContent: FC<{ children: ReactNode; isLoggedIn: boolean }> = ({
  children,
  isLoggedIn,
}) => {
  const { isSideNavExpanded } = useLayout();
  const classes = ['app-content'];
  if (!isLoggedIn) {
    classes.push('app-content--no-sidenav');
  } else if (isSideNavExpanded) {
    classes.push('layout-content--side-nav-expanded');
  }
  return <Content className={classes.join(' ')}>{children}</Content>;
};

const Layout: FC = () => {
  const { isLoading, isLoggedIn, user } = useAuth();

  // WebADE-style enable/disable gate: only authenticated NON-administrators can be routed to the
  // disabled interstitial. Administrators always reach the app (e.g. to re-enable it), and the
  // login flow stays available for unauthenticated visitors. This mirrors how the legacy
  // WebADEFilter let privileged users through and forwarded everyone else to scsDisabled.jsp.
  const enforceDisableCheck = isLoggedIn && !isSystemAdministrator(user);

  const { data: systemStatus, isLoading: isStatusLoading } = useQuery({
    queryKey: ['system-status'],
    queryFn: () => API.systemStatus.getSystemStatus(),
    enabled: enforceDisableCheck,
    staleTime: 60_000,
  });

  if (isLoading) {
    return <Loading withOverlay />;
  }

  if (enforceDisableCheck) {
    // Wait for the status probe before rendering, so a disabled system never briefly flashes app UI.
    if (isStatusLoading) {
      return <Loading withOverlay />;
    }
    if (systemStatus?.enabled === false) {
      return <SystemDisabled />;
    }
  }

  return (
    <>
      <LayoutProvider>
        {isLoggedIn && <HeaderContainer render={LayoutHeader} />}
        <LayoutContent isLoggedIn={isLoggedIn}>
          {/* The Outlet component renders the matched child route's element */}
          <Outlet />
        </LayoutContent>
      </LayoutProvider>
    </>
  );
};

export default Layout;
