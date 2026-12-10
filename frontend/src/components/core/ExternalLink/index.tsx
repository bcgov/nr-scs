import { Launch } from '@carbon/icons-react';
import type { FC, ReactNode } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';

import './index.scss';

type Props = {
  children: ReactNode;
  className?: string;
  id?: string;
  title?: string;
} & (
  | {
      /** An address outside SCS. */
      href: string;
      to?: never;
    }
  | {
      /** A route inside SCS, resolved against the app's base path as any in-app link is. */
      to: string;
      href?: never;
    }
);

/**
 * A link that opens in a new tab, with the trailing launch icon that says so (nr-cbr's ExternalLink).
 *
 * <p>The icon is the convention users read as "this goes somewhere else"; without it a link that takes
 * a new tab looks identical to one that navigates in place. It is `aria-hidden` because a glyph
 * announced as "launch" tells a screen-reader user nothing; the visually-hidden suffix says it instead.
 *
 * <p>`rel="noopener noreferrer"` is not optional: without `noopener` the opened page gets a handle on
 * this window through `window.opener` and can navigate it. A new tab starts its own history, so no
 * breadcrumb trail travels with it: the page opens with its own default crumbs.
 */
export const ExternalLink: FC<Props> = ({ href, to, children, className, id, title }) => {
  const hasRouter = useInRouterContext();
  const classes = ['external-link', className].filter(Boolean).join(' ');
  const content = (
    <>
      {children}
      <Launch size={16} className="external-link__icon" aria-hidden="true" />
      <span className="cds--visually-hidden"> (opens in a new tab)</span>
    </>
  );
  if (to === undefined || !hasRouter) {
    return (
      <a href={href ?? to} target="_blank" rel="noopener noreferrer" className={classes} id={id} title={title}>
        {content}
      </a>
    );
  }
  return (
    <Link to={to} target="_blank" rel="noopener noreferrer" className={classes} id={id} title={title}>
      {content}
    </Link>
  );
};

export default ExternalLink;
