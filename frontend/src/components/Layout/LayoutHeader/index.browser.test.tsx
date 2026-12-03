import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';

import { LayoutHeader } from '@/components/Layout/LayoutHeader';

const mockToggleSideNav = vi.fn();

vi.mock('@/components/Layout/LayoutHeader/LayoutHeaderGlobalBar', () => ({
  __esModule: true,
  default: () => <div data-testid="layout-header-global-bar" />,
}));

vi.mock('@/components/Layout/LayoutHeaderPanel', () => ({
  LayoutHeaderPanel: () => <div data-testid="layout-header-panel" />,
}));

vi.mock('@/components/Layout/LayoutSideNav', () => ({
  LayoutSideNav: () => <div data-testid="layout-side-nav" />,
}));

vi.mock('@/components/Layout/ThemeToggle', () => ({
  __esModule: true,
  default: () => <div data-testid="theme-toggle" />,
}));

vi.mock('@/context/auth/useAuth', () => ({
  useAuth: () => ({ isLoggedIn: true }),
}));

vi.mock('@/context/layout/useLayout', () => ({
  useLayout: () => ({
    isSideNavExpanded: false,
    toggleSideNav: mockToggleSideNav,
    closeSideNav: vi.fn(),
  }),
}));

const renderHeader = () => {
  render(
    <MemoryRouter>
      <LayoutHeader />
    </MemoryRouter>,
  );
};

describe('LayoutHeader', () => {
  beforeEach(() => {
    mockToggleSideNav.mockClear();
  });

  it('renders header with the SCS name and full name', () => {
    renderHeader();

    const header = screen.getByTestId('bc-header__header');
    expect(header).toBeInTheDocument();
    // As in nr-cbr: the short name as Carbon's prefix, then the full name.
    expect(screen.getByText('SCS')).toBeInTheDocument();
    expect(screen.getByText('Scale Administration and Control System')).toBeInTheDocument();
    // The theme toggle and profile button live in the global bar.
    expect(screen.getByTestId('layout-header-global-bar')).toBeInTheDocument();
  });

  it('calls toggleSideNav when the menu button is clicked', () => {
    renderHeader();

    const toggleButton = screen.getByLabelText(/open menu/i);
    expect(toggleButton).toBeInTheDocument();

    fireEvent.click(toggleButton);
    expect(mockToggleSideNav).toHaveBeenCalledTimes(1);
  });
});
