import { useCallback, useSyncExternalStore } from 'react';
import { type NavigateOptions, type To, useNavigate } from 'react-router-dom';

import { detached } from '@/utils/detached';

/**
 * The breadcrumb trail: how the user got to the page they are on, so its breadcrumbs lead back the
 * way they came — Scaler 0001's Authorizations tab → the 6SL site link → "Queries / Scaler Search /
 * Scaler 0001 / Scale Site 6SL", not the site's default "Queries / Scale Site Search".
 *
 * <p>Every page's `PageTitle` publishes its trail here — the trail it was reached with (or its own
 * default crumbs) plus itself, at its current address including `?tab=` — and the links and
 * navigations that leave it carry that trail in the router's location state (`{ trail }`):
 * `PermissionLink` (so `ScaleSiteLink` and `ScalerLicenceLink`) by itself, and buttons through
 * `useTrailNavigate`. The next page's `PageTitle` shows it in place of its defaults.
 *
 * <p>A module store rather than a provider: one page is on screen at a time, and it needs no wrapper
 * in pages or tests. Without a trail in the location state (a bookmark, a menu link, a reload of a
 * page reached directly) a page shows its own default crumbs, as before.
 */
export type TrailCrumb = { name: string; path?: string };

/** The trail a page passes on, at most this long: the oldest record crumbs drop off first. */
const MAX_TRAIL = 6;

let current: TrailCrumb[] = [];
const listeners = new Set<() => void>();

const sameTrail = (a: TrailCrumb[], b: TrailCrumb[]) =>
  a.length === b.length && a.every((crumb, i) => crumb.name === b[i].name && crumb.path === b[i].path);

/** Set by `PageTitle`: the trail its page passes on. */
export const publishTrail = (trail: TrailCrumb[]): void => {
  if (sameTrail(trail, current)) {
    return;
  }
  current = trail;
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const getTrail = () => current;

/** The trail the page on screen passes on — re-rendering when it changes. */
export const useCurrentTrail = (): TrailCrumb[] => useSyncExternalStore(subscribe, getTrail, getTrail);

/** The trail a location's state carries, if it carries a well-formed one. */
export const trailFromState = (state: unknown): TrailCrumb[] | null => {
  const trail = (state as { trail?: unknown } | null)?.trail;
  if (!Array.isArray(trail)) {
    return null;
  }
  const valid = trail.every(
    (crumb) =>
      crumb &&
      typeof crumb.name === 'string' &&
      (crumb.path === undefined || typeof crumb.path === 'string'),
  );
  return valid ? (trail as TrailCrumb[]) : null;
};

const pathnameOf = (path?: string) => (path ?? '').split(/[?#]/)[0];

/**
 * A page's breadcrumbs, and the trail it passes on.
 *
 * <p>Breadcrumbs: the incoming trail when there is one, else the page's defaults — cut back to before
 * this page if the trail already passes through it (Scaler → Site → the same Scaler again reads
 * "… / Scaler 0001", not a loop).
 *
 * <p>Passed on: those breadcrumbs plus this page, at its full address (its tab included), the oldest
 * record crumbs dropping off past `MAX_TRAIL` (the first, the section, is kept).
 */
export const resolveTrail = (
  incoming: TrailCrumb[] | null,
  defaults: TrailCrumb[],
  self: { name: string; pathname: string; search: string },
): { breadCrumbs: TrailCrumb[]; passOn: TrailCrumb[] } => {
  let breadCrumbs = incoming ?? defaults;
  // Only a trail the user came by is cut back; a page's own defaults are what it says they are.
  const revisit = incoming ? breadCrumbs.findIndex((crumb) => pathnameOf(crumb.path) === self.pathname) : -1;
  if (revisit >= 0) {
    breadCrumbs = breadCrumbs.slice(0, revisit);
  }
  let passOn = [...breadCrumbs, { name: self.name, path: `${self.pathname}${self.search}` }];
  if (passOn.length > MAX_TRAIL) {
    passOn = [passOn[0], ...passOn.slice(passOn.length - (MAX_TRAIL - 1))];
  }
  return { breadCrumbs, passOn };
};

/** Location state carrying the current trail, merged over any state of the caller's own. */
export const withTrail = (state: unknown, trail: TrailCrumb[]): unknown => {
  if (trail.length === 0) {
    return state;
  }
  if (state === undefined || state === null) {
    return { trail };
  }
  return typeof state === 'object' ? { ...(state as object), trail } : state;
};

/**
 * `useNavigate`, carrying the current page's trail to where it goes — for buttons that leave a record
 * for another page (Add Authorization, a row's record, a letter). `navigate(-1)` and the like pass
 * through untouched.
 */
export const useTrailNavigate = () => {
  const navigate = useNavigate();
  const trail = useCurrentTrail();
  return useCallback(
    (to: To | number, options?: NavigateOptions) => {
      if (typeof to === 'number') {
        detached(navigate(to));
        return;
      }
      if (trail.length === 0) {
        // Exactly the call it stands in for when there is no trail to carry.
        if (options) {
          detached(navigate(to, options));
        } else {
          detached(navigate(to));
        }
        return;
      }
      detached(navigate(to, { ...options, state: withTrail(options?.state, trail) }));
    },
    [navigate, trail],
  );
};
