import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/APIs', () => import('@/config/tests/apiMock'));

// Desktop: the side nav starts expanded (the full panel). Mutable so a test can collapse it to
// the rail (see the rail test below).
const breakpoint = vi.hoisted(() => ({ current: 'lg' }));
vi.mock('@/hooks/useBreakpoint', () => ({ default: () => breakpoint.current }));

import { resetApiMock } from '@/config/tests/apiMock';
import { renderWithProviders } from '@/config/tests/renderWithProviders';
import { LayoutProvider } from '@/context/layout/LayoutProvider';

import { PreferenceProvider } from '@/context/preference/PreferenceProvider';
import { ThemeProvider } from '@/context/theme/ThemeProvider';

import { LayoutSideNav } from './index';

beforeEach(() => {
  resetApiMock();
  breakpoint.current = 'lg';
});

const renderNav = (options: Record<string, unknown> = {}) =>
  renderWithProviders(
    <PreferenceProvider>
    <ThemeProvider>
      <LayoutProvider>
        <LayoutSideNav />
      </LayoutProvider>
    </ThemeProvider>
    </PreferenceProvider>,
    options,
  );

describe('LayoutSideNav', () => {
  it('offers an administrator the navigation, grouped into menus', () => {
    renderNav();

    // Carbon drops unknown props on SideNavMenu, so only the menu items carry a test id.
    expect(document.querySelectorAll('[data-testid^="side-nav-menu-item-"]').length).toBeGreaterThan(0);
    expect(document.querySelectorAll('.cds--side-nav__submenu').length).toBeGreaterThan(0);
  });

  it('marks the current page active and expands the group that holds it', () => {
    const first = renderNav();
    const href = document.querySelector('[data-testid^="side-nav-menu-item-"]')?.getAttribute('href') ?? '/';
    first.unmount();

    renderNav({ route: href });

    expect(
      document.querySelector('[aria-current="page"], .cds--side-nav__link--current, .cds--side-nav__menu-item--current'),
    ).not.toBeNull();
    expect(document.querySelector('.cds--side-nav__submenu[aria-expanded="true"]')).not.toBeNull();
  });

  /** The links Carbon marks current (`cds--side-nav__link--current`), by where they go. */
  const currentItems = () =>
    [...document.querySelectorAll('a.cds--side-nav__link--current')].map((el) => el.getAttribute('href'));

  it('marks only the most specific entry: Create › Scaler on /scalers/create, not Queries › Scalers too', () => {
    renderNav({ route: '/scalers/create' });

    expect(new Set(currentItems())).toEqual(new Set(['/scalers/create']));
  });

  it('still marks Queries › Scalers on a scaler record beneath it', () => {
    renderNav({ route: '/scalers/view/0001' });

    expect(new Set(currentItems())).toEqual(new Set(['/scalers']));
  });

  it('collapses each menu to a single rail button that opens the nav', () => {
    // Below lg the nav starts collapsed; groups render as rail buttons, not disclosures.
    breakpoint.current = 'sm';
    renderNav();

    const queries = screen.getByTestId('side-nav-section-Queries');
    expect(queries.tagName).toBe('BUTTON');
    expect(document.querySelectorAll('[data-testid^="side-nav-menu-item-"]').length).toBe(0);
  });

  it('shows nothing to a user without welcome access', () => {
    renderNav({ roles: [] });

    expect(document.querySelectorAll('[data-testid^="side-nav-"]').length).toBe(0);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
