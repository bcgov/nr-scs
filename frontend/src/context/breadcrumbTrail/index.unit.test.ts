import { describe, expect, it } from 'vitest';

import { resolveTrail, trailFromState, withTrail } from './index';

const scalerSearch = [
  { name: 'Queries', path: '/client' },
  { name: 'Scaler Search', path: '/scalers' },
];
const siteSearch = [
  { name: 'Queries', path: '/client' },
  { name: 'Scale Site Search', path: '/scale-sites' },
];

describe('breadcrumb trail', () => {
  it('shows a page\'s own default crumbs when it was not reached through another page', () => {
    const { breadCrumbs, passOn } = resolveTrail(null, scalerSearch, {
      name: 'Scaler 0001',
      pathname: '/scalers/view/0001',
      search: '?tab=authorizations',
    });

    expect(breadCrumbs).toEqual(scalerSearch);
    // It passes itself on at its full address, so the way back returns to the same tab.
    expect(passOn.at(-1)).toEqual({ name: 'Scaler 0001', path: '/scalers/view/0001?tab=authorizations' });
  });

  it('shows the way the user came: Scaler 0001 → its 6SL site link leads back to the scaler', () => {
    const fromScaler = [...scalerSearch, { name: 'Scaler 0001', path: '/scalers/view/0001?tab=authorizations' }];

    const { breadCrumbs } = resolveTrail(fromScaler, siteSearch, {
      name: 'Scale Site 6SL',
      pathname: '/scale-sites/view/6SL',
      search: '',
    });

    expect(breadCrumbs.map((crumb) => crumb.name)).toEqual(['Queries', 'Scaler Search', 'Scaler 0001']);
  });

  it('cuts the trail back when it returns to a page already on it, rather than looping', () => {
    const trail = [
      ...scalerSearch,
      { name: 'Scaler 0001', path: '/scalers/view/0001?tab=authorizations' },
      { name: 'Scale Site 6SL', path: '/scale-sites/view/6SL?tab=authorized-scalers' },
    ];

    const { breadCrumbs } = resolveTrail(trail, scalerSearch, {
      name: 'Scaler 0001',
      pathname: '/scalers/view/0001',
      search: '',
    });

    expect(breadCrumbs.map((crumb) => crumb.name)).toEqual(['Queries', 'Scaler Search']);
  });

  it('keeps the section and the most recent pages when the trail grows long', () => {
    const long = Array.from({ length: 8 }, (_, i) => ({ name: `Page ${i}`, path: `/p/${i}` }));

    const { passOn } = resolveTrail(long, [], { name: 'Last', pathname: '/last', search: '' });

    expect(passOn).toHaveLength(6);
    expect(passOn[0].name).toBe('Page 0');
    expect(passOn.at(-1)?.name).toBe('Last');
  });

  it('reads only a well-formed trail from location state', () => {
    expect(trailFromState({ trail: [{ name: 'Queries', path: '/client' }] })).toHaveLength(1);
    expect(trailFromState({ trail: 'nope' })).toBeNull();
    expect(trailFromState(null)).toBeNull();
  });

  it('carries the trail alongside a link\'s own state', () => {
    const trail = [{ name: 'Scaler 0001', path: '/scalers/view/0001' }];

    expect(withTrail(undefined, trail)).toEqual({ trail });
    expect(withTrail({ backTo: '/x' }, trail)).toEqual({ backTo: '/x', trail });
    expect(withTrail({ backTo: '/x' }, [])).toEqual({ backTo: '/x' });
  });
});
