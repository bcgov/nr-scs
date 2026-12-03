import { type FC } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';

import Layout from '@/components/Layout';
import ScrollToTop from '@/components/ScrollToTop';
import SessionTimeout from '@/components/SessionTimeout';
import { useAuth } from '@/context/auth/useAuth';
import { APP_ROUTES } from '@/routes/routePaths';
import { getAppBasePath } from '@/utils/appBasePath';

const App: FC = () => {
  const { isLoggedIn } = useAuth();

  return (
    <>
      {/* As nr-cbr: while signed in, warn after 20 minutes idle and sign out at 25 ("Stay logged in"
          renews the session), and keep the token fresh while the user is active. */}
      {isLoggedIn && <SessionTimeout />}
      {/*
        BrowserRouter should wrap the entire application that uses routing.
        It's placed here to keep main.tsx focused on providers.
      */}
      <BrowserRouter basename={getAppBasePath()}>
        {/* Each navigation starts at the top of the new page, not where the last one was left. */}
        <ScrollToTop />
        <Routes>
          <Route element={<Layout />}>
            {APP_ROUTES.map((route) => (
              <Route
                key={route.id}
                path={route.path}
                element={route.element}
                errorElement={route.errorElement}
              />
            ))}
          </Route>
        </Routes>
      </BrowserRouter>
    </>
  );
};

export default App;
