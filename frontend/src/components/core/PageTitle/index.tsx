import { Breadcrumb, BreadcrumbItem, Column } from '@carbon/react';
import { useEffect, useMemo, type FC } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import Subtitle from '@/components/core/Subtitle';
import UnderConstructionTag from '@/components/core/Tags/UnderConstructionTag';
import { publishTrail, resolveTrail, trailFromState } from '@/context/breadcrumbTrail';
import { usePageTitle } from '@/context/pageTitle/usePageTitle';
import { detached } from '@/utils/detached';

import { type BreadCrumbType } from './types';

import './index.scss';

/**
 * Props for the PageTitle component.
 *
 * @property {string} title - The main title text for the page.
 * @property {string} [subtitle] - Optional subtitle text for the page.
 * @property {boolean} [experimental] - If true, displays an "Under construction" tag.
 * @property {React.ReactNode} [children] - Optional elements to render next to the title.
 * @property {BreadCrumbType[]} [breadCrumbs] - Optional array of breadcrumb objects for navigation.
 */
interface PageTitleProps {
  title: string;
  subtitle?: string;
  experimental?: boolean;
  children?: React.ReactNode;
  breadCrumbs?: BreadCrumbType[];
  /**
   * Take part in the breadcrumb trail (context/breadcrumbTrail): show the trail the user came by and
   * publish this page's. Off for a title inside a dialog (a search used as a picker), which must not
   * replace the trail of the record page behind it.
   */
  trail?: boolean;
  noGutter?: boolean;
  useColumn?: boolean;
}

/**
 * PageTitle provides a standardized header for pages, including a title, optional subtitle, breadcrumbs, and an experimental tag.
 * It helps maintain consistent page layouts and navigation.
 *
 * @param {PageTitleProps} props - The props for the component.
 * @returns {JSX.Element} The rendered PageTitle component.
 */
const PageTitle: FC<PageTitleProps> = ({
  title,
  subtitle,
  experimental,
  children,
  breadCrumbs,
  trail = true,
  noGutter,
  useColumn = true,
}: PageTitleProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { setPageTitle } = usePageTitle();

  useEffect(() => {
    setPageTitle();
  }, [setPageTitle]);

  // The way the user came (context/breadcrumbTrail): the trail the link here carried, or this page's
  // own default crumbs; and the trail this page passes on to the links that leave it.
  const defaultsKey = JSON.stringify(breadCrumbs ?? []);
  const { breadCrumbs: shownCrumbs, passOn } = useMemo(
    () =>
      resolveTrail(trail ? trailFromState(location.state) : null, JSON.parse(defaultsKey), {
        name: title,
        pathname: location.pathname,
        search: location.search,
      }),
    [defaultsKey, location.pathname, location.search, location.state, title, trail],
  );

  useEffect(() => {
    if (trail) {
      publishTrail(passOn);
    }
  }, [passOn, trail]);

  const columnClassName = `page-title-col${noGutter ? ' page-title-col--no-gutter' : ''}`;

  const content = (
    <>
      {shownCrumbs.length ? (
        <Breadcrumb className="page-title-breadcrumb">
          {shownCrumbs.map((crumb, i) => (
            crumb.path ? (
                <BreadcrumbItem
                    key={`${crumb.name}-${i}`}
                    href={crumb.path}
                    isCurrentPage={!crumb.path}
                    onClick={(e) => {
                      if (!crumb.path) {
                        return;
                      }
                      e.preventDefault();
                      // Back with the trail as it stood there, so that page leads back the same way.
                      detached(navigate(crumb.path, i > 0 ? { state: { trail: shownCrumbs.slice(0, i) } } : undefined));
                    }}
                >
                  {crumb.name}
                </BreadcrumbItem>
            ) : (
                <span key={`${crumb.name || 'crumb'}-${i}`} className="page-title-plain">
                  <span className="page-title-plain-name">{crumb.name}</span>
                  <span className="page-title-sep">/</span>
                </span>
            )
          ))}
        </Breadcrumb>
      ) : null}
      <div className="page-title-container">
        <div className="title-container">
          <h1>{title}</h1>
          {children}
          {experimental ? <UnderConstructionTag type="page" /> : null}
        </div>
        {subtitle ? <Subtitle text={subtitle} /> : null}
      </div>
    </>
  );

  if (!useColumn) {
    return <div className={columnClassName}>{content}</div>;
  }

  return (
    <Column className={columnClassName} sm={4} md={8} lg={16}>
      {content}
    </Column>
  );
};

export default PageTitle;
