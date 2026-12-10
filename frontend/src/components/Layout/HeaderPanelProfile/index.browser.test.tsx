import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import HeaderPanelProfile from './index';

const mockLogout = vi.fn();
const mockToggleTheme = vi.fn();
const mockUser = {
  displayName: 'Doe, Jane',
  firstName: 'Jane',
  lastName: 'Doe',
  userName: 'JDOE',
  idpProvider: 'IDIR',
  email: 'jane@example.com',
};

vi.mock('@/context/theme/useTheme', () => ({
  useTheme: () => ({ theme: 'white', setTheme: vi.fn(), toggleTheme: mockToggleTheme }),
}));

vi.mock('@/context/auth/useAuth', () => ({
  useAuth: () => ({ logout: mockLogout, user: mockUser }),
}));

const renderProfile = () => {
  render(<HeaderPanelProfile />);
};

describe('HeaderPanelProfile', () => {
  beforeEach(() => {
    mockLogout.mockClear();
  });

  it('renders the current user details', () => {
    renderProfile();

    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
    expect(screen.getByText('IDIR: JDOE')).toBeInTheDocument();
    expect(screen.getByText('Email: jane@example.com')).toBeInTheDocument();
    expect(screen.getByText('Change theme')).toBeInTheDocument();
    expect(screen.getByText('Log out')).toBeInTheDocument();
  });

  it('calls logout when Log out is clicked', () => {
    renderProfile();

    fireEvent.click(screen.getByText('Log out'));
    expect(mockLogout).toHaveBeenCalled();
  });

  it('toggles the theme when Change theme is clicked', () => {
    renderProfile();

    fireEvent.click(screen.getByText('Change theme'));
    expect(mockToggleTheme).toHaveBeenCalled();
  });
});
