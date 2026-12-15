import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { useAuth } from '@/context/auth/useAuth';
import { notify } from '@/context/notification/notificationBridge';
import API from '@/services/APIs';
import { extractApiError } from '@/utils/extractApiError';

/** The per-scaler caches a deleted scaler leaves behind. */
const SCALER_QUERY_KEYS = [
  'scaler-summary',
  'scaler-tombstone',
  'scaler-detail-edit',
  'scaler-detail-audit',
  'scaler-exams',
  'scaler-appointments',
  'scaler-summary-check-scales',
];

/**
 * Deleting a scaler from a Scaler Search result row, as nr-cbr's Site Search deletes a site: the row's
 * Delete opens a confirmation, and confirming deletes (legacy updateScaler.jsp's Delete Record, through
 * ScalerDelegate.deleteScaler's cascade). Then:
 * - deleted: a success toast, and the search runs again so the row goes;
 * - refused (dependent records, ORA-02292 → 400, legacy's errors.db.child): an error toast carrying the
 *   server's message, and the row stays.
 */
export const useScalerDelete = () => {
  const { userToken } = useAuth();
  const queryClient = useQueryClient();

  /** The licence # awaiting confirmation, or null when no confirmation is open. */
  const [pending, setPending] = useState<string | null>(null);

  const deleteMutation = useMutation({
    mutationFn: async (scalerLicenceNo: string) => {
      const token = await userToken();
      await API.scalers.deleteScaler(scalerLicenceNo, token);
    },
    onSuccess: async (_data, scalerLicenceNo) => {
      setPending(null);
      for (const key of SCALER_QUERY_KEYS) {
        queryClient.removeQueries({ queryKey: [key, scalerLicenceNo] });
      }
      notify({ kind: 'success', title: `Scaler ${scalerLicenceNo} deleted`, timeout: 4000 });
      await queryClient.invalidateQueries({ queryKey: ['scalerSearch'] });
    },
    onError: (error: unknown, scalerLicenceNo) => {
      setPending(null);
      notify({
        kind: 'error',
        title: 'The scaler was not deleted',
        subtitle: extractApiError(error, `Scaler ${scalerLicenceNo} could not be deleted.`),
        timeout: 0,
      });
    },
  });

  return {
    pending,
    isDeleting: deleteMutation.isPending,
    requestDelete: (scalerLicenceNo: string) => setPending(scalerLicenceNo),
    cancelDelete: () => setPending(null),
    confirmDelete: () => {
      if (pending) {
        deleteMutation.mutate(pending);
      }
    },
  };
};
