import { type FC, type ReactNode } from 'react';
import { Link as RouterLink, useInRouterContext } from 'react-router-dom';

import ExternalLink from '@/components/core/ExternalLink';
import { type PERMISSION_TYPE } from '@/context/auth/permissions';
import { useCurrentTrail, withTrail } from '@/context/breadcrumbTrail';
import { usePermissions } from '@/context/auth/usePermissions';

type PermissionLinkProps = {
  to: string;
  /** Permission the destination route requires. */
  permission: PERMISSION_TYPE;
  /** Anchor only; the plain-text form carries no class so it inherits the surrounding colour. */
  className?: string;
  /** Kept on both forms — some of these values are a `<label htmlFor>` target. */
  id?: string;
  title?: string;
  state?: unknown;
  /** Opens the destination in a new tab, with nr-cbr's launch icon (`ExternalLink`). */
  newTab?: boolean;
  children: ReactNode;
};

/**
 * A route link that degrades to plain text when the user cannot reach its destination — keeping the
 * value (still data they may see) without a dead link. Use `PermissionGate` instead where the whole
 * control should disappear.
 *
 * A UX affordance only; `ProtectedRoute` and the API enforce independently.
 */
const PermissionLink: FC<PermissionLinkProps> = ({
  to,
  permission,
  className,
  id,
  title,
  state,
  newTab = false,
  children,
}) => {
  const { can } = usePermissions();
  // Some of these tables render outside a router (print/preview paths).
  const hasRouter = useInRouterContext();
  // The way here, carried on to the page this opens (context/breadcrumbTrail), with any state of the
  // caller's own (e.g. a check scale list's `backTo`).
  const trail = useCurrentTrail();

  if (!can(permission)) {
    return <span id={id}>{children}</span>;
  }

  if (newTab) {
    return (
      <ExternalLink className={className} id={id} title={title} to={to}>
        {children}
      </ExternalLink>
    );
  }

  if (!hasRouter) {
    return (
      <a className={className} href={to} id={id} title={title}>
        {children}
      </a>
    );
  }

  return (
    <RouterLink className={className} id={id} state={withTrail(state, trail)} title={title} to={to}>
      {children}
    </RouterLink>
  );
};

export default PermissionLink;
