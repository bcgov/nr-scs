import type { QueryClient } from '@tanstack/react-query';

/**
 * Re-reads the record header and Summary, whose licence status is derived from the remarks (a remark's
 * suspension dates make the licence Suspended) and the licence cancelled date. Call after anything on this
 * tab that changes either, so the status chip is current without a reload.
 */
export const refreshScalerStatus = (queryClient: QueryClient, scalerLicenceNo: string) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: ['scaler-summary', scalerLicenceNo] }),
    queryClient.invalidateQueries({ queryKey: ['scaler-tombstone', scalerLicenceNo] }),
  ]);

/** Re-reads the remarks list, and the licence status derived from it. */
export const refreshPerformanceRemarks = (queryClient: QueryClient, scalerLicenceNo: string) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: ['scaler-performance-remarks', scalerLicenceNo] }),
    refreshScalerStatus(queryClient, scalerLicenceNo),
  ]);
