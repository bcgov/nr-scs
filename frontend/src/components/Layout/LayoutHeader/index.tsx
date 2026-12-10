import { Header, HeaderMenuButton, HeaderName, SkipToContent } from '@carbon/react';
import { type FC } from 'react';
import { Link } from 'react-router-dom';

import { LayoutHeaderPanel } from '@/components/Layout/LayoutHeaderPanel';
import { LayoutSideNav } from '@/components/Layout/LayoutSideNav';
import { useLayout } from '@/context/layout/useLayout';

import LayoutHeaderGlobalBar from './LayoutHeaderGlobalBar';

import './index.scss';

const APP_NAME = 'SCS';
const APP_FULL_NAME = 'Scale Administration and Control System';

/** The blue header bar, as in nr-cbr. Only rendered for a signed-in user (see Layout). */
export const LayoutHeader: FC = () => {
  const { isSideNavExpanded, toggleSideNav, closeSideNav } = useLayout();

  const handleMenuButtonClick = () => {
    if (isSideNavExpanded) {
      closeSideNav();
    } else {
      toggleSideNav();
    }
  };

  return (
    <Header aria-label={APP_NAME} className="bc-header" data-testid="bc-header__header">
      <SkipToContent />
      <HeaderMenuButton
        aria-label={isSideNavExpanded ? 'Close menu' : 'Open menu'}
        isActive={isSideNavExpanded}
        onClick={handleMenuButtonClick}
      />
      {/* The app name renders in Carbon's prefix style (regular weight) ahead of the bold full
          name. */}
      <HeaderName as={Link} to="/dashboard" prefix={APP_NAME}>
        {APP_FULL_NAME}
      </HeaderName>

      <LayoutHeaderGlobalBar />
      <LayoutHeaderPanel />
      <LayoutSideNav />
    </Header>
  );
};
