import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useAuth } from '@/context/auth/useAuth';
import API from '@/services/APIs';
import { detached } from '@/utils/detached';
import { extractApiError } from '@/utils/extractApiError';

/**
 * The Scaler record's Delete (legacy updateScaler.jsp:237-246 Delete Record), now a title-bar action
 * rather than part of the Summary card's edit: the confirm dialog's state, the delete call, and what
 * follows it. Legacy ScalerDelegate.deleteScaler cascades; legacy forwards delete → .scalerCreate.
 */
export const useScalerDelete = (scalerLicenceNo: string | undefined) => {
  const { userToken } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!scalerLicenceNo) {
        throw new Error('Scaler licence number is not provided');
      }
      const token = await userToken();
      await API.scalers.deleteScaler(scalerLicenceNo, token);
    },
    onSuccess: () => {
      setConfirmOpen(false);
      // Record is gone — drop the per-scaler caches (off-route return pattern) then navigate to Create.
      queryClient.removeQueries({ queryKey: ['scaler-summary', scalerLicenceNo] });
      queryClient.removeQueries({ queryKey: ['scaler-tombstone', scalerLicenceNo] });
      queryClient.removeQueries({ queryKey: ['scaler-detail-edit', scalerLicenceNo] });
      queryClient.removeQueries({ queryKey: ['scaler-detail-audit', scalerLicenceNo] });
      queryClient.removeQueries({ queryKey: ['scaler-exams', scalerLicenceNo] });
      queryClient.removeQueries({ queryKey: ['scaler-appointments', scalerLicenceNo] });
      queryClient.removeQueries({ queryKey: ['scaler-summary-check-scales', scalerLicenceNo] });
      detached(navigate('/scalers/create'));
    },
    onError: (error: unknown) => {
      // Dependent records block the delete (ORA-02292 → 400): stay on the record and surface the
      // legacy child-record message as a banner (legacy DbExceptionValidator errors.db.child).
      setConfirmOpen(false);
      setDeleteError(extractApiError(error, 'Could not delete scaler.'));
    },
  });

  return {
    confirmOpen,
    deleteError,
    isDeleting: deleteMutation.isPending,
    requestDelete: () => {
      setDeleteError(null);
      setConfirmOpen(true);
    },
    cancelDelete: () => setConfirmOpen(false),
    confirmDelete: () => deleteMutation.mutate(),
    clearDeleteError: () => setDeleteError(null),
  };
};
