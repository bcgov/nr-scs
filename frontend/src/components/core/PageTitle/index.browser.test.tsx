// src/components/PageTitle/PageTitle.browser.test.tsx

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect } from 'vitest';

import PageTitleProvider from '@/context/pageTitle/PageTitleProvider';

import PageTitle from './index';

// Helper function to render PageTitle with props
const renderPageTitle = (
  props: React.ComponentProps<typeof PageTitle> & { children?: React.ReactNode },
) => {
  render(
    <MemoryRouter>
      <PageTitleProvider>
        <PageTitle {...props}>{props.children}</PageTitle>
      </PageTitleProvider>
    </MemoryRouter>,
  );
};

describe('PageTitle (browser)', () => {
  it('renders title and subtitle', () => {
    renderPageTitle({ title: 'Test Title', subtitle: 'Test Subtitle' });

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Test Title');
    expect(screen.getByText('Test Subtitle')).toBeInTheDocument();
  });

  it('renders breadcrumbs', async () => {
    const user = userEvent.setup();

    const breadCrumbs = [
      { name: 'Home', path: '/' },
      { name: 'Dashboard', path: '/dashboard' },
    ];

    renderPageTitle({ title: 'With Breadcrumbs', breadCrumbs });

    const dashboardCrumb = screen.getByText('Dashboard');
    expect(dashboardCrumb).toBeInTheDocument();

    // We're not mocking navigation here — just verifying it doesn't crash
    await user.click(dashboardCrumb);
  });

  it('leads back the way the user came: a site reached from a scaler shows the scaler, not its own search', () => {
    const fromScaler = [
      { name: 'Queries', path: '/client' },
      { name: 'Scaler Search', path: '/scalers' },
      { name: 'Scaler 0001', path: '/scalers/view/0001?tab=authorizations' },
    ];
    render(
      <MemoryRouter initialEntries={[{ pathname: '/scale-sites/view/6SL', state: { trail: fromScaler } }]}>
        <PageTitleProvider>
          <PageTitle
            title="Scale Site 6SL"
            breadCrumbs={[
              { name: 'Queries', path: '/client' },
              { name: 'Scale Site Search', path: '/scale-sites' },
            ]}
          />
        </PageTitleProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText('Scaler 0001')).toBeInTheDocument();
    expect(screen.getByText('Scaler Search')).toBeInTheDocument();
    expect(screen.queryByText('Scale Site Search')).not.toBeInTheDocument();
  });

  it('renders the experimental tag when experimental is true', () => {
    renderPageTitle({ title: 'Experimental Page', experimental: true });
    // UnderConstructionTag renders a tag with text 'Under Construction' by default
    expect(screen.getByText(/under construction/i)).toBeInTheDocument();
  });

  it('renders children components', () => {
    renderPageTitle({
      title: 'With Children',
      children: <span data-testid="custom-child">Child Content</span>,
    });
    expect(screen.getByTestId('custom-child')).toHaveTextContent('Child Content');
  });
});
