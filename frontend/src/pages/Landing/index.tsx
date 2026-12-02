import { Login } from '@carbon/icons-react';
import { Column, Grid, InlineNotification } from '@carbon/react';
import { useQuery } from '@tanstack/react-query';
import DOMPurify from 'dompurify';

import logoRev from '@/assets/img/bc-gov-logo-rev.png';
import bcGovLogo from '@/assets/img/bc-gov-logo.png';
import Button from '@/components/core/Button';
import PageTitle from '@/components/core/PageTitle';
import LandingImg from '@/assets/img/landing.jpg';
import { hasWelcomeAccess } from '@/context/auth/authUtils';
import { SESSION_EXPIRED_FLAG } from '@/context/auth/refreshSession';
import { useAuth } from '@/context/auth/useAuth';
import { useTheme } from '@/context/theme/useTheme';
import useBreakpoint from '@/hooks/useBreakpoint';
import type { BreakpointType } from '@/hooks/useBreakpoint/types';
import API from '@/services/APIs';
import { WELCOME_SUMMARY_QUERY_KEY } from '@/config/react-query/queryKeys';
import type { WelcomeSummary } from '@/services/welcome.service';

import { useEffect, useState, type FC } from 'react';
import { useNavigate } from 'react-router-dom';

import './index.scss';

const LandingPage: FC = () => {
  const breakpoint = useBreakpoint();
  const { theme } = useTheme();
  const { isLoggedIn, isLoading, user, userToken, login } = useAuth();
  const navigate = useNavigate();

  // As nr-cbr: say once why the user is back here when their session ended on its own (idle timeout,
  // or a token that could no longer be renewed). Read-and-clear, so a refresh doesn't repeat it.
  const [sessionExpired, setSessionExpired] = useState(false);
  useEffect(() => {
    try {
      if (sessionStorage.getItem(SESSION_EXPIRED_FLAG) === '1') {
        setSessionExpired(true);
        sessionStorage.removeItem(SESSION_EXPIRED_FLAG);
      }
    } catch {
      /* storage disabled — no notice */
    }
  }, []);

  // A logged-in user without any defined role may not view the welcome page;
  // send them to the unauthorized page just like the protected routes do.
  const isAuthorized = isLoggedIn && hasWelcomeAccess(user);

  useEffect(() => {
    if (!isLoading && isLoggedIn && !isAuthorized) {
      navigate('/unauthorized', { replace: true });
    }
  }, [isLoading, isLoggedIn, isAuthorized, navigate]);

  /** Vertical rhythm of the signed-out view (same scale as nr-cbr's landing page). */
  const elementGapMap: Record<BreakpointType, number> = { max: 6, xlg: 6, lg: 6, md: 3, sm: 2.5 };
  const elementGap = elementGapMap[breakpoint] || elementGapMap.sm;

  const welcomeQuery = useQuery<WelcomeSummary, Error>({
    queryKey: WELCOME_SUMMARY_QUERY_KEY,
    queryFn: async () => {
      const token = await userToken();
      return API.welcome.getWelcomeSummary(token);
    },
    staleTime: 5 * 60 * 1000,
    enabled: isAuthorized,
  });

  const summary = welcomeQuery.data;

  // Signed out: the sign-in screen, laid out like nr-cbr's landing page (logo, app name, full name,
  // login buttons; cover image filling the right half).
  if (!isLoggedIn) {
    return (
      <div className="landing-login">
        <Grid fullWidth className="landing-login__grid">
          <Column className="landing-login__content-col" sm={4} md={8} lg={8}>
            <div className="landing-login__content" style={{ gap: `${elementGap}rem` }}>
              <div>
                <img
                  src={theme === 'g100' ? logoRev : bcGovLogo}
                  alt="BC Government"
                  width={160}
                  className="landing-login__logo"
                />
              </div>

              <h1 data-testid="landing-title" className="landing-login__title">
                SCS
              </h1>

              <p data-testid="landing-subtitle" className="landing-login__subtitle">
                Scale Administration and Control System
              </p>

              {sessionExpired && (
                <InlineNotification
                  kind="warning"
                  lowContrast
                  hideCloseButton
                  data-testid="landing-session-expired"
                  title="You've been logged out"
                  subtitle="Your session expired for security reasons and any unsaved changes were lost. Log in again to continue."
                />
              )}

              <div className="landing-login__buttons">
                <Button
                  type="button"
                  renderIcon={Login}
                  data-testid="landing-button__idir"
                  className="landing-login__btn"
                  onClick={() => login('IDIR')}
                >
                  Log in with IDIR
                </Button>
                <Button
                  type="button"
                  kind="tertiary"
                  renderIcon={Login}
                  data-testid="landing-button__bceid"
                  className="landing-login__btn"
                  id="bceid-login-btn"
                  onClick={() => login('BCEIDBUSINESS')}
                >
                  Log in with Business BCeID
                </Button>
              </div>
            </div>
          </Column>
          <Column className="landing-login__img-col" sm={4} md={8} lg={8}>
            <img src={LandingImg} alt="Landing cover" className="landing-login__img" />
          </Column>
        </Grid>
      </div>
    );
  }

  // Signed in: the Dashboard, laid out like nr-cbr's (page title, an introduction, then the
  // administrator's Current News). Nothing while an unauthorized user is
  // being redirected to /unauthorized.
  if (!isAuthorized) {
    return null;
  }

  return (
    <Grid fullWidth className="welcome-page">
      <PageTitle title="Dashboard" subtitle="Welcome to the Scale Administration and Control System." />


      <Column sm={4} md={8} lg={12}>
        <section className="welcome-section">
          <h2 className="welcome-section__heading">Introduction</h2>
          <p className="welcome-section__body">
            The Scale Administration and Control System (SCS) supports the Ministry&apos;s risk
            rating, administrative and data control requirements for the Cruising, Scaling, and
            Waste programs.
          </p>
        </section>
      </Column>

      <Column sm={4} md={8} lg={12}>
        <section className="welcome-section" data-testid="welcome-current-news">
          <h2 className="welcome-section__heading">Current News</h2>
          {welcomeQuery.isError && (
            <p className="welcome-section__none">Current news is unavailable.</p>
          )}
          {!welcomeQuery.isError && summary?.currentNews && (
            <div
              className="welcome-section__body welcome-section__news"
              dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(summary.currentNews) }}
            />
          )}
          {!welcomeQuery.isError && welcomeQuery.isSuccess && !summary?.currentNews && (
            <p className="welcome-section__none">There is no current news at the moment.</p>
          )}
        </section>
      </Column>
    </Grid>
  );
};

export default LandingPage;
