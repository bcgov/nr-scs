import { SideNav, SideNavItems, SideNavLink, SideNavMenu, SideNavMenuItem } from '@carbon/react';
import { type FC, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';

import { hasWelcomeAccess } from '@/context/auth/authUtils';
import { useAuth } from '@/context/auth/useAuth';
import { usePermissions } from '@/context/auth/usePermissions';
import { useLayout } from '@/context/layout/useLayout';
import {
  NAVIGATION_ITEMS,
  filterNavigation,
  isNavGroup,
  releasedNavigation,
  showsAllNavigation,
  type NavGroupItem,
  type NavItem,
  type NavLinkItem,
} from '@/routes/navigation';

import './index.scss';

/**
 * The side nav, laid out as in nr-cbr: from lg a 3rem icon rail when collapsed and the full panel
 * when expanded (the content margin tracks it); below lg a drawer over the content. The entries are
 * SCS's own role-filtered tree (routes/navigation.ts).
 */
export const LayoutSideNav: FC = () => {
  const { isSideNavExpanded, openSideNav } = useLayout();
  const { user } = useAuth();
  const { can } = usePermissions();
  const location = useLocation();

  // A user with no recognised SCS role gets no navigation at all (legacy SecurityFilter); everyone
  // else sees only the entries their permissions reveal, so no link can lead to /unauthorized.
  // Only the pages released to the business for testing are in the menu (RELEASED_NAV_PATHS), unless
  // VITE_SHOW_ALL_NAV is set.
  const visibleItems = useMemo(() => {
    if (!hasWelcomeAccess(user)) {
      return [];
    }
    const menu = showsAllNavigation() ? NAVIGATION_ITEMS : releasedNavigation(NAVIGATION_ITEMS);
    return filterNavigation(menu, can);
  }, [user, can]);

  /** On this page, or on a record page beneath it (e.g. /scalers/view/123 under Scalers). */
  const matches = (path: string) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);

  /**
   * The one entry the user is on: of every link that matches, the most specific (longest path). Without
   * this, /scalers/create lit both Create › Scaler and Queries › Scalers, whose /scalers it starts with.
   */
  const activePath = useMemo(() => {
    const paths: string[] = [];
    const collect = (items: readonly (NavLinkItem | NavGroupItem)[]) => {
      for (const item of items) {
        if (isNavGroup(item)) {
          collect(item.children);
        } else if (matches(item.path)) {
          paths.push(item.path);
        }
      }
    };
    collect(visibleItems);
    return paths.reduce<string | undefined>(
      (best, path) => (!best || path.length > best.length ? path : best),
      undefined,
    );
    // `matches` reads only location.pathname.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleItems, location.pathname]);

  const isOnLink = (item: NavLinkItem) => item.path === activePath;

  /** The deepest link in this group the user is on, if any. */
  const activeLink = (group: NavGroupItem): NavLinkItem | undefined => {
    for (const child of group.children) {
      if (isNavGroup(child)) {
        const found = activeLink(child);
        if (found) {
          return found;
        }
      } else if (isOnLink(child)) {
        return child;
      }
    }
    return undefined;
  };

  /** A leaf entry at the top level: a link straight to its page. */
  const renderNavLink = (item: NavLinkItem) => (
    <SideNavLink
      data-testid={`side-nav-link-${item.name}`}
      key={item.name}
      as={Link}
      to={item.path}
      isActive={isOnLink(item)}
      renderIcon={item.icon}
    >
      {item.name}
    </SideNavLink>
  );

  /**
   * A group in the collapsed rail: a button that expands the nav, and nothing else. It does not
   * navigate — the icon names none of the group's pages. Its label ("Queries: Scalers") is also the
   * hover tooltip, so the user can tell which page they are on.
   */
  const renderRailGroup = (group: NavGroupItem) => {
    const current = activeLink(group);
    return (
      <SideNavLink
        data-testid={`side-nav-section-${group.name}`}
        key={group.name}
        as="button"
        type="button"
        isActive={Boolean(current)}
        renderIcon={group.icon}
        aria-expanded={false}
        onClick={openSideNav}
      >
        {current ? `${group.name}: ${current.name}` : group.name}
      </SideNavLink>
    );
  };

  /** A group in the expanded panel: a disclosure listing its pages (and nested groups). */
  const renderGroup = (group: NavGroupItem, depth = 0) => {
    const active = Boolean(activeLink(group));
    return (
      <SideNavMenu
        data-testid={`side-nav-group-${group.name}`}
        key={group.name}
        title={group.name}
        renderIcon={depth === 0 ? group.icon : undefined}
        className={depth > 0 ? 'nested-group' : undefined}
        isActive={active}
        defaultExpanded={active}
      >
        {group.children.map((child) =>
          isNavGroup(child) ? (
            renderGroup(child, depth + 1)
          ) : (
            <SideNavMenuItem
              data-testid={`side-nav-menu-item-${child.name}`}
              key={child.name}
              as={Link}
              to={child.path}
              isActive={isOnLink(child)}
            >
              {child.name}
            </SideNavMenuItem>
          ),
        )}
      </SideNavMenu>
    );
  };

  return (
    <SideNav
      expanded
      isPersistent={false}
      isChildOfHeader
      aria-label="Side navigation"
      className={`side-nav-drawer${isSideNavExpanded ? ' side-nav-drawer--open' : ''}`}
    >
      <SideNavItems>
        {visibleItems.map((item: NavItem) => {
          if (!isNavGroup(item)) {
            return renderNavLink(item);
          }
          return isSideNavExpanded ? renderGroup(item) : renderRailGroup(item);
        })}
      </SideNavItems>
    </SideNav>
  );
};
