import { Asleep, Light, Logout } from '@carbon/icons-react';
import { SideNavLink } from '@carbon/react';
import { type FC } from 'react';

import AvatarImage from '@/components/Layout/AvatarImage';
import { useAuth } from '@/context/auth/useAuth';
import { useTheme } from '@/context/theme/useTheme';

import ClientSwitcher from './ClientSwitcher';
import MockRoleClientPicker from './MockRoleClientPicker';
import './index.scss';

/** Friendly label for the user's identity provider (falls back to IDIR). */
const PROVIDER_LABELS: Record<string, string> = {
  IDIR: 'IDIR',
  BCEIDBUSINESS: 'Business BCeID',
};

/**
 * The profile panel's contents, as in nr-cbr: who is signed in, then "Change theme" and "Log out".
 * SCS adds the forest-client switcher (external users acting for more than one client) and, in dev
 * builds only, the mock role/client picker.
 */
const HeaderPanelProfile: FC = () => {
  const { theme, toggleTheme } = useTheme();
  const { logout, user } = useAuth();

  const providerLabel = PROVIDER_LABELS[user?.idpProvider ?? ''] ?? 'IDIR';
  const fullName =
    [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.displayName || '';

  return (
    <div className="my-profile-container">
      {user != null && (
        <>
          <div className="user-info-section">
            <div className="user-image">
              <AvatarImage userName={fullName} size="large" />
            </div>
            <div className="user-data">
              <p className="user-name">{fullName}</p>
              <p>{`${providerLabel}: ${user.userName ?? ''}`}</p>
              <p>{`Email: ${user.email ?? ''}`}</p>
            </div>
          </div>
          <div className="profile-extras">
            <ClientSwitcher />
            {/*
              Developer-only mock role/client controls. `import.meta.env.DEV` is a build-time
              literal, so this branch is dead code (tree-shaken) in production builds; the picker
              also renders nothing unless the mock auth provider is active.
            */}
            {import.meta.env.DEV && <MockRoleClientPicker />}
          </div>
          <hr className="divisory" />
        </>
      )}
      <nav className="account-nav" aria-label="Account">
        <ul>
          <SideNavLink
            className="cursor-pointer"
            renderIcon={theme === 'g100' ? Light : Asleep}
            onClick={toggleTheme}
          >
            Change theme
          </SideNavLink>
          <SideNavLink className="cursor-pointer" renderIcon={Logout} onClick={logout}>
            Log out
          </SideNavLink>
        </ul>
      </nav>
    </div>
  );
};

export default HeaderPanelProfile;
