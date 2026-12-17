import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

import { refreshPerformanceRemarks, refreshScalerStatus } from './refreshScalerQueries';

const invalidatedKeys = async (run: (client: QueryClient) => Promise<unknown>) => {
  const client = new QueryClient();
  const spy = vi.spyOn(client, 'invalidateQueries');
  await run(client);
  return spy.mock.calls.map(([filters]) => filters?.queryKey);
};

describe('refreshScalerQueries', () => {
  it('refreshScalerStatus re-reads the header and Summary, which carry the licence status', async () => {
    expect(await invalidatedKeys((c) => refreshScalerStatus(c, '0001'))).toEqual([
      ['scaler-summary', '0001'],
      ['scaler-tombstone', '0001'],
    ]);
  });

  it('refreshPerformanceRemarks re-reads the remarks and the status derived from their suspensions', async () => {
    expect(await invalidatedKeys((c) => refreshPerformanceRemarks(c, '0001'))).toEqual([
      ['scaler-performance-remarks', '0001'],
      ['scaler-summary', '0001'],
      ['scaler-tombstone', '0001'],
    ]);
  });
});
